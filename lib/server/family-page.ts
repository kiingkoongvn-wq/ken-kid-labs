// Trang /bo-me: bố mẹ quản lý các con của nhà mình (GGL-10..16). HTML dựng ở máy chủ, không JavaScript, như /admin.
// Số nhà luôn lấy từ cookie kl_home đã ký; mọi câu gọi kid_profiles đều lọc theo nhà (GGL-14).
import 'server-only';
import { supabaseConfig, sbJson, type Env, type SupabaseConfig } from './supabase.ts';
import { cookie, dropCookie, getCookie, isCrossSite, readLimited, slowDown, UUID_RE } from './http.ts';
import { hmac, safeEqual } from './crypto.ts';
import { hashPin, verifyPin, PIN_RE } from './pin.ts';
import { AUTO_FROM, googleReady } from './homes.ts';
import { readGoogleHome, secretOf } from './session.ts';
import { LOCK_MINUTES, MAX_FAILED } from './profiles.ts';
import { ADMIN_HEADERS, BRAND, COLORS, GRADE_JP, PARENT_PIN_RE, esc, invalidKid, kidParam, progressView, readKidFields, shell, type Place } from './admin.ts';

const PATH = '/bo-me';
const PARENT_AGE = 30 * 60;
export const MAX_KIDS = 10;

type Ctx = { request: Request; env: Env };
type HomeRow = { pin_hash: string | null; failed_attempts: number | null; locked_until: string | null };
type KidRow = { id: string; display_name: string; grade: number; color: string; failed_attempts: number | null; locked_until: string | null };
type Room = { cfg: SupabaseConfig; secret: string; home: number; row: HomeRow };

const hidden = (action: string, id = '') => `<input type="hidden" name="action" value="${action}">${id ? `<input type="hidden" name="id" value="${esc(id)}">` : ''}`;
const form = (action: string, body: string, { id = '', cls = '' } = {}) => `<form${cls ? ` class="${cls}"` : ''} method="post" action="${PATH}">${hidden(action, id)}${body}</form>`;
const LEAVE = form('leave', '<button class="quiet" type="submit">Đăng xuất Google</button>', { cls: 'inline' });

const HEADER = `<header class="top"><div class="top-in">${BRAND}${form('lock', '<button type="submit">Khóa và về trang của bé</button>', { cls: 'inline' })}</div></header>`;
const inside = (status: number, body: string) => shell(status, HEADER, body);
const PLACE: Place = { path: PATH, render: inside };
const door = (status: number, title: string, msg: string, body: string) =>
  shell(status, '', `<div class="login">${BRAND}<div class="panel"><h1>${title}</h1>${msg ? `<p class="msg" role="alert">${esc(msg)}</p>` : ''}${body}</div></div>`);

const notSetUp = () => door(404, 'Trang bố mẹ', 'Trang này chưa được cài đặt đăng nhập Google.', '<p><a class="btn ghost" href="/">Về trang của bé</a></p>');
const signIn = () => door(401, 'Trang bố mẹ', '', '<p>Đăng nhập bằng Gmail của bố hoặc mẹ để quản lý hồ sơ các con.</p><div class="actions"><a class="btn" href="/api/session/google">Đăng nhập bằng Google</a><a class="btn ghost" href="/">Về trang của bé</a></div>');
const DOOR_FOOT = `<div class="actions"><a class="btn ghost" href="/">Về trang của bé</a>${LEAVE}</div>`;
const pinInput = (name: string, label: string, auto: string) =>
  `<label>${label} <input type="password" name="${name}" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" autocomplete="${auto}" required></label>`;
const setPinPage = (status = 200, msg = '') =>
  door(status, 'Đặt mã PIN bố mẹ', msg, `<p>Mã này giữ cho các con không tự vào trang quản lý. Chọn 6 chữ số khác với PIN của các con.</p>${form('set_pin', `${pinInput('pin', 'Mã PIN 6 chữ số', 'new-password')}${pinInput('again', 'Nhập lại mã', 'new-password')}<button type="submit">Lưu mã</button>`)}<div class="actions">${LEAVE}</div>`);
const unlockPage = (status = 401, msg = '') =>
  door(status, 'Trang bố mẹ', msg, `${form('unlock', `${pinInput('pin', 'Mã PIN bố mẹ (6 chữ số)', 'current-password')}<button type="submit">Mở</button>`)}<p class="muted">Quên mã? Nhờ người quản lý Kids Lab đặt lại.</p>${DOOR_FOOT}`);

const back = `<p><a class="btn ghost" href="${PATH}">Quay lại</a></p>`;
const problem = (status: number, title: string, msg: string) => inside(status, `<div class="panel"><h1>${title}</h1><p class="msg" role="alert">${esc(msg)}</p>${back}</div>`);
const bad = (msg: string) => problem(400, 'Chưa lưu', msg);
const upstream = () => door(502, 'Chưa mở được', 'Không kết nối được cơ sở dữ liệu. Thử lại sau nhé.', back);
const go = (to = PATH, cookies: string[] = []) => {
  const res = new Response(null, { status: 303, headers: { ...ADMIN_HEADERS, Location: to } });
  for (const c of cookies) res.headers.append('Set-Cookie', c);
  return res;
};

// Phiên mở khóa ký kèm chuỗi băm của mã PIN: đổi mã thì mọi phiên cũ hết hiệu lực (GGL-12).
const parentMac = (room: Pick<Room, 'secret' | 'home'>, exp: string | number, pinHash: string) => hmac(room.secret, `parent:${room.home}:${exp}:${pinHash}`);
async function parentCookie(room: Pick<Room, 'secret' | 'home'>, pinHash: string) {
  const exp = Math.floor(Date.now() / 1000) + PARENT_AGE;
  return cookie('kl_parent', `${room.home}.${exp}.${await parentMac(room, exp, pinHash)}`, { path: PATH, maxAge: PARENT_AGE });
}
async function unlocked(request: Request, room: Room) {
  const [home, exp, mac, ...rest] = (getCookie(request, 'kl_parent') ?? '').split('.');
  if (!room.row.pin_hash || rest.length || !mac || home !== String(room.home) || !/^\d{1,12}$/.test(exp) || Number(exp) < Date.now() / 1000) return false;
  return safeEqual(mac, await parentMac(room, exp, room.row.pin_hash));
}

// Kiểm tới bước đăng nhập Google; trả Response khi phải dừng.
async function enter({ request, env }: Ctx): Promise<Room | Response> {
  const cfg = supabaseConfig(env);
  const secret = secretOf(env);
  if (!cfg || !secret || !googleReady(env)) return notSetUp();
  const google = await readGoogleHome(request, env);
  if (!google) return signIn();
  const rows = await sbJson<HomeRow[]>(cfg, `kid_homes?home=eq.${google.home}&select=pin_hash,failed_attempts,locked_until`);
  return { cfg, secret, home: google.home, row: rows?.[0] ?? { pin_hash: null, failed_attempts: 0, locked_until: null } };
}

const gradeOptions = (now?: number) => [7, 8, 9].map((g) => `<option value="${g}"${g === now ? ' selected' : ''}>${GRADE_JP[g]} (lớp ${g})</option>`).join('');
const COLOR_VI: Record<(typeof COLORS)[number], string> = { mint: 'Bạc hà', pink: 'Hồng', sky: 'Xanh', sun: 'Vàng', grape: 'Tím', coral: 'San hô' };

function kidCard(k: KidRow) {
  const locked = Boolean(k.locked_until && Date.parse(k.locked_until) > Date.now());
  const color = (COLORS as readonly string[]).includes(k.color) ? k.color : '';
  const id = esc(k.id);
  return `<article class="card kid" aria-labelledby="kid-${id}">
<div class="kid-head"><span class="seal ${color}" aria-hidden="true">${esc([...String(k.display_name)][0] ?? '?')}</span><div><h2 id="kid-${id}">${esc(k.display_name)}</h2>
<ul class="tags"><li class="chip">${esc(GRADE_JP[String(k.grade)] ?? '')} (lớp ${esc(k.grade)})</li></ul></div></div>
${locked ? `<p class="status lock">Đang khóa do nhập sai PIN</p>${form('unlock_kid', '<button type="submit">Mở khóa</button>', { id: k.id, cls: 'inline' })}` : ''}
<div class="actions"><a class="btn" href="${PATH}?kid=${id}">Xem tiến bộ</a></div>
<details class="del edit"><summary>Sửa tên, lớp hoặc PIN…</summary>
${form('edit', `<label>Biệt danh <input name="name" maxlength="20" value="${esc(k.display_name)}" required></label><label>Lớp <select name="grade">${gradeOptions(k.grade)}</select></label><button type="submit">Lưu tên và lớp</button>`, { id: k.id })}
${form('reset_pin', `<label>PIN mới của bé <span class="hint">4–6 chữ số</span><input name="pin" inputmode="numeric" pattern="[0-9]{4,6}" maxlength="6" autocomplete="off" required></label><button type="submit">Đổi PIN</button>`, { id: k.id })}</details>
<details class="del"><summary>Xóa hồ sơ…</summary><p class="warn">Xóa hồ sơ là xóa luôn mọi kết quả học của bé. Không khôi phục được.</p>
${form('delete', `<label class="sure"><input type="checkbox" name="sure" value="1" required> Tôi muốn xóa hẳn hồ sơ của ${esc(k.display_name)}</label><button class="danger" type="submit">Xóa hồ sơ và kết quả</button>`, { id: k.id })}</details></article>`;
}

function dashboard(kids: KidRow[], home: number) {
  const add =
    kids.length >= MAX_KIDS
      ? `<p class="empty">Nhà mình đã có đủ ${MAX_KIDS} hồ sơ.</p>`
      : form(
          'create',
          `<h2>Thêm con</h2><div class="fields"><label class="wide">Biệt danh <span class="hint">1–20 ký tự, không cần tên thật</span><input name="name" maxlength="20" required></label>
<label>Lớp <select name="grade">${gradeOptions()}</select></label>
<label>Màu <select name="color">${COLORS.map((c) => `<option value="${c}">${COLOR_VI[c]}</option>`).join('')}</select></label>
<label class="wide">PIN của bé <span class="hint">4–6 chữ số, bé dùng để vào chơi</span><input name="pin" inputmode="numeric" pattern="[0-9]{4,6}" maxlength="6" autocomplete="off" required></label></div>
<div class="actions"><button type="submit">Thêm hồ sơ</button></div>`,
          { cls: 'card add' },
        );
  const change = `<section class="card" aria-labelledby="pin-h"><h2 id="pin-h">Mã PIN bố mẹ</h2>
<details class="del edit"><summary>Đổi mã PIN bố mẹ…</summary>${form('change_pin', `${pinInput('old', 'Mã đang dùng', 'current-password')}${pinInput('pin', 'Mã mới 6 chữ số', 'new-password')}${pinInput('again', 'Nhập lại mã mới', 'new-password')}<button type="submit">Đổi mã</button>`)}</details>
<div class="actions">${LEAVE}</div></section>`;
  // Nhà tự đăng ký tự xóa được mọi dữ liệu của mình (GGL-30).
  const wipe =
    home < AUTO_FROM
      ? ''
      : `<section class="card" aria-labelledby="wipe-h"><h2 id="wipe-h">Xóa cả nhà</h2><details class="del"><summary>Xóa mọi dữ liệu của nhà mình…</summary><p class="warn">Xóa mọi hồ sơ, mọi kết quả và mã PIN bố mẹ. Không khôi phục được.</p>
${form('delete_home', `<label class="sure"><input type="checkbox" name="sure" value="1" required> Tôi muốn xóa hẳn cả nhà</label><button class="danger" type="submit">Xóa cả nhà</button>`)}</details></section>`;
  return inside(
    200,
    `<div class="head"><h1>Các con của nhà mình</h1><p class="muted">${kids.length ? `${kids.length} hồ sơ` : 'Chưa có hồ sơ nào. Thêm con đầu tiên ở bên dưới.'}</p></div>
<div class="kids">${kids.map(kidCard).join('')}${add}${change}${wipe}</div>
<p class="muted privacy">Chỉ các email của nhà mình và người quản lý Kids Lab xem được trang này. Kids Lab không lưu email. <a href="/parents">Kids Lab ghi những gì</a></p>`,
  );
}

const KID_COLS = 'id,display_name,grade,color,failed_attempts,locked_until';

// GET /bo-me và /bo-me?kid=<uuid>
export async function handleFamilyPageGet(ctx: Ctx) {
  try {
    const room = await enter(ctx);
    if (room instanceof Response) return room;
    if (!room.row.pin_hash) return setPinPage();
    if (!(await unlocked(ctx.request, room))) return unlockPage();
    const url = new URL(ctx.request.url);
    if (url.searchParams.has('kid')) {
      const kid = kidParam(url);
      return kid ? await progressView(kid, room.cfg, PLACE, room.home) : invalidKid(PLACE);
    }
    const kids = await sbJson<KidRow[]>(room.cfg, `kid_profiles?select=${KID_COLS}&home=eq.${room.home}&order=created_at.asc&limit=50`);
    return dashboard(kids || [], room.home);
  } catch {
    return upstream();
  }
}

const patchHome = (room: Room, data: Partial<HomeRow>) =>
  sbJson(room.cfg, `kid_homes?home=eq.${room.home}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify(data) });

// Kiểm mã PIN bố mẹ, đếm số lần sai và khóa 15 phút (GGL-12). null là đúng.
// Giữ chỗ lượt thử trước rồi mới kiểm mã: lệnh ghi chỉ trúng khi số đếm, hạn khóa và mã vẫn như lúc đọc, nên gửi nhiều mã
// cùng lúc hay lệnh ghi đến muộn cũng không thử thêm được và không gỡ được khóa.
async function checkPin(room: Room, pin: string, delay: Promise<void>, wrong: (status: number, msg: string) => Response) {
  const { row, cfg, home } = room;
  if (row.locked_until && Date.parse(row.locked_until) > Date.now()) return wrong(423, `Nhập sai nhiều lần. Chờ ${LOCK_MINUTES} phút rồi thử lại nhé.`);
  const before = row.failed_attempts ?? 0;
  const lock = before + 1 >= MAX_FAILED;
  const same = `failed_attempts=eq.${before}&pin_hash=eq.${encodeURIComponent(String(row.pin_hash))}&locked_until=${row.locked_until ? `eq.${encodeURIComponent(row.locked_until)}` : 'is.null'}`;
  const taken = await sbJson<unknown[]>(cfg, `kid_homes?home=eq.${home}&${same}&select=home`, {
    method: 'PATCH',
    headers: { Prefer: 'return=representation' },
    // Khóa xong thì đếm lại từ đầu, để hết 15 phút không bị khóa ngay ở lần sai kế tiếp.
    body: JSON.stringify({ failed_attempts: lock ? 0 : before + 1, locked_until: lock ? new Date(Date.now() + LOCK_MINUTES * 60000).toISOString() : null }),
  });
  if (!taken?.length) return wrong(409, 'Có lượt nhập khác vừa gửi cùng lúc. Thử lại nhé.');
  if (PARENT_PIN_RE.test(pin) && (await verifyPin(pin, String(row.pin_hash)))) return null;
  await delay;
  return wrong(401, 'Mã PIN bố mẹ chưa đúng.');
}

const newPin = (f: URLSearchParams) => {
  const pin = f.get('pin') || '';
  if (!PARENT_PIN_RE.test(pin)) return { error: 'Mã PIN bố mẹ cần đúng 6 chữ số.' };
  return pin === f.get('again') ? { pin } : { error: 'Hai lần nhập chưa giống nhau.' };
};

// POST /bo-me
export async function handleFamilyPagePost(ctx: Ctx) {
  const delay = slowDown();
  const { request } = ctx;
  if (isCrossSite(request)) return door(403, 'Không hợp lệ', '', back);
  const raw = await readLimited(request, 4096);
  if (raw === null) return door(400, 'Chưa lưu', 'Dữ liệu quá dài.', back);
  const f = new URLSearchParams(raw);
  const action = f.get('action');
  const drop = dropCookie('kl_parent', PATH);
  if (action === 'leave') return go('/', [...['kl_home', 'kl_family', 'kl_kid'].map((n) => dropCookie(n)), drop]);
  if (action === 'lock') return go('/', [drop]);
  try {
    const room = await enter(ctx);
    if (room instanceof Response) return room;
    const { cfg, home, row } = room;

    if (action === 'set_pin') {
      if (row.pin_hash) return unlockPage(409, 'Nhà mình đã có mã PIN bố mẹ. Nhập mã đó để vào.');
      const next = newPin(f);
      if (next.error !== undefined) return setPinPage(400, next.error);
      const pin_hash = await hashPin(next.pin);
      // pin_hash=is.null: hai máy đặt cùng lúc thì chỉ máy đầu được (GGL-11).
      const done = await sbJson<unknown[]>(cfg, `kid_homes?home=eq.${home}&pin_hash=is.null&select=home`, {
        method: 'PATCH',
        headers: { Prefer: 'return=representation' },
        body: JSON.stringify({ pin_hash, failed_attempts: 0, locked_until: null }),
      });
      if (!done?.length) return unlockPage(409, 'Nhà mình đã có mã PIN bố mẹ. Nhập mã đó để vào.');
      return go(PATH, [await parentCookie(room, pin_hash)]);
    }
    if (!row.pin_hash) return setPinPage(401);
    if (action === 'unlock') {
      const stop = await checkPin(room, f.get('pin') || '', delay, unlockPage);
      if (stop) return stop;
      await patchHome(room, { failed_attempts: 0, locked_until: null });
      return go(PATH, [await parentCookie(room, row.pin_hash)]);
    }

    if (!(await unlocked(request, room))) return unlockPage(401, 'Trang đã khóa lại, nhập mã PIN bố mẹ nhé.');
    if (action === 'change_pin') {
      const next = newPin(f);
      if (next.error !== undefined) return bad(next.error);
      const stop = await checkPin(room, f.get('old') || '', delay, (status, msg) => problem(status, 'Chưa đổi mã', msg));
      if (stop) return stop;
      const pin_hash = await hashPin(next.pin);
      await patchHome(room, { pin_hash, failed_attempts: 0, locked_until: null });
      return go(PATH, [await parentCookie(room, pin_hash)]);
    }
    if (action === 'create') {
      const kid = readKidFields(f, true);
      if (typeof kid === 'string') return bad(kid);
      const have = await sbJson<unknown[]>(cfg, `kid_profiles?select=id&home=eq.${home}&limit=${MAX_KIDS}`);
      if ((have?.length ?? 0) >= MAX_KIDS) return bad(`Mỗi nhà có tối đa ${MAX_KIDS} hồ sơ.`);
      const body = { display_name: kid.name, grade: kid.grade, color: kid.color, pin_hash: await hashPin(kid.pin), home };
      await sbJson(cfg, 'kid_profiles', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify(body) });
      return go();
    }

    if (action === 'delete_home') {
      if (home < AUTO_FROM) return bad('Thao tác không hợp lệ.');
      if (f.get('sure') !== '1') return bad('Đánh dấu ô xác nhận trước khi xóa nhé.');
      // Xóa hồ sơ trước (kết quả xóa theo), rồi tới dòng nhà.
      await sbJson(cfg, `kid_profiles?home=eq.${home}`, { method: 'DELETE', headers: { Prefer: 'return=minimal' } });
      await sbJson(cfg, `kid_homes?home=eq.${home}`, { method: 'DELETE', headers: { Prefer: 'return=minimal' } });
      return go('/', [...['kl_home', 'kl_family', 'kl_kid'].map((n) => dropCookie(n)), drop]);
    }

    const id = f.get('id') || '';
    const change: Record<string, () => Promise<object | string> | object | string> = {
      edit: () => {
        const kid = readKidFields(f, false);
        return typeof kid === 'string' ? kid : { display_name: kid.name, grade: kid.grade };
      },
      reset_pin: async () => {
        const pin = f.get('pin') || '';
        return PIN_RE.test(pin) ? { pin_hash: await hashPin(pin), failed_attempts: 0, locked_until: null } : 'PIN cần 4–6 chữ số.';
      },
      unlock_kid: () => ({ failed_attempts: 0, locked_until: null }),
      delete: () => (f.get('sure') === '1' ? {} : 'Đánh dấu ô xác nhận trước khi xóa nhé.'),
    };
    if (!action || !Object.hasOwn(change, action)) return bad('Thao tác không hợp lệ.');
    if (!UUID_RE.test(id)) return bad('Hồ sơ không hợp lệ.');
    const data = await change[action]();
    if (typeof data === 'string') return bad(data);
    // Lọc cả nhà lẫn mã hồ sơ; không trúng dòng nào nghĩa là hồ sơ không có hoặc của nhà khác (GGL-14).
    const hit = await sbJson<unknown[]>(cfg, `kid_profiles?id=eq.${id.toLowerCase()}&home=eq.${home}&select=id`, {
      method: action === 'delete' ? 'DELETE' : 'PATCH',
      headers: { Prefer: 'return=representation' },
      ...(action === 'delete' ? {} : { body: JSON.stringify(data) }),
    });
    return hit?.length ? go() : problem(404, 'Không tìm thấy hồ sơ', 'Hồ sơ này không có trong nhà mình.');
  } catch {
    return upstream();
  }
}
