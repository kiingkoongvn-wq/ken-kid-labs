// EXP-12..14: Logic Lab tầng 4 (4 người × 3 loại thuộc tính, 10–13 manh mối), mở tầng, kết quả gửi lên.
//
// Hợp đồng cho implementer (lib/game/logiclab.ts):
//   generatePuzzle(4, seed) => { tier: 4, seed, people (4), categories (3, key khác nhau từ POOLS, mỗi loại 4 giá trị), clues (10–13), solution (3 hoán vị của 0..3) }
//     chỉ ba kiểu manh mối direct, negative, cross (ít nhất 3 cross); mẫu câu như LGL-07; tier ngoài 1–4 ném lỗi.
//     Tầng 1, 2, 3 KHÔNG đổi: cùng (tier, seed) ra đúng câu đố như trước giai đoạn này (bản băm cố định bên dưới, tính từ bản chưa sửa).
//   solve(puzzle) vẫn duyệt hết được 4×3 (13824 cách gán): 100 bộ giải dưới 20 giây.
//   afterPuzzle(progress, 3, …) giải xong không gợi ý khi unlocked 3 thì unlocked 4; sao tầng 4 ở stars[3].
//   toAttempt(ván tầng 4): template `logic.t4`, tier 4, skill `logic.deduction`, params { s, checks, hint }.
import { describe, it, expect } from 'vitest';
import { createHash } from 'node:crypto';
import {
  NAMES, POOLS, generatePuzzle, solve, start, pick, check, hint, giveUp, cells, canCheck, lastCheck, starsFor,
  loadProgress, saveProgress, afterPuzzle, toAttempt,
} from '../../lib/game/logiclab.ts';
import { FAKE_ENV, KID_ID, OTHER_ID, mockFetch, req } from '../helpers/fake.js';
import { handleAttempts } from '../../lib/server/progress.ts';
import { signKid } from '../../lib/server/profiles.ts';

const KEYS = ['pet', 'drink', 'hobby', 'color', 'fruit', 'sport'];
const VERB = { pet: ['own', 'owns'], drink: ['drink', 'drinks'], hobby: ['enjoy', 'enjoys'], color: ['like', 'likes'], fruit: ['eat', 'eats'], sport: ['play', 'plays'] };
const memStorage = (init = {}) => {
  const m = new Map(Object.entries(init));
  return { map: m, getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
};

// ---------- bộ kiểm độc lập trong test ----------
function holds(cl, sol) {
  if (cl.kind === 'direct') return sol[cl.c][cl.p] === cl.v;
  if (cl.kind === 'negative') return sol[cl.c][cl.p] !== cl.v;
  const q = sol[cl.c1].indexOf(cl.v1);
  const same = sol[cl.c2][q] === cl.v2;
  return cl.neg ? !same : same;
}
const perms = (n) => (n === 0 ? [[]] : perms(n - 1).flatMap((p) => Array.from({ length: n }, (_, i) => [...p.slice(0, i), n - 1, ...p.slice(i)])));
const P4 = perms(4);
function brute(pz) {
  const out = [];
  const go = (c, acc) => {
    if (c === pz.categories.length) {
      if (pz.clues.every((cl) => holds(cl, acc))) out.push(acc);
      return;
    }
    for (const p of P4) go(c + 1, [...acc, p]);
  };
  go(0, []);
  return out;
}
const obj = (cat, v) => (cat.key === 'pet' ? `the ${cat.values[v]}` : cat.values[v]);

describe('bộ sinh Logic tầng 4', () => {
  it('EXP-12: generatePuzzle(4, seed) trả đúng cấu trúc: 4 người, 3 loại khác nhau từ POOLS, mỗi loại 4 giá trị khác nhau của đúng loại, 10–13 manh mối, solution là hoán vị', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const pz = generatePuzzle(4, seed);
      const where = `seed ${seed}`;
      for (const key of ['tier', 'seed', 'people', 'categories', 'clues', 'solution']) expect(pz, `${where}: ${key}`).toHaveProperty(key);
      expect(pz.tier, where).toBe(4);
      expect(pz.seed, where).toBe(seed);
      expect(pz.people, where).toHaveLength(4);
      expect(new Set(pz.people).size, where).toBe(4);
      for (const name of pz.people) expect(NAMES, where).toContain(name);
      expect(pz.categories, where).toHaveLength(3);
      expect(new Set(pz.categories.map((c) => c.key)).size, where).toBe(3);
      for (const cat of pz.categories) {
        expect(KEYS, where).toContain(cat.key);
        expect(cat.values, where).toHaveLength(4);
        expect(new Set(cat.values).size, where).toBe(4);
        for (const v of cat.values) expect(POOLS[cat.key], `${where}: ${v}`).toContain(v);
      }
      expect(pz.clues.length, where).toBeGreaterThanOrEqual(10);
      expect(pz.clues.length, where).toBeLessThanOrEqual(13);
      expect(pz.solution, where).toHaveLength(3);
      for (const row of pz.solution) expect([...row].sort(), where).toEqual([0, 1, 2, 3]);
    }
  });

  it('EXP-12: tier ngoài 1–4 hay seed không phải số nguyên dương thì ném lỗi; tier 4 hợp lệ không ném', () => {
    expect(() => generatePuzzle(4, 5)).not.toThrow();
    for (const tier of [0, 5, -1, 1.5, NaN, '4', null, undefined]) expect(() => generatePuzzle(tier, 5), `tier ${String(tier)}`).toThrow();
    for (const seed of [0, -3, 1.5, NaN, Infinity, '5', null, undefined]) expect(() => generatePuzzle(4, seed), `seed ${String(seed)}`).toThrow();
  });

  it('EXP-12: tầng 1, 2, 3 không đổi: cùng (tier, seed) ra đúng câu đố như trước (bản băm tính từ bản chưa sửa)', () => {
    // Điều kiện để phép thử có nghĩa trong giai đoạn đỏ: tầng 4 đã tồn tại.
    expect(generatePuzzle(4, 1).tier).toBe(4);
    const SEEDS = [1, 2, 7, 42, 99, 1234, 20015];
    const GOLD = {
      1: ['0e1fddc8a4bcaa00', 'b9c1a4f7c5c77897', 'dda9326fcfaf03ed', '5c5f67a40d54ba33', '55ba8e7bb334d052', '1bf212a73bb0a509', '09a3dc5fdea1b242'],
      2: ['1b605220c63c1268', '6764ed0e0a44d12a', '3c8b15b3ac115b79', 'e3d91fee1ef75cab', '4a2ed6c3ebb9757f', '028c5c0dbe7ba8df', 'e35245989b1e3f57'],
      3: ['9a78e0e5a81c4535', 'c5dfd1068b7b559f', '5623ece2ca475cd5', '5644d23bf83290de', 'bd0dd44ab50446df', 'e19d2810094dd526', '589677b281aec9f5'],
    };
    for (const tier of [1, 2, 3]) {
      const got = SEEDS.map((s) => createHash('sha256').update(JSON.stringify(generatePuzzle(tier, s))).digest('hex').slice(0, 16));
      expect(got, `tầng ${tier}`).toEqual(GOLD[tier]);
    }
  });

  it('EXP-13: cùng (tier, seed) cùng kết quả (so sánh sâu); seed 1–50 cho ít nhất 40 câu đố khác nhau', () => {
    expect(generatePuzzle(4, 77)).toEqual(generatePuzzle(4, 77));
    expect(JSON.stringify(generatePuzzle(4, 123))).toBe(JSON.stringify(generatePuzzle(4, 123)));
    const all = new Set(Array.from({ length: 50 }, (_, i) => JSON.stringify(generatePuzzle(4, i + 1))));
    expect(all.size).toBeGreaterThanOrEqual(40);
  });

  it('EXP-13: với mỗi seed 1–100, đúng 1 lời giải (vét cạn độc lập và solve) bằng puzzle.solution; 100 lần solve dưới 20 giây', () => {
    let ms = 0;
    for (let seed = 1; seed <= 100; seed++) {
      const pz = generatePuzzle(4, seed);
      const mine = brute(pz);
      expect(mine.length, `vét cạn seed ${seed}`).toBe(1);
      expect(mine[0], `seed ${seed}`).toEqual(pz.solution);
      const t0 = performance.now();
      const theirs = solve(pz);
      ms += performance.now() - t0;
      expect(theirs.length, `solve seed ${seed}`).toBe(1);
      expect(theirs[0], `solve seed ${seed}`).toEqual(pz.solution);
    }
    expect(ms, `tổng thời gian solve ${Math.round(ms)} ms`).toBeLessThan(20000);
  }, 120000);

  it('EXP-13: mọi manh mối đúng với đáp án, không hai manh mối giống text (LGL-06), seed 1–100', () => {
    for (let seed = 1; seed <= 100; seed++) {
      const pz = generatePuzzle(4, seed);
      pz.clues.forEach((cl, i) => expect(holds(cl, pz.solution), `seed ${seed} manh mối ${i}: ${cl.text}`).toBe(true));
      const texts = pz.clues.map((c) => c.text);
      expect(new Set(texts).size, `seed ${seed}`).toBe(texts.length);
    }
  });

  it('EXP-13: manh mối là câu tiếng Anh đúng mẫu LGL-07, chỉ kiểu direct/negative/cross, ít nhất 3 cross, seed 1–100', () => {
    for (let seed = 1; seed <= 100; seed++) {
      const pz = generatePuzzle(4, seed);
      const where = `seed ${seed}`;
      for (const cl of pz.clues) {
        expect(['direct', 'negative', 'cross'], `${where}: kiểu ${cl.kind}`).toContain(cl.kind);
        expect(cl.text, where).toMatch(/^[A-Z].*\.$/);
        expect(cl.text, where).not.toMatch(/undefined|NaN|\[|\{/);
        let want;
        if (cl.kind === 'cross') {
          expect(cl.c1, where).not.toBe(cl.c2);
          const a = pz.categories[cl.c1];
          const b = pz.categories[cl.c2];
          const [inf2, third2] = VERB[b.key];
          want = `The person who ${VERB[a.key][1]} ${obj(a, cl.v1)} ${cl.neg ? `does not ${inf2}` : third2} ${obj(b, cl.v2)}.`;
        } else {
          const cat = pz.categories[cl.c];
          const [inf, third] = VERB[cat.key];
          want = cl.kind === 'direct' ? `${pz.people[cl.p]} ${third} ${obj(cat, cl.v)}.` : `${pz.people[cl.p]} does not ${inf} ${obj(cat, cl.v)}.`;
        }
        expect(cl.text, where).toBe(want);
      }
      expect(pz.clues.filter((c) => c.kind === 'cross').length, `${where}: số cross`).toBeGreaterThanOrEqual(3);
    }
  });

  it('EXP-13: ván tầng 4 chơi được với lưới 3 loại × 4 người (12 ô): chỉ Check được khi đủ 12 ô; kết quả kiểm là n trên 12', () => {
    const pz = generatePuzzle(4, 9);
    let s = start(pz);
    expect(cells(s)).toHaveLength(3);
    expect(cells(s).every((row) => row.length === 4)).toBe(true);
    for (let p = 0; p < 4; p++) for (let c = 0; c < 3; c++) {
      expect(canCheck(s), `trước ô ${p},${c}`).toBe(false);
      s = pick(s, p, c, (pz.solution[c][p] + 1) % 4);
    }
    expect(canCheck(s)).toBe(true);
    s = check(s);
    expect(lastCheck(s)).toEqual({ correctCells: 0, total: 12 });
    expect(pick(start(pz), 3, 2, 3)).not.toBe(start(pz));
    expect(pick(start(pz), 4, 0, 0).grid).toEqual(start(pz).grid);
    expect(pick(start(pz), 0, 3, 0).grid).toEqual(start(pz).grid);
  });
});

// ---------- tiến độ và kết quả ----------
const fillGrid = (s, grid) => {
  for (let c = 0; c < grid.length; c++) for (let p = 0; p < grid[c].length; p++) s = pick(s, p, c, grid[c][p]);
  return s;
};
const wrongGrid = (pz) => pz.solution.map((row) => row.map((v) => (v + 1) % 4));
function wrongChecks(pz, n) {
  let s = fillGrid(start(pz), wrongGrid(pz));
  for (let i = 0; i < n; i++) s = check(s, 1000 * (i + 1));
  return s;
}
function solvedAt(pz, n, { withHint = false } = {}) {
  let s = wrongChecks(pz, n - 1);
  if (withHint) s = hint(s);
  return check(fillGrid(s, pz.solution), 4321);
}

describe('mở tầng 4 và lưu trên máy (Logic)', () => {
  const win = (stars, extra = {}) => ({ solved: true, hint: false, stars, ...extra });
  const DFLT = { unlocked: 1, stars: [0, 0, 0, 0] };
  const key = `kl_logic_${KID_ID}`;

  it('EXP-14: afterPuzzle(progress, 3, …) giải xong không gợi ý khi unlocked 3 thì unlocked thành 4 (tối đa 4); sao tầng 3 ở stars[2]', () => {
    expect(afterPuzzle({ unlocked: 3, stars: [3, 2, 0, 0] }, 3, win(2))).toEqual({ unlocked: 4, stars: [3, 2, 2, 0] });
    expect(afterPuzzle({ unlocked: 4, stars: [3, 2, 2, 0] }, 3, win(3))).toEqual({ unlocked: 4, stars: [3, 2, 3, 0] });
    expect(afterPuzzle({ unlocked: 4, stars: [3, 2, 2, 0] }, 4, win(1)).unlocked).toBe(4);
  });

  it('EXP-14: có gợi ý, xem đáp án, hay chơi tầng thấp hơn tầng đã mở thì không mở thêm', () => {
    const p = { unlocked: 3, stars: [3, 2, 0, 0] };
    expect(afterPuzzle(p, 3, win(1, { hint: true })).unlocked).toBe(3);
    expect(afterPuzzle(p, 3, { solved: false, hint: false, stars: 0 }).unlocked).toBe(3);
    expect(afterPuzzle(p, 3, { solved: false, hint: true, stars: 0 }).unlocked).toBe(3);
    expect(afterPuzzle(p, 2, win(3)).unlocked).toBe(3);
    expect(afterPuzzle(p, 1, win(3)).unlocked).toBe(3);
  });

  it('EXP-14: sao tầng 4 ở stars[3], chỉ tăng; tầng 4 qua URL khi chưa mở thì sao tăng nhưng không nhảy tầng', () => {
    let p = { unlocked: 4, stars: [1, 1, 1, 1] };
    p = afterPuzzle(p, 4, win(3));
    expect(p.stars).toEqual([1, 1, 1, 3]);
    p = afterPuzzle(p, 4, win(1));
    expect(p.stars).toEqual([1, 1, 1, 3]);
    expect(afterPuzzle({ unlocked: 2, stars: [3, 0, 0, 0] }, 4, win(2))).toEqual({ unlocked: 2, stars: [3, 0, 0, 2] });
  });

  it('EXP-14: kl_logic_<profileId> lưu { unlocked: 1–4, stars: [4 số] }; bản cũ 3 sao đọc được; hỏng thì mặc định; chặn bộ nhớ không ném lỗi', () => {
    const st = memStorage();
    expect(loadProgress(st, KID_ID)).toEqual(DFLT);
    saveProgress(st, KID_ID, afterPuzzle({ unlocked: 3, stars: [3, 2, 0, 0] }, 3, win(3)));
    expect(JSON.parse(st.map.get(key))).toEqual({ unlocked: 4, stars: [3, 2, 3, 0] });
    expect(loadProgress(st, OTHER_ID)).toEqual(DFLT);
    expect(loadProgress(memStorage({ [key]: JSON.stringify({ unlocked: 3, stars: [3, 2, 1] }) }), KID_ID)).toEqual({ unlocked: 3, stars: [3, 2, 1, 0] });
    for (const bad of ['not json{', '[]', JSON.stringify({ unlocked: 5, stars: [0, 0, 0, 0] }), JSON.stringify({ unlocked: 2, stars: [0, 0] }), JSON.stringify({ unlocked: 2, stars: [0, 4, 0, 0] })]) {
      expect(loadProgress(memStorage({ [key]: bad }), KID_ID), bad).toEqual(DFLT);
    }
    const throwing = { getItem: () => null, setItem: () => { throw new Error('QuotaExceededError'); } };
    expect(() => saveProgress(throwing, KID_ID, { unlocked: 2, stars: [1, 0, 0, 0] })).not.toThrow();
    expect(loadProgress({ getItem: () => { throw new Error('x'); }, setItem: () => {} }, KID_ID)).toEqual(DFLT);
  });
});

describe('kết quả Logic tầng 4', () => {
  it('EXP-14: toAttempt của ván tầng 4: template logic.t4, tier 4, skill logic.deduction, params { s, checks, hint }, đủ 11 trường', () => {
    const pz = generatePuzzle(4, 20015);
    expect(toAttempt(start(pz))).toBeNull();
    const a = toAttempt(solvedAt(pz, 2));
    expect(Object.keys(a).sort()).toEqual(['answer', 'correct', 'error_code', 'game', 'hint_used', 'params', 'skill', 'step', 'template', 'tier', 'time_ms']);
    expect(a).toMatchObject({ game: 'logic', skill: 'logic.deduction', template: 'logic.t4', tier: 4, params: { s: 20015 % 10000, checks: 2, hint: 0 }, answer: '2', correct: true, error_code: null, step: null, time_ms: 4321, hint_used: false });
    expect(Object.keys(a.params).sort()).toEqual(['checks', 'hint', 's']);
    const h = toAttempt(solvedAt(pz, 3, { withHint: true }));
    expect(h).toMatchObject({ template: 'logic.t4', tier: 4, params: { checks: 3, hint: 1 }, correct: true, hint_used: true });
    const g = toAttempt(giveUp(wrongChecks(pz, 2), 7000));
    expect(g).toMatchObject({ template: 'logic.t4', tier: 4, correct: false, time_ms: 7000 });
    expect(starsFor(solvedAt(pz, 1))).toBe(3);
  });

  it('EXP-14: kết quả tầng 4 hợp lệ theo PRG-02 (qua handleAttempts: tier 4 được nhận), Supabase nhận dòng tier 4, không chứa tên người hay manh mối', async () => {
    const f = mockFetch(() => new Response(null, { status: 201 }));
    const pz = generatePuzzle(4, 31);
    const list = [toAttempt(solvedAt(pz, 2)), toAttempt(giveUp(hint(wrongChecks(pz, 2))))];
    const cookie = `kl_kid=${await signKid(FAKE_ENV, KID_ID)}`;
    const res = await handleAttempts(req('/api/attempts', { method: 'POST', body: { attempts: list }, cookie }), FAKE_ENV);
    expect(res.status).toBe(200);
    const insert = f.mock.calls.find(([url, init]) => url.endsWith('/rest/v1/kid_attempts') && init.method === 'POST');
    const rows = JSON.parse(insert[1].body);
    expect(rows).toHaveLength(2);
    expect(rows.every((r) => r.game === 'logic' && r.tier === 4 && r.template === 'logic.t4' && r.profile_id === KID_ID)).toBe(true);
    const sent = JSON.stringify(list);
    expect(sent).not.toMatch(/profile/i);
    for (const name of pz.people) expect(sent).not.toContain(name);
    for (const cl of pz.clues) expect(sent).not.toContain(cl.text);
  });
});
