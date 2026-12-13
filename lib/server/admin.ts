// Trang /admin cho bố mẹ: tạo hồ sơ bé, đổi PIN (mở khóa), xóa hồ sơ (PRF-11..13).
// HTML dựng thẳng ở máy chủ, không JavaScript; mọi giá trị đều được escape.
import 'server-only';
import { supabaseConfig, sbJson, type Env, type SupabaseConfig } from './supabase.ts';
import { isCrossSite, readLimited, readLimitedBytes, getCookie, slowDown, UUID_RE } from './http.ts';
import { hmac, safeEqual } from './crypto.ts';
import { hashPin, PIN_RE } from './pin.ts';
import { loadStats } from './stats.ts';
import { STAT_GAMES, type Stats } from '../game/stats.ts';
import { NAMES, STAGE_NAMES } from '../game/companions.ts';
import { sanitizeIcon } from './icon-image.ts';
import { listMeta, parseSlot } from './icons.ts';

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

// Trang icon nhân vật chỉ thêm img-src 'self' (ICO-05); các trang khác giữ CSP cũ.
const ICONS_HEADERS = { 'Content-Security-Policy': ADMIN_HEADERS['Content-Security-Policy'].replace("style-src 'unsafe-inline';", "style-src 'unsafe-inline'; img-src 'self';") };
export const MAX_ICON_BODY = 300000;
const ICONS_PATH = '/admin?view=icons';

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
form.inline{display:inline-flex;gap:.4rem;align-items:center;margin:.2rem 0}
.chart{display:flex;gap:4px;align-items:flex-end;margin:1rem 0}.col{flex:1;min-width:0;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;font-size:.7rem;text-align:center}
.bar{width:100%;background:#1d4ed8;border-radius:4px 4px 0 0}.col span{display:block}`;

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
const redirect = (extra: Record<string, string> = {}, to = '/admin') => new Response(null, { status: 303, headers: { ...ADMIN_HEADERS, Location: to, ...extra } });
const bad = (msg: string, back = '/admin') => page(400, `<h1>Chưa lưu</h1><p class="msg" role="alert">${esc(msg)}</p><p><a href="${back}">Quay lại</a></p>`);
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
<td><a href="/admin?kid=${esc(r.id)}">Xem tiến bộ</a><br><form class="inline" method="post" action="/admin"><input type="hidden" name="action" value="reset_pin"><input type="hidden" name="id" value="${esc(r.id)}">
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
<p><a href="/admin?view=icons">Icon nhân vật</a></p>
<p><small>Xóa hồ sơ là xóa luôn mọi kết quả học của bé đó. Không ghi IP hay thông tin trình duyệt.</small></p>`,
  );
}

const GAME_VI: Record<(typeof STAT_GAMES)[number], string> = {
  math: 'Math Dojo',
  memory: 'Memory Match',
  science: 'Science Quiz',
  daily: 'Daily Challenge',
  logic: 'Logic Lab',
  code: 'Code Quest',
  reading: 'STEM Reading',
};
const BACK = '<p><a href="/admin">Quay lại</a></p>';

// Biểu đồ tiến bộ của một bé (STA-32, STA-35): HTML/CSS thuần, chiều cao cột là số nguyên do máy chủ tính, kèm bảng chữ.
function progressPage(name: string, s: Stats) {
  const head = `<h1>Tiến bộ của ${esc(name)}</h1>${BACK}`;
  if (!s.totalQuestions) {
    return page(200, `${head}<p data-testid="stats-empty">Bé chưa có kết quả nào trong 14 ngày gần nhất. Khi bé chơi, biểu đồ sẽ hiện ở đây.</p>`);
  }
  const maxPoints = Math.max(1, ...s.days.map((d) => d.points));
  const label = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
  const cols = s.days
    .map((d) => {
      const h = 2 + Math.round((d.points * 98) / maxPoints);
      return `<div class="col" data-testid="stats-day-${d.date}"><div class="bar" aria-hidden="true" style="height:${h}px"></div><span>${label(d.date)}</span><span>${d.questions} câu</span><span>${d.points} điểm</span></div>`;
    })
    .join('');
  const rows = s.days
    .map((d) => `<tr><th scope="row">${label(d.date)}</th><td>${d.questions}</td><td>${d.correct}</td><td>${d.accuracy === null ? '–' : `${d.accuracy}%`}</td><td>${d.points}</td><td>${d.games}</td></tr>`)
    .join('');
  const games = STAT_GAMES.map((g) => `<li data-testid="stats-game-${g}">${GAME_VI[g]}: ${s.byGame[g]} câu</li>`).join('');
  return page(
    200,
    `${head}<p data-testid="stats-streak">Chuỗi ngày chơi: ${s.streak} ngày</p><p data-testid="stats-total">Tổng điểm 14 ngày gần nhất: ${s.totalPoints} điểm</p>
<div class="chart" data-testid="stats-chart">${cols}</div>
<table><caption>Kết quả theo ngày, 14 ngày gần nhất</caption><thead><tr><th scope="col">Ngày</th><th scope="col">Số câu</th><th scope="col">Số đúng</th><th scope="col">Tỉ lệ đúng</th><th scope="col">Điểm</th><th scope="col">Số game</th></tr></thead><tbody>${rows}</tbody></table>
<h2>Số câu theo game</h2><ul>${games}</ul>`,
  );
}

// Trang icon nhân vật (ICO-05): 12 ô, mỗi ô ảnh đang dùng hoặc "Hình mặc định", form tải và nút Về mặc định.
function iconsPage(meta: { name: string; stage: number; v: number }[]) {
  const have = new Map(meta.map((m) => [`${m.name}/${m.stage}`, m.v]));
  const cells = NAMES.flatMap((name) =>
    [1, 2, 3].map((stage) => {
      const v = have.get(`${name}/${stage}`);
      const label = `${STAGE_NAMES[name][stage - 1]} (${name}, dạng ${stage})`;
      const shown = v ? `<img src="/api/companion-icons/${name}/${stage}?v=${v}" alt="Icon hiện tại của ${esc(label)}" width="64" height="64">` : '<span>Hình mặc định</span>';
      const hidden = `<input type="hidden" name="name" value="${name}"><input type="hidden" name="stage" value="${stage}">`;
      return `<fieldset><legend>${esc(label)}</legend>${shown}
<form class="inline" method="post" action="/admin" enctype="multipart/form-data"><input type="hidden" name="action" value="upload_icon">${hidden}
<label>Ảnh PNG, JPEG hoặc WebP (tối đa 200 KB) <input type="file" name="file" accept="image/png,image/jpeg,image/webp" required></label><button type="submit">Tải lên</button></form>
${v ? `<form class="inline" method="post" action="/admin"><input type="hidden" name="action" value="reset_icon">${hidden}<button class="danger" type="submit">Về mặc định</button></form>` : ''}</fieldset>`;
    }),
  ).join('');
  return page(
    200,
    `<h1>Icon nhân vật</h1><p><a href="/admin">Quay lại</a></p>
<p>Tải ảnh lên để game dùng thay hình vẽ sẵn ở đúng nhân vật và dạng tiến hóa. Ô chưa tải vẫn dùng hình mặc định. Ảnh được xóa thông tin ẩn (vị trí, thiết bị) trước khi lưu.</p>${cells}`,
    ICONS_HEADERS,
  );
}

// GET /admin?kid=<uuid>: biểu đồ tiến bộ của một bé (STA-31..34).
const invalidKid = () => page(400, `<h1>Hồ sơ không hợp lệ</h1>${BACK}`);
// Đúng một giá trị kid và là UUID thì trả dạng chữ thường, ngược lại null.
const kidParam = (url: URL) => {
  const ids = url.searchParams.getAll('kid');
  return ids.length === 1 && UUID_RE.test(ids[0]) ? ids[0].toLowerCase() : null;
};

async function progressView(id: string, cfg: SupabaseConfig) {
  const prof = await sbJson<{ id: string; display_name: string }[]>(cfg, `kid_profiles?select=id,display_name&id=eq.${id}&limit=1`);
  const me = Array.isArray(prof) ? prof.find((p) => p?.id === id) : undefined;
  if (!me) return page(404, `<h1>Không tìm thấy hồ sơ</h1>${BACK}`);
  return progressPage(String(me.display_name ?? ''), await loadStats(cfg, id));
}

export async function handleAdminGet({ request, env }: Ctx) {
  const password = adminPassword(env);
  if (!password) return notReady();
  if (!(await isAdmin(request, env, password))) return loginPage();
  const url = new URL(request.url);
  // Kiểm kid trước khi gọi Supabase.
  const wantsKid = url.searchParams.has('kid');
  const kid = kidParam(url);
  if (wantsKid && !kid) return invalidKid();
  const cfg = supabaseConfig(env);
  if (!cfg) return upstream();
  try {
    if (kid) return await progressView(kid, cfg);
    if (!wantsKid && url.searchParams.getAll('view').join() === 'icons') return iconsPage(await listMeta(env));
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
  if ((request.headers.get('Content-Type') || '').toLowerCase().startsWith('multipart/form-data')) {
    // Tải icon (ICO-06, ICO-08): kiểm phiên trước, không đọc body khi chưa đăng nhập.
    if (!(await isAdmin(request, env, password))) return loginPage('Phiên đã hết hạn, đăng nhập lại nhé.');
    return uploadIcon(request, env);
  }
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
    if (action === 'reset_icon') {
      const slot = parseSlot(form.get('name'), form.get('stage'));
      if (!slot) return bad('Nhân vật hoặc dạng không hợp lệ.', ICONS_PATH);
      await sbJson(cfg, `companion_icons?name=eq.${slot.name}&stage=eq.${slot.stage}`, { method: 'DELETE', headers: { Prefer: 'return=minimal' } });
      return redirect({}, ICONS_PATH);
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

const b64 = (bytes: Uint8Array) => {
  let out = '';
  for (let i = 0; i < bytes.length; i += 0x8000) out += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(out);
};

// POST multipart action=upload_icon: kiểm tên, dạng, ảnh; lưu ảnh đã làm sạch (ICO-06). Tên file gốc không được dùng.
async function uploadIcon(request: Request, env: Env) {
  const cfg = supabaseConfig(env);
  if (!cfg) return upstream();
  const bytes = await readLimitedBytes(request, MAX_ICON_BODY);
  if (bytes === null) return bad('Ảnh quá lớn, tối đa 200 KB.', ICONS_PATH);
  let fd: FormData;
  try {
    fd = await new Response(new Blob([bytes as BlobPart]), { headers: { 'Content-Type': request.headers.get('Content-Type') || '' } }).formData();
  } catch {
    return bad('Dữ liệu không hợp lệ.', ICONS_PATH);
  }
  if (fd.get('action') !== 'upload_icon') return bad('Thao tác không hợp lệ.', ICONS_PATH);
  const slot = parseSlot(fd.get('name'), fd.get('stage'));
  if (!slot) return bad('Nhân vật hoặc dạng không hợp lệ.', ICONS_PATH);
  const file = fd.get('file');
  if (!file || typeof file === 'string' || file.size === 0) return bad('Chưa chọn ảnh.', ICONS_PATH);
  const img = sanitizeIcon(new Uint8Array(await file.arrayBuffer()));
  if (!img.ok) return bad(img.error, ICONS_PATH);
  const row = { name: slot.name, stage: slot.stage, mime: img.mime, data: b64(img.bytes), updated_at: new Date().toISOString() };
  try {
    await sbJson(cfg, 'companion_icons?on_conflict=name,stage', {
      method: 'POST',
      headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify(row),
    });
    return redirect({}, ICONS_PATH);
  } catch {
    return upstream();
  }
}
