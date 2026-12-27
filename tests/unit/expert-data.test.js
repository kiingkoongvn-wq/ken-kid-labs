// EXP-26..29, EXP-42: migration 0007, API /api/attempts nhận tier 1–4, thống kê không vỡ, bề mặt dữ liệu cá nhân không đổi.
//
// Hợp đồng cho implementer:
//   supabase/migrations/0007_expert_tier.sql (bỏ chú thích `--`) chỉ gồm hai câu lệnh:
//     alter table public.kid_attempts drop constraint if exists kid_attempts_tier_check;
//     alter table public.kid_attempts add constraint kid_attempts_tier_check check (tier between 1 and 4);
//   lib/server/progress.ts: zod `tier` đổi `.max(3)` thành `.max(4)`; mọi quy tắc khác không đổi.
//   lib/server/stats.ts, .env.example, wrangler.jsonc, supabase/migrations/0001..0006: KHÔNG đổi.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { FAKE_ENV, KID_ID, OTHER_ID, mockFetch, jsonRes, req } from '../helpers/fake.js';
import { handleAttempts } from '../../lib/server/progress.ts';
import { handleStats } from '../../lib/server/stats.ts';
import { signKid } from '../../lib/server/profiles.ts';
import { addDays } from '../../lib/game/schedule.ts';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => readFileSync(new URL(p, ROOT), 'utf8');
const MIG = new URL('supabase/migrations/', ROOT);
const files = () => readdirSync(MIG).filter((f) => f.endsWith('.sql')).sort();
const sha = (p) => createHash('sha256').update(readFileSync(new URL(p, ROOT))).digest('hex').slice(0, 16);
const stripComments = (sql) => sql.replace(/--[^\n]*/g, '');
const statements = (sql) => stripComments(sql).split(';').map((x) => x.replace(/\s+/g, ' ').trim().toLowerCase()).filter(Boolean);
const kid = async (id = KID_ID) => `kl_kid=${await signKid(FAKE_ENV, id)}`;

describe('migration 0007', () => {
  it('EXP-26: 0007_expert_tier.sql tồn tại, đứng sau 0006_reading.sql, và (bỏ chú thích --) chỉ gồm drop constraint if exists rồi add constraint between 1 and 4', () => {
    expect(existsSync(new URL('0007_expert_tier.sql', MIG))).toBe(true);
    const list = files();
    expect(list.indexOf('0007_expert_tier.sql')).toBe(list.indexOf('0006_reading.sql') + 1);
    expect(list.slice(list.indexOf('0007_expert_tier.sql'))).toEqual(['0007_expert_tier.sql', '0008_companion_icons.sql', '0009_stickers_spelling.sql', '0010_tier_five.sql', '0011_save_all.sql', '0012_battle_subjects.sql', '0013_adventure_map.sql', '0014_homes.sql', '0015_open_signup.sql', '0016_companion_names.sql', '0017_duel.sql', '0018_access_log.sql', '0019_kid_levels.sql']); // ICO-01 thêm 0008; Sửa 12/2026: DAU-11 thêm 0017; GGL-24 thêm 0015, STK-15/QVT-24 thêm 0009, MHA-11 thêm 0010, SAV-01 thêm 0011, BTL-28 thêm 0012, MAP-11 thêm 0013
    expect(statements(read('supabase/migrations/0007_expert_tier.sql'))).toEqual([
      'alter table public.kid_attempts drop constraint if exists kid_attempts_tier_check',
      'alter table public.kid_attempts add constraint kid_attempts_tier_check check (tier between 1 and 4)',
    ]);
  });

  it('EXP-26: 0007 không tắt RLS, không tạo policy, không grant cho anon/authenticated/public, không đổi cột, không nhắc kid_profiles, kid_reviews hay ràng buộc game; chỉ tác động public.kid_attempts', () => {
    expect(existsSync(new URL('0007_expert_tier.sql', MIG))).toBe(true);
    const code = stripComments(read('supabase/migrations/0007_expert_tier.sql')).toLowerCase();
    expect(code).not.toMatch(/disable row level security|no force row level security/);
    expect(code).not.toContain('create policy');
    expect(code).not.toMatch(/\bgrant\b/);
    expect(code).not.toMatch(/\b(anon|authenticated)\b/);
    expect(code).not.toMatch(/\b(add|drop|alter)\s+column\b/);
    expect(code).not.toMatch(/kid_profiles|kid_reviews|game/);
    const tables = [...code.matchAll(/\b(?:alter|create|drop|truncate)\s+table\s+(?:if\s+(?:not\s+)?exists\s+)?(?:only\s+)?([\w.]+)/g)].map((x) => x[1]);
    expect(tables.length).toBeGreaterThan(0);
    expect(tables.filter((t) => t !== 'public.kid_attempts')).toEqual([]);
    expect(code).not.toMatch(/\b(insert|update|delete)\b/);
  });

  it('EXP-27: 0001..0006 không bị sửa (băm cố định); 0001 vẫn có check (tier between 1 and 3) và ràng buộc game cũ; 0006 vẫn đúng PRG-18; không file nào trong 0001..0006 chứa between 1 and 4', () => {
    const GOLD = {
      '0001_init.sql': 'c634f481d0ab1d6e',
      '0002_grant_service_role.sql': '42acf71a61008b11',
      '0003_memory_game.sql': '129752c4fe032661',
      '0004_science_daily.sql': '7042e1a05ced59d6',
      '0005_logic_code.sql': '0f15a7f63b7ff570',
      '0006_reading.sql': '390ef653bdd27e2c',
    };
    for (const [f, h] of Object.entries(GOLD)) {
      expect(sha(`supabase/migrations/${f}`), f).toBe(h);
      expect(read(`supabase/migrations/${f}`).toLowerCase(), f).not.toContain('between 1 and 4');
    }
    expect(read('supabase/migrations/0001_init.sql').toLowerCase()).toContain('check (tier between 1 and 3)');
    expect(read('supabase/migrations/0001_init.sql').toLowerCase()).toMatch(/check\s*\(\s*game\s+in\s*\(\s*'math'\s*\)\s*\)/);
    expect(read('supabase/migrations/0006_reading.sql').toLowerCase()).toContain("check (game in ('math', 'memory', 'science', 'daily', 'logic', 'code', 'reading'))");
    expect(existsSync(new URL('0007_expert_tier.sql', MIG)), 'có 0007 để phép thử có nghĩa').toBe(true);
  });

  it('EXP-27: ràng buộc tier bản cuối là 0007 (between 1 and 4), 0001 là bản đầu; 3 bảng vẫn bật RLS, không policy, thu hồi quyền anon/authenticated, khóa ngoại on delete cascade, ràng buộc answer, time_ms, skill giữ nguyên', () => {
    const list = files();
    expect(list).toContain('0007_expert_tier.sql');
    const sql = list.map((f) => readFileSync(new URL(f, MIG), 'utf8')).join('\n').toLowerCase();
    const withTier = list.filter((f) => /check\s*\(\s*tier\s+between/i.test(readFileSync(new URL(f, MIG), 'utf8')));
    expect(withTier[0]).toBe('0001_init.sql');
    expect(withTier.slice(1)).toEqual(['0007_expert_tier.sql', '0010_tier_five.sql']); // Sửa 12/2026 (MHA-11)
    for (const t of ['kid_profiles', 'kid_attempts', 'kid_reviews']) {
      expect(sql).toContain(`alter table public.${t} enable row level security`);
      expect(sql).toContain(`revoke all on table public.${t} from anon, authenticated`);
      expect(sql).not.toMatch(new RegExp(`grant[^;]*public\\.${t}[^;]*to[^;]*\\b(anon|authenticated|public)\\b`));
    }
    expect(sql).not.toContain('create policy');
    // Sửa 12/2026: 0009 thêm kid_stickers và kid_spelling, cũng xóa theo hồ sơ (STK-15, QVT-24): 2 → 4; 0011 thêm hai bảng (SAV-01): 4 → 6.
    expect((sql.match(/references public\.kid_profiles\s*\(id\)\s*on delete cascade/g) || []).length).toBe(10); // Sửa 12/2026: DAU-11 thêm 3 khóa ngoại ở 0017: 6 → 9; AUD-05 thêm một ở 0018: 10
    for (const c of ['check (char_length(answer) <= 40)', 'check (time_ms between 0 and 3600000)', "check (skill ~ '^[a-z0-9_.]{1,40}$')"]) expect(sql).toContain(c);
  });
});

// ---------- API /api/attempts ----------
const att = (over = {}) => ({
  game: 'science',
  skill: 'science.life',
  template: 'science.q',
  tier: 4,
  params: { q: 3, pick: 1, ok: 1 },
  answer: '1',
  correct: true,
  error_code: null,
  step: null,
  time_ms: 5000,
  hint_used: false,
  ...over,
});
const logic4 = (over = {}) => att({ game: 'logic', skill: 'logic.deduction', template: 'logic.t4', params: { s: 77, checks: 2, hint: 0 }, answer: '2', ...over });
const code4 = (over = {}) => att({ game: 'code', skill: 'code.expert', template: 'code.t4', params: { x: 3, y: 4, n: 1 }, answer: '3,4', ...over });
const reading3 = (over = {}) => att({ game: 'reading', skill: 'reading.space', template: 'reading.inference', tier: 3, params: { p: 2, q: 3, pick: 1, ok: 1 }, answer: '1', ...over });
const math = (over = {}) => att({ game: 'math', skill: 'eq.both', template: 'eq.both', tier: 2, params: { a: 3, b: -5 }, step: 1, answer: '2x=2', correct: false, error_code: 'transpose_sign', ...over });

function supabase({ fail = false, reviews = [] } = {}) {
  return mockFetch((url, init) => {
    if (fail) return jsonRes({ code: '42P01', message: 'relation "kid_attempts" does not exist, secret detail' }, 500);
    if (init.method === 'POST') return new Response(null, { status: 201 });
    return jsonRes(reviews);
  });
}
const post = async (attempts, cookie) => handleAttempts(req('/api/attempts', { method: 'POST', body: { attempts }, cookie: cookie ?? (await kid()) }), FAKE_ENV);
const inserted = (f) => JSON.parse(f.mock.calls.find(([url, init]) => url.endsWith('/rest/v1/kid_attempts') && init.method === 'POST')[1].body);

describe('API /api/attempts với tier 1–4', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('EXP-28: kết quả tier 4 của science, logic, code trả 200 và Supabase nhận dòng có tier 4', async () => {
    const f = supabase();
    const res = await post([att(), logic4(), code4()]);
    expect(res.status).toBe(200);
    const rows = inserted(f);
    expect(rows.map((r) => [r.game, r.tier])).toEqual([['science', 4], ['logic', 4], ['code', 4]]);
    expect(rows.every((r) => r.profile_id === KID_ID)).toBe(true);
    expect(rows[2]).toMatchObject({ skill: 'code.expert', template: 'code.t4', params: { x: 3, y: 4, n: 1 }, answer: '3,4' });
  });

  it('EXP-28: kết quả reading với tier 3 trả 200 và được ghi tier 3; tier 1–4 đều được nhận', async () => {
    let f = supabase();
    expect((await post([reading3()])).status).toBe(200);
    expect(inserted(f)[0]).toMatchObject({ game: 'reading', tier: 3, skill: 'reading.space' });
    for (const tier of [1, 2, 3, 4]) {
      f = supabase();
      expect((await post([att({ tier })])).status, `tier ${tier}`).toBe(200);
      expect(inserted(f)[0].tier).toBe(tier);
    }
  });

  // Sửa 12/2026 (MHA-11): tier 5 (Chuyên gia) nay hợp lệ, 6 trở lên bị từ chối.
  it('EXP-28: tier là 0, 6, −1, 2.5, "4", null, thiếu hay true thì 400 và không gọi Supabase; tier 4 hợp lệ thì được nhận', async () => {
    let f = supabase();
    expect((await post([att()])).status).toBe(200);
    for (const bad of [0, 6, -1, 2.5, '4', null, true, false, 10, 4.0001, [4], {}]) {
      f = supabase();
      const res = await post([att(), att({ tier: bad })]);
      expect(res.status, `tier ${JSON.stringify(bad)}`).toBe(400);
      expect(f, `tier ${JSON.stringify(bad)}`).not.toHaveBeenCalled();
    }
    f = supabase();
    const { tier: _omit, ...noTier } = att();
    expect((await post([att(), noTier])).status).toBe(400);
    expect(f).not.toHaveBeenCalled();
  });

  it('EXP-28: các quy tắc khác của PRG-02 giữ nguyên với tier 4 (answer quá dài, params > 8 khóa, game sai, params không nguyên): cả lô 400, không gọi Supabase', async () => {
    const bad = [
      att({ answer: '1'.repeat(41) }),
      att({ params: Object.fromEntries(Array.from({ length: 9 }, (_, i) => [`k${i}`, i])) }),
      att({ params: { q: 1.5 } }),
      att({ params: { Q: 1 } }),
      att({ game: 'chess' }),
      att({ skill: 'SCIENCE LIFE' }),
      att({ time_ms: 3600001 }),
      att({ step: 3 }),
      code4({ answer: '9'.repeat(41) }),
      logic4({ params: { s: 10001, checks: 1, hint: 0 } }),
    ];
    for (const b of bad) {
      const f = supabase();
      const res = await post([att(), b]);
      expect(res.status, JSON.stringify(b)).toBe(400);
      expect(f).not.toHaveBeenCalled();
    }
    // Tầng 4 hợp lệ trong cùng lô vẫn bị từ chối vì một dòng lỗi (cả lô).
    const f = supabase();
    expect((await post([att(), logic4(), code4(), att({ tier: 6 })])).status).toBe(400);
    expect(f).not.toHaveBeenCalled();
    // Tối đa 20 kết quả: 20 dòng tier 4 được nhận, 21 thì 400.
    const f2 = supabase();
    expect((await post(Array.from({ length: 20 }, () => att()))).status).toBe(200);
    expect(inserted(f2)).toHaveLength(20);
    const f3 = supabase();
    expect((await post(Array.from({ length: 21 }, () => att()))).status).toBe(400);
    expect(f3).not.toHaveBeenCalled();
  });

  it('EXP-28: lô chỉ có science, logic, code ở tầng 4 hay reading B3 không có request nào tới kid_reviews (PRG-11); lô trộn với math thì chỉ skill của math vào kid_reviews', async () => {
    const f = supabase();
    expect((await post([att(), logic4(), code4(), reading3()])).status).toBe(200);
    expect(f.mock.calls.filter(([url]) => String(url).includes('kid_reviews'))).toHaveLength(0);
    expect(f).toHaveBeenCalledTimes(1);

    const g = supabase();
    expect((await post([math(), att(), logic4(), code4(), reading3()])).status).toBe(200);
    const reviewCalls = g.mock.calls.filter(([url]) => String(url).includes('kid_reviews'));
    expect(reviewCalls.length).toBeGreaterThan(0);
    const upsert = reviewCalls.find(([, init]) => init.method === 'POST');
    expect(JSON.parse(upsert[1].body).map((r) => r.skill)).toEqual(['eq.both']);
    expect(JSON.stringify(g.mock.calls.map(([url]) => url))).not.toMatch(/science\.life|logic\.deduction|code\.expert|reading\.space/);
  });

  it('EXP-28: Supabase lỗi thì 502 với thông báo chung, không lộ nội dung lỗi hay khóa (PRG-09), cả với kết quả tầng 4; hồ sơ lấy từ cookie, bỏ qua profile_id trong body', async () => {
    const f = supabase({ fail: true });
    const res = await post([att(), logic4(), code4()]);
    expect(res.status).toBe(502);
    const text = await res.text();
    for (const s of ['secret detail', 'relation', 'sb_secret_fake', 'fake-project', KID_ID, '42P01']) expect(text, s).not.toContain(s);
    expect(f).toHaveBeenCalled();
    const g = supabase();
    expect((await post([att({ profile_id: OTHER_ID }), code4({ profile_id: OTHER_ID })])).status).toBe(200);
    const rows = inserted(g);
    expect(rows.every((r) => r.profile_id === KID_ID)).toBe(true);
    expect(JSON.stringify(rows)).not.toContain(OTHER_ID);
    // Không có phiên thì 401 như cũ, kể cả với tầng 4.
    const h = supabase();
    expect((await handleAttempts(req('/api/attempts', { method: 'POST', body: { attempts: [att()] } }), FAKE_ENV)).status).toBe(401);
    expect(h).not.toHaveBeenCalled();
  });
});

// ---------- thống kê ----------
describe('thống kê với kết quả tầng 4 và B3', () => {
  const NOW = new Date('2026-03-05T03:00:00Z');
  const TODAY = '2026-03-05';
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(NOW);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });
  const at = (n) => `${addDays(TODAY, -n)}T03:00:00.123456+00:00`;
  const row = (over = {}) => ({ game: 'science', correct: true, created_at: at(0), tier: 4, ...over });

  it('EXP-29: /api/stats chỉ chọn ba cột game, correct, created_at (không đọc tier); dòng science, logic, code, reading ở tầng 4 hay B3 được tính vào ngày và game tương ứng, không đổi số liệu của dòng tầng 1–3', async () => {
    const rows = [
      row({ game: 'science', tier: 4, correct: true }),
      row({ game: 'logic', tier: 4, correct: false }),
      row({ game: 'code', tier: 4, correct: true }),
      row({ game: 'code', tier: 4, correct: true, created_at: at(1) }),
      row({ game: 'reading', tier: 3, correct: true, created_at: at(1) }),
      row({ game: 'science', tier: 2, correct: true, created_at: at(2) }),
      row({ game: 'logic', tier: 1, correct: false, created_at: at(2) }),
    ];
    const f = mockFetch(() => jsonRes(rows));
    const res = await handleStats(req('/api/stats', { cookie: await kid() }), FAKE_ENV);
    expect(res.status).toBe(200);
    const url = decodeURIComponent(String(f.mock.calls[0][0]));
    expect(url).toContain('select=game,correct,created_at');
    expect(url).not.toMatch(/select=[^&]*tier/);
    const body = await res.json();
    expect(body.days).toHaveLength(14);
    expect(Object.keys(body).sort()).toEqual(['byGame', 'days', 'streak', 'totalPoints', 'totalQuestions', 'truncated']);
    const day = (n) => body.days.find((d) => d.date === addDays(TODAY, -n));
    expect(day(0)).toMatchObject({ questions: 3, correct: 2, accuracy: 67, points: 20, games: 3 });
    expect(day(1)).toMatchObject({ questions: 2, correct: 2, accuracy: 100, points: 20, games: 2 });
    expect(day(2)).toMatchObject({ questions: 2, correct: 1, accuracy: 50, points: 10, games: 2 });
    expect(body.byGame).toMatchObject({ science: 2, logic: 2, code: 2, reading: 1, math: 0, memory: 0, daily: 0 });
    expect(body.totalQuestions).toBe(7);
    expect(body.streak).toBe(3);
    expect(JSON.stringify(body)).not.toMatch(/tier|sb_secret_fake|fake-project/);
  });
});

// ---------- bề mặt dữ liệu cá nhân ----------
describe('bề mặt dữ liệu cá nhân không đổi', () => {
  const memStorage = () => {
    const m = new Map();
    return { map: m, getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
  };
  const kidId = '11111111-2222-4333-8444-555555555555';

  it('EXP-42: localStorage sau khi chơi tầng 4 và B3 chỉ có bốn khóa kl_science_, kl_logic_, kl_code_, kl_reading_ kèm mã hồ sơ; giá trị chỉ là số, khóa chủ đề cố định và mảng id đoạn văn', async () => {
    const sci = await import('../../lib/game/science.ts');
    const lgl = await import('../../lib/game/logiclab.ts');
    const cq = await import('../../lib/game/codequest.ts');
    const rd = await import('../../lib/game/reading.ts');
    const st = memStorage();
    const b3 = rd.passagesOf('space', 3)[0];
    expect(b3, 'có đoạn B3 thật').toBeTruthy();
    let p = sci.loadProgress(st, kidId);
    p = sci.afterStation(p, 'life', 3, { correct: 9, total: 10, stars: 2, wrongIds: [] });
    p = sci.afterStation(p, 'life', 4, { correct: 10, total: 10, stars: 3, wrongIds: [] });
    sci.saveProgress(st, kidId, p);
    lgl.saveProgress(st, kidId, lgl.afterPuzzle({ unlocked: 3, stars: [3, 2, 1, 0] }, 3, { solved: true, hint: false, stars: 3 }));
    cq.saveProgress(st, kidId, cq.afterSession({ unlocked: 3, stars: [3, 2, 1, 0] }, 3, { correct: 5, total: 5, stars: 3 }));
    let r = rd.loadProgress(st, kidId);
    r = rd.afterSession(r, { topic: 'space', level: 3, passage: { id: b3.id } }, { correct: 4, total: 4, stars: 3 });
    rd.saveProgress(st, kidId, r);

    expect([...st.map.keys()].sort()).toEqual([`kl_code_${kidId}`, `kl_logic_${kidId}`, `kl_reading_${kidId}`, `kl_science_${kidId}`]);
    for (const k of st.map.keys()) expect(k).toMatch(/^kl_(science|logic|code|reading)_[0-9a-f-]{36}$/);
    const topics = ['life', 'matter', 'earth_space', 'body', 'energy'];
    const sciVal = JSON.parse(st.map.get(`kl_science_${kidId}`));
    for (const [t, v] of Object.entries(sciVal)) {
      expect(topics).toContain(t);
      expect(Object.keys(v).sort()).toEqual(['stars', 'unlocked']);
      expect([1, 2, 3, 4]).toContain(v.unlocked);
      expect(v.stars).toHaveLength(4);
      expect(v.stars.every((x) => Number.isInteger(x) && x >= 0 && x <= 3)).toBe(true);
    }
    for (const g of ['logic', 'code']) {
      const v = JSON.parse(st.map.get(`kl_${g}_${kidId}`));
      expect(Object.keys(v).sort(), g).toEqual(['stars', 'unlocked']);
      expect(v.unlocked, g).toBe(4);
      expect(v.stars, g).toHaveLength(4);
    }
    const rv = JSON.parse(st.map.get(`kl_reading_${kidId}`));
    expect(Object.keys(rv).sort()).toEqual(['read', 'topics']);
    for (const t of Object.values(rv.topics)) {
      expect(Object.keys(t).sort()).toEqual(['stars', 'unlocked']);
      expect(t.stars).toHaveLength(3);
    }
    expect(rv.read).toEqual([b3.id]);
    const everything = [...st.map.entries()].flat().join('\n');
    expect(everything).not.toMatch(/display_name|\bpin\b|family|2468|fake-family-code|\bken\b|\baya\b|\bname\b/i);
    expect(everything).not.toContain(b3.title);
  });

  it('EXP-42: content/ vẫn chỉ có memory.json, science.json, reading.json; SEC-09, SEC-12 quét cả phần mới (không http, www., ://, <, >)', () => {
    const files = readdirSync(new URL('content/', ROOT)).sort();
    // Sửa 12/2026: thêm spelling.json của Quái Vật Tiếng Việt (QVT-01), cũng được quét như các file khác.
    // Sửa tiếp (MHA-08, MHA-19, MHA-22): ba file của mùa 2.
    expect(files).toEqual(['memory-concepts.json', 'memory.json', 'reading.json', 'science-5.json', 'science-elementary.json', 'science.json', 'spelling-2.json', 'spelling.json']);
    const bad = /http|www\.|:\/\/|[<>]/i;
    const strings = (v) => (typeof v === 'string' ? [v] : Array.isArray(v) ? v.flatMap(strings) : v && typeof v === 'object' ? Object.entries(v).flatMap(([k, x]) => [k, ...strings(x)]) : []);
    const sci = JSON.parse(read('content/science.json'));
    const rdg = JSON.parse(read('content/reading.json'));
    // Phần mới có mặt (để phép thử có nghĩa) và sạch.
    expect(Object.values(sci).every((t) => Array.isArray(t['4']) && t['4'].length >= 14)).toBe(true);
    expect(Object.values(rdg).every((t) => Array.isArray(t['3']) && t['3'].length >= 4)).toBe(true);
    for (const f of files) expect(strings(JSON.parse(read(`content/${f}`))).filter((s) => bad.test(s)), f).toEqual([]);
  });

  it('EXP-42: lib/game/* (kể cả tiers.ts) không import từ lib/server/ và không nhắc biến môi trường bí mật (SEC-06, SEC-07); .env.example và wrangler.jsonc không đổi', () => {
    const SECRET_NAMES = /SUPABASE_SECRET_KEY|ADMIN_PASSWORD|SESSION_SECRET|FAMILY_CODE|service_role/;
    const game = readdirSync(new URL('lib/game/', ROOT)).filter((f) => /\.tsx?$/.test(f));
    expect(game).toEqual(expect.arrayContaining(['tiers.ts', 'science.ts', 'logiclab.ts', 'codequest.ts', 'reading.ts']));
    for (const f of game) {
      const text = read(`lib/game/${f}`);
      expect(text, f).not.toMatch(/lib\/server|from ['"]\.\.\/server/);
      expect(text, f).not.toMatch(SECRET_NAMES);
      expect(text, f).not.toMatch(/\beval\s*\(|new Function\s*\(/);
    }
    expect(sha('.env.example')).toBe('b4390eda1d6b34e6');
    expect(sha('wrangler.jsonc')).toBe('321cbae9719aecdd');
    const tracked = execFileSync('git', ['ls-files', '--cached'], { cwd: ROOT }).toString().split('\n');
    expect(tracked).toContain('.env.example');
    expect(existsSync(new URL('supabase/migrations/0007_expert_tier.sql', ROOT)), 'migration mới có mặt').toBe(true);
  });
});
