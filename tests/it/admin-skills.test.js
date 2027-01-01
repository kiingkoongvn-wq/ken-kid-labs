// SKL-01..10: biểu đồ kỹ năng đa giác và giao diện admin (specs/admin-skills.md).
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { FAKE_ENV, KID_ID, OTHER_ID, ORIGIN, mockFetch, jsonRes, cookieFrom } from '../helpers/fake.js';
import { handleAdminGet, handleAdminPost, ADMIN_HEADERS } from '../../lib/server/admin.ts';
import { addDays } from '../../lib/game/schedule.ts';

const skills = async () => import('../../lib/game/skills.ts');
const SELECT = 'game,tier,correct,created_at,template,time_ms,pick:params->>pick';
const NOW = new Date('2026-03-05T03:00:00Z'); // 12:00 ngày 2026-03-05 giờ Nhật
const TODAY = '2026-03-05';
const AXES = ['math', 'memory', 'science', 'logic', 'code', 'reading', 'english', 'vietnamese'];
const LABELS = ['Toán', 'Trí nhớ', 'Khoa học', 'Suy luận', 'Lập trình', 'Đọc hiểu', 'Tiếng Anh', 'Tiếng Việt'];

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const at = (n) => `${addDays(TODAY, -n)}T03:00:00.000+00:00`;
const r = (game, correct, over = {}) => ({ game, tier: 1, correct, created_at: at(0), ...over });
const many = (n, game, correct, over) => Array.from({ length: n }, () => r(game, correct, over));
// n câu, k câu đúng.
const mix = (game, n, k, over) => [...many(k, game, true, over), ...many(n - k, game, false, over)];

describe('SKL-01: computeSkills', () => {
  it('SKL-01: 8 trục đúng thứ tự, nhãn tiếng Việt, đếm và tỉ lệ làm tròn, enough khi ≥ 5 câu', async () => {
    const { computeSkills, MIN_SKILL_QUESTIONS } = await skills();
    expect(MIN_SKILL_QUESTIONS).toBe(5);
    const out = computeSkills([...mix('math', 6, 4), ...mix('code', 5, 5), ...mix('reading', 4, 4)], NOW);
    expect(out.axes.map((a) => a.game)).toEqual(AXES);
    expect(out.axes.map((a) => a.label)).toEqual(LABELS);
    const by = Object.fromEntries(out.axes.map((a) => [a.game, a]));
    expect(by.math).toMatchObject({ questions: 6, correct: 4, accuracy: 67, enough: true });
    expect(by.code).toMatchObject({ questions: 5, correct: 5, accuracy: 100, enough: true });
    expect(by.reading).toMatchObject({ questions: 4, correct: 4, accuracy: null, enough: false });
    expect(by.memory).toMatchObject({ questions: 0, correct: 0, accuracy: null, enough: false, topTier: 0 });
    expect(out.enough).toBe(2);
  });

  it('SKL-01: topTier là tầng cao nhất có ít nhất 3 câu đúng', async () => {
    const { computeSkills } = await skills();
    const rows = [...mix('logic', 4, 3, { tier: 2 }), ...mix('logic', 3, 2, { tier: 3 }), ...mix('logic', 3, 3, { tier: 1 })];
    const logic = computeSkills(rows, NOW).axes.find((a) => a.game === 'logic');
    expect(logic.topTier).toBe(2);
    expect(computeSkills(many(5, 'logic', false, { tier: 4 }), NOW).axes[3].topTier).toBe(0);
    expect(computeSkills(many(3, 'logic', true, { tier: 4 }), NOW).axes[3].topTier).toBe(4);
  });

  it('SKL-01: cửa sổ 30 ngày giờ Nhật; dòng hỏng và daily bị bỏ qua', async () => {
    const { computeSkills } = await skills();
    const old = at(30);
    const edge = at(29);
    const rows = [
      r('math', true, { created_at: edge }), // trong cửa sổ (ngày thứ 30)
      r('math', true, { created_at: old }), // ngoài cửa sổ
      r('math', true, { created_at: at(-1) }), // tương lai
      r('daily', true),
      r('chess', true),
      r('math', 'yes'),
      r('math', true, { tier: 0 }),
      r('math', true, { tier: 6 }), // Sửa 12/2026 (MHA-11): tầng 5 hợp lệ
      r('math', true, { tier: 1.5 }),
      r('math', true, { created_at: 'hôm qua' }),
      r('math', true, { created_at: 42 }),
      null,
      'rác',
      42,
    ];
    const math = computeSkills(rows, NOW).axes[0];
    expect(math.questions).toBe(1);
    expect(computeSkills([], NOW).axes.every((a) => a.questions === 0)).toBe(true);
  });
});

describe('SKL-02: mạnh nhất và yếu nhất', () => {
  it('SKL-02: chọn theo tỉ lệ đúng, phá hòa theo số câu rồi thứ tự', async () => {
    const { computeSkills } = await skills();
    const rows = [...mix('math', 10, 8), ...mix('memory', 5, 5), ...mix('science', 5, 2), ...mix('logic', 6, 2)];
    const out = computeSkills(rows, NOW);
    expect(out.strongest).toBe('memory'); // 100%
    // science 40%, logic 33%: logic thấp hơn
    expect(out.weakest).toBe('logic');
    // hòa tỉ lệ: nhiều câu hơn thắng ở mạnh nhất; ở yếu nhất cũng nhiều câu hơn đứng trước
    const tie = computeSkills([...mix('math', 10, 5), ...mix('code', 5, 5), ...mix('reading', 6, 6), ...mix('science', 5, 0), ...mix('logic', 8, 0)], NOW);
    expect(tie.strongest).toBe('reading');
    expect(tie.weakest).toBe('logic');
    const tie2 = computeSkills([...mix('math', 5, 5), ...mix('code', 5, 5)], NOW);
    expect(tie2.strongest).toBe('math');
    expect(tie2.weakest).toBeNull(); // không thấp hơn strongest
  });

  it('SKL-02: ít hơn 2 kỹ năng đủ dữ liệu thì không có weakest; không kỹ năng nào đủ thì cả hai null', async () => {
    const { computeSkills } = await skills();
    const one = computeSkills(mix('math', 6, 3), NOW);
    expect(one).toMatchObject({ strongest: 'math', weakest: null, enough: 1 });
    expect(computeSkills(mix('math', 4, 4), NOW)).toMatchObject({ strongest: null, weakest: null, enough: 0 });
  });
});

describe('SKL-11, SKL-12: câu Brain Battle và Quái Vật tính vào kỹ năng', () => {
  const battle = (subject, correct, over = {}) => r('battle', correct, { template: `battle.${subject}`, time_ms: 4000, pick: correct ? '0' : '1', ...over });
  const by = async (rows) => Object.fromEntries((await skills()).computeSkills(rows, NOW).axes.map((a) => [a.game, a]));

  it('SKL-11: mỗi câu tính theo môn của nó; môn lạ hay thiếu template thì bỏ qua', async () => {
    const out = await by([battle('math', true), battle('science', false), battle('english', true), battle('vietnamese', true), battle('mix', true), battle('constructor', true), r('battle', true)]);
    expect(out.math).toMatchObject({ questions: 1, correct: 1 });
    expect(out.science).toMatchObject({ questions: 1, correct: 0 });
    expect(out.english).toMatchObject({ questions: 1, correct: 1 });
    expect(out.vietnamese).toMatchObject({ questions: 1, correct: 1 });
    expect(Object.values(out).reduce((n, a) => n + a.questions, 0)).toBe(4);
  });

  it('SKL-11: hết giờ tính sai, K.O. khi chưa kịp trả lời thì không tính', async () => {
    const out = await by([battle('math', false, { pick: '-1', time_ms: 15000 }), battle('math', false, { pick: '-1', time_ms: 14999 }), battle('math', false, { pick: '2', time_ms: 900 })]);
    // K.O. sau giây 15 ở câu có giờ dài hơn (20, 30 giây) cũng không tính; hết đúng giờ thì tính.
    const long = await by([16500, 29999, 20000, 35000].map((ms) => battle('science', false, { pick: '-1', time_ms: ms })));
    expect(long.science).toMatchObject({ questions: 2, correct: 0 });
    expect(out.math).toMatchObject({ questions: 2, correct: 0 });
  });

  it('SKL-12: Quái Vật vào Tiếng Việt; battle và spelling không tính vào Tầng cao nhất', async () => {
    const out = await by([...many(3, 'spelling', true), ...many(3, 'math', true, { tier: 2 }), ...Array.from({ length: 3 }, () => battle('math', true, { tier: 3 }))]);
    expect(out.vietnamese).toMatchObject({ questions: 3, correct: 3, topTier: 0 });
    expect(out.math).toMatchObject({ questions: 6, correct: 6, topTier: 2 });
  });
});

// ---------- trang admin ----------
const adminForm = (fields) =>
  new Request(`${ORIGIN}/admin`, { method: 'POST', headers: { Origin: ORIGIN, 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(fields).toString() });
const adminCookie = async () => cookieFrom(await handleAdminPost({ request: adminForm({ action: 'login', password: 'test-password-123' }), env: FAKE_ENV }), 'kl_admin');
const adminGet = (path, cookie) => handleAdminGet({ request: new Request(`${ORIGIN}${path}`, { headers: cookie ? { Cookie: cookie } : {} }), env: FAKE_ENV });
const PROFILE = { id: KID_ID, display_name: '<b>Ken</b>', grade: 7, color: 'mint', failed_attempts: 0, locked_until: null };

function db({ attempts = [], profiles = [PROFILE], status } = {}) {
  return mockFetch((url) => {
    const u = new URL(url);
    const table = u.pathname.split('/').pop();
    if (status && table === 'kid_attempts') return jsonRes({ message: 'secret detail' }, status);
    if (table === 'kid_profiles') {
      const id = u.searchParams.get('id');
      return jsonRes(id ? profiles.filter((p) => `eq.${p.id}` === id) : profiles);
    }
    let out = attempts.filter((x) => `eq.${x.profile_id ?? KID_ID}` === u.searchParams.get('profile_id'));
    for (const c of u.searchParams.getAll('created_at')) {
      const m = /^gte\.(.+)$/.exec(c.replace(' ', '+'));
      if (m) out = out.filter((x) => Date.parse(x.created_at) >= Date.parse(m[1]));
    }
    return jsonRes(out.slice(0, Number(u.searchParams.get('limit')) || 100000));
  });
}
const kidPage = async (attempts, extra = {}) => {
  const f = db({ attempts, ...extra });
  const res = await adminGet(`/admin?kid=${KID_ID}`, await adminCookie());
  return { f, res, html: res.status === 200 || res.status === 502 ? await res.text() : '' };
};
function elementOf(html, testid) {
  const m = new RegExp(`<([a-z0-9]+)\\b[^>]*data-testid="${testid}"[^>]*>`).exec(html);
  if (!m) return null;
  const re = new RegExp(`<(/?)${m[1]}\\b[^>]*>`, 'g');
  const from = m.index + m[0].length;
  re.lastIndex = from;
  let depth = 1;
  for (let t; (t = re.exec(html)); ) {
    depth += t[1] ? -1 : 1;
    if (!depth) return html.slice(from, t.index);
  }
  return html.slice(from);
}
const textOf = (h) => h.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
const SAMPLE = [...mix('math', 10, 9), ...mix('memory', 6, 3), ...mix('code', 5, 1, { tier: 3 }), ...mix('reading', 3, 3)].map((x) => ({ ...x, profile_id: KID_ID }));

describe('SKL-03: truy vấn', () => {
  it('SKL-03: đúng một truy vấn kid_attempts thêm cho biểu đồ kỹ năng, chỉ GET, cột và bộ lọc đúng', async () => {
    const { f, res } = await kidPage(SAMPLE);
    expect(res.status).toBe(200);
    const calls = f.mock.calls.filter(([u]) => new URL(u).pathname.endsWith('/kid_attempts'));
    expect(calls).toHaveLength(3); // Sửa 12/2026 (SAV-16): thêm một truy vấn cho dạng hay sai trong Brain Battle
    expect(calls.filter(([u]) => new URL(u).searchParams.get('select') === SELECT)).toHaveLength(1);
    const sk = calls.map(([u]) => new URL(u)).find((u) => u.searchParams.get('select') === SELECT);
    expect(sk, 'truy vấn kỹ năng').toBeTruthy();
    expect(sk.searchParams.getAll('profile_id')).toEqual([`eq.${KID_ID}`]);
    expect(sk.searchParams.get('order')).toBe('created_at.desc');
    expect(sk.searchParams.get('limit')).toBe('5000');
    expect(sk.searchParams.getAll('created_at').map((c) => Date.parse(c.replace(' ', '+').replace(/^gte\./, '')))).toContain(Date.parse('2026-02-04T00:00:00+09:00'));
    for (const c of f.mock.calls) {
      expect((c[1]?.method ?? 'GET').toUpperCase()).toBe('GET');
      expect(c[0].toLowerCase()).not.toContain(OTHER_ID);
      expect(c[0]).not.toContain('select=*');
    }
  });

  it('SKL-03: Supabase lỗi ở truy vấn kỹ năng thì 502 trang thông báo chung', async () => {
    const { res, html } = await kidPage(SAMPLE, { status: 500 });
    expect(res.status).toBe(502);
    expect(html).not.toContain('secret detail');
  });
});

describe('SKL-04..06: khối kỹ năng trên trang tiến bộ', () => {
  it('SKL-04: radar SVG nguyên số, 8 nhãn, 4 vòng lưới, aria-label, bảng chữ', async () => {
    const { html } = await kidPage(SAMPLE);
    const box = elementOf(html, 'skills');
    expect(box, 'phải có khối skills').not.toBeNull();
    expect(html).toContain('Kỹ năng của bé (30 ngày gần nhất)');
    const radar = new RegExp('<svg\\b[^>]*data-testid="skills-radar"[^>]*>').exec(html);
    expect(radar, 'phải có radar').not.toBeNull();
    expect(radar[0]).toContain('role="img"');
    expect(radar[0]).toMatch(/aria-label="[^"]*Toán[^"]*90%/);
    const svg = elementOf(html, 'skills-radar');
    for (const l of LABELS) expect(svg, l).toContain(l);
    expect((svg.match(/<polygon\b[^>]*data-ring/g) || []).length).toBe(4);
    const poly = /<polygon\b[^>]*data-testid="skills-shape"[^>]*points="([^"]*)"/.exec(html) || /<polygon\b[^>]*points="([^"]*)"[^>]*data-testid="skills-shape"/.exec(html);
    expect(poly, 'đa giác điểm số').not.toBeNull();
    expect(poly[1]).toMatch(/^-?\d+,-?\d+( -?\d+,-?\d+)*$/);
    // math(10), memory(6), code(5) đủ dữ liệu; reading(3) và bốn kỹ năng 0 câu thì đỉnh nằm ở tâm.
    const pts = poly[1].split(' ');
    expect(pts).toHaveLength(8); // Sửa 1/2027: thêm Tiếng Anh, Tiếng Việt
    expect(pts.filter((p) => p === '180,180')).toHaveLength(5);
    expect(pts[0]).not.toBe('180,180');
    expect(svg).toMatch(/chưa đủ dữ liệu/);
    const table = elementOf(html, 'skills-table');
    expect(table).toMatch(/<caption/);
    expect(table).toContain('scope="col"');
    expect(table).toContain('scope="row"');
    for (const h of ['Kỹ năng', 'Số câu', 'Số đúng', 'Tỉ lệ đúng', 'Tầng cao nhất']) expect(table, h).toContain(h);
    expect(textOf(table)).toContain('90%');
    expect(textOf(table)).toContain('Chưa đủ dữ liệu');
    expect(textOf(table)).toMatch(/Đọc hiểu\s+3\s+3/);
  });

  it('SKL-04: khối vẫn hiện khi 14 ngày gần nhất chưa có kết quả nhưng 30 ngày có', async () => {
    const old = [...mix('math', 6, 5, { created_at: at(20) }), ...mix('code', 5, 1, { created_at: at(25) })].map((x) => ({ ...x, profile_id: KID_ID }));
    const { html } = await kidPage(old);
    expect(elementOf(html, 'stats-empty')).not.toBeNull();
    expect(elementOf(html, 'skills-table')).not.toBeNull();
    expect(textOf(elementOf(html, 'skills-strongest'))).toContain('Toán');
  });

  it('SKL-05: nhận xét mạnh nhất, nên luyện thêm; trống thì skills-empty thân thiện', async () => {
    const { html } = await kidPage(SAMPLE);
    expect(textOf(elementOf(html, 'skills-strongest'))).toBe('Mạnh nhất: Toán (90%)');
    expect(textOf(elementOf(html, 'skills-weakest'))).toBe('Nên luyện thêm: Lập trình (20%)');
    expect(elementOf(html, 'skills-empty')).toBeNull();
    const empty = await kidPage([]);
    const e = elementOf(empty.html, 'skills-empty');
    expect(e).not.toBeNull();
    expect(textOf(e)).toMatch(/5 câu/);
    expect(textOf(e)).not.toMatch(/lỗi|thất bại|error|failed/i);
    expect(elementOf(empty.html, 'skills-strongest')).toBeNull();
    expect(elementOf(empty.html, 'skills-weakest')).toBeNull();
    const only = await kidPage(mix('math', 6, 3).map((x) => ({ ...x, profile_id: KID_ID })));
    expect(elementOf(only.html, 'skills-strongest')).not.toBeNull();
    expect(elementOf(only.html, 'skills-weakest')).toBeNull();
  });

  it('SKL-06: không script, không ảnh, không tài nguyên ngoài, escape, header admin giữ nguyên, không console', async () => {
    const spies = ['log', 'error', 'warn', 'info', 'debug'].map((m) => vi.spyOn(console, m).mockImplementation(() => {}));
    const { res, html } = await kidPage(SAMPLE);
    expect(html).not.toMatch(/<script|<img|<iframe|<link\b|https?:\/\//i);
    expect(html).toContain('&lt;b&gt;Ken&lt;/b&gt;');
    expect(res.headers.get('Content-Security-Policy')).toBe(ADMIN_HEADERS['Content-Security-Policy']);
    expect(res.headers.get('Cache-Control')).toBe('no-store');
    expect(res.headers.get('Set-Cookie')).toBeNull();
    const logged = spies.flatMap((s) => s.mock.calls).join(' ');
    expect(logged).not.toMatch(/Ken|11111111/);
  });
});

describe('SKL-07..10: giao diện admin', () => {
  const dash = async (profiles = [PROFILE, { ...PROFILE, id: OTHER_ID, display_name: 'Aya', color: 'pink', failed_attempts: 2 }]) => {
    db({ profiles });
    const res = await adminGet('/admin', await adminCookie());
    return { res, html: await res.text() };
  };

  it('SKL-06: con dấu chữ cái đầu của biệt danh và chip lớp cũng được escape', async () => {
    const { html } = await dash([{ ...PROFILE, display_name: '<x', grade: 7 }, { ...PROFILE, id: OTHER_ID, display_name: '"y', grade: '__proto__' }]);
    expect(html).toContain('aria-hidden="true">&lt;</span>');
    expect(html).toContain('aria-hidden="true">&quot;</span>');
    expect(html).not.toMatch(/aria-hidden="true">[<"]<\/span>/);
    expect(html).toContain('Lớp 7 (中1)');
    expect(html).not.toMatch(/Lớp __proto__ \(/);
  });

  it('SKL-07: thanh điều hướng, aria-current, liên kết bỏ qua, main và một h1', async () => {
    const { html } = await dash();
    expect(html).toMatch(/<nav[^>]*aria-label="Quản lý"/);
    expect(html).toMatch(/<a[^>]*href="\/admin"[^>]*aria-current="page"[^>]*>\s*Hồ sơ các bé/);
    expect(html).toMatch(/<a[^>]*href="\/admin\?view=icons"[^>]*>\s*Icon nhân vật/);
    expect(html).toMatch(/<a[^>]*href="#main"[^>]*>\s*Bỏ qua điều hướng/);
    expect(html).toMatch(/<main[^>]*id="main"/);
    expect((html.match(/<h1\b/g) || []).length).toBe(1);
    db({ attempts: [] });
    const icons = await (await adminGet('/admin?view=icons', await adminCookie())).text();
    expect(icons).toMatch(/<a[^>]*href="\/admin\?view=icons"[^>]*aria-current="page"/);
    expect(icons).not.toMatch(/<a[^>]*href="\/admin"[^>]*aria-current/);
    const kid = (await kidPage([])).html;
    expect(kid).toMatch(/<a[^>]*href="\/admin"[^>]*>\s*←\s*Hồ sơ các bé/);
    expect((kid.match(/<h1\b/g) || []).length).toBe(1);
  });

  it('SKL-08: mỗi bé một thẻ article, chấm màu kèm tên màu, xóa nằm trong details', async () => {
    const { html } = await dash();
    const cards = html.match(/<article\b[\s\S]*?<\/article>/g) || [];
    expect(cards).toHaveLength(2);
    const ken = cards[0];
    expect(ken).toContain('&lt;b&gt;Ken&lt;/b&gt;');
    expect(ken).toMatch(/mint/);
    expect(ken).toMatch(/Xem tiến bộ/);
    expect(ken).toMatch(/Đổi PIN/);
    expect(ken).toContain(`href="/admin?kid=${KID_ID}"`);
    const det = (ken.match(/<details\b[\s\S]*?<\/details>/g) || []).filter((d) => !d.includes('Sửa tên, lớp, level…'));
    expect(det, 'details xóa').toHaveLength(1);
    expect(det[0]).toMatch(/<summary[^>]*>\s*Xóa hồ sơ…/);
    expect(det[0]).toMatch(/xóa luôn mọi kết quả học/);
    expect(det[0]).toContain('name="action" value="delete"');
    expect(det[0]).toContain('Xóa hồ sơ và kết quả');
    expect(ken.replace(det[0], '')).not.toContain('value="delete"');
    // Tên trường và action của PRF-11..13 giữ nguyên.
    for (const a of ['reset_pin', 'delete', 'create']) expect(html, a).toContain(`name="action" value="${a}"`);
    for (const n of ['name', 'grade', 'color', 'pin', 'id']) expect(html, n).toMatch(new RegExp(`name="${n}"`));
    expect(cards[1]).toMatch(/2 lần/);
  });

  it('SKL-09: CSS đủ cỡ nút, focus, co giãn, reduced-motion; ô nhập có label và chú thích', async () => {
    const { html } = await dash();
    const css = /<style>([\s\S]*?)<\/style>/.exec(html)[1];
    expect(css).toMatch(/min-height:\s*44px/);
    expect(css).toContain(':focus-visible');
    expect(css).toMatch(/@media\s*\(max-width:\s*600px\)/);
    expect(css).toContain('prefers-reduced-motion');
    expect(css).not.toMatch(/url\(|@import/);
    for (const m of html.matchAll(/<input\b(?![^>]*type="hidden")[^>]*>/g)) {
      const tag = m[0];
      const before = html.slice(0, m.index);
      const lastLabel = before.lastIndexOf('<label');
      const lastClose = before.lastIndexOf('</label>');
      const id = /id="([^"]+)"/.exec(tag)?.[1];
      expect(lastLabel > lastClose || (id && html.includes(`for="${id}"`)), tag).toBeTruthy();
    }
    expect(html).toMatch(/PIN 4–6 chữ số/);
    expect(html).toMatch(/Biệt danh \(1–20 ký tự\)/);
    // tương phản: nút chính nền xanh đậm, nút nguy hiểm nền đỏ đậm.
    expect(css).toMatch(/button[^}]*background:\s*#(1d4ed8|1e40af|1e3a8a)/);
    expect(css).toMatch(/\.danger[^}]*background:\s*#(b91c1c|991b1b|7f1d1d)/);
  });

  it('SKL-10: thông báo lỗi có tiêu đề, role=alert, liên kết quay lại đúng, mã trạng thái giữ nguyên', async () => {
    db();
    const c = await adminCookie();
    const badPin = await handleAdminPost({ request: new Request(`${ORIGIN}/admin`, { method: 'POST', headers: { Origin: ORIGIN, 'Content-Type': 'application/x-www-form-urlencoded', Cookie: c }, body: 'action=reset_pin&id=' + KID_ID + '&pin=1' }), env: FAKE_ENV });
    expect(badPin.status).toBe(400);
    const html = await badPin.text();
    expect(html).toMatch(/<h1>Chưa lưu<\/h1>/);
    expect(html).toMatch(/role="alert"/);
    expect(html).toMatch(/<a[^>]*href="\/admin"[^>]*>[^<]*Quay lại/);
    const wrong = await handleAdminPost({ request: adminForm({ action: 'login', password: 'sai-mat-khau-roi' }), env: FAKE_ENV });
    expect(wrong.status).toBe(401);
    expect(await wrong.text()).toMatch(/role="alert"[^>]*>[^<]*Sai mật khẩu/);
    mockFetch(() => new Response('x', { status: 500 }));
    const up = await adminGet('/admin?view=icons', c);
    expect(up.status).toBe(502);
    expect(await up.text()).toMatch(/<a[^>]*href="\/admin\?view=icons"[^>]*>[^<]*(Thử lại|Quay lại)/);
  });
});
