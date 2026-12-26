// Mã gia đình, danh sách hồ sơ, đăng nhập bằng PIN, đăng xuất, /api/me (PRF-01..10).
import 'server-only';
import { supabaseConfig, sbJson, UpstreamError, type Env } from './supabase.ts';
import { json, fail, isCrossSite, readJsonObject, cookie, dropCookie, slowDown, UUID_RE } from './http.ts';
import { sessionReady, signFamily, signKid, signHome, readHome, readKid, skipPin } from './session.ts';
import { verifyPin, PIN_RE } from './pin.ts';
import { safeEqual } from './crypto.ts';
import { FAMILY_HOME, googleReady } from './homes.ts';

export { signFamily, signKid, readKid, readFamily } from './session.ts';

export const MAX_FAILED = 5;
export const LOCK_MINUTES = 15;

type ProfileRow = { id: string; display_name: string; grade: number; color: string };
const PUBLIC_COLS = 'id,display_name,grade,color';
const toPublic = (r: ProfileRow) => ({ id: r.id, name: r.display_name, grade: r.grade, color: r.color });

// Chế độ thử nhanh (PRF-16..20): mã gia đình, giới hạn số lần, kiểm khác trang vẫn giữ.
const withPinFlag = (env: Env, data: Record<string, unknown>) => (skipPin(env) ? { ...data, pinRequired: false } : data);

// GGL-01, GGL-20: chỉ có trường google khi đã cấu hình; ở danh sách hồ sơ nghĩa là máy này vào bằng Google.
const withGoogle = (on: boolean, data: Record<string, unknown>) => (on ? { ...data, google: true } : data);

const NOT_READY = 'Kids Lab chưa được cấu hình xong.';
const upstream = () => fail(502, 'Tạm thời không kết nối được. Thử lại sau nhé.');

async function listProfiles(env: Env, home: number) {
  const cfg = supabaseConfig(env);
  if (!cfg) throw new UpstreamError(0);
  const rows = await sbJson<ProfileRow[]>(cfg, `kid_profiles?select=${PUBLIC_COLS}&home=eq.${home}&order=created_at.asc&limit=20`);
  return (rows || []).map(toPublic);
}

// POST /api/session/family { code }
export async function handleFamily(request: Request, env: Env) {
  // Hẹn giờ làm chậm ngay từ đầu, chỉ chờ khi đoán sai.
  const delay = slowDown();
  if (isCrossSite(request)) return fail(403, 'Không hợp lệ.');
  if (!sessionReady(env) || !supabaseConfig(env)) return fail(503, NOT_READY);
  const body = await readJsonObject(request);
  const code = body?.code;
  if (typeof code !== 'string' || code.length < 1 || code.length > 100) return fail(400, 'Dữ liệu không hợp lệ.');
  if (!(await safeEqual(code.trim(), String(env.FAMILY_CODE)))) {
    await delay;
    return fail(401, 'Mã gia đình chưa đúng.');
  }
  try {
    const profiles = await listProfiles(env, FAMILY_HOME);
    const res = json(200, withPinFlag(env, { profiles }), { 'Set-Cookie': cookie('kl_family', await signFamily(env)) });
    // GGL-09: máy chuyển sang nhà của mã gia đình thì bỏ phiên của nhà trước.
    for (const name of ['kl_home', 'kl_kid']) res.headers.append('Set-Cookie', dropCookie(name));
    return res;
  } catch {
    return upstream();
  }
}

// GET /api/profiles
export async function handleProfiles(request: Request, env: Env) {
  const where = await readHome(request, env);
  if (!where) return json(401, withGoogle(googleReady(env), { ok: false, error: 'Cần đăng nhập Google hoặc mã gia đình.' }));
  try {
    return json(200, withPinFlag(env, withGoogle(Boolean(where.google), { profiles: await listProfiles(env, where.home) })));
  } catch {
    return upstream();
  }
}

type LoginRow = { id: string; pin_hash: string; failed_attempts: number | null; locked_until: string | null };

// POST /api/session/login { profileId, pin }
export async function handleLogin(request: Request, env: Env) {
  const delay = slowDown();
  if (isCrossSite(request)) return fail(403, 'Không hợp lệ.');
  const cfg = supabaseConfig(env);
  if (!sessionReady(env) || !cfg) return fail(503, NOT_READY);
  const body = await readJsonObject(request);
  const id = body?.profileId;
  const pin = body?.pin;
  const noPin = skipPin(env);
  if (typeof id !== 'string' || !UUID_RE.test(id)) return fail(400, 'Dữ liệu không hợp lệ.');
  if (!noPin && (typeof pin !== 'string' || !PIN_RE.test(pin))) return fail(400, 'Dữ liệu không hợp lệ.');
  const where = await readHome(request, env);
  if (!where) return fail(401, 'Cần đăng nhập Google hoặc mã gia đình.');
  const { home, google } = where;
  const profileId = id.toLowerCase();
  // GGL-08: luôn lọc theo nhà, nên hồ sơ của nhà khác giống như không có.
  const own = `kid_profiles?id=eq.${profileId}&home=eq.${home}`;
  const enter = async () => {
    const res = json(200, { ok: true }, { 'Set-Cookie': cookie('kl_kid', await signKid(env, profileId, Date.now(), noPin, google?.home)) });
    if (google) res.headers.append('Set-Cookie', cookie('kl_home', await signHome(env, google.home, google.tag)));
    return res;
  };
  if (noPin) {
    // PRF-17: chỉ kiểm hồ sơ có thật, không đọc pin_hash, không đổi số lần sai.
    try {
      const rows = await sbJson<{ id: string }[]>(cfg, `${own}&select=id`);
      if (!rows?.[0]) {
        await delay;
        return fail(401, 'Không tìm thấy hồ sơ.');
      }
      return await enter();
    } catch {
      return upstream();
    }
  }
  try {
    const rows = await sbJson<LoginRow[]>(cfg, `${own}&select=id,pin_hash,failed_attempts,locked_until`);
    const row = rows?.[0];
    if (!row) {
      await delay;
      return fail(401, 'PIN chưa đúng.');
    }
    if (row.locked_until && Date.parse(row.locked_until) > Date.now()) {
      return fail(423, `Nhập sai nhiều lần. Chờ ${LOCK_MINUTES} phút rồi thử lại nhé.`);
    }
    const patch = (data: Record<string, unknown>) =>
      sbJson(cfg, own, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify(data) });
    if (await verifyPin(String(pin), row.pin_hash)) {
      await patch({ failed_attempts: 0, locked_until: null });
      return await enter();
    }
    const failed = (row.failed_attempts ?? 0) + 1;
    const locked_until = failed >= MAX_FAILED ? new Date(Date.now() + LOCK_MINUTES * 60000).toISOString() : null;
    await patch({ failed_attempts: failed, locked_until });
    await delay;
    return fail(401, 'PIN chưa đúng.');
  } catch {
    return upstream();
  }
}

// POST /api/session/logout: xóa phiên của bé, giữ mã gia đình để bé khác đăng nhập.
export async function handleLogout(request: Request) {
  if (isCrossSite(request)) return fail(403, 'Không hợp lệ.');
  return json(200, { ok: true }, { 'Set-Cookie': cookie('kl_kid', '', { maxAge: 0 }) });
}

// Mọi cookie phiên của máy này: đăng xuất Google thì xóa hết (GGL-16).
export const LEAVE_COOKIES = () => [...['kl_home', 'kl_family', 'kl_kid'].map((n) => dropCookie(n)), dropCookie('kl_parent', '/bo-me')];

// POST /api/session/leave
export async function handleLeave(request: Request) {
  if (isCrossSite(request)) return fail(403, 'Không hợp lệ.');
  const res = json(200, { ok: true });
  for (const c of LEAVE_COOKIES()) res.headers.append('Set-Cookie', c);
  return res;
}

// GET /api/me
export async function handleMe(request: Request, env: Env) {
  const id = await readKid(request, env);
  const cfg = supabaseConfig(env);
  if (!id || !cfg) return fail(401, 'Chưa đăng nhập.');
  try {
    const rows = await sbJson<ProfileRow[]>(cfg, `kid_profiles?id=eq.${id}&select=${PUBLIC_COLS}`);
    // Hồ sơ đã bị xóa: xóa luôn cookie.
    if (!rows?.[0]) return fail(401, 'Chưa đăng nhập.', { 'Set-Cookie': cookie('kl_kid', '', { maxAge: 0 }) });
    return json(200, toPublic(rows[0]));
  } catch {
    return upstream();
  }
}
