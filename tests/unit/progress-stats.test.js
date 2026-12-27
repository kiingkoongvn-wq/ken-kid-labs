// STA-01..17, STA-31..39: thống kê tiến bộ theo ngày (specs/progress-stats.md): GET /api/stats cho bé,
// GET /admin?kid=<uuid> cho bố mẹ, và các kiểm tra mã nguồn.
//
// Hợp đồng module (implementer phải theo):
// - lib/server/stats.ts: `export async function handleStats(request: Request, env: Env): Promise<Response>`
//   (như handleReviews: 401/503/502/405 và 200; chỉ nhận GET, phương thức khác trả 405 không gọi Supabase).
// - lib/game/stats.ts (hàm thuần, không đọc Supabase): tên tự chọn, dùng chung cho /api/stats và /admin.
// - app/api/stats/route.ts: `export const dynamic = 'force-dynamic'` và chỉ export GET.
// - lib/server/admin.ts: handleAdminGet({ request, env }) đọc thêm query `kid`.
// Đồng hồ giả bằng vi.setSystemTime; Supabase giả lọc theo profile_id (kiểm IDOR).
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { FAKE_ENV, KID_ID, OTHER_ID, mockFetch, jsonRes, req, cookieFrom, ORIGIN } from '../helpers/fake.js';
// Nhập động để thiếu module làm đỏ từng test chứ không làm hỏng cả file.
const handleStats = async (...a) => (await import('../../lib/server/stats.ts')).handleStats(...a);
import { handleAdminGet, handleAdminPost, ADMIN_HEADERS } from '../../lib/server/admin.ts';
import { signKid, signFamily } from '../../lib/server/profiles.ts';
import { addDays } from '../../lib/game/schedule.ts';

const ROOT = new URL('../../', import.meta.url).pathname;
const NOW = new Date('2026-03-05T03:00:00Z'); // 12:00 ngày 2026-03-05 giờ Nhật
const TODAY = '2026-03-05';
const GAMES = ['math', 'memory', 'science', 'daily', 'logic', 'code', 'reading', 'battle']; // Sửa 12/2026: DAU-11 thêm 0017; battle (SAV-14)
const SECRETS = ['sb_secret_fake', 'fake-project.supabase.co', 'secret detail', 'relation', KID_ID, OTHER_ID];

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

// ---------- công cụ ----------
const kid = async (id = KID_ID) => `kl_kid=${await signKid(FAKE_ENV, id)}`;
const atDay = (n, frac = '.123456+00:00') => `${addDays(TODAY, -n)}T03:00:00${frac}`; // n ngày trước, 12:00 giờ Nhật
// Một dòng kid_attempts như Supabase trả (cố ý có thừa trường để kiểm không lộ ra: STA-13).
const row = (over = {}) => ({
  id: 'row-id-1',
  profile_id: KID_ID,
  game: 'math',
  skill: 'eq.both',
  template: 'eq.both',
  tier: 2,
  params: { a: 3 },
  step: 1,
  answer: 'secret-answer-42',
  correct: true,
  error_code: 'transpose_sign',
  time_ms: 41000,
  hint_used: false,
  created_at: atDay(0),
  ...over,
});
const many = (n, over = {}) => Array.from({ length: n }, () => row(over));

// Supabase giả: kid_attempts lọc theo profile_id=eq.<mã>, created_at=gte.<mốc>, sắp xếp mới → cũ, cắt theo limit.
// Không có bộ lọc profile_id thì trả MỌI dòng (để lỗi IDOR lộ ra). ignoreDate: bỏ lọc ngày (kiểm ranh giới ngày).
function db({ attempts = [], profiles = [], ignoreDate = false, status, throwErr, raw } = {}) {
  return mockFetch((url) => {
    if (throwErr) throw throwErr;
    if (status) return jsonRes({ code: '42P01', message: 'relation "kid_attempts" does not exist, secret detail' }, status);
    if (raw !== undefined) return new Response(raw, { status: 200 });
    const u = new URL(url);
    const table = u.pathname.split('/').pop();
    if (table === 'kid_profiles') {
      const id = u.searchParams.get('id');
      return jsonRes(id ? profiles.filter((p) => `eq.${p.id}` === id) : profiles);
    }
    let out = attempts;
    const pid = u.searchParams.get('profile_id');
    if (pid) out = out.filter((r) => `eq.${r?.profile_id}` === pid);
    if (!ignoreDate) {
      for (const c of u.searchParams.getAll('created_at')) {
        const m = /^gte\.(.+)$/.exec(c.replace(' ', '+'));
        if (m) out = out.filter((r) => Date.parse(r?.created_at) >= Date.parse(m[1]));
      }
    }
    const t = (r) => Date.parse(r?.created_at) || 0;
    out = [...out].sort((a, b) => t(b) - t(a));
    const limit = Number(u.searchParams.get('limit'));
    if (limit > 0) out = out.slice(0, limit);
    return jsonRes(out);
  });
}

const stats = async ({ cookie, path = '/api/stats', method = 'GET', headers, env = FAKE_ENV } = {}) =>
  handleStats(req(path, { method, cookie: cookie === undefined ? await kid() : cookie, headers }), env);
const ok = async (opts) => {
  const res = await stats(opts);
  expect(res.status).toBe(200);
  return res.json();
};
const urlOf = ([u]) => new URL(u);
const attemptsCalls = (f) => f.mock.calls.filter(([u]) => new URL(u).pathname.endsWith('/kid_attempts'));

// Nuốt console để kiểm không lộ.
function spyConsole() {
  const spies = ['log', 'error', 'warn', 'info', 'debug'].map((m) => vi.spyOn(console, m).mockImplementation(() => {}));
  return () =>
    spies
      .flatMap((s) => s.mock.calls)
      .map((a) => a.map((x) => (x instanceof Error ? `${x.message}\n${x.stack}` : typeof x === 'object' ? JSON.stringify(x) : String(x))).join(' '))
      .join('\n');
}

// ---------- STA-01..05: quyền truy cập và truy vấn ----------
describe('API /api/stats: quyền truy cập', () => {
  it('STA-01: không cookie, cookie sai chữ ký, hết hạn, rỗng, chỉ là UUID, kl_family hay kl_admin thì 401, không gọi Supabase', async () => {
    const f = db({ attempts: many(2) });
    const good = await kid();
    const expired = `kl_kid=${await signKid(FAKE_ENV, KID_ID, Date.now() - 40 * 86400000)}`;
    const adminRes = await handleAdminPost({
      request: new Request(`${ORIGIN}/admin`, { method: 'POST', headers: { Origin: ORIGIN, 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'action=login&password=test-password-123' }),
      env: FAKE_ENV,
    });
    const cases = {
      none: '',
      badSig: `kl_kid=${KID_ID}.9999999999.abc`,
      tampered: good.slice(0, -2) + (good.endsWith('aa') ? 'bb' : 'aa'),
      expired,
      empty: 'kl_kid=',
      bareUuid: `kl_kid=${KID_ID}`,
      family: `kl_family=${await signFamily(FAKE_ENV)}`,
      admin: cookieFrom(adminRes, 'kl_admin'),
    };
    expect(cases.admin).toContain('kl_admin=');
    for (const [name, cookie] of Object.entries(cases)) {
      const res = await stats({ cookie });
      expect(res.status, name).toBe(401);
      const text = await res.text();
      for (const s of SECRETS) expect(text, name).not.toContain(s);
    }
    expect(f).not.toHaveBeenCalled();
    expect((await stats({ cookie: good })).status).toBe(200); // cookie tốt thì qua
  });

  it('STA-02: có phiên bé nhưng thiếu cấu hình Supabase thì 503 thông báo chung, không gọi Supabase', async () => {
    const f = db();
    for (const env of [{ ...FAKE_ENV, SUPABASE_URL: undefined }, { ...FAKE_ENV, SUPABASE_SECRET_KEY: '' }, { SESSION_SECRET: FAKE_ENV.SESSION_SECRET }]) {
      const res = await stats({ env });
      expect(res.status).toBe(503);
      const text = await res.text();
      expect(text).not.toMatch(/SUPABASE|sb_secret|fake-project/i);
      expect(typeof JSON.parse(text).error).toBe('string');
    }
    expect(f).not.toHaveBeenCalled();
  });

  it('STA-03: mã hồ sơ chỉ lấy từ cookie; tham số URL, header gửi kèm bị bỏ qua; đúng một truy vấn profile_id=eq.<mã trong cookie>', async () => {
    const f = db({ attempts: [...many(3), ...many(4, { profile_id: OTHER_ID })] });
    const path = `/api/stats?profile_id=${OTHER_ID}&profileId=${OTHER_ID}&id=${OTHER_ID}&kid=${OTHER_ID}&user=${OTHER_ID}`;
    const res = await stats({ path, headers: { 'X-Profile-Id': OTHER_ID, 'X-Kid': OTHER_ID, Authorization: `Bearer ${OTHER_ID}` } });
    expect(res.status).toBe(200);
    expect((await res.json()).totalQuestions).toBe(3);
    expect(f).toHaveBeenCalledTimes(1);
    const u = urlOf(f.mock.calls[0]);
    expect(u.searchParams.getAll('profile_id')).toEqual([`eq.${KID_ID}`]);
    expect(f.mock.calls[0][0].toLowerCase()).not.toContain(OTHER_ID);
    expect(JSON.stringify(f.mock.calls[0][1] ?? {}).toLowerCase()).not.toContain(OTHER_ID);
  });

  it('STA-04: truy vấn kid_attempts chỉ select game,correct,created_at, lọc từ 00:00 giờ Nhật của ngày đầu cửa sổ, created_at.desc, limit=5000, phương thức GET', async () => {
    const f = db({ attempts: many(1) });
    expect((await stats()).status).toBe(200);
    const calls = attemptsCalls(f);
    expect(calls).toHaveLength(1);
    const [raw, init] = calls[0];
    const u = new URL(raw);
    expect(u.origin + u.pathname).toBe('https://fake-project.supabase.co/rest/v1/kid_attempts');
    expect(u.searchParams.get('select')).toBe('game,correct,created_at');
    const start = Date.parse('2026-02-20T00:00:00+09:00'); // cửa sổ 14 ngày: 2026-02-20 .. 2026-03-05
    const gte = u.searchParams.getAll('created_at').map((c) => /^gte\.(.+)$/.exec(c.replace(' ', '+'))).filter(Boolean);
    expect(gte, 'phải có created_at=gte.<mốc>').toHaveLength(1);
    expect(Date.parse(gte[0][1])).toBe(start);
    expect(u.searchParams.get('order')).toBe('created_at.desc');
    expect(u.searchParams.get('limit')).toBe('5000');
    expect((init?.method ?? 'GET').toUpperCase()).toBe('GET');
    expect(init?.body).toBeUndefined();
    for (const col of ['answer', 'params', 'error_code', 'template', 'skill', 'time_ms', '*']) expect(u.searchParams.get('select')).not.toContain(col);
  });

  it('STA-05: chỉ GET tới kid_attempts, không động tới kid_reviews hay kid_profiles; POST/PUT/PATCH/DELETE thì 405 không gọi Supabase', async () => {
    const f = db({ attempts: many(2) });
    expect((await stats()).status).toBe(200);
    expect(f.mock.calls.length).toBeGreaterThan(0);
    for (const call of f.mock.calls) {
      expect((call[1]?.method ?? 'GET').toUpperCase()).toBe('GET');
      const path = new URL(call[0]).pathname;
      expect(path).toMatch(/\/kid_attempts$/);
      expect(path).not.toMatch(/kid_reviews|kid_profiles/);
    }
    f.mockClear();
    for (const method of ['POST', 'PUT', 'PATCH', 'DELETE']) {
      const res = await handleStats(req('/api/stats', { method, cookie: await kid(), body: method === 'DELETE' ? undefined : { profile_id: OTHER_ID } }), FAKE_ENV);
      expect(res.status, method).toBe(405);
    }
    expect(f).not.toHaveBeenCalled();
  });
});

// ---------- STA-06..12: tính số liệu ----------
describe('API /api/stats: tính số liệu', () => {
  it('STA-06: days luôn đúng 14 ngày liên tiếp, cuối là hôm nay giờ Nhật, kể cả khi trống; ngày trống toàn 0 và accuracy null', async () => {
    db();
    const body = await ok();
    expect(body.days).toHaveLength(14);
    expect(body.days.map((d) => d.date)).toEqual(Array.from({ length: 14 }, (_, i) => addDays(TODAY, i - 13)));
    expect(body.days[13].date).toBe('2026-03-05');
    expect(body.days[0].date).toBe('2026-02-20');
    for (const d of body.days) expect(d).toEqual({ date: d.date, questions: 0, correct: 0, accuracy: null, points: 0, games: 0 });
    // Hôm nay tính theo giờ Nhật chứ không theo UTC, kể cả qua nửa đêm Nhật, qua tháng và qua năm.
    for (const [now, last] of [['2026-03-05T15:00:00Z', '2026-03-06'], ['2026-03-05T14:59:59Z', '2026-03-05'], ['2026-01-02T20:00:00Z', '2026-01-03'], ['2025-12-31T15:30:00Z', '2026-01-01']]) {
      vi.setSystemTime(new Date(now));
      const c = await kid();
      const b = await ok({ cookie: c });
      expect(b.days).toHaveLength(14);
      expect(b.days[13].date, now).toBe(last);
      expect(b.days[0].date, now).toBe(addDays(last, -13));
    }
  });

  it('STA-07: ngày theo giờ Nhật: 14:59:59Z và 15:00:00Z khác ngày; dòng cũ hơn cửa sổ hay ở tương lai không vào ngày nào', async () => {
    vi.setSystemTime(new Date('2026-03-06T10:00:00Z')); // 19:00 ngày 2026-03-06 giờ Nhật; cửa sổ 2026-02-21 .. 2026-03-06
    db({
      ignoreDate: true,
      attempts: [
        row({ created_at: '2026-03-05T14:59:59Z' }), // 2026-03-05
        row({ created_at: '2026-03-05T15:00:00Z' }), // 2026-03-06
        row({ created_at: '2026-03-05T15:00:00Z', correct: false }),
        row({ created_at: '2026-02-20T14:59:59Z' }), // 2026-02-20: ngoài cửa sổ
        row({ created_at: '2026-02-20T15:00:00Z' }), // 2026-02-21: ngày đầu của cửa sổ
        row({ created_at: '2026-03-06T15:00:00Z' }), // 2026-03-07: tương lai
        row({ created_at: '2027-01-01T00:00:00Z' }), // tương lai xa
        row({ created_at: '2020-01-01T00:00:00Z' }), // quá cũ
      ],
    });
    const body = await ok({ cookie: await kid() });
    const by = Object.fromEntries(body.days.map((d) => [d.date, d]));
    expect(body.days[0].date).toBe('2026-02-21');
    expect(body.days[13].date).toBe('2026-03-06');
    expect(by['2026-03-05'].questions).toBe(1);
    expect(by['2026-03-06'].questions).toBe(2);
    expect(by['2026-03-06'].correct).toBe(1);
    expect(by['2026-02-21'].questions).toBe(1);
    expect(body.totalQuestions).toBe(4);
    expect(body.days.reduce((s, d) => s + d.questions, 0)).toBe(4);
  });

  it('STA-08: mỗi ngày questions, correct, accuracy = round(correct×100/questions), games là số game khác nhau; mọi giá trị nguyên và trong khoảng', async () => {
    db({
      attempts: [
        row({ game: 'math', correct: true }), row({ game: 'math', correct: true }), row({ game: 'memory', correct: false }), // hôm nay: 2/3
        row({ game: 'code', correct: false, created_at: atDay(1) }), row({ game: 'code', correct: false, created_at: atDay(1) }), // hôm qua: 0/2
        row({ game: 'logic', correct: true, created_at: atDay(2) }), row({ game: 'logic', correct: false, created_at: atDay(2) }), row({ game: 'daily', correct: false, created_at: atDay(2) }), // 1/3
        row({ game: 'reading', correct: true, created_at: atDay(3) }), // 1/1
      ],
    });
    const body = await ok();
    const d = (n) => body.days[13 - n];
    expect(d(0)).toMatchObject({ questions: 3, correct: 2, accuracy: 67, games: 2 });
    expect(d(1)).toMatchObject({ questions: 2, correct: 0, accuracy: 0, games: 1 });
    expect(d(2)).toMatchObject({ questions: 3, correct: 1, accuracy: 33, games: 2 });
    expect(d(3)).toMatchObject({ questions: 1, correct: 1, accuracy: 100, games: 1 });
    expect(d(4)).toMatchObject({ questions: 0, accuracy: null, games: 0 });
    for (const x of body.days) {
      for (const k of ['questions', 'correct', 'points', 'games']) expect(Number.isInteger(x[k]), `${x.date}.${k}`).toBe(true);
      expect(x.correct).toBeGreaterThanOrEqual(0);
      expect(x.correct).toBeLessThanOrEqual(x.questions);
      if (x.accuracy !== null) {
        expect(Number.isInteger(x.accuracy)).toBe(true);
        expect(x.accuracy).toBeGreaterThanOrEqual(0);
        expect(x.accuracy).toBeLessThanOrEqual(100);
      }
    }
  });

  it('STA-09: points = correct×10 (7 đúng → 70, 0 đúng → 0), totalPoints và totalQuestions là tổng 14 ngày; cắt 10000 mỗi ngày', async () => {
    db({ attempts: [...many(7, { correct: true }), ...many(2, { correct: false }), ...many(3, { correct: false, created_at: atDay(1) }), ...many(4, { created_at: atDay(5) })] });
    let body = await ok();
    expect(body.days[13]).toMatchObject({ questions: 9, correct: 7, points: 70 });
    expect(body.days[12]).toMatchObject({ questions: 3, correct: 0, points: 0 });
    expect(body.days[8]).toMatchObject({ points: 40 });
    expect(body.totalPoints).toBe(110);
    expect(body.totalQuestions).toBe(16);
    expect(body.days.reduce((s, d) => s + d.points, 0)).toBe(body.totalPoints);
    // Một ngày 1001 dòng đúng: 10010 bị cắt còn 10000 (như scoreOf).
    db({ attempts: many(1001, { correct: true }) });
    body = await ok();
    expect(body.days[13].points).toBe(10000);
    expect(body.days[13].questions).toBe(1001);
    expect(body.totalPoints).toBe(10000);
    expect(body.totalPoints).toBeLessThanOrEqual(140000);
    for (const d of body.days) expect(d.points).toBeLessThanOrEqual(10000);
  });

  it('STA-10: streak đếm ngày liên tiếp từ hôm nay (hay từ hôm qua nếu hôm nay trống), ngày trống ở giữa làm đứt', async () => {
    const cases = [
      [[0, 1, 2], 3],
      [[1, 2], 2],
      [[2], 0],
      [[2, 3, 4], 0],
      [[0], 1],
      [[1], 1],
      [[0, 1, 3], 2],
      [[0, 2, 3], 1],
      [[1, 3, 4], 1],
      [[], 0],
      [Array.from({ length: 14 }, (_, i) => i), 14],
      [Array.from({ length: 13 }, (_, i) => i + 1), 13],
    ];
    for (const [days, expected] of cases) {
      db({ attempts: days.map((n) => row({ created_at: atDay(n), correct: n % 2 === 0 })) });
      expect((await ok()).streak, `ngày có dòng: ${days.join(',')}`).toBe(expected);
    }
  });

  it('STA-11: byGame luôn đủ tám khóa (game chưa chơi là 0) và tổng bằng totalQuestions', async () => {
    db({});
    let body = await ok();
    expect(Object.keys(body.byGame).sort()).toEqual([...GAMES].sort());
    for (const g of GAMES) expect(body.byGame[g]).toBe(0);
    db({ attempts: [...many(3, { game: 'math' }), ...many(2, { game: 'reading', created_at: atDay(4) }), row({ game: 'code', correct: false, created_at: atDay(9) })] });
    body = await ok();
    expect(body.byGame).toEqual({ math: 3, memory: 0, science: 0, daily: 0, logic: 0, code: 1, reading: 2, battle: 0 });
    expect(Object.values(body.byGame).reduce((a, b) => a + b, 0)).toBe(body.totalQuestions);
    expect(body.totalQuestions).toBe(6);
  });

  it('STA-12: đọc đúng 5000 dòng thì truncated true; ít hơn thì false', async () => {
    db({ attempts: many(5000) });
    let body = await ok();
    expect(body.truncated).toBe(true);
    expect(body.totalQuestions).toBe(5000);
    db({ attempts: many(4999) });
    body = await ok();
    expect(body.truncated).toBe(false);
    db({ attempts: [] });
    expect((await ok()).truncated).toBe(false);
  });
});

// ---------- STA-13..17: đầu ra và lỗi ----------
describe('API /api/stats: đầu ra và lỗi', () => {
  it('STA-13: phản hồi chỉ có các khóa đã nêu, không lộ trường thừa của Supabase, tên bé hay created_at thô', async () => {
    db({ attempts: [row({ display_name: 'Ken-Secret-Name' }), row({ created_at: atDay(2), correct: false, game: 'logic' })] });
    const res = await stats();
    const text = await res.text();
    const body = JSON.parse(text);
    expect(Object.keys(body).sort()).toEqual(['byGame', 'days', 'streak', 'totalPoints', 'totalQuestions', 'truncated']);
    for (const d of body.days) {
      expect(Object.keys(d).sort()).toEqual(['accuracy', 'correct', 'date', 'games', 'points', 'questions']);
      expect(d.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      for (const k of ['questions', 'correct', 'points', 'games']) expect(Number.isInteger(d[k]) && d[k] >= 0, `${d.date}.${k}`).toBe(true);
      expect(d.accuracy === null || (Number.isInteger(d.accuracy) && d.accuracy >= 0)).toBe(true);
    }
    for (const n of [body.streak, body.totalPoints, body.totalQuestions]) expect(Number.isInteger(n) && n >= 0).toBe(true);
    expect(typeof body.truncated).toBe('boolean');
    for (const bad of ['answer', 'secret-answer-42', 'params', 'skill', 'template', 'error_code', 'transpose_sign', 'time_ms', 'hint_used', 'profile_id', 'row-id-1', 'Ken-Secret-Name', 'created_at', KID_ID, '.123456']) {
      expect(text, bad).not.toContain(bad);
    }
  });

  it('STA-14: dòng có game lạ, created_at hỏng hay correct không phải boolean bị bỏ qua, không làm lỗi', async () => {
    db({
      attempts: [
        row({ game: 'chess' }),
        row({ game: 1 }),
        row({ game: null }),
        row({ game: '__proto__' }),
        row({ created_at: 'not-a-date' }),
        row({ created_at: null }),
        row({ created_at: 12345 }),
        row({ correct: 'yes' }),
        row({ correct: 1 }),
        row({ correct: null }),
        null,
        'row',
        42,
        row({ game: 'science', correct: true }), // dòng duy nhất hợp lệ
      ],
    });
    const res = await stats();
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.totalQuestions).toBe(1);
    expect(body.byGame.science).toBe(1);
    expect(body.days[13]).toMatchObject({ questions: 1, correct: 1, points: 10, games: 1 });
    expect(body.streak).toBe(1);
  });

  it('STA-15: Supabase lỗi 4xx/5xx, fetch ném lỗi hay JSON hỏng thì 502 thông báo chung, không lộ nội dung lỗi, URL, khóa, mã hồ sơ (cả trong console)', async () => {
    const logged = spyConsole();
    const cases = {
      500: { status: 500 },
      503: { status: 503 },
      401: { status: 401 },
      404: { status: 404 },
      network: { throwErr: new Error('connect ECONNREFUSED fake-project.supabase.co sb_secret_fake secret detail') },
      brokenJson: { raw: '{"game": "math", secret detail' },
    };
    for (const [name, opts] of Object.entries(cases)) {
      db(opts);
      const res = await stats();
      expect(res.status, name).toBe(502);
      const text = await res.text();
      expect(typeof JSON.parse(text).error, name).toBe('string');
      for (const s of SECRETS) expect(text, `${name}: ${s}`).not.toContain(s);
    }
    const all = logged();
    for (const s of SECRETS) expect(all, `console: ${s}`).not.toContain(s);
    expect(all).not.toContain('https://');
  });

  it('STA-16: mọi phản hồi (200, 401, 502, 503) có no-store, application/json, nosniff; route khai báo force-dynamic', async () => {
    const check = (res, name) => {
      expect(res.headers.get('Cache-Control'), name).toContain('no-store');
      expect(res.headers.get('Content-Type'), name).toContain('application/json');
      expect(res.headers.get('X-Content-Type-Options'), name).toBe('nosniff');
    };
    db({ attempts: many(1) });
    check(await stats(), '200');
    check(await stats({ cookie: '' }), '401');
    check(await stats({ env: { ...FAKE_ENV, SUPABASE_URL: '' } }), '503');
    db({ status: 500 });
    check(await stats(), '502');
    const route = 'app/api/stats/route.ts';
    expect(existsSync(ROOT + route), `${route} phải tồn tại`).toBe(true);
    const text = readFileSync(ROOT + route, 'utf8');
    expect(text).toMatch(/export const dynamic\s*=\s*['"]force-dynamic['"]/);
    expect(text).toMatch(/export const GET\b|export (async )?function GET\b/);
    expect(text).not.toMatch(/export (const|async function|function) (POST|PUT|PATCH|DELETE)\b/);
    expect(text).not.toMatch(/revalidate\s*=\s*[1-9]/);
  });

  it('STA-17: bé A không đọc được dữ liệu bé B qua tham số, header hay cookie sửa mã', async () => {
    const attempts = [...many(3, { game: 'math' }), ...many(5, { game: 'science', profile_id: OTHER_ID }), row({ profile_id: OTHER_ID, game: 'code', created_at: atDay(3) })];
    const f = db({ attempts });
    const a = await ok();
    expect(a.totalQuestions).toBe(3);
    expect(a.byGame).toMatchObject({ math: 3, science: 0, code: 0 });
    const withParam = await ok({ path: `/api/stats?profile_id=${OTHER_ID}&id=${OTHER_ID}`, headers: { 'X-Profile-Id': OTHER_ID } });
    expect(withParam).toEqual(a);
    // Cookie của A nhưng phần mã đổi thành B: sai chữ ký nên 401.
    const own = (await kid()).replace('kl_kid=', '');
    const forged = `kl_kid=${OTHER_ID}.${own.split('.').slice(1).join('.')}`;
    f.mockClear();
    const res = await stats({ cookie: forged });
    expect(res.status).toBe(401);
    expect(f).not.toHaveBeenCalled();
    // Hai cookie kl_kid cùng lúc: chỉ ra số liệu của A hoặc 401, không bao giờ của B.
    const both = await stats({ cookie: `${await kid()}; kl_kid=${own.replace(KID_ID, OTHER_ID)}` });
    if (both.status === 200) expect((await both.json()).byGame.science).toBe(0);
    else expect(both.status).toBe(401);
    // Bé B có cookie hợp lệ thì thấy số liệu của chính B.
    const b = await ok({ cookie: await kid(OTHER_ID) });
    expect(b.totalQuestions).toBe(6);
    expect(b.byGame.science).toBe(5);
    expect(b.byGame.math).toBe(0);
  });
});

// ---------- STA-31..36: trang admin ----------
const adminForm = (fields) =>
  new Request(`${ORIGIN}/admin`, { method: 'POST', headers: { Origin: ORIGIN, 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(fields).toString() });
const adminCookie = async () => cookieFrom(await handleAdminPost({ request: adminForm({ action: 'login', password: 'test-password-123' }), env: FAKE_ENV }), 'kl_admin');
const adminGet = (path, cookie, env = FAKE_ENV) => handleAdminGet({ request: new Request(`${ORIGIN}${path}`, { headers: cookie ? { Cookie: cookie } : {} }), env });
const PROFILE = { id: KID_ID, display_name: '<b>Ken</b>', grade: 7, color: 'mint', failed_attempts: 0, locked_until: null };
const OTHER_PROFILE = { id: OTHER_ID, display_name: 'Aya', grade: 8, color: 'pink', failed_attempts: 0, locked_until: null };

// Lấy phần trong của phần tử có data-testid (cân bằng thẻ cùng tên).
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
const dayIds = (html) => [...new Set([...html.matchAll(/data-testid="stats-day-(\d{4}-\d{2}-\d{2})"/g)].map((m) => m[1]))];

describe('admin: biểu đồ từng bé', () => {
  it('STA-31: /admin?kid=<uuid> không có cookie kl_admin hợp lệ thì trang đăng nhập 401, không đọc kid_attempts; thiếu ADMIN_PASSWORD thì 503', async () => {
    const f = db({ attempts: many(3), profiles: [PROFILE] });
    const forged = `kl_admin=${Math.floor(Date.now() / 1000) + 99999}.abc`;
    const expired = (await adminCookie()).replace(/kl_admin=\d+/, 'kl_admin=1000');
    for (const [name, cookie] of Object.entries({ none: '', forged, expired, kidCookie: await kid() })) {
      for (const path of [`/admin?kid=${KID_ID}`, '/admin?kid=../etc', '/admin?kid=']) {
        const res = await adminGet(path, cookie);
        expect(res.status, `${name} ${path}`).toBe(401);
        const html = await res.text();
        expect(html, name).toContain('type="password"');
        expect(html, name).not.toContain('stats-chart');
        expect(html, name).not.toContain('Ken');
      }
    }
    expect(f).not.toHaveBeenCalled();
    const res = await adminGet(`/admin?kid=${KID_ID}`, await adminCookie(), { ...FAKE_ENV, ADMIN_PASSWORD: 'short' });
    expect(res.status).toBe(503);
    expect(f).not.toHaveBeenCalled();
  });

  it('STA-32: đã đăng nhập admin thì trang tiếng Việt có tên bé (escape), biểu đồ 14 ngày, bảng chữ, chuỗi ngày, tổng điểm, số câu theo game, liên kết Quay lại', async () => {
    db({
      profiles: [PROFILE, OTHER_PROFILE],
      attempts: [
        row({ game: 'math', correct: true }), row({ game: 'memory', correct: true }), row({ game: 'memory', correct: false }), // hôm nay 3 câu, 2 đúng
        row({ game: 'math', correct: true, created_at: atDay(1) }), // hôm qua 1 câu đúng
        row({ game: 'science', profile_id: OTHER_ID }), // của bé khác, không được lẫn vào
      ],
    });
    const res = await adminGet(`/admin?kid=${KID_ID}`, await adminCookie());
    expect(res.status).toBe(200);
    expect(res.headers.get('Content-Type')).toContain('text/html');
    const html = await res.text();
    expect(html).toContain('lang="vi"');
    expect(html).toContain('&lt;b&gt;Ken&lt;/b&gt;');
    expect(html).not.toContain('<b>Ken</b>');
    expect(html).not.toContain('Aya');
    expect(html).toContain('data-testid="stats-chart"');
    expect(dayIds(html)).toEqual(Array.from({ length: 14 }, (_, i) => addDays(TODAY, i - 13)));
    const today = textOf(elementOf(html, `stats-day-${TODAY}`));
    expect(today).toMatch(/\b3\b/);
    expect(today).toMatch(/\b20\b/);
    expect(textOf(elementOf(html, 'stats-streak'))).toMatch(/\b2\b/);
    expect(textOf(elementOf(html, 'stats-total'))).toMatch(/\b30\b/);
    const games = Object.fromEntries(GAMES.map((g) => [g, elementOf(html, `stats-game-${g}`)]));
    for (const g of GAMES) expect(games[g], `stats-game-${g}`).not.toBeNull();
    expect(textOf(games.math)).toMatch(/\b2\b/);
    expect(textOf(games.memory)).toMatch(/\b2\b/);
    expect(textOf(games.science)).toMatch(/\b0\b/);
    expect(html).not.toContain('data-testid="stats-empty"');
    // Bảng chữ: ngày, số câu, số đúng, tỉ lệ đúng, điểm, số game.
    expect(html).toMatch(/<table[\s\S]*<caption[\s\S]*<\/caption>/);
    expect(html).toContain('scope="col"');
    expect(html).toContain('scope="row"');
    expect(html).toContain('67%');
    for (const h of ['Ngày', 'Số câu', 'Số đúng', 'Tỉ lệ đúng', 'Điểm', 'Số game']) expect(html, h).toContain(h);
    expect(html).toMatch(/<a [^>]*href="\/admin"[^>]*>\s*(Quay lại|← Hồ sơ các bé)/); // SKL-07: đường dẫn "← Hồ sơ các bé"

  });

  it('STA-40: ô tổng số câu và tỉ lệ đúng 14 ngày, chú thích cột hôm nay, nhãn tách số; không có khi chưa có kết quả', async () => {
    db({
      profiles: [PROFILE],
      attempts: [
        row({ game: 'math', correct: true }), row({ game: 'memory', correct: true }), row({ game: 'memory', correct: false }),
        row({ game: 'math', correct: true, created_at: atDay(1) }),
      ],
    });
    const html = await (await adminGet(`/admin?kid=${KID_ID}`, await adminCookie())).text();
    expect(textOf(elementOf(html, 'stats-questions'))).toMatch(/\b4\b/);
    expect(textOf(elementOf(html, 'stats-accuracy'))).toMatch(/\b75\s*%/);
    expect(textOf(elementOf(html, 'stats-streak'))).toMatch(/[a-zà-ỹ]\s+2\s/i);
    expect(html).toMatch(/hôm nay/i);
    const f = db({ profiles: [PROFILE], attempts: [] });
    const empty = await (await adminGet(`/admin?kid=${KID_ID}`, await adminCookie())).text();
    expect(empty).not.toContain('data-testid="stats-questions"');
    expect(empty).not.toContain('data-testid="stats-accuracy"');
    expect(f.mock.calls.length).toBe(7); // Sửa 12/2026 (AUD-08): một cho nhật ký truy cập; (SAV-16): hai truy vấn cho Brain Battle; (MAP-15): một cho bản đồ
  });

  it('STA-32: chưa có kết quả thì có stats-empty bằng tiếng Việt thân thiện', async () => {
    db({ profiles: [PROFILE], attempts: [] });
    const res = await adminGet(`/admin?kid=${KID_ID}`, await adminCookie());
    expect(res.status).toBe(200);
    const html = await res.text();
    const empty = elementOf(html, 'stats-empty');
    expect(empty, 'phải có stats-empty').not.toBeNull();
    expect(textOf(empty).length).toBeGreaterThan(10);
    expect(textOf(empty)).not.toMatch(/lỗi|thất bại|error|failed/i);
    expect(html).toMatch(/<a [^>]*href="\/admin"/);
  });

  it('STA-33: kid không phải UUID thì 400 "Hồ sơ không hợp lệ" và không gọi Supabase; UUID không có hồ sơ thì 404; UUID viết hoa được hạ chữ thường', async () => {
    const f = db({ profiles: [PROFILE], attempts: many(2) });
    const cookie = await adminCookie();
    const bad = ['', 'abc', '../', '../../etc/passwd', "' or 1=1", `${KID_ID}' or '1'='1`, `${KID_ID}x`, `${KID_ID}&profile_id=eq.${OTHER_ID}`, 'a'.repeat(500), '%00', '<script>alert(1)</script>', `${KID_ID},${OTHER_ID}`];
    for (const kidParam of bad) {
      const res = await adminGet(`/admin?kid=${encodeURIComponent(kidParam)}`, cookie);
      expect(res.status, JSON.stringify(kidParam)).toBe(400);
      const html = await res.text();
      expect(html).toContain('Hồ sơ không hợp lệ');
      expect(html).not.toContain('<script>alert');
    }
    const multi = await adminGet(`/admin?kid=${KID_ID}&kid=${OTHER_ID}`, cookie);
    expect(multi.status).toBe(400);
    expect(f).not.toHaveBeenCalled();
    // UUID hợp lệ nhưng không có hồ sơ.
    const none = await adminGet(`/admin?kid=${OTHER_ID}`, cookie);
    expect(none.status).toBe(404);
    expect(await none.text()).not.toContain('Ken');
    // UUID viết hoa vẫn là UUID: vào truy vấn dưới dạng chữ thường.
    f.mockClear();
    const upper = await adminGet(`/admin?kid=${KID_ID.toUpperCase()}`, cookie);
    expect(upper.status).toBe(200);
    expect(f.mock.calls.length).toBeGreaterThan(0);
    for (const [u] of f.mock.calls) expect(u).not.toMatch(/[A-F]{2}/);
    for (const c of f.mock.calls) expect(decodeURIComponent(c[0])).toContain(`eq.${KID_ID}`);
  });

  it('STA-34: truy vấn admin chỉ GET: kid_profiles lấy id,display_name của đúng hồ sơ, kid_attempts như STA-04; Supabase lỗi thì 502 không lộ lỗi', async () => {
    const f = db({ profiles: [PROFILE, OTHER_PROFILE], attempts: [...many(2), ...many(2, { profile_id: OTHER_ID })] });
    const cookie = await adminCookie();
    const res = await adminGet(`/admin?kid=${KID_ID}`, cookie);
    expect(res.status).toBe(200);
    for (const call of f.mock.calls) {
      expect((call[1]?.method ?? 'GET').toUpperCase()).toBe('GET');
      expect(call[1]?.body).toBeUndefined();
      expect(call[0].toLowerCase()).not.toContain(OTHER_ID);
    }
    const tables = f.mock.calls.map((c) => new URL(c[0]).pathname.split('/').pop()).sort();
    expect(tables).toEqual(['kid_access', 'kid_attempts', 'kid_attempts', 'kid_attempts', 'kid_battles', 'kid_profiles', 'kid_progress']); // SKL-03: biểu đồ kỹ năng; Sửa 12/2026 (SAV-16): hai truy vấn cho Brain Battle; (MAP-15): bản đồ
    const prof = urlOf(f.mock.calls.find((c) => c[0].includes('/kid_profiles')));
    expect(prof.searchParams.get('select')).toBe('id,display_name');
    expect(prof.searchParams.get('id')).toBe(`eq.${KID_ID}`);
    const att = urlOf(attemptsCalls(f)[0]);
    expect(att.searchParams.get('select')).toBe('game,correct,created_at');
    expect(att.searchParams.getAll('profile_id')).toEqual([`eq.${KID_ID}`]);
    expect(att.searchParams.get('limit')).toBe('5000');
    expect(att.searchParams.get('order')).toBe('created_at.desc');
    expect(att.searchParams.getAll('created_at').map((c) => Date.parse(c.replace(' ', '+').replace(/^gte\./, '')))).toContain(Date.parse('2026-02-20T00:00:00+09:00'));
    // Lỗi: 502 trang thông báo chung.
    const logged = spyConsole();
    for (const opts of [{ status: 500 }, { throwErr: new Error('boom sb_secret_fake secret detail') }]) {
      db({ profiles: [PROFILE], ...opts });
      const bad = await adminGet(`/admin?kid=${KID_ID}`, cookie);
      expect(bad.status).toBe(502);
      const html = await bad.text();
      for (const s of ['sb_secret_fake', 'fake-project', 'secret detail', 'relation', 'boom']) expect(html).not.toContain(s);
    }
    // Hồ sơ đọc được nhưng kid_attempts lỗi.
    mockFetch((url) => (url.includes('/kid_attempts') ? jsonRes({ message: 'secret detail' }, 500) : jsonRes([PROFILE])));
    const half = await adminGet(`/admin?kid=${KID_ID}`, cookie);
    expect(half.status).toBe(502);
    expect(await half.text()).not.toContain('secret detail');
    expect(logged()).not.toContain('sb_secret_fake');
  });

  it('STA-35: trang biểu đồ không JavaScript, không tài nguyên ngoài, giá trị nguyên, escape, đủ ADMIN_HEADERS, có bảng chữ thay thế', async () => {
    db({ profiles: [{ ...PROFILE, display_name: '<script>alert(1)</script>"' }], attempts: [...many(5), ...many(2, { correct: false, created_at: atDay(3) })] });
    const res = await adminGet(`/admin?kid=${KID_ID}`, await adminCookie());
    expect(res.status).toBe(200);
    expect(res.headers.get('Cache-Control')).toBe('no-store');
    expect(res.headers.get('X-Robots-Tag')).toContain('noindex');
    expect(res.headers.get('Content-Security-Policy')).toBe("default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'");
    expect(res.headers.get('Content-Security-Policy')).toBe(ADMIN_HEADERS['Content-Security-Policy']);
    expect(res.headers.get('X-Frame-Options')).toBe('DENY');
    expect(res.headers.get('Referrer-Policy')).toBe('no-referrer');
    expect(res.headers.get('X-Content-Type-Options')).toBe('nosniff');
    const html = await res.text();
    expect(html).not.toMatch(/<script|<link|<img|<iframe|<canvas|<object|<embed/i);
    expect(html).not.toMatch(/\son[a-z]+\s*=/i);
    expect(html).not.toMatch(/\b(src|srcset)\s*=/i);
    expect(html).not.toMatch(/https?:\/\//i);
    expect(html).toContain('&lt;script&gt;');
    const chart = elementOf(html, 'stats-chart');
    expect(chart, 'phải có stats-chart').not.toBeNull();
    expect(chart).not.toMatch(/NaN|undefined|Infinity/);
    for (const m of chart.matchAll(/\b(?:height|width)\s*[:=]\s*"?(-?[\d.]+)/g)) expect(Number.isInteger(Number(m[1])), `kích thước cột phải là số nguyên: ${m[0]}`).toBe(true);
    expect(html).toMatch(/<table[\s\S]*<caption/);
    expect(html).toContain('scope="col"');
    expect(html).toContain('scope="row"');
    expect(html).toMatch(/aria-hidden="true"/);
  });

  it('STA-36: danh sách /admin có liên kết GET "Xem tiến bộ" tới /admin?kid=<mã> cho mỗi bé, không thêm form hay nút ghi; tạo, đổi PIN, xóa vẫn như cũ', async () => {
    db({ profiles: [PROFILE, OTHER_PROFILE, { ...OTHER_PROFILE, id: '"><script>x</script>' }] });
    const cookie = await adminCookie();
    const res = await adminGet('/admin', cookie);
    expect(res.status).toBe(200);
    const html = await res.text();
    for (const id of [KID_ID, OTHER_ID]) expect(html).toMatch(new RegExp(`<a [^>]*href="/admin\\?kid=${id}"[^>]*>[^<]*Xem tiến bộ`));
    expect(html.match(/Xem tiến bộ/g)).toHaveLength(3);
    expect(html).not.toContain('<script>x</script>');
    // Mỗi hồ sơ đúng ba form (đổi PIN, sửa hồ sơ theo LVL-03, xóa) cộng form tạo hồ sơ và form đặt lại mã PIN bố mẹ (GGL-17).
    expect(html.match(/<form\b/g)).toHaveLength(3 * 3 + 2);
    expect(html.match(/<button\b/g)).toHaveLength(3 * 3 + 2);
    const f = mockFetch(() => new Response(null, { status: 204 }));
    expect((await handleAdminPost({ request: new Request(`${ORIGIN}/admin`, { method: 'POST', headers: { Origin: ORIGIN, 'Content-Type': 'application/x-www-form-urlencoded', Cookie: cookie }, body: new URLSearchParams({ action: 'reset_pin', id: KID_ID, pin: '97531' }).toString() }), env: FAKE_ENV })).status).toBe(303);
    expect((await handleAdminPost({ request: new Request(`${ORIGIN}/admin`, { method: 'POST', headers: { Origin: ORIGIN, 'Content-Type': 'application/x-www-form-urlencoded', Cookie: cookie }, body: new URLSearchParams({ action: 'delete', id: KID_ID }).toString() }), env: FAKE_ENV })).status).toBe(303);
    expect(f.mock.calls.map((c) => c[1].method)).toEqual(['PATCH', 'DELETE']);
  });
});

// ---------- STA-37..39: bảo mật và không lộ dữ liệu ----------
const src = (rel) => {
  expect(existsSync(ROOT + rel), `${rel} phải tồn tại`).toBe(true);
  return readFileSync(ROOT + rel, 'utf8');
};
const NEW_FILES = ['lib/server/stats.ts', 'app/api/stats/route.ts', 'app/progress/page.tsx', 'components/Progress.tsx'];

describe('bảo mật và không lộ dữ liệu', () => {
  it('STA-37: không thêm hạ tầng: không thư viện biểu đồ, migration, biến môi trường, cookie hay khóa localStorage mới; lib/game không đọc Supabase', () => {
    const files = Object.fromEntries(NEW_FILES.map((f) => [f, src(f)]));
    const pkg = JSON.parse(readFileSync(ROOT + 'package.json', 'utf8'));
    const deps = Object.keys({ ...pkg.dependencies, ...pkg.devDependencies });
    expect(deps.filter((d) => /chart|d3|recharts|victory|plotly|echarts|nivo|visx|uplot|graph/i.test(d))).toEqual([]);
    expect(readdirSync(ROOT + 'supabase/migrations').sort()).toEqual(['0001_init.sql', '0002_grant_service_role.sql', '0003_memory_game.sql', '0004_science_daily.sql', '0005_logic_code.sql', '0006_reading.sql', '0007_expert_tier.sql', '0008_companion_icons.sql', '0009_stickers_spelling.sql', '0010_tier_five.sql', '0011_save_all.sql', '0012_battle_subjects.sql', '0013_adventure_map.sql', '0014_homes.sql', '0015_open_signup.sql', '0016_companion_names.sql', '0017_duel.sql', '0018_access_log.sql', '0019_kid_levels.sql']); // Sửa 12/2026: GGL-24 thêm 0015; STK-15/QVT-24 thêm 0009, MHA-11 thêm 0010, SAV-01 thêm 0011, BTL-28 thêm 0012, MAP-11 thêm 0013
    const vars = [...readFileSync(ROOT + '.env.example', 'utf8').matchAll(/^([A-Z][A-Z0-9_]+)=/gm)].map((m) => m[1]).sort();
    expect(vars).toEqual(['ADMIN_PASSWORD', 'FAMILY_CODE', 'SESSION_SECRET', 'SUPABASE_SECRET_KEY', 'SUPABASE_URL']);
    expect(readFileSync(ROOT + 'wrangler.jsonc', 'utf8')).not.toMatch(/STATS|CHART/i);
    const ALLOWED_ENV = new Set(['SUPABASE_URL', 'SUPABASE_SECRET_KEY', 'SESSION_SECRET', 'ADMIN_PASSWORD', 'FAMILY_CODE']);
    for (const [name, text] of Object.entries(files)) {
      for (const m of text.matchAll(/\b(?:process\.env|env)\.([A-Z][A-Z0-9_]+)/g)) expect(ALLOWED_ENV.has(m[1]), `${name}: biến ${m[1]}`).toBe(true);
      expect(text, name).not.toMatch(/localStorage|sessionStorage|document\.cookie|indexedDB/);
      expect(text, name).not.toMatch(/NEXT_PUBLIC_|PUBLIC_[A-Z]/);
      for (const m of text.matchAll(/\bkl_[a-z_]+/g)) expect(m[0], `${name}: cookie/khóa mới`).toBe('kl_kid');
    }
    for (const dir of ['app/api/attempts', 'app/api/reviews', 'app/api/session']) {
      for (const f of readdirSync(ROOT + dir, { recursive: true }).filter((x) => /\.ts$/.test(x))) expect(readFileSync(`${ROOT}${dir}/${f}`, 'utf8'), `${dir}/${f}`).not.toMatch(/stats/i);
    }
    for (const f of readdirSync(ROOT + 'lib/game')) expect(readFileSync(`${ROOT}lib/game/${f}`, 'utf8'), `lib/game/${f}`).not.toMatch(/kid_attempts|sbJson|supabase|\bfetch\s*\(/i);
  });

  it('STA-38: lib/server/stats có server-only, supabaseConfig/sbJson, không select=*; Progress và app/progress không import lib/server và không API nguy hiểm', () => {
    const server = src('lib/server/stats.ts');
    expect(server).toMatch(/import\s+['"]server-only['"]/);
    expect(server).toMatch(/supabaseConfig/);
    expect(server).toMatch(/sbJson/);
    expect(server).not.toMatch(/select=\*|select=%2A/);
    expect(server).not.toMatch(/\bkid_(reviews|profiles)\b/);
    expect(server).not.toMatch(/method:\s*['"](POST|PUT|PATCH|DELETE)/);
    expect(server).toMatch(/readKid/);
    const route = src('app/api/stats/route.ts');
    expect(route).toMatch(/handleStats/);
    expect(route).not.toMatch(/SUPABASE|SESSION_SECRET|ADMIN_PASSWORD|sb_secret/);
    const adm = readFileSync(ROOT + 'lib/server/admin.ts', 'utf8');
    expect(adm).toMatch(/UUID_RE/);
    expect(adm).not.toMatch(/select=\*/);
    for (const f of ['components/Progress.tsx', 'app/progress/page.tsx']) {
      const t = src(f);
      expect(t, f).not.toMatch(/lib\/server|server-only/);
      expect(t, f).not.toMatch(/dangerouslySetInnerHTML|innerHTML|\beval\s*\(|new Function|document\.write/);
      for (const m of t.matchAll(/process\.env(?:\.([A-Z_]+))?/g)) expect(m[1] ?? '', `${f}: process.env`).toMatch(/^NEXT_PUBLIC_/);
    }
  });

  it('STA-39: phản hồi và console của /api/stats không có IP, User-Agent, header request, tên bé hay mã hồ sơ; không Set-Cookie; không đọc kid_profiles', async () => {
    const logged = spyConsole();
    const f = db({ attempts: [row({ display_name: 'Ken-Secret-Name' })], profiles: [PROFILE] });
    const headers = { 'User-Agent': 'FakeBrowser/9.9 (kid-device)', 'X-Forwarded-For': '203.0.113.7', 'CF-Connecting-IP': '198.51.100.9', 'X-Real-IP': '203.0.113.8', Referer: 'https://kids.example.test/progress?x=1' };
    const res = await stats({ headers });
    expect(res.status).toBe(200);
    expect(res.headers.get('Set-Cookie')).toBeNull();
    const text = await res.text();
    db({ status: 500 });
    const bad = await stats({ headers });
    expect(bad.status).toBe(502);
    expect(bad.headers.get('Set-Cookie')).toBeNull();
    const all = `${text}\n${await bad.text()}\n${logged()}`;
    for (const s of ['203.0.113', '198.51.100', 'FakeBrowser', 'kid-device', 'Ken', KID_ID, 'x=1']) expect(all, s).not.toContain(s);
    const unauth = await stats({ cookie: '', headers });
    expect(unauth.headers.get('Set-Cookie')).toBeNull();
    for (const call of f.mock.calls) {
      expect(new URL(call[0]).pathname).not.toMatch(/kid_profiles/);
      const sent = JSON.stringify(call[1]?.headers ?? {});
      for (const s of ['203.0.113', '198.51.100', 'FakeBrowser']) expect(sent).not.toContain(s);
    }
  });
});
