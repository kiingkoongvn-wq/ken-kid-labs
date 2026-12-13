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
import { loadSkills } from './skills.ts';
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

const CSS = `*{box-sizing:border-box}
body{margin:0;font:16px/1.6 system-ui,-apple-system,"Segoe UI",sans-serif;color:#1f2937;background:#f1f5f9}
a{color:#1d4ed8}a:hover{color:#1e3a8a}
.skip{position:absolute;left:-999px;top:0;background:#1d4ed8;color:#fff;padding:.6rem 1rem;z-index:10}.skip:focus{left:0}
.top{background:#fff;border-bottom:1px solid #e2e8f0}
.top-in{max-width:880px;margin:0 auto;padding:.6rem 1rem;display:flex;flex-wrap:wrap;gap:.5rem 1.5rem;align-items:center;justify-content:space-between}
.brand{font-weight:800;font-size:1.1rem}.brand small{font-weight:400;color:#4b5563;margin-left:.4rem}
nav ul{list-style:none;margin:0;padding:0;display:flex;gap:.4rem;flex-wrap:wrap}
nav a{display:inline-flex;align-items:center;min-height:44px;padding:0 1rem;border-radius:999px;text-decoration:none;color:#1f2937;font-weight:600}
nav a:hover{background:#e2e8f0;color:#1f2937}nav a[aria-current="page"]{background:#1d4ed8;color:#fff}
main{max-width:880px;margin:0 auto;padding:1.25rem 1rem 3rem}
h1{font-size:1.6rem;line-height:1.25;margin:.5rem 0 1rem}h2{font-size:1.2rem;margin:1.5rem 0 .5rem}
p{margin:.5rem 0}.muted{color:#4b5563}
.card,fieldset{background:#fff;border:1px solid #e2e8f0;border-radius:16px;padding:1rem 1.25rem;margin:1rem 0;box-shadow:0 1px 2px rgba(15,23,42,.05)}
.card h2{margin:0;font-size:1.25rem}.card-head{display:flex;flex-wrap:wrap;align-items:center;gap:.5rem .75rem}
legend{font-weight:700;padding:0 .4rem}
.dot{display:inline-block;width:1.1rem;height:1.1rem;border-radius:50%;border:2px solid #fff;box-shadow:0 0 0 1px #94a3b8}
.dot.mint{background:#34d399}.dot.pink{background:#f472b6}.dot.sky{background:#38bdf8}.dot.sun{background:#fbbf24}.dot.grape{background:#a78bfa}.dot.coral{background:#fb7185}
.chip{display:inline-block;padding:.1rem .7rem;border-radius:999px;background:#e2e8f0;font-size:.9rem}
.actions{display:flex;flex-wrap:wrap;gap:.75rem;align-items:center;margin-top:.75rem}
label{display:block;margin:.5rem 0;font-weight:600}
input,select{font:inherit;min-height:44px;padding:.4rem .7rem;border:1px solid #64748b;border-radius:10px;background:#fff;color:#1f2937;max-width:100%}
input[type=file]{padding:.5rem}
.hint{font-weight:400;color:#4b5563;font-size:.9rem;display:block}
button,.btn{font:inherit;font-weight:700;min-height:44px;padding:0 1.25rem;border-radius:999px;border:0;background:#1d4ed8;color:#fff;cursor:pointer;display:inline-flex;align-items:center;text-decoration:none}
button:hover,.btn:hover{background:#1e3a8a;color:#fff}
button.danger{background:#b91c1c}button.danger:hover{background:#7f1d1d}
.btn.ghost{background:#fff;color:#1d4ed8;border:2px solid #1d4ed8}.btn.ghost:hover{background:#eff6ff;color:#1e3a8a}
:focus-visible{outline:3px solid #f59e0b;outline-offset:2px}
form.inline{display:inline-flex;flex-wrap:wrap;gap:.5rem;align-items:flex-end;margin:.2rem 0}
form.inline label{margin:0}
details.del{margin-top:.75rem;border-top:1px solid #e2e8f0;padding-top:.5rem}
details.del summary{cursor:pointer;min-height:44px;display:flex;align-items:center;color:#b91c1c;font-weight:600}
.warn{background:#fee2e2;border-radius:10px;padding:.6rem .9rem;color:#7f1d1d}
.msg{padding:.7rem 1rem;border-radius:10px;background:#fef3c7;border:1px solid #f59e0b;color:#1f2937}
.stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:.75rem}.stats .card{margin:.25rem 0}
.scroll{overflow-x:auto}
table{width:100%;border-collapse:collapse;background:#fff}caption{text-align:left;font-weight:700;padding:.5rem 0}
td,th{text-align:left;padding:.5rem;border-bottom:1px solid #e2e8f0;vertical-align:top}
.chart{display:flex;gap:4px;align-items:flex-end;margin:1rem 0}.col{flex:1;min-width:0;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;font-size:.7rem;text-align:center}
.bar{width:100%;background:#1d4ed8;border-radius:4px 4px 0 0}.col span{display:block}
.radar{display:block;width:100%;max-width:420px;margin:0 auto}.radar text{font-size:14px;fill:#1f2937}
.gallery{display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:.75rem}.gallery fieldset{margin:0}
.gallery img{display:block;margin:.4rem 0;border-radius:12px;background:#e2e8f0;object-fit:contain}
@media (max-width:600px){main{padding:1rem .75rem 2.5rem}h1{font-size:1.35rem}.top-in{padding:.4rem .75rem}.actions{flex-direction:column;align-items:stretch}form.inline{display:flex;width:100%}form.inline label{flex:1 1 100%}input,select,button,.btn{width:100%;justify-content:center}.col span:nth-of-type(n+3){display:none}}
@media (prefers-reduced-motion:reduce){*{transition:none!important;animation:none!important;scroll-behavior:auto!important}}`;

type Nav = 'home' | 'icons' | null;
const NAV: [Exclude<Nav, null>, string, string][] = [
  ['home', '/admin', 'Hồ sơ các bé'],
  ['icons', '/admin?view=icons', 'Icon nhân vật'],
];

function page(status: number, body: string, extra: Record<string, string> = {}, nav: Nav | false = false) {
  const header = nav === false
    ? ''
    : `<header class="top"><div class="top-in"><div class="brand">Kids Lab<small>dành cho bố mẹ</small></div><nav aria-label="Quản lý"><ul>${NAV.map(([k, href, label]) => `<li><a href="${href}"${nav === k ? ' aria-current="page"' : ''}>${label}</a></li>`).join('')}</ul></nav></div></header>`;
  const html = `<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex"><title>Kids Lab – quản lý hồ sơ</title><style>${CSS}</style></head><body><a class="skip" href="#main">Bỏ qua điều hướng</a>${header}<main id="main">${body}</main></body></html>`;
  return new Response(html, { status, headers: { ...ADMIN_HEADERS, ...extra } });
}

const loginPage = (msg = '', status = 401) =>
  page(
    status,
    `<h1>Kids Lab – dành cho bố mẹ</h1>${msg ? `<p class="msg" role="alert">${esc(msg)}</p>` : ''}
<form class="card" method="post" action="/admin"><input type="hidden" name="action" value="login">
<label>Mật khẩu quản trị <input type="password" name="password" autocomplete="current-password" required></label>
<button type="submit">Đăng nhập</button></form>`,
  );

const notReady = () => page(503, '<h1>Kids Lab</h1><p class="msg" role="alert">Chưa cấu hình mật khẩu quản trị (ít nhất 12 ký tự) trên Cloudflare.</p>');
const redirect = (extra: Record<string, string> = {}, to = '/admin') => new Response(null, { status: 303, headers: { ...ADMIN_HEADERS, Location: to, ...extra } });
const navOf = (back: string): Nav => (back === ICONS_PATH ? 'icons' : 'home');
const bad = (msg: string, back = '/admin') =>
  page(400, `<h1>Chưa lưu</h1><p class="msg" role="alert">${esc(msg)}</p><p><a class="btn ghost" href="${back}">Quay lại</a></p>`, {}, navOf(back));
const upstream = (back = '/admin') =>
  page(502, `<h1>Chưa lưu được</h1><p class="msg" role="alert">Không kết nối được cơ sở dữ liệu. Thử lại sau nhé.</p><p><a class="btn ghost" href="${back}">Quay lại</a></p>`, {}, navOf(back));

function dashboard(rows: Row[]) {
  const colorOptions = COLORS.map((c) => `<option value="${c}">${c}</option>`).join('');
  const now = Date.now();
  const list = rows.length
    ? rows
        .map((r) => {
          const locked = r.locked_until && Date.parse(r.locked_until) > now;
          const color = (COLORS as readonly string[]).includes(r.color) ? r.color : '';
          return `<article class="card" aria-labelledby="kid-${esc(r.id)}">
<div class="card-head"><span class="dot ${color}" aria-hidden="true"></span><h2 id="kid-${esc(r.id)}">${esc(r.display_name)}</h2><span class="chip">Lớp ${esc(r.grade)} · màu ${esc(r.color)}</span></div>
<p class="muted">${locked ? 'Đang khóa do nhập sai PIN' : `Sai PIN: ${esc(r.failed_attempts ?? 0)} lần`}</p>
<div class="actions"><a class="btn ghost" href="/admin?kid=${esc(r.id)}">Xem tiến bộ</a>
<form class="inline" method="post" action="/admin"><input type="hidden" name="action" value="reset_pin"><input type="hidden" name="id" value="${esc(r.id)}">
<label>PIN mới <span class="hint">4–6 chữ số</span><input name="pin" inputmode="numeric" pattern="[0-9]{4,6}" size="6" required></label><button type="submit">Đổi PIN</button></form></div>
<details class="del"><summary>Xóa hồ sơ…</summary><p class="warn">Xóa hồ sơ là xóa luôn mọi kết quả học của bé. Không khôi phục được.</p>
<form method="post" action="/admin"><input type="hidden" name="action" value="delete"><input type="hidden" name="id" value="${esc(r.id)}">
<button class="danger" type="submit">Xóa hồ sơ và kết quả</button></form></details></article>`;
        })
        .join('')
    : '<p class="card">Chưa có hồ sơ nào.</p>';
  return page(
    200,
    `<h1>Kids Lab – hồ sơ các bé</h1>${list}
<form class="card" method="post" action="/admin"><h2>Thêm hồ sơ</h2><input type="hidden" name="action" value="create">
<label>Biệt danh (1–20 ký tự) <input name="name" maxlength="20" required></label>
<label>Lớp <select name="grade"><option value="7">中1 (lớp 7)</option><option value="8">中2 (lớp 8)</option><option value="9">中3 (lớp 9)</option></select></label>
<label>Màu <select name="color">${colorOptions}</select></label>
<label>PIN <span class="hint">PIN 4–6 chữ số, bé dùng để vào chơi</span><input name="pin" inputmode="numeric" pattern="[0-9]{4,6}" required></label>
<button type="submit">Tạo hồ sơ</button></form>
<p class="muted"><small>Không ghi IP hay thông tin trình duyệt của bé.</small></p>`,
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
};
const BACK = '<p><a href="/admin">Quay lại</a></p>';

// Biểu đồ tiến bộ của một bé (STA-32, STA-35): HTML/CSS thuần, chiều cao cột là số nguyên do máy chủ tính, kèm bảng chữ.
const CRUMB = '<p><a href="/admin">← Hồ sơ các bé</a></p>';

// Biểu đồ đa giác kỹ năng (SKL-04, SKL-05): SVG inline, mọi tọa độ là số nguyên do máy chủ tính, kèm bảng chữ và nhận xét.
const CX = 180;
const CY = 180;
const RADIUS = 110;
const vertex = (i: number, pct: number, extra = 0) => {
  const ang = (-90 + i * 60) * (Math.PI / 180);
  const r = (RADIUS * pct) / 100 + extra;
  return [Math.round(CX + r * Math.cos(ang)), Math.round(CY + r * Math.sin(ang))] as const;
};
const pts = (list: readonly (readonly [number, number])[]) => list.map(([x, y]) => `${x},${y}`).join(' ');

function skillsBlock(k: Skills) {
  const rings = [25, 50, 75, 100].map((pct) => `<polygon data-ring="${pct}" points="${pts(SKILL_GAMES.map((_, i) => vertex(i, pct)))}" fill="none" stroke="#94a3b8" stroke-width="1"/>`).join('');
  const spokes = SKILL_GAMES.map((_, i) => `<line x1="${CX}" y1="${CY}" x2="${vertex(i, 100)[0]}" y2="${vertex(i, 100)[1]}" stroke="#cbd5e1" stroke-width="1"/>`).join('');
  const shape = pts(k.axes.map((a, i) => (a.accuracy === null ? ([CX, CY] as const) : vertex(i, a.accuracy))));
  const dots = k.axes.map((a, i) => (a.accuracy === null ? '' : `<circle cx="${vertex(i, a.accuracy)[0]}" cy="${vertex(i, a.accuracy)[1]}" r="4" fill="#1d4ed8"/>`)).join('');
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
    .map((a) => `<tr><th scope="row">${esc(a.label)}</th><td>${a.questions}</td><td>${a.correct}</td><td>${a.accuracy === null ? 'Chưa đủ dữ liệu' : `${a.accuracy}%`}</td><td>${a.topTier ? `Tầng ${a.topTier}` : '–'}</td></tr>`)
    .join('');
  const byGame = Object.fromEntries(k.axes.map((a) => [a.game, a]));
  const strong = k.strongest ? `<p data-testid="skills-strongest"><strong>Mạnh nhất: ${esc(byGame[k.strongest].label)} (${byGame[k.strongest].accuracy}%)</strong></p>` : '';
  const weak = k.weakest ? `<p data-testid="skills-weakest">Nên luyện thêm: ${esc(byGame[k.weakest].label)} (${byGame[k.weakest].accuracy}%)</p>` : '';
  const empty = k.enough === 0 ? `<p class="msg" data-testid="skills-empty">Chưa đủ dữ liệu để so sánh. Khi bé làm ít nhất ${MIN_SKILL_QUESTIONS} câu mỗi kỹ năng trong 30 ngày, biểu đồ sẽ cho thấy bé mạnh ở đâu.</p>` : '';
  return `<section class="card" data-testid="skills" aria-labelledby="skills-h"><h2 id="skills-h">Kỹ năng của bé (30 ngày gần nhất)</h2>
<svg class="radar" data-testid="skills-radar" role="img" aria-label="${esc(aria)}" viewBox="0 0 360 360">${rings}${spokes}<polygon data-testid="skills-shape" points="${shape}" fill="#1d4ed8" fill-opacity="0.25" stroke="#1d4ed8" stroke-width="2"/>${dots}${labels}</svg>
${strong}${weak}${empty}
<div class="scroll"><table data-testid="skills-table"><caption>Số câu và tỉ lệ đúng theo kỹ năng, 30 ngày gần nhất</caption><thead><tr><th scope="col">Kỹ năng</th><th scope="col">Số câu</th><th scope="col">Số đúng</th><th scope="col">Tỉ lệ đúng</th><th scope="col">Tầng cao nhất</th></tr></thead><tbody>${rows}</tbody></table></div>
<p class="muted"><small>Tỉ lệ đúng chỉ tính khi bé làm ít nhất ${MIN_SKILL_QUESTIONS} câu ở kỹ năng đó. Tầng cao nhất là tầng có ít nhất 3 câu đúng.</small></p></section>`;
}

// Biểu đồ tiến bộ của một bé (STA-32, STA-35, SKL-04): HTML/CSS thuần, chiều cao cột là số nguyên do máy chủ tính, kèm bảng chữ.
function progressPage(name: string, s: Stats, k: Skills) {
  const head = `${CRUMB}<h1>Tiến bộ của ${esc(name)}</h1>`;
  const skills = skillsBlock(k);
  if (!s.totalQuestions) {
    return page(200, `${head}<p class="card" data-testid="stats-empty">Bé chưa có kết quả nào trong 14 ngày gần nhất. Khi bé chơi, biểu đồ sẽ hiện ở đây.</p>${skills}`, {}, 'home');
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
    `${head}<div class="stats"><p class="card" data-testid="stats-streak">Chuỗi ngày chơi: ${s.streak} ngày</p><p class="card" data-testid="stats-total">Tổng điểm 14 ngày gần nhất: ${s.totalPoints} điểm</p></div>
${skills}
<h2>14 ngày gần nhất</h2><div class="chart" data-testid="stats-chart">${cols}</div>
<div class="scroll"><table><caption>Kết quả theo ngày, 14 ngày gần nhất</caption><thead><tr><th scope="col">Ngày</th><th scope="col">Số câu</th><th scope="col">Số đúng</th><th scope="col">Tỉ lệ đúng</th><th scope="col">Điểm</th><th scope="col">Số game</th></tr></thead><tbody>${rows}</tbody></table></div>
<h2>Số câu theo game</h2><ul>${games}</ul>`,
    {},
    'home',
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
<label>Ảnh PNG, JPEG hoặc WebP <span class="hint">tối đa 200 KB</span><input type="file" name="file" accept="image/png,image/jpeg,image/webp" required></label><button type="submit">Tải lên</button></form>
${v ? `<form class="inline" method="post" action="/admin"><input type="hidden" name="action" value="reset_icon">${hidden}<button class="danger" type="submit">Về mặc định</button></form>` : ''}</fieldset>`;
    }),
  ).join('');
  return page(
    200,
    `<h1>Icon nhân vật</h1>
<p>Tải ảnh lên để game dùng thay hình vẽ sẵn ở đúng nhân vật và dạng tiến hóa. Ô chưa tải vẫn dùng hình mặc định. Ảnh được xóa thông tin ẩn (vị trí, thiết bị) trước khi lưu.</p>
<div class="gallery">${cells}</div>`,
    ICONS_HEADERS,
    'icons',
  );
}

// GET /admin?kid=<uuid>: biểu đồ tiến bộ của một bé (STA-31..34).
const invalidKid = () => page(400, `<h1>Hồ sơ không hợp lệ</h1>${BACK}`, {}, 'home');
// Đúng một giá trị kid và là UUID thì trả dạng chữ thường, ngược lại null.
const kidParam = (url: URL) => {
  const ids = url.searchParams.getAll('kid');
  return ids.length === 1 && UUID_RE.test(ids[0]) ? ids[0].toLowerCase() : null;
};

async function progressView(id: string, cfg: SupabaseConfig) {
  const prof = await sbJson<{ id: string; display_name: string }[]>(cfg, `kid_profiles?select=id,display_name&id=eq.${id}&limit=1`);
  const me = Array.isArray(prof) ? prof.find((p) => p?.id === id) : undefined;
  if (!me) return page(404, `<h1>Không tìm thấy hồ sơ</h1>${BACK}`, {}, 'home');
  const [stats, skills] = await Promise.all([loadStats(cfg, id), loadSkills(cfg, id)]);
  return progressPage(String(me.display_name ?? ''), stats, skills);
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
    return upstream(url.searchParams.getAll('view').join() === 'icons' ? ICONS_PATH : '/admin');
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

  const back = action === 'reset_icon' ? ICONS_PATH : '/admin';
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
