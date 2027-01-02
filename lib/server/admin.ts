// Trang /admin cho bố mẹ: tạo hồ sơ bé, đổi PIN (mở khóa), xóa hồ sơ (PRF-11..13).
// HTML dựng thẳng ở máy chủ, không JavaScript; mọi giá trị đều được escape.
import 'server-only';
import { supabaseConfig, sbJson, type Env, type SupabaseConfig } from './supabase.ts';
import { isCrossSite, readLimited, readLimitedBytes, getCookie, slowDown, UUID_RE } from './http.ts';
import { hmac, safeEqual } from './crypto.ts';
import { hashPin, PIN_RE } from './pin.ts';
import { AUTO_FROM, FAMILY_HOME, MAX_HOME, parseHome } from './homes.ts';
import { loadStats } from './stats.ts';
import { STAT_GAMES, type Stats } from '../game/stats.ts';
import { NAMES, STAGE_NAMES, stageName, type Name, type Stage } from '../game/companions.ts';
import { sanitizeIcon } from './icon-image.ts';
import { listMeta, listNames, parseSlot } from './icons.ts';
import { rawSecret, secretText } from './env.ts';
import { MAX_LABEL, cleanLabel, displayName } from '../game/companion-icons.ts';
import { loadSkills } from './skills.ts';
import { REGIONS, currentStage, stageInfo, totalStars, STAGES, type SavedMap } from '../game/adventure.ts';
import { ITEMS, ownedCount } from '../game/gear.ts';
import { readSave } from './save.ts';
import { loadBattles } from './battles.ts';
import { loadWeakSpots } from './history.ts';
import { RETENTION_DAYS, deviceName, loadAccess, type AccessRow } from './access-log.ts';
import type { BattleItem, WeakSpot } from '../game/history.ts';
import { GRADES, GRADE_JP, LEVEL_GAMES, cleanKidLevels, type KidLevels } from '../game/kid-levels.ts';
import { SKILL_GAMES, MIN_SKILL_QUESTIONS, type Skills } from '../game/skills.ts';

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
type Row = { id: string; display_name: string; grade: number; color: string; failed_attempts: number | null; locked_until: string | null; home?: number; levels?: unknown };

export const esc = (s: unknown) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

const adminPassword = (env: Env) => {
  const p = secretText(env, 'ADMIN_PASSWORD');
  return p.length >= MIN_ADMIN_PASSWORD ? p : null;
};
// Khóa ký phiên admin gồm cả ADMIN_PASSWORD: đổi mật khẩu thì mọi phiên admin cũ hết hiệu lực.
const signingKey = (env: Env, password: string) => `admin\n${password}\n${rawSecret(env, 'SESSION_SECRET')}`;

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

const CSS = `*{box-sizing:border-box}
:root{--ink:#1b2333;--soft:#4b5563;--line:#d6dce8;--paper:#f5f7fb;--blue:#1d4ed8;--blue-d:#1e3a8a;--red:#b91c1c;--hl:#fde68a;--ok:#166534}
body{margin:0;font:16px/1.6 system-ui,-apple-system,"Segoe UI",sans-serif;color:var(--ink);background-color:var(--paper);background-image:linear-gradient(#e6ebf3 1px,transparent 1px),linear-gradient(90deg,#e6ebf3 1px,transparent 1px);background-size:24px 24px;font-variant-numeric:tabular-nums}
a{color:var(--blue)}a:hover{color:var(--blue-d)}
.skip{position:absolute;left:-999px;top:0;background:var(--blue);color:#fff;padding:.6rem 1rem;z-index:10}.skip:focus{left:0}
.top{background:#fff;border-bottom:3px solid var(--ink)}
.top-in{max-width:1040px;margin:0 auto;padding:.5rem 1rem;display:flex;flex-wrap:wrap;gap:.5rem 1.5rem;align-items:center;justify-content:space-between}
.brand{display:flex;align-items:center;gap:.6rem;font-weight:800;font-size:1.15rem;line-height:1.2}
.mark{display:inline-grid;place-items:center;width:2.4rem;height:2.4rem;border-radius:10px;background:var(--ink);color:#fff;font-size:.95rem;letter-spacing:.02em}
.brand small{display:block;font-weight:500;font-size:.85rem;color:var(--soft)}
nav ul{list-style:none;margin:0;padding:0;display:flex;gap:.25rem;flex-wrap:wrap}
nav a{display:inline-flex;align-items:center;min-height:44px;padding:0 1rem;border-radius:10px;text-decoration:none;color:var(--ink);font-weight:600}
nav a:hover{background:#eef2f8;color:var(--ink)}nav a[aria-current="page"]{background:var(--blue);color:#fff}
main{max-width:1040px;margin:0 auto;padding:1.5rem 1rem 3rem}
h1{font-size:1.9rem;line-height:1.2;margin:.25rem 0 .25rem;letter-spacing:-.01em}h2{font-size:1.2rem;line-height:1.3;margin:0 0 .5rem}
p{margin:.5rem 0}.muted{color:var(--soft)}
.head{display:flex;flex-wrap:wrap;gap:.5rem 1.5rem;align-items:flex-end;justify-content:space-between;margin-bottom:1.25rem}
.head p{margin:0}
.crumb{margin:0 0 .5rem;font-weight:600}.crumb a{text-decoration:none}.crumb a:hover{text-decoration:underline}
.card,fieldset{background:#fff;border:1px solid var(--line);border-radius:14px;padding:1.1rem 1.25rem;margin:0 0 1rem;min-width:0}
.panel{background:#fff;border:2px solid var(--ink);border-radius:18px;padding:1.25rem 1.5rem;margin:1.5rem 0}
.panel>h2{font-size:1.3rem}
legend{font-weight:700;padding:0 .4rem}
.kids{display:grid;grid-template-columns:repeat(auto-fill,minmax(320px,1fr));gap:1rem;align-items:stretch}.kids>*{margin:0}
.kid{display:flex;flex-direction:column;gap:.5rem}.kid details.del{margin-top:auto}
.kid-head{display:flex;align-items:center;gap:.85rem}
.kid-head h2{margin:0;font-size:1.35rem}
.seal{flex:none;display:grid;place-items:center;width:3.25rem;height:3.25rem;border-radius:50%;border:3px solid currentColor;font-weight:800;font-size:1.35rem;background:#fff}
.seal.mint{color:#047857}.seal.pink{color:#be185d}.seal.sky{color:#0369a1}.seal.sun{color:#b45309}.seal.grape{color:#6d28d9}.seal.coral{color:#be123c}
.tags{display:flex;flex-wrap:wrap;gap:.35rem;margin:.15rem 0 0;padding:0;list-style:none}
.dot{display:inline-block;width:.8rem;height:.8rem;border-radius:50%;margin-right:.3rem;vertical-align:-1px;box-shadow:0 0 0 1px #64748b}
.dot.mint{background:#34d399}.dot.pink{background:#f472b6}.dot.sky{background:#38bdf8}.dot.sun{background:#fbbf24}.dot.grape{background:#a78bfa}.dot.coral{background:#fb7185}
.chip{display:inline-block;padding:0 .6rem;border-radius:6px;background:#eef2f8;font-size:.875rem;line-height:1.8}
.status{margin:0;font-size:.95rem;padding:.35rem .7rem;border-radius:8px;border-left:4px solid}
.status.ok{background:#f0fdf4;border-color:#16a34a;color:var(--ok)}.status.mid{background:#fffbeb;border-color:#d97706;color:#78350f}.status.lock{background:#fef2f2;border-color:var(--red);color:#7f1d1d;font-weight:700}
.actions{display:flex;flex-wrap:wrap;gap:.75rem;align-items:flex-end;margin-top:.25rem}
label{display:block;margin:.5rem 0;font-weight:600}
input,select{font:inherit;min-height:44px;padding:.4rem .7rem;border:1px solid #64748b;border-radius:10px;background:#fff;color:var(--ink);max-width:100%}
input[type=file]{padding:.5rem;width:100%;font-size:.9rem}
.hint{font-weight:400;color:var(--soft);font-size:.875rem;display:block}
button,.btn{font:inherit;font-weight:700;min-height:44px;padding:0 1.25rem;border-radius:10px;border:0;background:#1d4ed8;color:#fff;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;text-decoration:none}
button:hover,.btn:hover{background:#1e3a8a;color:#fff}
button.danger{background:#b91c1c}button.danger:hover{background:#7f1d1d}
.btn.ghost{background:#fff;color:var(--blue);border:2px solid var(--blue)}.btn.ghost:hover{background:#eff6ff;color:var(--blue-d)}
button.quiet{background:#fff;color:var(--red);border:2px solid var(--red)}button.quiet:hover{background:#fef2f2;color:#7f1d1d}
:focus-visible{outline:3px solid #f59e0b;outline-offset:2px}
form.inline{display:inline-flex;flex-wrap:wrap;gap:.5rem;align-items:flex-end;margin:0}
form.inline label{margin:0}
.pin input{width:7.5rem}
details.del{margin-top:.25rem;border-top:1px dashed var(--line);padding-top:.25rem}
details.edit summary{color:var(--blue)!important}details form+form,form+.actions,details+.actions{margin-top:1rem}.kid-head>div{min-width:0}.kid-head h2,h1,.sure{overflow-wrap:anywhere}details.edit input,details.edit select{width:100%}.kid details.edit{margin-top:auto}.kid details.edit+details.del{margin-top:0}
.sure{display:flex;align-items:center;gap:.6rem;min-height:44px}.sure input{flex:none;width:1.5rem;min-height:1.5rem;height:1.5rem;padding:0}
details.del summary{cursor:pointer;min-height:44px;display:flex;align-items:center;color:var(--red);font-weight:600;width:max-content}
.warn{background:#fee2e2;border-radius:10px;padding:.6rem .9rem;color:#7f1d1d}
.msg{padding:.8rem 1rem;border-radius:10px;background:#fffbeb;border:2px solid #f59e0b;color:var(--ink);max-width:40rem}
.add{border:2px dashed #64748b;background:#fff}
.add .fields{display:grid;grid-template-columns:1fr 1fr;gap:0 1rem}.add .fields label{margin:.4rem 0}.add .fields input,.add .fields select{width:100%}
.add .wide{grid-column:1/-1}
.levels{margin:.75rem 0}.levels .fields,.add .levels .fields{display:grid;grid-template-columns:repeat(auto-fit,minmax(12rem,1fr));gap:0 1rem}.levels select{width:100%}.levels label{font-size:.95rem}
.empty{border:2px dashed #64748b;background:#fff;border-radius:14px;padding:1.25rem;margin:0}
.login{max-width:26rem;margin:8vh auto 0}
.login .brand{margin-bottom:1rem}.login input{width:100%}.login button{width:100%;margin-top:.5rem}
.privacy{margin-top:2rem;font-size:.875rem}
.stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:.75rem;margin:0}
.tile{margin:0;background:#fff;border:2px solid var(--ink);border-radius:14px;padding:.75rem 1rem;display:flex;flex-direction:column}
.tile-k{font-size:.9rem;color:var(--soft);font-weight:600}.tile-v{font-size:1.9rem;font-weight:800;line-height:1.2}.tile-v small{font-size:1rem;font-weight:600;color:var(--soft)}.tile-v small.pct{margin-left:-.2rem}
.skills-grid{display:grid;grid-template-columns:minmax(0,5fr) minmax(0,6fr);gap:1rem 2rem;align-items:start}
.insight{margin:.4rem 0;padding:.5rem .8rem;border-radius:10px;background:#f1f5f9}
.insight.good{background:var(--hl)}.insight.weak{background:#ffedd5}
.scroll{overflow-x:auto;border:1px solid var(--line);border-radius:12px;margin:.75rem 0}
table{width:100%;border-collapse:collapse;background:#fff}caption{text-align:left;font-weight:700;padding:.6rem .75rem;background:#f8fafc;border-bottom:1px solid var(--line)}
td,th{text-align:left;padding:.5rem .75rem;border-bottom:1px solid #edf0f5;vertical-align:top}
thead th{font-size:.875rem;color:var(--soft)}tbody tr:last-child>*{border-bottom:0}
td{text-align:right}thead th:not(:first-child){text-align:right}.access td,.access thead th{text-align:left!important}.access td{overflow-wrap:anywhere}.access td:nth-child(2){min-width:9rem}.access td:last-child{min-width:12rem}.access summary{cursor:pointer;min-height:44px;display:flex;align-items:center;color:var(--blue)}.access summary::before{content:'▸';margin-right:.3rem}.access details[open] summary::before{content:'▾'}
.chart{display:flex;gap:4px;align-items:flex-end;margin:1rem 0 .5rem;padding-top:.5rem;background:linear-gradient(#e6ebf3 1px,transparent 1px) 0 0/100% 34px}
.col{flex:1;min-width:0;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;font-size:.72rem;text-align:center;color:var(--soft)}
.bar{width:100%;max-width:44px;background:var(--blue);border-radius:6px 6px 0 0}.col span{display:block}.col span:first-of-type{font-weight:700;color:var(--ink);margin-top:.2rem}
.col:last-child .bar{background:#f59e0b}
.radar{display:block;width:100%;max-width:460px;margin:0 auto}.radar text{font-size:14px;fill:#1b2333}
.games{list-style:none;margin:0;padding:0;display:grid;gap:.5rem}
.games li{display:grid;grid-template-columns:9rem 1fr 4.5rem;gap:.75rem;align-items:center}
.games b{font-weight:600}.games .n{text-align:right;font-weight:700}
.track{height:.8rem;background:#eef2f8;border-radius:999px;overflow:hidden}.fill{display:block;height:100%;background:var(--blue);border-radius:999px}
.note{font-size:.875rem;color:var(--soft)}
.slots{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:.75rem}.slots fieldset{margin:0;display:flex;flex-direction:column;gap:.5rem}
.chars{margin-top:1.25rem}.chars legend{font-size:1.15rem;overflow-wrap:anywhere}.chars .note{margin:0}.chars input[name=label]{display:block;width:100%;margin-top:.25rem}
.slots form.inline{display:flex;width:100%}.slots form.inline label{flex:1 1 100%}
.preview{display:grid;place-items:center;width:72px;height:72px;border-radius:12px;background:#eef2f8;border:2px dashed #94a3b8;font-size:.75rem;line-height:1.2;text-align:center;color:var(--soft);padding:.25rem}
.preview.has{border-style:solid;border-color:var(--ink);background:#fff}
.preview img{display:block;border-radius:8px;object-fit:contain}
@media (max-width:760px){.skills-grid{grid-template-columns:1fr}.slots{grid-template-columns:1fr}}
@media (max-width:600px){body{background-size:20px 20px}main{padding:1rem .75rem 2.5rem}h1{font-size:1.5rem}.top-in{padding:.4rem .75rem}.panel{padding:1rem;border-radius:14px}.kids{grid-template-columns:1fr}.add .fields,.levels .fields,.add .levels .fields{grid-template-columns:1fr}.actions{flex-direction:column;align-items:stretch}form.inline{display:flex;width:100%}form.inline label{flex:1 1 100%}.pin input{width:100%}input,select,button,.btn{width:100%;justify-content:center}.stats{grid-template-columns:1fr 1fr;gap:.5rem}.tile{padding:.6rem .75rem}.tile-k{font-size:.8rem}.tile-v{font-size:1.5rem}.col span:nth-of-type(n+2){display:none}.col:nth-child(even) span{visibility:hidden}.col{font-size:.68rem}.chart{gap:2px}td,th{padding:.45rem .4rem;font-size:.875rem}caption{padding:.5rem}.games li{grid-template-columns:6.5rem 1fr 3.25rem;gap:.5rem;font-size:.9rem}nav{width:100%}nav ul{width:100%}nav li{flex:1}nav a{width:100%;justify-content:center}}
@media (prefers-reduced-motion:reduce){*{transition:none!important;animation:none!important;scroll-behavior:auto!important}}`;

type Nav = 'home' | 'icons' | null;
export const BRAND = '<div class="brand"><span class="mark" aria-hidden="true">KL</span><span>Kids Lab<small>dành cho bố mẹ</small></span></div>';
const NAV: [Exclude<Nav, null>, string, string][] = [
  ['home', '/admin', 'Hồ sơ các bé'],
  ['icons', '/admin?view=icons', 'Icon nhân vật'],
];

function page(status: number, body: string, extra: Record<string, string> = {}, nav: Nav | false = false) {
  const header = nav === false
    ? ''
    : `<header class="top"><div class="top-in">${BRAND}<nav aria-label="Quản lý"><ul>${NAV.map(([k, href, label]) => `<li><a href="${href}"${nav === k ? ' aria-current="page"' : ''}>${label}</a></li>`).join('')}</ul></nav></div></header>`;
  return shell(status, header, body, extra);
}

// Khung HTML chung của /admin và /bo-me: không JavaScript, cùng header chặt (GGL-22).
export function shell(status: number, header: string, body: string, extra: Record<string, string> = {}, head = '') {
  const html = `<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex"><title>Kids Lab – quản lý hồ sơ</title>${head}<style>${CSS}</style></head><body><a class="skip" href="#main">Bỏ qua điều hướng</a>${header}<main id="main">${body}</main></body></html>`;
  return new Response(html, { status, headers: { ...ADMIN_HEADERS, ...extra } });
}

const loginPage = (msg = '', status = 401) =>
  page(
    status,
    `<div class="login">${BRAND}<div class="panel"><h1>Đăng nhập</h1><p class="muted">Trang quản lý hồ sơ và xem tiến bộ của các bé.</p>${msg ? `<p class="msg" role="alert">${esc(msg)}</p>` : ''}
<form method="post" action="/admin"><input type="hidden" name="action" value="login">
<label>Mật khẩu quản trị <input type="password" name="password" autocomplete="current-password" required></label>
<button type="submit">Đăng nhập</button></form></div></div>`,
  );

const notReady = () => page(503, `<div class="login">${BRAND}<div class="panel"><h1>Chưa sẵn sàng</h1><p class="msg" role="alert">Chưa cấu hình mật khẩu quản trị (ít nhất 12 ký tự) trên Cloudflare.</p></div></div>`);
const redirect = (extra: Record<string, string> = {}, to = '/admin') => new Response(null, { status: 303, headers: { ...ADMIN_HEADERS, Location: to, ...extra } });
const navOf = (back: string): Nav => (back === ICONS_PATH ? 'icons' : 'home');
const bad = (msg: string, back = '/admin') =>
  page(400, `<div class="panel"><h1>Chưa lưu</h1><p class="msg" role="alert">${esc(msg)}</p><p><a class="btn ghost" href="${back}">Quay lại</a></p></div>`, {}, navOf(back));
const upstream = (back = '/admin') =>
  page(502, `<div class="panel"><h1>Chưa lưu được</h1><p class="msg" role="alert">Không kết nối được cơ sở dữ liệu. Thử lại sau nhé.</p><p><a class="btn ghost" href="${back}">Quay lại</a></p></div>`, {}, navOf(back));

export { GRADE_JP };

// ---------- ô chọn lớp và level từng trò, dùng chung cho /admin và /bo-me (LVL-02, LVL-03) ----------
const option = (value: number | string, label: string, on: boolean) => `<option value="${value}"${on ? ' selected' : ''}>${esc(label)}</option>`;
// now bỏ trống ở form tạo mới: bắt bố mẹ chọn, không để sẵn lớp 1 dễ bấm nhầm.
export const gradeSelect = (now?: number) => `<label>Lớp <select name="grade"${now ? '' : ' required'}>${now ? '' : '<option value="">Chọn lớp</option>'}${GRADES.map((g) => option(g, `Lớp ${g} (${GRADE_JP[g]})`, g === now)).join('')}</select></label>`;
export function levelFields(raw?: unknown) {
  const now = cleanKidLevels(raw);
  const fields = LEVEL_GAMES.map((g) => `<label>${esc(g.name)} <select name="level_${g.id}">${option('', 'Tự động', false)}${g.options.map(([n, label]) => option(n, label, n === now[g.id])).join('')}</select></label>`).join('');
  return `<fieldset class="levels"><legend>Level từng trò</legend><p class="hint">Chọn riêng từng trò, không cần theo lớp. Để “Tự động” thì toán và bản đồ theo lớp của bé.</p><div class="fields">${fields}</div></fieldset>`;
}
// Các level đã đặt, hiện trên thẻ của bé.
export function levelChips(raw: unknown) {
  const now = cleanKidLevels(raw);
  return LEVEL_GAMES.flatMap((g) => g.options.filter(([n]) => n === now[g.id]).map(([, label]) => `<li class="chip">${esc(`${g.short}: ${label}`)}</li>`)).join('');
}
export const editKidForm = (path: string, k: { id: string; display_name: string; grade: number; levels?: unknown }) =>
  `<details class="del edit"><summary>Sửa tên, lớp, level…</summary>
<form method="post" action="${path}"><input type="hidden" name="action" value="edit"><input type="hidden" name="id" value="${esc(k.id)}"><label>Biệt danh <input name="name" maxlength="20" value="${esc(k.display_name)}" required></label>${gradeSelect(k.grade)}${levelFields(k.levels)}<button type="submit">Lưu thay đổi</button></form></details>`;

function dashboard(rows: Row[]) {
  const colorOptions = COLORS.map((c) => `<option value="${c}">${c}</option>`).join('');
  const now = Date.now();
  let lockedCount = 0;
  const cards = rows.map((r) => {
    const locked = r.locked_until && Date.parse(r.locked_until) > now;
    if (locked) lockedCount++;
    const color = (COLORS as readonly string[]).includes(r.color) ? r.color : '';
    const fails = Number(r.failed_attempts ?? 0);
    const status = locked
      ? '<p class="status lock">Đang khóa do nhập sai PIN</p>'
      : `<p class="status ${fails > 0 ? 'mid' : 'ok'}">Sai PIN: ${esc(r.failed_attempts ?? 0)} lần</p>`;
    const initial = esc([...String(r.display_name ?? '')][0] ?? '?');
    const jp = Object.hasOwn(GRADE_JP, String(r.grade)) ? ` (${esc(GRADE_JP[String(r.grade)])})` : '';
    return `<article class="card kid" aria-labelledby="kid-${esc(r.id)}">
<div class="kid-head"><span class="seal ${color}" aria-hidden="true">${initial}</span><div><h2 id="kid-${esc(r.id)}">${esc(r.display_name)}</h2>
<ul class="tags"><li class="chip">Nhà ${esc(r.home ?? FAMILY_HOME)}</li><li class="chip">Lớp ${esc(r.grade)}${jp}</li><li class="chip"><span class="dot ${color}" aria-hidden="true"></span>màu ${esc(r.color)}</li>${levelChips(r.levels)}</ul></div></div>
${status}
<div class="actions"><a class="btn ghost" href="/admin?kid=${esc(r.id)}">Xem tiến bộ</a>
<form class="inline pin" method="post" action="/admin"><input type="hidden" name="action" value="reset_pin"><input type="hidden" name="id" value="${esc(r.id)}">
<label>PIN mới <span class="hint">4–6 chữ số</span><input name="pin" inputmode="numeric" pattern="[0-9]{4,6}" size="6" required></label><button type="submit">Đổi PIN</button></form></div>
${editKidForm('/admin', r)}
<details class="del"><summary>Xóa hồ sơ…</summary><p class="warn">Xóa hồ sơ là xóa luôn mọi kết quả học của bé. Không khôi phục được.</p>
<form method="post" action="/admin"><input type="hidden" name="action" value="delete"><input type="hidden" name="id" value="${esc(r.id)}">
<button class="danger" type="submit">Xóa hồ sơ và kết quả</button></form></details></article>`;
  });
  const summary = rows.length
    ? `<p class="muted">${rows.length} hồ sơ${lockedCount ? `, ${lockedCount} đang khóa` : ''}</p>`
    : '<p class="muted">Chưa có hồ sơ nào. Thêm hồ sơ đầu tiên ở bên dưới.</p>';
  const add = `<form class="card add" method="post" action="/admin"><h2>Thêm hồ sơ</h2><input type="hidden" name="action" value="create">
<div class="fields"><label class="wide">Biệt danh (1–20 ký tự) <input name="name" maxlength="20" required></label>
${gradeSelect()}
<label>Màu <select name="color">${colorOptions}</select></label>
<label>PIN <span class="hint">PIN 4–6 chữ số, bé dùng để vào chơi</span><input name="pin" inputmode="numeric" pattern="[0-9]{4,6}" required></label>
<label>Nhà số <span class="hint">nhà 1 là nhà của mã gia đình</span><input name="home" type="number" min="1" max="${MAX_HOME}" value="${FAMILY_HOME}" required></label></div>${levelFields()}
<div class="actions"><button type="submit">Tạo hồ sơ</button></div></form>`;
  const parentPin = `<form class="card" method="post" action="/admin"><h2>Mã PIN bố mẹ</h2><input type="hidden" name="action" value="reset_parent_pin">
<p class="muted">Dùng khi một nhà quên mã PIN 6 chữ số của trang Bố mẹ. Đặt mã mới cũng mở khóa trang đó.</p>
<div class="actions"><label>Nhà số <input name="home" type="number" min="1" max="32767" value="${FAMILY_HOME}" required></label>
<label>Mã mới <span class="hint">6 chữ số</span><input name="pin" inputmode="numeric" pattern="[0-9]{6}" size="8" autocomplete="off" required></label><button type="submit">Đặt lại mã</button></div></form>`;
  return page(
    200,
    `<div class="head"><h1>Hồ sơ các bé</h1>${summary}</div>
<div class="kids">${cards.join('')}${add}</div>
<div style="margin-top:1rem">${parentPin}</div>
<p class="muted privacy">Kids Lab ghi địa chỉ IP và trình duyệt mỗi khi hồ sơ của bé được mở, giữ ${RETENTION_DAYS} ngày. Xem ở trang tiến bộ của từng bé. Đây là dữ liệu cá nhân: đừng gửi ảnh chụp cho người khác.</p>`,
    {},
    'home',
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
  battle: 'Brain Battle',
};
// Trang tiến bộ của bé dùng chung cho /admin và /bo-me: khác đường quay lại và khung trang (GGL-13).
export type Place = { path: string; render: (status: number, body: string) => Response };
const ADMIN_PLACE: Place = { path: '/admin', render: (status, body) => page(status, body, {}, 'home') };
const backTo = (at: Place) => `<p><a class="btn ghost" href="${at.path}">Quay lại</a></p>`;

// Biểu đồ tiến bộ của một bé (STA-32, STA-35): HTML/CSS thuần, chiều cao cột là số nguyên do máy chủ tính, kèm bảng chữ.
const crumb = (at: Place) => `<p class="crumb"><a href="${at.path}">← Hồ sơ các bé</a></p>`;

// Biểu đồ đa giác kỹ năng (SKL-04, SKL-05): SVG inline, mọi tọa độ là số nguyên do máy chủ tính, kèm bảng chữ và nhận xét.
const CX = 180;
const CY = 180;
const RADIUS = 110;
const vertex = (i: number, pct: number, extra = 0) => {
  const ang = (-90 + (i * 360) / SKILL_GAMES.length) * (Math.PI / 180);
  const r = (RADIUS * pct) / 100 + extra;
  return [Math.round(CX + r * Math.cos(ang)), Math.round(CY + r * Math.sin(ang))] as const;
};
const pts = (list: readonly (readonly [number, number])[]) => list.map(([x, y]) => `${x},${y}`).join(' ');

function skillsBlock(k: Skills) {
  const rings = [25, 50, 75, 100].map((pct) => `<polygon data-ring="${pct}" points="${pts(SKILL_GAMES.map((_, i) => vertex(i, pct)))}" fill="none" stroke="#c3cbd9" stroke-width="1"${pct === 100 ? ' stroke-dasharray="0"' : ' stroke-dasharray="3 4"'}/>`).join('');
  const spokes = SKILL_GAMES.map((_, i) => `<line x1="${CX}" y1="${CY}" x2="${vertex(i, 100)[0]}" y2="${vertex(i, 100)[1]}" stroke="#cbd5e1" stroke-width="1"/>`).join('');
  const shape = pts(k.axes.map((a, i) => (a.accuracy === null ? ([CX, CY] as const) : vertex(i, a.accuracy))));
  const dots = k.axes.map((a, i) => (a.accuracy === null ? '' : `<circle cx="${vertex(i, a.accuracy)[0]}" cy="${vertex(i, a.accuracy)[1]}" r="5" fill="#fff" stroke="#1d4ed8" stroke-width="3"/>`)).join('');
  const labels = k.axes
    .map((a, i) => {
      const [x, y] = vertex(i, 100, 22);
      const anchor = x < CX - 8 ? 'end' : x > CX + 8 ? 'start' : 'middle';
      const note = a.accuracy === null ? 'chưa đủ dữ liệu' : `${a.accuracy}%`;
      return `<text x="${x}" y="${y}" text-anchor="${anchor}" font-weight="700">${esc(a.label)}<tspan x="${x}" dy="16" font-weight="400">${note}</tspan></text>`;
    })
    .join('');
  const aria = `Biểu đồ kỹ năng 30 ngày gần nhất: ${k.axes.map((a) => `${a.label} ${a.accuracy === null ? 'chưa đủ dữ liệu' : `${a.accuracy}%`}`).join(', ')}`;
  const rows = k.axes
    .map((a) => `<tr><th scope="row">${esc(a.label)}</th><td>${a.questions}</td><td>${a.correct}</td><td>${a.accuracy === null ? 'Chưa đủ dữ liệu' : `${a.accuracy}%`}</td><td>${a.topTier ? (a.topTier === 5 ? 'Tầng 5 (Chuyên gia)' : `Tầng ${a.topTier}`) : '–'}</td></tr>`)
    .join('');
  const byGame = Object.fromEntries(k.axes.map((a) => [a.game, a]));
  const strong = k.strongest ? `<p class="insight good" data-testid="skills-strongest"><strong>Mạnh nhất: ${esc(byGame[k.strongest].label)} (${byGame[k.strongest].accuracy}%)</strong></p>` : '';
  const weak = k.weakest ? `<p class="insight weak" data-testid="skills-weakest">Nên luyện thêm: ${esc(byGame[k.weakest].label)} (${byGame[k.weakest].accuracy}%)</p>` : '';
  const empty = k.enough === 0 ? `<p class="msg" data-testid="skills-empty">Chưa đủ dữ liệu để so sánh. Khi bé làm ít nhất ${MIN_SKILL_QUESTIONS} câu mỗi kỹ năng trong 30 ngày, biểu đồ sẽ cho thấy bé mạnh ở đâu.</p>` : '';
  return `<section class="panel" data-testid="skills" aria-labelledby="skills-h"><h2 id="skills-h">Kỹ năng của bé (30 ngày gần nhất)</h2>
<div class="skills-grid"><div><svg class="radar" data-testid="skills-radar" role="img" aria-label="${esc(aria)}" viewBox="-60 0 480 360">${rings}${spokes}<polygon data-testid="skills-shape" points="${shape}" fill="#1d4ed8" fill-opacity="0.18" stroke="#1d4ed8" stroke-width="3" stroke-linejoin="round"/>${dots}${labels}</svg></div>
<div>${strong}${weak}${empty}
<div class="scroll"><table data-testid="skills-table"><caption>Số câu và tỉ lệ đúng theo kỹ năng, 30 ngày gần nhất</caption><thead><tr><th scope="col">Kỹ năng</th><th scope="col">Số câu</th><th scope="col">Số đúng</th><th scope="col">Tỉ lệ đúng</th><th scope="col">Tầng cao nhất</th></tr></thead><tbody>${rows}</tbody></table></div></div></div>
<p class="note">Tỉ lệ đúng chỉ tính khi bé làm ít nhất ${MIN_SKILL_QUESTIONS} câu ở kỹ năng đó. Tầng cao nhất là tầng có ít nhất 3 câu đúng, không tính câu trong Brain Battle và Quái Vật. Câu trong Brain Battle tính vào kỹ năng theo môn của câu.</p></section>`;
}

// 20 trận Brain Battle gần nhất và các dạng câu hay sai trong trận (SAV-16).
const RESULT_VI = { won: 'Thắng', lost: 'Thua', draw: 'Hòa' };
const SUBJECT_VI = { math: 'Toán', science: 'Khoa học', english: 'Tiếng Anh', vietnamese: 'Tiếng Việt', mix: 'Trộn các môn' };
const LEVEL_VI = ['', 'Dễ', 'Vừa', 'Khó'];
// "26/12 12:10" theo giờ Nhật; tự ghép vì định dạng vi-VN của mỗi máy chủ có thể khác nhau.
const tokyoTime = (iso: string) => {
  const t = new Date(Date.parse(iso) + 9 * 3600000).toISOString();
  return `${t.slice(8, 10)}/${t.slice(5, 7)} ${t.slice(11, 16)}`;
};
// Lớp chỉ dùng để biết vùng nào mở sẵn; vùng bé đã có sao thì chắc chắn đã mở, nên không cần đọc lớp của bé.
const TOP_GRADE = 9;
// "小5, chặng 2"
const stageVi = (n: number) => {
  const s = stageInfo(n);
  return `${REGIONS[s.region].grade}, ${s.boss ? 'trận cuối vùng' : `chặng ${s.step}`}`;
};
const capital = (s: string) => s.slice(0, 1).toUpperCase() + s.slice(1);

function battlesBlock(list: BattleItem[], weak: WeakSpot[], { stars, items }: Pick<SavedMap, 'stars' | 'items'>) {
  const sum = totalStars(stars);
  const map = `<p data-testid="map-progress">${sum ? `Bản đồ: bé đang ở vùng ${stageVi(currentStage(stars, TOP_GRADE))}, được ${sum}/${STAGES * 3} sao. Vật phẩm quý hiếm: ${ownedCount(items)}/${ITEMS.length}.` : 'Bản đồ: bé chưa có sao nào trên bản đồ.'}</p>`;
  if (!list.length) return `<section class="panel" data-testid="battles" aria-labelledby="battles-h"><h2 id="battles-h">Brain Battle</h2>${map}<p class="muted">Bé chưa đấu trận nào.</p></section>`;
  const rows = list
    .map((b) => `<tr><th scope="row">${esc(tokyoTime(b.played_at))}</th><td>${RESULT_VI[b.result]}</td><td>${esc(capital(b.foe))}</td><td>${b.stage ? `Bản đồ ${stageVi(b.stage)}` : SUBJECT_VI[b.subject]}</td><td>${esc(LEVEL_VI[b.level] ?? b.level)}</td><td>${b.correct}/${b.rounds}</td></tr>`)
    .join('');
  const hard = weak.length
    ? `<p class="insight weak" data-testid="battles-weak">Hay sai trong trận (30 ngày): ${weak.map((w) => `${esc(w.name)} (đúng ${w.accuracy}% trong ${w.questions} câu)`).join(', ')}</p>`
    : '';
  return `<section class="panel" data-testid="battles" aria-labelledby="battles-h"><h2 id="battles-h">Brain Battle</h2>${map}${hard}
<div class="scroll"><table><caption>${list.length} trận gần nhất</caption><thead><tr><th scope="col">Lúc</th><th scope="col">Kết quả</th><th scope="col">Đối thủ</th><th scope="col">Môn</th><th scope="col">Mức</th><th scope="col">Số câu đúng</th></tr></thead><tbody>${rows}</tbody></table></div></section>`;
}

// Nhật ký truy cập của một bé, chỉ có ở /admin (AUD-08, AUD-09).
function accessBlock(rows: AccessRow[] | null) {
  const intro = `<p class="muted">Hồ sơ này được mở từ đâu trong ${RETENTION_DAYS} ngày gần nhất. Mỗi dòng là một máy và một mạng trong một ngày, giờ Nhật. Điện thoại hay đổi IP nên một máy có thể có nhiều dòng.</p>`;
  const body = !rows
    ? '<p class="msg" role="alert">Chưa đọc được nhật ký. Thử tải lại trang nhé.</p>'
    : !rows.length
      ? '<p class="muted">Chưa có lượt nào.</p>'
      : `<div class="scroll" tabindex="0" role="region" aria-label="Bảng nhật ký, vuốt ngang để xem hết"><table class="access"><caption>${rows.length} dòng gần nhất</caption><thead><tr><th scope="col">Lúc</th><th scope="col">Địa chỉ IP</th><th scope="col">Máy và trình duyệt</th></tr></thead><tbody>${rows
          .map((r) => {
            const [from, to] = [tokyoTime(r.first_at), tokyoTime(r.last_at)];
            return `<tr><th scope="row">${esc(from)}${Date.parse(r.last_at) < Date.parse(r.first_at) || from === to ? '' : `–${esc(to.split(' ').at(-1))}`}</th><td>${esc(r.ip)}</td><td>${esc(deviceName(String(r.user_agent ?? '')))}${r.user_agent ? `<details><summary>Chuỗi gốc</summary><small class="hint">${esc(r.user_agent)}</small></details>` : ''}</td></tr>`;
          })
          .join('')}</tbody></table></div>`;
  return `<section class="panel" data-testid="access-log" aria-labelledby="access-h"><h2 id="access-h">Nhật ký truy cập</h2>${intro}${body}</section>`;
}

// Biểu đồ tiến bộ của một bé (STA-32, STA-35, SKL-04): HTML/CSS thuần, chiều cao cột là số nguyên do máy chủ tính, kèm bảng chữ.
function progressPage(at: Place, name: string, s: Stats, k: Skills, battles: string) {
  const head = `${crumb(at)}<div class="head"><h1>Tiến bộ của ${esc(name)}</h1><p class="muted">14 ngày và 30 ngày gần nhất</p></div>`;
  const skills = skillsBlock(k);
  if (!s.totalQuestions) {
    return at.render(200, `${head}<p class="empty" data-testid="stats-empty">Bé chưa có kết quả nào trong 14 ngày gần nhất. Khi bé chơi, biểu đồ sẽ hiện ở đây.</p>${skills}${battles}`);
  }
  const maxPoints = Math.max(1, ...s.days.map((d) => d.points));
  const label = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
  const cols = s.days
    .map((d) => {
      const h = 2 + Math.round((d.points * 118) / maxPoints);
      return `<div class="col" data-testid="stats-day-${d.date}"><div class="bar" aria-hidden="true" style="height:${h}px"></div><span>${label(d.date)}</span><span>${d.questions} câu</span><span>${d.points} điểm</span></div>`;
    })
    .join('');
  const rows = s.days
    .map((d) => `<tr><th scope="row">${label(d.date)}</th><td>${d.questions}</td><td>${d.correct}</td><td>${d.accuracy === null ? '–' : `${d.accuracy}%`}</td><td>${d.points}</td><td>${d.games}</td></tr>`)
    .join('');
  const correct = s.days.reduce((n, d) => n + d.correct, 0);
  const accuracy = Math.round((correct * 100) / s.totalQuestions);
  const maxGame = Math.max(1, ...STAT_GAMES.map((g) => s.byGame[g]));
  const games = STAT_GAMES.map(
    (g) =>
      `<li data-testid="stats-game-${g}"><b>${GAME_VI[g]}</b><span class="track" aria-hidden="true"><span class="fill" style="width:${Math.round((s.byGame[g] * 100) / maxGame)}%"></span></span><span class="n">${s.byGame[g]} câu</span></li>`,
  ).join('');
  const tile = (testid: string, k: string, v: number, unit: string) =>
    `<p class="tile" data-testid="${testid}"><span class="tile-k">${k}</span> <span class="tile-v">${v} <small${unit === '%' ? ' class="pct"' : ''}>${unit}</small></span></p>`;
  return at.render(
    200,
    `${head}<div class="stats">${tile('stats-streak', 'Chuỗi ngày chơi', s.streak, 'ngày')}${tile('stats-total', 'Tổng điểm 14 ngày gần nhất', s.totalPoints, 'điểm')}${tile('stats-questions', 'Số câu đã làm', s.totalQuestions, 'câu')}${tile('stats-accuracy', 'Tỉ lệ đúng', accuracy, '%')}</div>
${skills}
<section class="panel" aria-labelledby="days-h"><h2 id="days-h">14 ngày gần nhất</h2><p class="note">Cột cam là hôm nay. Chiều cao cột theo điểm.</p><div class="chart" data-testid="stats-chart">${cols}</div>
<div class="scroll"><table><caption>Kết quả theo ngày, 14 ngày gần nhất</caption><thead><tr><th scope="col">Ngày</th><th scope="col">Số câu</th><th scope="col">Số đúng</th><th scope="col">Tỉ lệ đúng</th><th scope="col">Điểm</th><th scope="col">Số game</th></tr></thead><tbody>${rows}</tbody></table></div></section>
<section class="panel" aria-labelledby="games-h"><h2 id="games-h">Số câu theo game</h2><ul class="games">${games}</ul></section>
${battles}`,
  );
}

// Nơi mỗi nhân vật xuất hiện: đầu màn chơi (ô 1), khi bé đúng 3 và 5 câu liền (ô 2, 3). Memory Match và Logic Lab không đổi nhân vật.
const PLACES: Record<Name, { start: string; streak: string }> = {
  Aquo: { start: 'Math Dojo', streak: 'Math Dojo' },
  Fuwa: { start: 'Memory Match', streak: '' },
  Mebu: { start: 'Science Quiz, STEM Reading', streak: 'Science Quiz, STEM Reading' },
  Pip: { start: 'Logic Lab, Code Quest, Daily Challenge', streak: 'Code Quest, Daily Challenge' },
};
function placeOf(name: Name, stage: Stage) {
  const { start, streak } = PLACES[name];
  if (stage === 1) return `Chơi cùng bé ở ${start}`;
  return streak ? `Vào chơi khi bé đúng ${stage === 2 ? 3 : 5} câu liền ở ${streak}` : 'Có trong rương sticker';
}

// Trang icon nhân vật (ICO-05, ICO-14): 12 nhân vật, mỗi ô tên đang dùng, form đổi tên, ảnh, form tải và nút Về hình mặc định.
function iconsPage(meta: { name: string; stage: number; v: number }[], names: Record<string, string>) {
  const have = new Map(meta.map((m) => [`${m.name}/${m.stage}`, m.v]));
  const cells = NAMES.flatMap((name) =>
    ([1, 2, 3] as const).map((stage) => {
      const v = have.get(`${name}/${stage}`);
      const label = esc(displayName(names, name, stage));
      const shown = v
        ? `<div class="preview has"><img src="/api/companion-icons/${name}/${stage}?v=${v}" alt="Icon hiện tại của ${label}" width="64" height="64"></div>`
        : '<div class="preview"><span>Hình mặc định</span></div>';
      const hidden = `<input type="hidden" name="name" value="${name}"><input type="hidden" name="stage" value="${stage}">`;
      return `<fieldset id="${name}-${stage}"><legend>${label}</legend>${shown}<p class="note">${placeOf(name, stage)}</p>
<form class="inline" method="post" action="/admin"><input type="hidden" name="action" value="rename_icon">${hidden}
<label>Tên nhân vật <span class="hint">Tên mặc định: ${STAGE_NAMES[name][stage - 1]}</span><input name="label" value="${label}" maxlength="${MAX_LABEL * 2}" autocomplete="off"></label><button type="submit">Lưu tên</button></form>
<form class="inline" method="post" action="/admin" enctype="multipart/form-data"><input type="hidden" name="action" value="upload_icon">${hidden}
<label>Ảnh PNG, JPEG hoặc WebP <span class="hint">tối đa 200 KB</span><input type="file" name="file" accept="image/png,image/jpeg,image/webp" required></label><button type="submit">Tải lên</button></form>
${v ? `<form class="inline" method="post" action="/admin"><input type="hidden" name="action" value="reset_icon">${hidden}<button class="quiet" type="submit">Về hình mặc định</button></form>` : ''}</fieldset>`;
    }),
  );
  return page(
    200,
    `<div class="head"><h1>Icon nhân vật</h1></div>
<p class="muted">Mỗi ô là một nhân vật riêng: đặt tên tùy ý (tối đa ${MAX_LABEL} ký tự) và tải ảnh riêng. Để trống tên rồi lưu thì về tên mặc định; ô chưa tải ảnh dùng hình mặc định. Cả 12 nhân vật đều có trong rương sticker.</p>
<p class="muted">Tên và ảnh hiện cho mọi bé dùng Kids Lab, nên đừng dùng tên thật hay ảnh chụp của bé. Ảnh được xóa thông tin ẩn (vị trí, thiết bị) trước khi lưu.</p>
<div class="slots chars">${cells.join('')}</div>`,
    ICONS_HEADERS,
    'icons',
  );
}

// GET /admin?kid=<uuid>: biểu đồ tiến bộ của một bé (STA-31..34).
export const invalidKid = (at: Place = ADMIN_PLACE) => at.render(400, `<div class="panel"><h1>Hồ sơ không hợp lệ</h1>${backTo(at)}</div>`);
const noKid = (at: Place) => at.render(404, `<div class="panel"><h1>Không tìm thấy hồ sơ</h1>${backTo(at)}</div>`);
// Đúng một giá trị kid và là UUID thì trả dạng chữ thường, ngược lại null.
export const kidParam = (url: URL) => {
  const ids = url.searchParams.getAll('kid');
  return ids.length === 1 && UUID_RE.test(ids[0]) ? ids[0].toLowerCase() : null;
};

// home: chỉ xem được bé của nhà đó (GGL-14); /admin xem được mọi nhà.
export async function progressView(id: string, cfg: SupabaseConfig, at: Place = ADMIN_PLACE, home?: number) {
  const prof = await sbJson<{ id: string; display_name: string }[]>(cfg, `kid_profiles?select=id,display_name&id=eq.${id}${home ? `&home=eq.${home}` : ''}&limit=1`);
  const me = Array.isArray(prof) ? prof.find((p) => p?.id === id) : undefined;
  if (!me) return noKid(at);
  const admin = at === ADMIN_PLACE;
  const [stats, skills, battles, weak, saved, access] = await Promise.all([loadStats(cfg, id), loadSkills(cfg, id), loadBattles(cfg, id), loadWeakSpots(cfg, id), readSave(cfg, id), admin ? loadAccess(cfg, id) : null]);
  const more = battlesBlock(battles, weak, saved.save?.map ?? { stars: [], items: [] }) + (admin ? accessBlock(access) : '');
  return progressPage(at, String(me.display_name ?? ''), stats, skills, more);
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
    if (!wantsKid && url.searchParams.getAll('view').join() === 'icons') {
      const [meta, names] = await Promise.all([listMeta(env), listNames(env)]);
      return iconsPage(meta, names);
    }
    const rows = await sbJson<Row[]>(cfg, 'kid_profiles?select=id,display_name,grade,color,failed_attempts,locked_until,home,levels&order=home.asc,created_at.asc&limit=200');
    return dashboard(rows || []);
  } catch {
    return upstream(url.searchParams.getAll('view').join() === 'icons' ? ICONS_PATH : '/admin');
  }
}

const BAD_HOME = `Số nhà cần từ 1 tới ${MAX_HOME}.`;
export const PARENT_PIN_RE = /^\d{6}$/;

// Nhà phải có dòng trong kid_homes trước khi thêm hồ sơ hay đặt mã PIN bố mẹ; có rồi thì giữ nguyên.
export const ensureHome = (cfg: SupabaseConfig, home: number) =>
  sbJson(cfg, 'kid_homes?on_conflict=home', { method: 'POST', headers: { Prefer: 'resolution=ignore-duplicates,return=minimal' }, body: JSON.stringify({ home }) });

// Biệt danh, lớp, màu và PIN của bé từ form; sai thì trả câu báo lỗi (PRF-12, GGL-13). full = false: chỉ biệt danh và lớp.
export function readKidFields(form: URLSearchParams, full: boolean) {
  const name = (form.get('name') || '').trim();
  const grade = form.get('grade') || '';
  const color = form.get('color') || '';
  const pin = form.get('pin') || '';
  if (name.length < 1 || [...name].length > 20 || CONTROL.test(name)) return 'Biệt danh cần 1–20 ký tự.';
  if (!/^[1-9]$/.test(grade)) return 'Lớp phải từ 1 đến 9.';
  if (full && !(COLORS as readonly string[]).includes(color)) return 'Màu không hợp lệ.';
  if (full && !PIN_RE.test(pin)) return 'PIN cần 4–6 chữ số.';
  const levels = readLevels(form);
  if (typeof levels === 'string') return levels;
  return { name, grade: Number(grade), color, pin, ...(levels ? { levels } : {}) };
}

// Form không có ô level nào (trang cũ còn mở) thì trả undefined để giữ nguyên level đang lưu (LVL-03).
function readLevels(form: URLSearchParams): KidLevels | string | undefined {
  if (!LEVEL_GAMES.some((g) => form.has(`level_${g.id}`))) return undefined;
  const out: KidLevels = {};
  for (const g of LEVEL_GAMES) {
    const v = form.get(`level_${g.id}`) ?? '';
    if (v === '') continue;
    const hit = g.options.find(([n]) => String(n) === v);
    if (!hit) return `Level của ${g.short} không hợp lệ.`;
    out[g.id] = hit[0];
  }
  return out;
}
export const kidEdit = ({ name, grade, levels }: { name: string; grade: number; levels?: KidLevels }) => ({ display_name: name, grade, ...(levels ? { levels } : {}) });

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
    if (!(await safeEqual(secretText({ password: form.get('password') ?? '' }, 'password'), password))) {
      await delay;
      return loginPage('Sai mật khẩu.');
    }
    const value = await signAdmin(env, password);
    return redirect({ 'Set-Cookie': `kl_admin=${value}; HttpOnly; Secure; SameSite=Strict; Path=/admin; Max-Age=${ADMIN_MAX_AGE}` });
  }

  if (!(await isAdmin(request, env, password))) return loginPage('Phiên đã hết hạn, đăng nhập lại nhé.');
  const cfg = supabaseConfig(env);
  if (!cfg) return upstream();

  const back = action === 'reset_icon' || action === 'rename_icon' ? ICONS_PATH : '/admin';
  try {
    if (action === 'create') {
      const fields = readKidFields(form, true);
      if (typeof fields === 'string') return bad(fields);
      const row: Record<string, unknown> = { display_name: fields.name, grade: fields.grade, color: fields.color, pin_hash: await hashPin(fields.pin), ...(fields.levels ? { levels: fields.levels } : {}) };
      if (form.has('home')) {
        const home = parseHome(form.get('home'));
        if (!home || home > MAX_HOME) return bad(BAD_HOME);
        if (home !== FAMILY_HOME) await ensureHome(cfg, home);
        row.home = home;
      }
      await sbJson(cfg, 'kid_profiles', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify(row) });
      return redirect();
    }
    if (action === 'reset_parent_pin') {
      const home = parseHome(form.get('home'));
      const pin = form.get('pin') || '';
      if (!home) return bad(BAD_HOME);
      if (!PARENT_PIN_RE.test(pin)) return bad('Mã PIN bố mẹ cần đúng 6 chữ số.');
      const data = { pin_hash: await hashPin(pin), failed_attempts: 0, locked_until: null };
      // Nhà tự tạo chỉ sửa dòng đã có: tạo mới ở đây sẽ chiếm số và làm đăng ký bị báo đầy (GGL-28).
      if (home >= AUTO_FROM) {
        const hit = await sbJson<unknown[]>(cfg, `kid_homes?home=eq.${home}&select=home`, { method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify(data) });
        return hit?.length ? redirect() : bad('Chưa có nhà số này.');
      }
      await sbJson(cfg, 'kid_homes?on_conflict=home', {
        method: 'POST',
        headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
        body: JSON.stringify({ home, ...data }),
      });
      return redirect();
    }
    if (action === 'reset_icon') {
      const slot = parseSlot(form.get('name'), form.get('stage'));
      if (!slot) return bad('Nhân vật hoặc dạng không hợp lệ.', ICONS_PATH);
      await sbJson(cfg, `companion_icons?name=eq.${slot.name}&stage=eq.${slot.stage}`, { method: 'DELETE', headers: { Prefer: 'return=minimal' } });
      return redirect({}, ICONS_PATH);
    }
    if (action === 'rename_icon') {
      const slot = parseSlot(form.get('name'), form.get('stage'));
      if (!slot) return bad('Nhân vật không hợp lệ.', ICONS_PATH);
      const raw = form.get('label');
      const label = cleanLabel(raw);
      if (label === null && raw?.trim() !== '') return bad(`Tên cần 1–${MAX_LABEL} ký tự, không có ký tự ẩn.`, ICONS_PATH);
      // Để trống hoặc trùng tên mặc định: xóa dòng để dùng lại tên mặc định (ICO-15).
      if (label === null || label === stageName(slot.name, slot.stage)) {
        await sbJson(cfg, `companion_names?name=eq.${slot.name}&stage=eq.${slot.stage}`, { method: 'DELETE', headers: { Prefer: 'return=minimal' } });
      } else {
        await sbJson(cfg, 'companion_names?on_conflict=name,stage', {
          method: 'POST',
          headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
          body: JSON.stringify({ name: slot.name, stage: slot.stage, label, updated_at: new Date().toISOString() }),
        });
      }
      return redirect({}, `${ICONS_PATH}#${slot.name}-${slot.stage}`);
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
    if (action === 'edit') {
      const fields = readKidFields(form, false);
      if (typeof fields === 'string') return bad(fields);
      const hit = await sbJson<unknown[]>(cfg, `kid_profiles?id=eq.${id.toLowerCase()}&select=id`, { method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify(kidEdit(fields)) });
      return hit?.length ? redirect() : page(404, '<div class="panel"><h1>Không tìm thấy hồ sơ</h1><p class="msg" role="alert">Hồ sơ này không còn nữa.</p><p><a class="btn ghost" href="/admin">Quay lại</a></p></div>', {}, 'home');
    }
    if (action === 'delete') {
      await sbJson(cfg, `kid_profiles?id=eq.${id.toLowerCase()}`, { method: 'DELETE', headers: { Prefer: 'return=minimal' } });
      return redirect();
    }
    return bad('Thao tác không hợp lệ.');
  } catch {
    return upstream(back);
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
  if (!cfg) return upstream(ICONS_PATH);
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
    return upstream(ICONS_PATH);
  }
}
