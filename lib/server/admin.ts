// Trang /admin cho bố mẹ: tạo hồ sơ bé, đổi PIN (mở khóa), xóa hồ sơ (PRF-11..13).
// HTML dựng thẳng ở máy chủ, không JavaScript; mọi giá trị đều được escape.
import 'server-only';
import { supabaseConfig, sbJson, type Env } from './supabase.ts';
import { isCrossSite, readLimited, getCookie, slowDown, UUID_RE } from './http.ts';
import { hmac, safeEqual } from './crypto.ts';
import { hashPin, PIN_RE } from './pin.ts';

export const MIN_ADMIN_PASSWORD = 12;
export const COLORS = ['mint', 'pink', 'sky', 'sun', 'grape', 'coral'] as const;
const ADMIN_MAX_AGE = 8 * 3600;
const CONTROL = /[\u0000-\u001f\u007f-\u009f]/;

export const ADMIN_HEADERS: Record<string, string> = {
  'Content-Type': 'text/html; charset=utf-8',
  'Cache-Control': 'no-store',
  'X-Robots-Tag': 'noindex, nofollow',
  'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",
  'X-Frame-Options': 'DENY',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
};

type Ctx = { request: Request; env: Env };
type Row = { id: string; display_name: string; grade: number; color: string; failed_attempts: number | null; locked_until: string | null };

const esc = (s: unknown) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

const adminPassword = (env: Env) => {
  const p = String(env.ADMIN_PASSWORD || '');
  return p.length >= MIN_ADMIN_PASSWORD ? p : null;
};
// Khóa ký phiên admin gồm cả ADMIN_PASSWORD: đổi mật khẩu thì mọi phiên admin cũ hết hiệu lực.
const signingKey = (env: Env, password: string) => `admin\n${password}\n${env.SESSION_SECRET || ''}`;

async function signAdmin(env: Env, password: string) {
  const exp = Math.floor(Date.now() / 1000) + ADMIN_MAX_AGE;
  return `${exp}.${await hmac(signingKey(env, password), `admin:${exp}`)}`;
}

async function isAdmin(request: Request, env: Env, password: string) {
  const v = getCookie(request, 'kl_admin');
  if (!v) return false;
  const [exp, mac, ...rest] = v.split('.');
  if (rest.length || !mac || !/^\d{1,12}$/.test(exp) || Number(exp) < Date.now() / 1000) return false;
  return safeEqual(mac, await hmac(signingKey(env, password), `admin:${exp}`));
}

const CSS = `body{font:16px/1.5 system-ui,sans-serif;max-width:720px;margin:2rem auto;padding:0 1rem;color:#1f2937}
h1{font-size:1.5rem}fieldset{border:1px solid #d1d5db;border-radius:12px;padding:1rem;margin:1rem 0}
label{display:block;margin:.5rem 0}input,select{font:inherit;padding:.4rem .6rem;border:1px solid #9ca3af;border-radius:8px}
button{font:inherit;padding:.45rem 1rem;border-radius:999px;border:0;background:#1d4ed8;color:#fff;cursor:pointer}
button.danger{background:#b91c1c}.msg{padding:.6rem 1rem;border-radius:8px;background:#fef3c7}
table{width:100%;border-collapse:collapse}td,th{text-align:left;padding:.5rem;border-bottom:1px solid #e5e7eb;vertical-align:top}
form.inline{display:inline-flex;gap:.4rem;align-items:center;margin:.2rem 0}`;

function page(status: number, body: string, extra: Record<string, string> = {}) {
  const html = `<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex"><title>Kids Lab – quản lý hồ sơ</title><style>${CSS}</style></head><body><main>${body}</main></body></html>`;
  return new Response(html, { status, headers: { ...ADMIN_HEADERS, ...extra } });
}

const loginPage = (msg = '', status = 401) =>
  page(
    status,
    `<h1>Kids Lab – dành cho bố mẹ</h1>${msg ? `<p class="msg" role="alert">${esc(msg)}</p>` : ''}
<form method="post" action="/admin"><input type="hidden" name="action" value="login">
<label>Mật khẩu quản trị <input type="password" name="password" autocomplete="current-password" required></label>
<button type="submit">Đăng nhập</button></form>`,
  );

const notReady = () => page(503, '<h1>Kids Lab</h1><p>Chưa cấu hình mật khẩu quản trị (ít nhất 12 ký tự) trên Cloudflare.</p>');
const redirect = (extra: Record<string, string> = {}) => new Response(null, { status: 303, headers: { ...ADMIN_HEADERS, Location: '/admin', ...extra } });
const bad = (msg: string) => page(400, `<h1>Chưa lưu</h1><p class="msg" role="alert">${esc(msg)}</p><p><a href="/admin">Quay lại</a></p>`);
const upstream = () => page(502, '<h1>Chưa lưu được</h1><p>Không kết nối được cơ sở dữ liệu. Thử lại sau.</p><p><a href="/admin">Quay lại</a></p>');

function dashboard(rows: Row[]) {
  const colorOptions = COLORS.map((c) => `<option value="${c}">${c}</option>`).join('');
  const now = Date.now();
  const list = rows.length
    ? `<table><thead><tr><th>Bé</th><th>Lớp</th><th>Trạng thái</th><th>Thao tác</th></tr></thead><tbody>${rows
        .map((r) => {
          const locked = r.locked_until && Date.parse(r.locked_until) > now;
          return `<tr><td>${esc(r.display_name)} <small>(${esc(r.color)})</small></td><td>${esc(r.grade)}</td>
<td>${locked ? 'Đang khóa do nhập sai PIN' : `Sai PIN: ${esc(r.failed_attempts ?? 0)} lần`}</td>
<td><form class="inline" method="post" action="/admin"><input type="hidden" name="action" value="reset_pin"><input type="hidden" name="id" value="${esc(r.id)}">
<label>PIN mới <input name="pin" inputmode="numeric" pattern="[0-9]{4,6}" size="6" required></label><button type="submit">Đổi PIN</button></form>
<form class="inline" method="post" action="/admin"><input type="hidden" name="action" value="delete"><input type="hidden" name="id" value="${esc(r.id)}">
<button class="danger" type="submit">Xóa hồ sơ và kết quả</button></form></td></tr>`;
        })
        .join('')}</tbody></table>`
    : '<p>Chưa có hồ sơ nào.</p>';
  return page(
    200,
    `<h1>Kids Lab – hồ sơ các bé</h1>${list}
<form method="post" action="/admin"><fieldset><legend>Thêm hồ sơ</legend><input type="hidden" name="action" value="create">
<label>Biệt danh (1–20 ký tự) <input name="name" maxlength="20" required></label>
<label>Lớp <select name="grade"><option value="7">中1 (lớp 7)</option><option value="8">中2 (lớp 8)</option><option value="9">中3 (lớp 9)</option></select></label>
<label>Màu <select name="color">${colorOptions}</select></label>
<label>PIN 4–6 chữ số <input name="pin" inputmode="numeric" pattern="[0-9]{4,6}" required></label>
<button type="submit">Tạo hồ sơ</button></fieldset></form>
<p><small>Xóa hồ sơ là xóa luôn mọi kết quả học của bé đó. Không ghi IP hay thông tin trình duyệt.</small></p>`,
  );
}

export async function handleAdminGet({ request, env }: Ctx) {
  const password = adminPassword(env);
  if (!password) return notReady();
  if (!(await isAdmin(request, env, password))) return loginPage();
  const cfg = supabaseConfig(env);
  if (!cfg) return upstream();
  try {
    const rows = await sbJson<Row[]>(cfg, 'kid_profiles?select=id,display_name,grade,color,failed_attempts,locked_until&order=created_at.asc&limit=50');
    return dashboard(rows || []);
  } catch {
    return upstream();
  }
}

export async function handleAdminPost({ request, env }: Ctx) {
  const delay = slowDown();
  if (isCrossSite(request)) return page(403, '<h1>Không hợp lệ</h1>');
  const password = adminPassword(env);
  if (!password) return notReady();
  const raw = await readLimited(request, 4096);
  if (raw === null) return bad('Dữ liệu quá dài.');
  const form = new URLSearchParams(raw);
  const action = form.get('action');

  if (action === 'login') {
    if (!(await safeEqual(form.get('password') || '', password))) {
      await delay;
      return loginPage('Sai mật khẩu.');
    }
    const value = await signAdmin(env, password);
    return redirect({ 'Set-Cookie': `kl_admin=${value}; HttpOnly; Secure; SameSite=Strict; Path=/admin; Max-Age=${ADMIN_MAX_AGE}` });
  }

  if (!(await isAdmin(request, env, password))) return loginPage('Phiên đã hết hạn, đăng nhập lại nhé.');
  const cfg = supabaseConfig(env);
  if (!cfg) return upstream();

  try {
    if (action === 'create') {
      const name = (form.get('name') || '').trim();
      const grade = form.get('grade') || '';
      const color = form.get('color') || '';
      const pin = form.get('pin') || '';
      if (name.length < 1 || [...name].length > 20 || CONTROL.test(name)) return bad('Biệt danh cần 1–20 ký tự.');
      if (!/^[789]$/.test(grade)) return bad('Lớp phải là 7, 8 hoặc 9.');
      if (!(COLORS as readonly string[]).includes(color)) return bad('Màu không hợp lệ.');
      if (!PIN_RE.test(pin)) return bad('PIN cần 4–6 chữ số.');
      const row = { display_name: name, grade: Number(grade), color, pin_hash: await hashPin(pin) };
      await sbJson(cfg, 'kid_profiles', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify(row) });
      return redirect();
    }
    const id = form.get('id') || '';
    if (!UUID_RE.test(id)) return bad('Hồ sơ không hợp lệ.');
    if (action === 'reset_pin') {
      const pin = form.get('pin') || '';
      if (!PIN_RE.test(pin)) return bad('PIN cần 4–6 chữ số.');
      const body = { pin_hash: await hashPin(pin), failed_attempts: 0, locked_until: null };
      await sbJson(cfg, `kid_profiles?id=eq.${id.toLowerCase()}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify(body) });
      return redirect();
    }
    if (action === 'delete') {
      await sbJson(cfg, `kid_profiles?id=eq.${id.toLowerCase()}`, { method: 'DELETE', headers: { Prefer: 'return=minimal' } });
      return redirect();
    }
    return bad('Thao tác không hợp lệ.');
  } catch {
    return upstream();
  }
}
