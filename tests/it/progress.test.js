// (Giai đoạn Expert: PRG-02/17/19 chấp nhận tier 1–4, xem tests/unit/expert-api.test.js cho EXP-28/29.)
// PRG-01..04, PRG-06, PRG-07, PRG-09, PRG-11, PRG-12, PRG-15, PRG-17, PRG-19: ghi kết quả và lịch ôn qua API.
import { describe, it, expect, vi } from 'vitest';
import { FAKE_ENV, KID_ID, OTHER_ID, mockFetch, jsonRes, req } from '../helpers/fake.js';
import { handleAttempts, handleReviews } from '../../lib/server/progress.ts';
import { signKid } from '../../lib/server/profiles.ts';
import { tokyoToday, addDays } from '../../lib/game/schedule.ts';
import { readFileSync, readdirSync } from 'node:fs';

const kid = async () => `kl_kid=${await signKid(FAKE_ENV, KID_ID)}`;
const attempt = (over = {}) => ({
  game: 'math',
  skill: 'eq.both',
  template: 'eq.both',
  tier: 2,
  params: { a: 3, b: -5, c: 1, d: 7 },
  step: 1,
  answer: '2x=2',
  correct: false,
  error_code: 'transpose_sign',
  time_ms: 41000,
  hint_used: false,
  ...over,
});

// Kết quả một ván Memory Match (MEM-15).
const memory = (over = {}) => ({
  game: 'memory',
  skill: 'memory.planets',
  template: 'memory.pairs',
  tier: 1,
  params: { pairs: 6, turns: 9, stars: 2 },
  answer: '9',
  correct: true,
  error_code: null,
  step: null,
  time_ms: 45000,
  ...over,
});

// Kết quả một trạm Science Quiz (SCI-12) và các câu Daily Challenge (DLY-12).
const science = (over = {}) => ({
  game: 'science',
  skill: 'science.life',
  template: 'science.q',
  tier: 2,
  params: { q: 4, pick: 1, ok: 1 },
  answer: '1',
  correct: true,
  error_code: null,
  step: null,
  time_ms: 8000,
  hint_used: false,
  ...over,
});
const daily = (over = {}) => ({
  game: 'daily',
  skill: 'daily.math',
  template: 'neg.add',
  tier: 1,
  params: { n: 1 },
  answer: '-7',
  correct: true,
  error_code: null,
  step: null,
  time_ms: 5000,
  ...over,
});
const dailyDeck = () => [
  daily(),
  daily({ skill: 'daily.science', template: 'science.q', tier: 2, params: { n: 2, q: 7, pick: 3 }, answer: '3' }),
  daily({ params: { n: 3 }, template: 'neg.mul', answer: '12', correct: false }),
  daily({ skill: 'daily.science', template: 'science.q', tier: 2, params: { n: 4, q: 0, pick: 0 }, answer: '0' }),
  daily({ skill: 'daily.logic', template: 'daily.logic', params: { n: 5, kind: 4 }, answer: '-250', correct: false }),
];

// Kết quả một câu đố Logic Lab (LGL-15) và một câu Code Quest (CQ-15).
const logic = (over = {}) => ({
  game: 'logic',
  skill: 'logic.deduction',
  template: 'logic.t2',
  tier: 2,
  params: { s: 1234, checks: 2, hint: 0 },
  answer: '2',
  correct: true,
  error_code: null,
  step: null,
  time_ms: 95000,
  hint_used: false,
  ...over,
});
const code = (over = {}) => ({
  game: 'code',
  skill: 'code.loop',
  template: 'code.t2',
  tier: 2,
  params: { x: 3, y: 4, n: 1 },
  answer: '3,4',
  correct: false,
  error_code: null,
  step: null,
  time_ms: 12000,
  hint_used: false,
  ...over,
});

// Kết quả một câu STEM Reading (RDG-15).
const reading = (over = {}) => ({
  game: 'reading',
  skill: 'reading.space',
  template: 'reading.detail',
  tier: 1,
  params: { p: 2, q: 1, pick: 3, ok: 1 },
  answer: '3',
  correct: true,
  error_code: null,
  step: null,
  time_ms: 9000,
  hint_used: false,
  ...over,
});
const readingSet = () => [
  reading(),
  reading({ template: 'reading.vocabulary', params: { p: 2, q: 2, pick: 0, ok: 0 }, answer: '0', correct: false }),
  reading({ template: 'reading.inference', params: { p: 2, q: 3, pick: 1, ok: 1 }, answer: '1' }),
  reading({ template: 'reading.reasoning', params: { p: 2, q: 4, pick: 2, ok: 1 }, answer: '2' }),
];

function supabase({ reviews = [], fail = false } = {}) {
  return mockFetch((url, init) => {
    if (fail) return jsonRes({ code: '42P01', message: 'relation "kid_attempts" does not exist, secret detail' }, 500);
    if (init.method === 'POST') return new Response(null, { status: 201 });
    return jsonRes(reviews);
  });
}

describe('ghi kết quả', () => {
  it('PRG-01: ghi các dòng mang profile_id từ cookie, bỏ qua profile_id trong body', async () => {
    const f = supabase();
    const body = { attempts: [attempt({ profile_id: OTHER_ID }), attempt({ correct: true, error_code: null, step: null, answer: '6' })] };
    const res = await handleAttempts(req('/api/attempts', { method: 'POST', body, cookie: await kid() }), FAKE_ENV);
    expect(res.status).toBe(200);
    const insert = f.mock.calls.find(([url, init]) => url.endsWith('/rest/v1/kid_attempts') && init.method === 'POST');
    const rows = JSON.parse(insert[1].body);
    expect(rows).toHaveLength(2);
    for (const r of rows) expect(r.profile_id).toBe(KID_ID);
    expect(rows[0]).toMatchObject({ skill: 'eq.both', error_code: 'transpose_sign', time_ms: 41000, tier: 2 });
  });

  it('PRG-02: một kết quả sai định dạng hoặc quá 20 kết quả thì 400, không ghi gì', async () => {
    const f = supabase();
    const cookie = await kid();
    const bad = [
      attempt({ game: 'chess' }),
      attempt({ skill: 'EQ BOTH' }),
      attempt({ template: 'x'.repeat(41) }),
      attempt({ tier: 6 }), // sửa ở giai đoạn Expert (EXP-28) và mùa 2 (MHA-11): tier 1–5 hợp lệ, 6 trở lên bị từ chối
      attempt({ answer: '1'.repeat(41) }),
      attempt({ correct: 'yes' }),
      attempt({ error_code: 'DROP TABLE' }),
      attempt({ step: 3 }),
      attempt({ time_ms: -1 }),
      attempt({ time_ms: 3600001 }),
      attempt({ params: { a: 1.5 } }),
      attempt({ params: Object.fromEntries(Array.from({ length: 9 }, (_, i) => [`k${i}`, i])) }),
    ];
    for (const a of bad) {
      const res = await handleAttempts(req('/api/attempts', { method: 'POST', body: { attempts: [attempt(), a] }, cookie }), FAKE_ENV);
      expect(res.status, JSON.stringify(a)).toBe(400);
    }
    const many = await handleAttempts(req('/api/attempts', { method: 'POST', body: { attempts: Array.from({ length: 21 }, () => attempt()) }, cookie }), FAKE_ENV);
    expect(many.status).toBe(400);
    const empty = await handleAttempts(req('/api/attempts', { method: 'POST', body: { attempts: [] }, cookie }), FAKE_ENV);
    expect(empty.status).toBe(400);
    expect(f).not.toHaveBeenCalled();
  });

  it('PRG-02: game là math hoặc memory; kết quả memory hợp lệ được ghi với game memory', async () => {
    const f = supabase();
    const cookie = await kid();
    const res = await handleAttempts(req('/api/attempts', { method: 'POST', body: { attempts: [attempt(), memory()] }, cookie }), FAKE_ENV);
    expect(res.status).toBe(200);
    const insert = f.mock.calls.find(([url, init]) => url.endsWith('/rest/v1/kid_attempts') && init.method === 'POST');
    const rows = JSON.parse(insert[1].body);
    expect(rows.map((r) => r.game)).toEqual(['math', 'memory']);
    expect(rows[1]).toMatchObject({ profile_id: KID_ID, skill: 'memory.planets', template: 'memory.pairs', answer: '9', step: null, error_code: null });
  });

  it('PRG-12: game khác math và memory (quiz, Memory, rỗng, thiếu) thì 400, không gọi Supabase', async () => {
    const f = supabase();
    const cookie = await kid();
    for (const game of ['quiz', 'Memory', 'MEMORY', '', ' memory', 'memory ', '<script>', null, 1]) {
      const res = await handleAttempts(req('/api/attempts', { method: 'POST', body: { attempts: [memory({ game })] }, cookie }), FAKE_ENV);
      expect(res.status, JSON.stringify(game)).toBe(400);
    }
    const { game: _omit, ...noGame } = memory();
    expect((await handleAttempts(req('/api/attempts', { method: 'POST', body: { attempts: [noGame] }, cookie }), FAKE_ENV)).status).toBe(400);
    expect(f).not.toHaveBeenCalled();
    // Danh sách cho phép đúng là math và memory: memory hợp lệ thì được nhận.
    const ok = await handleAttempts(req('/api/attempts', { method: 'POST', body: { attempts: [memory()] }, cookie }), FAKE_ENV);
    expect(ok.status).toBe(200);
  });

  it('PRG-02: game là science hoặc daily thì kết quả hợp lệ được ghi đúng game, skill, params và hint_used', async () => {
    const f = supabase();
    const cookie = await kid();
    const res = await handleAttempts(req('/api/attempts', { method: 'POST', body: { attempts: [science({ hint_used: true }), ...dailyDeck()].slice(0, 6) }, cookie }), FAKE_ENV);
    expect(res.status).toBe(200);
    const insert = f.mock.calls.find(([url, init]) => url.endsWith('/rest/v1/kid_attempts') && init.method === 'POST');
    const rows = JSON.parse(insert[1].body);
    expect(rows.map((r) => r.game)).toEqual(['science', 'daily', 'daily', 'daily', 'daily', 'daily']);
    expect(rows[0]).toMatchObject({ profile_id: KID_ID, skill: 'science.life', template: 'science.q', tier: 2, params: { q: 4, pick: 1, ok: 1 }, answer: '1', hint_used: true, step: null, error_code: null });
    expect(rows[1]).toMatchObject({ profile_id: KID_ID, skill: 'daily.math', params: { n: 1 }, answer: '-7' });
  });

  it('PRG-12: game ngoài math, memory, science, daily (Science, Daily, SCIENCE, quiz, rỗng) thì 400, không gọi Supabase', async () => {
    const f = supabase();
    const cookie = await kid();
    for (const game of ['Science', 'SCIENCE', 'Daily', 'DAILY', 'quiz', ' science', 'daily ', 'science;daily', 'daily\n', '', '<script>', null, 0]) {
      for (const base of [science, daily]) {
        const res = await handleAttempts(req('/api/attempts', { method: 'POST', body: { attempts: [base({ game })] }, cookie }), FAKE_ENV);
        expect(res.status, JSON.stringify(game)).toBe(400);
      }
    }
    expect(f).not.toHaveBeenCalled();
    // Danh sách cho phép gồm cả science và daily: tên đúng thì được nhận.
    for (const ok of [science(), daily()]) expect((await handleAttempts(req('/api/attempts', { method: 'POST', body: { attempts: [ok] }, cookie }), FAKE_ENV)).status, ok.game).toBe(200);
  });

  it('PRG-12: kết quả science và daily hợp lệ được ghi như PRG-01 (profile_id từ cookie, bỏ qua profile_id trong body)', async () => {
    for (const a of [science({ profile_id: OTHER_ID }), daily({ profile_id: OTHER_ID })]) {
      const f = supabase();
      const res = await handleAttempts(req('/api/attempts', { method: 'POST', body: { attempts: [a] }, cookie: await kid() }), FAKE_ENV);
      expect(res.status, a.game).toBe(200);
      const insert = f.mock.calls.find(([url, init]) => url.endsWith('/rest/v1/kid_attempts') && init.method === 'POST');
      const rows = JSON.parse(insert[1].body);
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({ profile_id: KID_ID, game: a.game });
      expect(JSON.stringify(rows)).not.toContain(OTHER_ID);
    }
  });

  it('PRG-15: kết quả mẫu của Science Quiz và Daily Challenge qua kiểm định PRG-02 mà không cần nới giới hạn', async () => {
    const cookie = await kid();
    const samples = [
      science(),
      science({ params: { q: 11, pick: 3, ok: 0 }, answer: '3', correct: false, hint_used: true }),
      ...dailyDeck(),
      daily({ params: { n: 1 }, answer: '-123456789012' }), // đúng 12 ký tự
    ];
    for (const a of samples) {
      const f = supabase();
      const res = await handleAttempts(req('/api/attempts', { method: 'POST', body: { attempts: [a] }, cookie }), FAKE_ENV);
      expect(res.status, JSON.stringify(a)).toBe(200);
      expect(f).toHaveBeenCalled();
    }
    // Khóa params phải khớp ^[a-z]{1,10}$, giá trị nguyên −10000..10000, tối đa 8 khóa: vẫn bị chặn như trước.
    for (const params of [{ Q: 1 }, { q_1: 1 }, { abcdefghijk: 1 }, { q: 1.5 }, { q: 10001 }, { q: -10001 }, { q: '1' }]) {
      const f = supabase();
      const res = await handleAttempts(req('/api/attempts', { method: 'POST', body: { attempts: [science({ params })] }, cookie }), FAKE_ENV);
      expect(res.status, JSON.stringify(params)).toBe(400);
      expect(f).not.toHaveBeenCalled();
    }
  });

  it('PRG-02: game là logic hoặc code thì kết quả hợp lệ được ghi đúng game, skill, template, params và answer', async () => {
    const f = supabase();
    const cookie = await kid();
    const batch = [logic({ hint_used: true, params: { s: 77, checks: 3, hint: 1 }, answer: '3' }), code(), code({ skill: 'code.basic', template: 'code.t1', tier: 1, params: { x: 0, y: 6, n: 5 }, answer: '0,6', correct: true })];
    const res = await handleAttempts(req('/api/attempts', { method: 'POST', body: { attempts: batch }, cookie }), FAKE_ENV);
    expect(res.status).toBe(200);
    const insert = f.mock.calls.find(([url, init]) => url.endsWith('/rest/v1/kid_attempts') && init.method === 'POST');
    const rows = JSON.parse(insert[1].body);
    expect(rows.map((r) => r.game)).toEqual(['logic', 'code', 'code']);
    expect(rows[0]).toMatchObject({ profile_id: KID_ID, skill: 'logic.deduction', template: 'logic.t2', tier: 2, params: { s: 77, checks: 3, hint: 1 }, answer: '3', hint_used: true, step: null, error_code: null });
    expect(rows[1]).toMatchObject({ profile_id: KID_ID, skill: 'code.loop', template: 'code.t2', params: { x: 3, y: 4, n: 1 }, answer: '3,4', correct: false });
    expect(rows[2]).toMatchObject({ skill: 'code.basic', params: { x: 0, y: 6, n: 5 }, answer: '0,6' });
  });

  it('PRG-12: game ngoài math, memory, science, daily, logic, code (Logic, Code, puzzle, rỗng) thì 400, không gọi Supabase', async () => {
    const f = supabase();
    const cookie = await kid();
    for (const game of ['Logic', 'Code', 'LOGIC', 'CODE', 'puzzle', 'quiz', ' logic', 'code ', 'logic;code', 'code\n', '', '<script>', null, 0]) {
      for (const base of [logic, code]) {
        const res = await handleAttempts(req('/api/attempts', { method: 'POST', body: { attempts: [base({ game })] }, cookie }), FAKE_ENV);
        expect(res.status, JSON.stringify(game)).toBe(400);
      }
    }
    expect(f).not.toHaveBeenCalled();
    // Danh sách cho phép gồm cả logic và code: tên đúng thì được nhận.
    for (const ok of [logic(), code()]) expect((await handleAttempts(req('/api/attempts', { method: 'POST', body: { attempts: [ok] }, cookie }), FAKE_ENV)).status, ok.game).toBe(200);
  });

  it('PRG-12: kết quả logic và code hợp lệ được ghi như PRG-01 (profile_id từ cookie, bỏ qua profile_id trong body)', async () => {
    for (const a of [logic({ profile_id: OTHER_ID }), code({ profile_id: OTHER_ID })]) {
      const f = supabase();
      const res = await handleAttempts(req('/api/attempts', { method: 'POST', body: { attempts: [a] }, cookie: await kid() }), FAKE_ENV);
      expect(res.status, a.game).toBe(200);
      const insert = f.mock.calls.find(([url, init]) => url.endsWith('/rest/v1/kid_attempts') && init.method === 'POST');
      const rows = JSON.parse(insert[1].body);
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({ profile_id: KID_ID, game: a.game });
      expect(JSON.stringify(rows)).not.toContain(OTHER_ID);
    }
  });

  it('PRG-17: kết quả mẫu của Logic Lab và Code Quest qua kiểm định PRG-02 mà không cần nới giới hạn', async () => {
    const cookie = await kid();
    const samples = [
      logic(),
      logic({ template: 'logic.t1', tier: 1, params: { s: 9999, checks: 1, hint: 0 }, answer: '1', time_ms: 0 }),
      logic({ template: 'logic.t3', tier: 3, params: { s: 0, checks: 40, hint: 1 }, answer: '40', correct: false, hint_used: true, time_ms: 3600000 }),
      code(),
      code({ skill: 'code.basic', template: 'code.t1', tier: 1, params: { x: 0, y: 0, n: 1 }, answer: '0,0', correct: true }),
      code({ skill: 'code.cond', template: 'code.t3', tier: 3, params: { x: 6, y: 6, n: 5 }, answer: '6,6' }),
    ];
    for (const a of samples) {
      const f = supabase();
      const res = await handleAttempts(req('/api/attempts', { method: 'POST', body: { attempts: [a] }, cookie }), FAKE_ENV);
      expect(res.status, JSON.stringify(a)).toBe(200);
      expect(f).toHaveBeenCalled();
      for (const k of Object.keys(a.params)) expect(k).toMatch(/^[a-z]{1,10}$/);
      expect(a.answer.length).toBeLessThanOrEqual(40);
    }
    // Khóa params phải khớp ^[a-z]{1,10}$, giá trị nguyên −10000..10000, tối đa 8 khóa: vẫn bị chặn như trước.
    for (const params of [{ S: 1 }, { check_s: 1 }, { abcdefghijk: 1 }, { s: 1.5 }, { s: 10001 }, { s: -10001 }, { s: '1' }]) {
      for (const base of [logic, code]) {
        const f = supabase();
        const res = await handleAttempts(req('/api/attempts', { method: 'POST', body: { attempts: [base({ params })] }, cookie }), FAKE_ENV);
        expect(res.status, JSON.stringify(params)).toBe(400);
        expect(f).not.toHaveBeenCalled();
      }
    }
    const f = supabase();
    expect((await handleAttempts(req('/api/attempts', { method: 'POST', body: { attempts: [code({ answer: '1'.repeat(41) })] }, cookie }), FAKE_ENV)).status).toBe(400);
    expect(f).not.toHaveBeenCalled();
  });

  it('PRG-02: game là reading thì kết quả hợp lệ được ghi đúng game, skill, template, tier, params và answer', async () => {
    const f = supabase();
    const cookie = await kid();
    const batch = [...readingSet(), reading({ skill: 'reading.math_logic', tier: 2, template: 'reading.reasoning', params: { p: 0, q: 4, pick: 1, ok: 0 }, answer: '1', correct: false, time_ms: 0 })];
    const res = await handleAttempts(req('/api/attempts', { method: 'POST', body: { attempts: batch }, cookie }), FAKE_ENV);
    expect(res.status).toBe(200);
    const insert = f.mock.calls.find(([url, init]) => url.endsWith('/rest/v1/kid_attempts') && init.method === 'POST');
    const rows = JSON.parse(insert[1].body);
    expect(rows.map((r) => r.game)).toEqual(['reading', 'reading', 'reading', 'reading', 'reading']);
    expect(rows[0]).toMatchObject({ profile_id: KID_ID, skill: 'reading.space', template: 'reading.detail', tier: 1, params: { p: 2, q: 1, pick: 3, ok: 1 }, answer: '3', hint_used: false, step: null, error_code: null });
    expect(rows[1]).toMatchObject({ template: 'reading.vocabulary', correct: false, answer: '0' });
    expect(rows[4]).toMatchObject({ skill: 'reading.math_logic', tier: 2, template: 'reading.reasoning', time_ms: 0 });
  });

  it('PRG-12: game ngoài math, memory, science, daily, logic, code, reading (Reading, read, puzzle, rỗng) thì 400, không gọi Supabase', async () => {
    const f = supabase();
    const cookie = await kid();
    for (const game of ['Reading', 'READING', 'read', 'puzzle', 'quiz', ' reading', 'reading ', 'reading;code', 'reading\n', 'readings', '', '<script>', null, 0]) {
      const res = await handleAttempts(req('/api/attempts', { method: 'POST', body: { attempts: [reading({ game })] }, cookie }), FAKE_ENV);
      expect(res.status, JSON.stringify(game)).toBe(400);
    }
    // Một kết quả sai game trong lô cũng làm cả lô bị từ chối.
    expect((await handleAttempts(req('/api/attempts', { method: 'POST', body: { attempts: [reading(), reading({ game: 'Reading' })] }, cookie }), FAKE_ENV)).status).toBe(400);
    expect(f).not.toHaveBeenCalled();
    // Danh sách cho phép gồm cả reading: tên đúng thì được nhận.
    expect((await handleAttempts(req('/api/attempts', { method: 'POST', body: { attempts: [reading()] }, cookie }), FAKE_ENV)).status).toBe(200);
  });

  it('PRG-12: kết quả reading hợp lệ được ghi như PRG-01 (profile_id từ cookie, bỏ qua profile_id trong body)', async () => {
    const f = supabase();
    const res = await handleAttempts(req('/api/attempts', { method: 'POST', body: { attempts: [reading({ profile_id: OTHER_ID })] }, cookie: await kid() }), FAKE_ENV);
    expect(res.status).toBe(200);
    const insert = f.mock.calls.find(([url, init]) => url.endsWith('/rest/v1/kid_attempts') && init.method === 'POST');
    const rows = JSON.parse(insert[1].body);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ profile_id: KID_ID, game: 'reading' });
    expect(JSON.stringify(rows)).not.toContain(OTHER_ID);
  });

  it('PRG-19: kết quả mẫu của STEM Reading (mọi skill, template, tier) qua kiểm định PRG-02 mà không cần nới giới hạn', async () => {
    const cookie = await kid();
    const samples = [];
    for (const topic of ['space', 'technology', 'body', 'environment', 'math_logic']) {
      for (const type of ['detail', 'vocabulary', 'inference', 'reasoning']) samples.push(reading({ skill: `reading.${topic}`, template: `reading.${type}`, tier: topic.length % 2 ? 1 : 2 }));
    }
    samples.push(reading({ tier: 2, params: { p: 9999, q: 4, pick: 3, ok: 0 }, answer: '3', correct: false, time_ms: 3600000 }));
    for (const a of samples) {
      const f = supabase();
      const res = await handleAttempts(req('/api/attempts', { method: 'POST', body: { attempts: [a] }, cookie }), FAKE_ENV);
      expect(res.status, JSON.stringify(a)).toBe(200);
      expect(f).toHaveBeenCalled();
      expect(a.skill).toMatch(/^[a-z0-9_.]{1,40}$/);
      expect(a.template).toMatch(/^[a-z0-9_.]{1,40}$/);
      for (const k of Object.keys(a.params)) expect(k).toMatch(/^[a-z]{1,10}$/);
    }
    // Khóa params phải khớp ^[a-z]{1,10}$, giá trị nguyên −10000..10000, tối đa 8 khóa; tier 1–4 (EXP-28); vẫn bị chặn như trước.
    const badFields = [
      { params: { P: 1 } },
      { params: { pick_1: 1 } },
      { params: { abcdefghijk: 1 } },
      { params: { p: 1.5 } },
      { params: { p: 10001 } },
      { params: { p: -10001 } },
      { params: { p: '1' } },
      { tier: 6 }, // sửa ở giai đoạn Expert (EXP-28) và mùa 2 (MHA-11): zod chung chấp nhận tier 1–5
      { tier: 0 },
      { skill: 'reading.Space' },
      { template: 'reading detail' },
      { answer: '1'.repeat(41) },
      { time_ms: 3600001 },
    ];
    for (const over of badFields) {
      const f = supabase();
      const res = await handleAttempts(req('/api/attempts', { method: 'POST', body: { attempts: [reading(over)] }, cookie }), FAKE_ENV);
      expect(res.status, JSON.stringify(over)).toBe(400);
      expect(f).not.toHaveBeenCalled();
    }
  });

  it('PRG-03: không có phiên bé thì 401, không gọi Supabase', async () => {
    const f = supabase();
    expect((await handleAttempts(req('/api/attempts', { method: 'POST', body: { attempts: [attempt()] } }), FAKE_ENV)).status).toBe(401);
    expect((await handleReviews(req('/api/reviews'), FAKE_ENV)).status).toBe(401);
    expect(f).not.toHaveBeenCalled();
  });

  it('PRG-04: dòng ghi không chứa IP, User-Agent hay header', async () => {
    const f = supabase();
    const r = req('/api/attempts', {
      method: 'POST',
      body: { attempts: [attempt()] },
      cookie: await kid(),
      headers: { 'CF-Connecting-IP': '203.0.113.9', 'User-Agent': 'Mozilla/5.0 test-agent' },
    });
    await handleAttempts(r, FAKE_ENV);
    const sent = f.mock.calls.map(([, init]) => String(init.body ?? '')).join('\n');
    expect(sent).not.toContain('203.0.113.9');
    expect(sent).not.toContain('test-agent');
    expect(sent).not.toMatch(/"(ip|user_agent|headers)"/);
  });

  it('PRG-04: trong lib/server chỉ access-log.ts đọc CF-Connecting-IP', () => {
    const dir = new URL('../../lib/server/', import.meta.url);
    for (const f of readdirSync(dir).filter((x) => x !== 'access-log.ts')) expect(readFileSync(new URL(f, dir), 'utf8'), f).not.toMatch(/CF-Connecting-IP|x-forwarded-for|user-agent/i);
  });

  it('PRG-06: cập nhật kid_reviews theo lịch ôn, áp lần lượt, chỉ cho hồ sơ trong cookie', async () => {
    const today = tokyoToday();
    const f = supabase({ reviews: [{ skill: 'eq.both', level: 3, due_on: today }] });
    const attempts = [attempt({ correct: true, error_code: null }), attempt({ correct: false }), attempt({ skill: 'neg.add', template: 'neg.add', correct: true, error_code: null, step: null, params: { a: -5, b: 3 } })];
    const res = await handleAttempts(req('/api/attempts', { method: 'POST', body: { attempts }, cookie: await kid() }), FAKE_ENV);
    expect(res.status).toBe(200);
    const read = f.mock.calls.find(([url, init]) => url.includes('/rest/v1/kid_reviews?') && (init.method ?? 'GET') === 'GET');
    expect(decodeURIComponent(read[0])).toContain(`profile_id=eq.${KID_ID}`);
    const upsert = f.mock.calls.find(([url, init]) => url.includes('/rest/v1/kid_reviews') && init.method === 'POST');
    expect(upsert[0]).toContain('on_conflict=profile_id,skill');
    expect(upsert[1].headers.Prefer).toContain('resolution=merge-duplicates');
    const rows = JSON.parse(upsert[1].body);
    const bySkill = Object.fromEntries(rows.map((r) => [r.skill, r]));
    expect(bySkill['eq.both']).toMatchObject({ profile_id: KID_ID, level: 1, due_on: addDays(today, 1) }); // 3 → 4 → sai → 1
    expect(bySkill['neg.add']).toMatchObject({ profile_id: KID_ID, level: 1, due_on: addDays(today, 1) });
  });

  it('PRG-06: đúng nhiều lần trong một ngày chỉ tăng một mức', async () => {
    const today = tokyoToday();
    const f = supabase({ reviews: [{ skill: 'eq.both', level: 2, due_on: today }] });
    const ok = attempt({ correct: true, error_code: null });
    const res = await handleAttempts(req('/api/attempts', { method: 'POST', body: { attempts: [ok, ok, ok] }, cookie: await kid() }), FAKE_ENV);
    expect(res.status).toBe(200);
    const upsert = f.mock.calls.find(([url, init]) => url.includes('/rest/v1/kid_reviews') && init.method === 'POST');
    expect(JSON.parse(upsert[1].body)).toEqual([{ profile_id: KID_ID, skill: 'eq.both', level: 3, due_on: addDays(today, 7) }]);
  });

  it('PRG-11: lô chỉ có memory thì ghi kid_attempts, không request nào tới kid_reviews', async () => {
    const f = supabase();
    const res = await handleAttempts(req('/api/attempts', { method: 'POST', body: { attempts: [memory(), memory({ skill: 'memory.animals', correct: false })] }, cookie: await kid() }), FAKE_ENV);
    expect(res.status).toBe(200);
    expect(f.mock.calls.filter(([url]) => url.includes('/rest/v1/kid_attempts'))).toHaveLength(1);
    expect(f.mock.calls.filter(([url]) => url.includes('kid_reviews'))).toEqual([]);
  });

  it('PRG-11: lô trộn math và memory thì chỉ skill của math được đọc và upsert vào kid_reviews', async () => {
    const today = tokyoToday();
    const f = supabase({ reviews: [] });
    const attempts = [memory(), attempt({ correct: true, error_code: null }), memory({ skill: 'memory.body', correct: false })];
    const res = await handleAttempts(req('/api/attempts', { method: 'POST', body: { attempts }, cookie: await kid() }), FAKE_ENV);
    expect(res.status).toBe(200);
    const insert = f.mock.calls.find(([url, init]) => url.endsWith('/rest/v1/kid_attempts') && init.method === 'POST');
    expect(JSON.parse(insert[1].body)).toHaveLength(3);
    const reads = f.mock.calls.filter(([url, init]) => url.includes('kid_reviews?') && (init.method ?? 'GET') === 'GET');
    expect(reads).toHaveLength(1);
    expect(decodeURIComponent(reads[0][0])).toContain('eq.both');
    expect(decodeURIComponent(reads[0][0])).not.toContain('memory');
    const upsert = f.mock.calls.find(([url, init]) => url.includes('/rest/v1/kid_reviews') && init.method === 'POST');
    expect(JSON.parse(upsert[1].body)).toEqual([{ profile_id: KID_ID, skill: 'eq.both', level: 1, due_on: addDays(today, 1) }]);
  });

  it('PRG-11: lô chỉ có science hoặc daily thì ghi kid_attempts, không request nào tới kid_reviews', async () => {
    for (const attempts of [[science(), science({ correct: false, params: { q: 2, pick: 0, ok: 0 }, answer: '0' })], dailyDeck(), [science(), ...dailyDeck()]]) {
      const f = supabase();
      const res = await handleAttempts(req('/api/attempts', { method: 'POST', body: { attempts }, cookie: await kid() }), FAKE_ENV);
      expect(res.status, attempts[0].game).toBe(200);
      expect(f.mock.calls.filter(([url]) => url.includes('/rest/v1/kid_attempts'))).toHaveLength(1);
      expect(f.mock.calls.filter(([url]) => url.includes('kid_reviews'))).toEqual([]);
    }
  });

  it('PRG-11: lô trộn math với memory, science, daily thì chỉ skill của math được đọc và upsert vào kid_reviews', async () => {
    const today = tokyoToday();
    const f = supabase({ reviews: [] });
    const attempts = [science(), attempt({ correct: true, error_code: null }), daily({ skill: 'daily.math', correct: false }), memory(), ...dailyDeck().slice(1, 3)];
    const res = await handleAttempts(req('/api/attempts', { method: 'POST', body: { attempts }, cookie: await kid() }), FAKE_ENV);
    expect(res.status).toBe(200);
    const insert = f.mock.calls.find(([url, init]) => url.endsWith('/rest/v1/kid_attempts') && init.method === 'POST');
    expect(JSON.parse(insert[1].body)).toHaveLength(attempts.length);
    const reads = f.mock.calls.filter(([url, init]) => url.includes('kid_reviews?') && (init.method ?? 'GET') === 'GET');
    expect(reads).toHaveLength(1);
    const q = decodeURIComponent(reads[0][0]);
    expect(q).toContain('eq.both');
    for (const other of ['science', 'daily', 'memory']) expect(q).not.toContain(other);
    const upsert = f.mock.calls.find(([url, init]) => url.includes('/rest/v1/kid_reviews') && init.method === 'POST');
    expect(JSON.parse(upsert[1].body)).toEqual([{ profile_id: KID_ID, skill: 'eq.both', level: 1, due_on: addDays(today, 1) }]);
  });

  it('PRG-11: lô chỉ có logic hoặc code thì ghi kid_attempts, không request nào tới kid_reviews', async () => {
    for (const attempts of [[logic(), logic({ correct: false, answer: '4', params: { s: 3, checks: 4, hint: 0 } })], [code(), code({ correct: true, params: { x: 1, y: 2, n: 2 }, answer: '1,2' })], [logic(), code(), science(), ...dailyDeck()]]) {
      const f = supabase();
      const res = await handleAttempts(req('/api/attempts', { method: 'POST', body: { attempts }, cookie: await kid() }), FAKE_ENV);
      expect(res.status, attempts[0].game).toBe(200);
      expect(f.mock.calls.filter(([url]) => url.includes('/rest/v1/kid_attempts'))).toHaveLength(1);
      expect(f.mock.calls.filter(([url]) => url.includes('kid_reviews'))).toEqual([]);
    }
  });

  it('PRG-11: lô trộn math với logic, code (và các game khác) thì chỉ skill của math được đọc và upsert vào kid_reviews', async () => {
    const today = tokyoToday();
    const f = supabase({ reviews: [] });
    const attempts = [logic(), attempt({ correct: true, error_code: null }), code({ correct: false }), memory(), science(), logic({ correct: false, params: { s: 1, checks: 5, hint: 1 }, hint_used: true })];
    const res = await handleAttempts(req('/api/attempts', { method: 'POST', body: { attempts }, cookie: await kid() }), FAKE_ENV);
    expect(res.status).toBe(200);
    const insert = f.mock.calls.find(([url, init]) => url.endsWith('/rest/v1/kid_attempts') && init.method === 'POST');
    expect(JSON.parse(insert[1].body)).toHaveLength(attempts.length);
    const reads = f.mock.calls.filter(([url, init]) => url.includes('kid_reviews?') && (init.method ?? 'GET') === 'GET');
    expect(reads).toHaveLength(1);
    const q = decodeURIComponent(reads[0][0]);
    expect(q).toContain('eq.both');
    for (const other of ['logic', 'code', 'deduction', 'science', 'memory']) expect(q).not.toContain(other);
    const upsert = f.mock.calls.find(([url, init]) => url.includes('/rest/v1/kid_reviews') && init.method === 'POST');
    expect(JSON.parse(upsert[1].body)).toEqual([{ profile_id: KID_ID, skill: 'eq.both', level: 1, due_on: addDays(today, 1) }]);
  });

  it('PRG-11: lô chỉ có reading thì ghi kid_attempts, không request nào tới kid_reviews', async () => {
    for (const attempts of [readingSet(), [reading()], [...readingSet(), ...readingSet()], [reading(), logic(), code(), science(), memory(), ...dailyDeck()].slice(0, 20)]) {
      const f = supabase();
      const res = await handleAttempts(req('/api/attempts', { method: 'POST', body: { attempts }, cookie: await kid() }), FAKE_ENV);
      expect(res.status, attempts[0].game).toBe(200);
      expect(f.mock.calls.filter(([url]) => url.includes('/rest/v1/kid_attempts'))).toHaveLength(1);
      expect(f.mock.calls.filter(([url]) => url.includes('kid_reviews'))).toEqual([]);
    }
  });

  it('PRG-11: lô trộn math với reading (và các game khác) thì chỉ skill của math được đọc và upsert vào kid_reviews', async () => {
    const today = tokyoToday();
    const f = supabase({ reviews: [] });
    const attempts = [reading(), attempt({ correct: true, error_code: null }), ...readingSet().slice(1), logic(), reading({ correct: false, params: { p: 1, q: 2, pick: 0, ok: 0 }, answer: '0' })];
    const res = await handleAttempts(req('/api/attempts', { method: 'POST', body: { attempts }, cookie: await kid() }), FAKE_ENV);
    expect(res.status).toBe(200);
    const insert = f.mock.calls.find(([url, init]) => url.endsWith('/rest/v1/kid_attempts') && init.method === 'POST');
    expect(JSON.parse(insert[1].body)).toHaveLength(attempts.length);
    const reads = f.mock.calls.filter(([url, init]) => url.includes('kid_reviews?') && (init.method ?? 'GET') === 'GET');
    expect(reads).toHaveLength(1);
    const q = decodeURIComponent(reads[0][0]);
    expect(q).toContain('eq.both');
    for (const other of ['reading', 'space', 'detail', 'vocabulary', 'inference', 'reasoning', 'logic']) expect(q).not.toContain(other);
    const upsert = f.mock.calls.find(([url, init]) => url.includes('/rest/v1/kid_reviews') && init.method === 'POST');
    expect(JSON.parse(upsert[1].body)).toEqual([{ profile_id: KID_ID, skill: 'eq.both', level: 1, due_on: addDays(today, 1) }]);
  });

  it('PRG-09: Supabase lỗi thì 502, không lộ nội dung lỗi', async () => {
    supabase({ fail: true });
    const res = await handleAttempts(req('/api/attempts', { method: 'POST', body: { attempts: [attempt()] }, cookie: await kid() }), FAKE_ENV);
    expect(res.status).toBe(502);
    const text = await res.text();
    expect(text).not.toContain('secret detail');
    expect(text).not.toContain('kid_attempts');
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('network'); }));
    const res2 = await handleReviews(req('/api/reviews', { cookie: await kid() }), FAKE_ENV);
    expect(res2.status).toBe(502);
  });
});

describe('dạng đến hạn ôn', () => {
  it('PRG-07: chỉ hồ sơ trong cookie, ngày ôn ≤ hôm nay, tối đa 50', async () => {
    const f = supabase({ reviews: [{ skill: 'neg.add', level: 2, due_on: '2026-12-01' }] });
    const res = await handleReviews(req('/api/reviews?profile_id=' + OTHER_ID, { cookie: await kid() }), FAKE_ENV);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ due: [{ skill: 'neg.add', level: 2, due_on: '2026-12-01' }] });
    const url = decodeURIComponent(f.mock.calls[0][0]);
    expect(url).toContain(`profile_id=eq.${KID_ID}`);
    expect(url).not.toContain(OTHER_ID);
    expect(url).toContain(`due_on=lte.${tokyoToday()}`);
    expect(url).toContain('limit=50');
  });
});
