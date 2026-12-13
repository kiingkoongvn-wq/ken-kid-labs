// LGL-01..15: logic thuần của Logic Lab (lib/game/logiclab.ts). Không đụng DOM.
//
// API mà test này yêu cầu (hợp đồng cho implementer; đặt tên theo lib/game/science.ts):
//
//   NAMES: string[]                                 >= 12 tên riêng khác nhau (LGL-01)
//   POOLS: Record<'pet'|'drink'|'hobby'|'color'|'fruit'|'sport', string[]>
//   generatePuzzle(tier, seed) => Puzzle            (LGL-02..07; thuần, xác định theo tham số)
//     Puzzle = { tier, seed, people: string[], categories: { key, values: string[] }[], clues: Clue[], solution: number[][] }
//     solution[c][p] = chỉ số (trong categories[c].values) của giá trị người p ở loại c; mỗi solution[c] là một hoán vị.
//     Clue (trường theo CHỈ SỐ):
//       { kind: 'direct',   text, p, c, v }              người p CÓ giá trị v ở loại c
//       { kind: 'negative', text, p, c, v }              người p KHÔNG có giá trị v ở loại c
//       { kind: 'cross',    text, c1, v1, c2, v2, neg }  người có giá trị v1 ở loại c1 CÓ (neg = false) / KHÔNG có (neg = true)
//                                                        giá trị v2 ở loại c2; c1 khác c2
//     Mẫu câu (đúng từng chữ, <obj> = "the <giá trị>" với loại pet, còn lại là giá trị trần):
//       direct   "<Tên> <động từ ngôi 3> <obj>."                      "Mia owns the cat."  "Mia drinks milk."
//       negative "<Tên> does not <động từ nguyên mẫu> <obj>."         "Leo does not own the dog."
//       cross    "The person who <v3 loại 1> <obj1> <v3 loại 2 | does not inf loại 2> <obj2>."
//     Động từ (nguyên mẫu / ngôi 3): pet own/owns, drink drink/drinks, hobby enjoy/enjoys, color like/likes, fruit eat/eats, sport play/plays.
//   solve(puzzle) => number[][][]                    mọi lời giải (mỗi cái có dạng của `solution`); CHỈ đọc people, categories, clues
//                                                    (không đọc solution/seed) nên câu đố dựng tay không cần `solution`.
//
//   Trạng thái một ván (thuần: mọi hàm trả state mới; thao tác bị bỏ qua thì trả ĐÚNG state cũ, cùng tham chiếu):
//   start(puzzle) => State                           mọi ô trống
//   pick(state, p, c, v) => State                    (LGL-08)
//   check(state, elapsedMs = 0) => State             (LGL-09) chỉ chạy khi mọi ô có giá trị; ghi thời gian khi kết thúc (kẹp 0..3600000)
//   hint(state) => State                             (LGL-10)
//   giveUp(state, elapsedMs = 0) => State            (LGL-11)
//   status(state) => 'playing' | 'solved' | 'gaveup'
//   cells(state) => (number | null)[][]              [c][p], null là ô trống
//   isLocked(state, p, c) => boolean                 ô bị khóa do gợi ý
//   checkCount(state) => number                      số lần kiểm
//   lastCheck(state) => null | { correctCells, total }   (đúng hai khóa này) của lần kiểm gần nhất; null nếu chưa kiểm
//   hintUsed(state) => boolean
//   canCheck / canHint / canGiveUp (state) => boolean
//   starsFor(state) => 0 | 1 | 2 | 3                 (LGL-12)
//   result(state) => null | { solved: boolean, hint: boolean, checks: number, stars: number }   null khi đang chơi
//
//   Tiến độ trên máy (LGL-13, LGL-14):
//   loadProgress(storage, profileId) => { unlocked: 1|2|3|4, stars: [n, n, n, n] }     khóa `kl_logic_<profileId>`
//   saveProgress(storage, profileId, progress) => void                            không bao giờ ném lỗi
//   afterPuzzle(progress, tier, result /* đọc solved, hint, stars */) => progress  thuần
//
//   Ghi kết quả (LGL-15):
//   toAttempt(state) => null | Attempt               null khi ván chưa kết thúc; Attempt có đúng 11 trường PRG-02
import { describe, it, expect } from 'vitest';
import {
  NAMES, POOLS, generatePuzzle, solve, start, pick, check, hint, giveUp, status, cells, isLocked, checkCount, lastCheck,
  hintUsed, canCheck, canHint, canGiveUp, starsFor, result, loadProgress, saveProgress, afterPuzzle, toAttempt,
} from '../../lib/game/logiclab.ts';
import { FAKE_ENV, KID_ID, OTHER_ID, mockFetch, req } from '../helpers/fake.js';
import { handleAttempts } from '../../lib/server/progress.ts';
import { signKid } from '../../lib/server/profiles.ts';

const memStorage = (init = {}) => {
  const m = new Map(Object.entries(init));
  return { map: m, getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
};

// ---------- bộ giải và bộ kiểm độc lập, viết riêng trong test (không dùng solve của sản phẩm) ----------
const SHAPE = { 1: { n: 3, k: 1, lo: 3, hi: 4 }, 2: { n: 3, k: 2, lo: 5, hi: 6 }, 3: { n: 4, k: 2, lo: 7, hi: 8 } };
const KEYS = ['pet', 'drink', 'hobby', 'color', 'fruit', 'sport'];
const VERB = { pet: ['own', 'owns'], drink: ['drink', 'drinks'], hobby: ['enjoy', 'enjoys'], color: ['like', 'likes'], fruit: ['eat', 'eats'], sport: ['play', 'plays'] };

// Manh mối đúng với lời giải `sol` không? (đọc trường theo chỉ số).
function holds(cl, sol) {
  if (cl.kind === 'direct') return sol[cl.c][cl.p] === cl.v;
  if (cl.kind === 'negative') return sol[cl.c][cl.p] !== cl.v;
  const q = sol[cl.c1].indexOf(cl.v1); // người có giá trị v1 ở loại c1
  const same = sol[cl.c2][q] === cl.v2;
  return cl.neg ? !same : same;
}
const perms = (n) => (n === 0 ? [[]] : perms(n - 1).flatMap((p) => Array.from({ length: n }, (_, i) => [...p.slice(0, i), n - 1, ...p.slice(i)])));
function brute(pz) {
  const n = pz.people.length;
  const ps = perms(n);
  const out = [];
  const go = (c, acc) => {
    if (c === pz.categories.length) {
      if (pz.clues.every((cl) => holds(cl, acc))) out.push(acc);
      return;
    }
    for (const p of ps) go(c + 1, [...acc, p]);
  };
  go(0, []);
  return out;
}
const norm = (sols) => sols.map((s) => JSON.stringify(s)).sort();

// ---------- câu đố dựng tay ----------
const P3 = ['Mia', 'Leo', 'Zoe'];
const petCat = { key: 'pet', values: ['cat', 'dog', 'fish'] };
const drinkCat = { key: 'drink', values: ['milk', 'tea', 'juice'] };
const direct = (p, c, v) => ({ kind: 'direct', text: 'x.', p, c, v });
const negative = (p, c, v) => ({ kind: 'negative', text: 'x.', p, c, v });
const cross = (c1, v1, c2, v2, neg = false) => ({ kind: 'cross', text: 'x.', c1, v1, c2, v2, neg });
const hand = (categories, clues) => ({ people: P3, categories, clues });

// ---------- thao tác trên ván ----------
const PZ = generatePuzzle; // chỉ để viết gọn
function fillGrid(s, grid) {
  for (let c = 0; c < grid.length; c++) for (let p = 0; p < grid[c].length; p++) s = pick(s, p, c, grid[c][p]);
  return s;
}
const sizeOf = (pz) => pz.people.length;
const wrongGrid = (pz) => pz.solution.map((row) => row.map((v) => (v + 1) % sizeOf(pz))); // mọi ô sai
// Lưới mà các ô đầu tiên (theo hàng người p rồi cột loại c) đúng k ô, còn lại sai.
function gridWith(pz, k) {
  const g = wrongGrid(pz);
  let i = 0;
  for (let p = 0; p < sizeOf(pz); p++) for (let c = 0; c < pz.categories.length; c++) if (i++ < k) g[c][p] = pz.solution[c][p];
  return g;
}
const cellCount = (pz) => sizeOf(pz) * pz.categories.length;
const correctOf = (pz, grid) => grid.flatMap((row, c) => row.filter((v, p) => v === pz.solution[c][p])).length;
const justWrong = (pz) => check(fillGrid(start(pz), wrongGrid(pz)));
// Ván đã kiểm sai `n` lần.
function wrongChecks(pz, n) {
  let s = fillGrid(start(pz), wrongGrid(pz));
  for (let i = 0; i < n; i++) s = check(s, 1000 * (i + 1));
  return s;
}
// Ván giải xong ở lần kiểm thứ `n` (n - 1 lần sai trước), có hoặc không gợi ý.
function solvedAt(pz, n, { withHint = false } = {}) {
  let s = wrongChecks(pz, n - 1);
  if (withHint) s = hint(s);
  s = fillGrid(s, pz.solution);
  return check(s, 4321);
}

describe('dữ liệu cố định', () => {
  it('LGL-01: NAMES có ít nhất 12 tên khác nhau đúng dạng; POOLS có đúng 6 loại, mỗi loại ít nhất 6 giá trị hợp lệ', () => {
    expect(Array.isArray(NAMES)).toBe(true);
    expect(NAMES.length).toBeGreaterThanOrEqual(12);
    expect(new Set(NAMES).size).toBe(NAMES.length);
    for (const n of NAMES) expect(n, n).toMatch(/^[A-Z][a-z]{1,7}$/);
    expect(Object.keys(POOLS).sort()).toEqual([...KEYS].sort());
    for (const k of KEYS) {
      const vals = POOLS[k];
      expect(vals.length, k).toBeGreaterThanOrEqual(6);
      expect(new Set(vals).size, k).toBe(vals.length);
      for (const v of vals) {
        expect(v, `${k}: ${v}`).toMatch(/^[a-z ]{2,16}$/);
        expect(v, `${k}: ${v}`).not.toMatch(/http|www\.|:\/\/|[<>]/);
      }
    }
  });
});

describe('bộ sinh câu đố', () => {
  it('LGL-02: đúng cỡ theo tầng; people, categories, solution đúng cấu trúc', () => {
    for (const tier of [1, 2, 3]) {
      const { n, k, lo, hi } = SHAPE[tier];
      for (let seed = 1; seed <= 30; seed++) {
        const pz = generatePuzzle(tier, seed);
        const where = `tầng ${tier} seed ${seed}`;
        for (const key of ['tier', 'seed', 'people', 'categories', 'clues', 'solution']) expect(pz, `${where}: ${key}`).toHaveProperty(key);
        expect(pz.tier, where).toBe(tier);
        expect(pz.seed, where).toBe(seed);
        expect(pz.people, where).toHaveLength(n);
        expect(new Set(pz.people).size, where).toBe(n);
        for (const name of pz.people) expect(NAMES, where).toContain(name);
        expect(pz.categories, where).toHaveLength(k);
        expect(new Set(pz.categories.map((c) => c.key)).size, where).toBe(k);
        for (const cat of pz.categories) {
          expect(KEYS, where).toContain(cat.key);
          expect(cat.values, where).toHaveLength(n);
          expect(new Set(cat.values).size, where).toBe(n);
          for (const v of cat.values) expect(POOLS[cat.key], `${where}: ${v}`).toContain(v);
        }
        expect(pz.clues.length, where).toBeGreaterThanOrEqual(lo);
        expect(pz.clues.length, where).toBeLessThanOrEqual(hi);
        expect(pz.solution, where).toHaveLength(k);
        for (const row of pz.solution) expect([...row].sort(), where).toEqual(Array.from({ length: n }, (_, i) => i));
      }
    }
  });

  it('LGL-03: cùng (tier, seed) thì cùng kết quả kể cả thứ tự manh mối; seed 1–50 cho ít nhất 40 câu đố khác nhau mỗi tầng', () => {
    for (const tier of [1, 2, 3]) {
      expect(generatePuzzle(tier, 77)).toEqual(generatePuzzle(tier, 77));
      expect(JSON.stringify(generatePuzzle(tier, 123))).toBe(JSON.stringify(generatePuzzle(tier, 123)));
      const all = new Set(Array.from({ length: 50 }, (_, i) => JSON.stringify(generatePuzzle(tier, i + 1))));
      expect(all.size, `tầng ${tier}`).toBeGreaterThanOrEqual(40);
    }
  });

  it('LGL-03: tier ngoài 1–4 hay seed không phải số nguyên dương thì ném lỗi', () => {
    for (const tier of [0, 5, -1, 1.5, NaN, '1', null, undefined]) expect(() => generatePuzzle(tier, 5), `tier ${String(tier)}`).toThrow();
    for (const seed of [0, -3, 1.5, NaN, Infinity, '5', null, undefined]) expect(() => generatePuzzle(1, seed), `seed ${String(seed)}`).toThrow();
  });

  for (const tier of [1, 2, 3]) {
    it(`LGL-04: tầng ${tier}, seed 1–200: đúng một lời giải (bộ giải độc lập trong test và solve) và bằng puzzle.solution`, () => {
      for (let seed = 1; seed <= 200; seed++) {
        const pz = generatePuzzle(tier, seed);
        const mine = brute(pz);
        expect(mine.length, `vét cạn tầng ${tier} seed ${seed}`).toBe(1);
        expect(mine[0], `tầng ${tier} seed ${seed}`).toEqual(pz.solution);
        const theirs = solve(pz);
        expect(theirs.length, `solve tầng ${tier} seed ${seed}`).toBe(1);
        expect(theirs[0], `solve tầng ${tier} seed ${seed}`).toEqual(pz.solution);
      }
    }, 10000);
  }

  it('LGL-05: solve là bộ giải thật: thiếu manh mối thì nhiều lời giải, mâu thuẫn thì 0, đủ thì đúng 1', () => {
    // Thiếu: chỉ biết Mia nuôi mèo, Leo và Zoe còn hai cách.
    const loose = hand([petCat], [direct(0, 0, 0)]);
    expect(solve(loose)).toHaveLength(2);
    expect(norm(solve(loose))).toEqual(norm(brute(loose)));
    // Không có manh mối nào: 3! = 6.
    expect(solve(hand([petCat], []))).toHaveLength(6);
    // Mâu thuẫn: hai người cùng một giá trị; hoặc vừa có vừa không có.
    expect(solve(hand([petCat], [direct(0, 0, 0), direct(1, 0, 0)]))).toHaveLength(0);
    expect(solve(hand([petCat], [direct(0, 0, 0), negative(0, 0, 0)]))).toHaveLength(0);
    // Đủ: Mia mèo, Leo không chó thì Leo cá, Zoe chó.
    const tight = hand([petCat], [direct(0, 0, 0), negative(1, 0, 1)]);
    expect(solve(tight)).toEqual([[[0, 2, 1]]]);
    // Hai loại có cross: người nuôi mèo uống sữa, người nuôi chó không uống trà.
    const two = hand([petCat, drinkCat], [direct(0, 0, 0), direct(1, 0, 1), cross(0, 0, 1, 0), cross(0, 1, 1, 1, true)]);
    expect(solve(two)).toEqual([[[0, 1, 2], [0, 2, 1]]]);
    expect(norm(solve(two))).toEqual(norm(brute(two)));
    // Thiếu cross thì nhiều hơn 1.
    const twoLoose = hand([petCat, drinkCat], [direct(0, 0, 0), direct(1, 0, 1), cross(0, 0, 1, 0)]);
    expect(solve(twoLoose)).toHaveLength(2);
    expect(norm(solve(twoLoose))).toEqual(norm(brute(twoLoose)));
    // solve không đọc solution: thêm solution sai cũng không đổi kết quả.
    expect(solve({ ...tight, solution: [[2, 1, 0]], seed: 1 })).toEqual([[[0, 2, 1]]]);
  });

  it('LGL-05: đổi thứ tự manh mối không đổi số lời giải (dựng tay và câu đố sinh ra)', () => {
    const two = hand([petCat, drinkCat], [direct(0, 0, 0), direct(1, 0, 1), cross(0, 0, 1, 0), cross(0, 1, 1, 1, true)]);
    const loose = hand([petCat, drinkCat], [direct(0, 0, 0), direct(1, 0, 1), cross(0, 0, 1, 0)]);
    const rev = (pz) => ({ ...pz, clues: [...pz.clues].reverse() });
    const rot = (pz) => ({ ...pz, clues: [...pz.clues.slice(1), pz.clues[0]] });
    expect(solve(rev(two))).toHaveLength(1);
    expect(solve(rot(two))).toHaveLength(1);
    expect(solve(rev(loose))).toHaveLength(2);
    expect(solve(rot(loose))).toHaveLength(2);
    for (const tier of [1, 2, 3]) {
      for (const seed of [3, 41]) {
        const pz = generatePuzzle(tier, seed);
        expect(solve(rev(pz)), `tầng ${tier} seed ${seed}`).toEqual([pz.solution]);
        expect(solve(rot(pz)), `tầng ${tier} seed ${seed}`).toEqual([pz.solution]);
        // Bớt một manh mối thì không còn ít hơn 1 lời giải, và lời giải thật vẫn nằm trong đó.
        const fewer = { ...pz, clues: pz.clues.slice(1) };
        expect(norm(solve(fewer)), `tầng ${tier} seed ${seed}`).toEqual(norm(brute(fewer)));
        expect(norm(solve(fewer))).toContain(JSON.stringify(pz.solution));
      }
    }
  });

  it('LGL-06: seed 1–200 mỗi tầng: mọi manh mối đúng với đáp án (bộ kiểm độc lập), không có hai manh mối cùng text', () => {
    for (const tier of [1, 2, 3]) {
      for (let seed = 1; seed <= 200; seed++) {
        const pz = generatePuzzle(tier, seed);
        pz.clues.forEach((cl, i) => expect(holds(cl, pz.solution), `tầng ${tier} seed ${seed} manh mối ${i}: ${cl.text}`).toBe(true));
        const texts = pz.clues.map((c) => c.text);
        expect(new Set(texts).size, `tầng ${tier} seed ${seed}`).toBe(texts.length);
      }
    }
    // Bộ kiểm không luôn trả true: đáp án sai thì bắt được.
    const pz = generatePuzzle(2, 1);
    expect(pz.clues.every((cl) => holds(cl, wrongGrid(pz)))).toBe(false);
  });

  it('LGL-07: manh mối là câu tiếng Anh đúng mẫu cố định, đúng loại theo tầng, nhắc đúng tên và giá trị', () => {
    const obj = (cat, v) => (cat.key === 'pet' ? `the ${cat.values[v]}` : cat.values[v]);
    for (const tier of [1, 2, 3]) {
      for (let seed = 1; seed <= 200; seed++) {
        const pz = generatePuzzle(tier, seed);
        const where = `tầng ${tier} seed ${seed}`;
        for (const cl of pz.clues) {
          expect(['direct', 'negative', 'cross'], where).toContain(cl.kind);
          expect(cl.text, where).toMatch(/^[A-Z].*\.$/);
          expect(cl.text, where).not.toMatch(/undefined|NaN|\[|\{/);
          let want;
          if (cl.kind === 'cross') {
            expect(cl.c1, where).not.toBe(cl.c2);
            const a = pz.categories[cl.c1];
            const b = pz.categories[cl.c2];
            const [, third1] = VERB[a.key];
            const [inf2, third2] = VERB[b.key];
            want = `The person who ${third1} ${obj(a, cl.v1)} ${cl.neg ? `does not ${inf2}` : third2} ${obj(b, cl.v2)}.`;
          } else {
            const cat = pz.categories[cl.c];
            const [inf, third] = VERB[cat.key];
            want = cl.kind === 'direct' ? `${pz.people[cl.p]} ${third} ${obj(cat, cl.v)}.` : `${pz.people[cl.p]} does not ${inf} ${obj(cat, cl.v)}.`;
          }
          expect(cl.text, where).toBe(want);
        }
        const kinds = new Set(pz.clues.map((c) => c.kind));
        if (tier === 1) expect([...kinds].every((k) => k === 'direct' || k === 'negative'), where).toBe(true);
        else expect(kinds.has('cross'), where).toBe(true);
      }
    }
  });
});

describe('luật chơi', () => {
  const pz = PZ(2, 5);

  it('LGL-08: pick đặt giá trị cho ô, đổi ý được, cho hai người cùng giá trị, không sửa state cũ', () => {
    const s0 = start(pz);
    const before = JSON.stringify(s0);
    expect(cells(s0)).toEqual(pz.solution.map((row) => row.map(() => null)));
    const s1 = pick(s0, 1, 0, 2);
    expect(JSON.stringify(s0)).toBe(before);
    expect(cells(s1)[0][1]).toBe(2);
    expect(cells(s1)[0][0]).toBeNull();
    expect(cells(s1)[1][1]).toBeNull();
    const s2 = pick(s1, 1, 0, 0); // đổi ý
    expect(cells(s2)[0][1]).toBe(0);
    const s3 = pick(s2, 2, 0, 0); // hai người cùng giá trị
    expect(cells(s3)[0][1]).toBe(0);
    expect(cells(s3)[0][2]).toBe(0);
    expect(status(s3)).toBe('playing');
    expect(checkCount(s3)).toBe(0);
  });

  it('LGL-08: chỉ số ngoài phạm vi thì bị bỏ qua (trả đúng state cũ)', () => {
    const s = pick(start(pz), 0, 0, 1);
    for (const [p, c, v] of [[-1, 0, 0], [3, 0, 0], [0, -1, 0], [0, 2, 0], [0, 0, -1], [0, 0, 3], [0.5, 0, 0], [0, 0.5, 0], [0, 0, 1.5], [NaN, 0, 0], [0, 0, NaN], ['0', 0, 0], [0, 0, '1'], [undefined, 0, 0]]) {
      expect(pick(s, p, c, v), JSON.stringify([p, c, v])).toBe(s);
    }
    const t3 = start(generatePuzzle(3, 2));
    expect(pick(t3, 3, 1, 3)).not.toBe(t3); // tầng 3 có 4 người, 4 giá trị: chỉ số 3 hợp lệ
    expect(pick(t3, 4, 0, 0)).toBe(t3);
    expect(pick(t3, 0, 0, 4)).toBe(t3);
  });

  it('LGL-08: ô đã khóa do gợi ý bị bỏ qua', () => {
    let s = hint(justWrong(pz)); // ô (người 0, loại 0) sai nên bị điền và khóa
    expect(isLocked(s, 0, 0)).toBe(true);
    expect(cells(s)[0][0]).toBe(pz.solution[0][0]);
    expect(pick(s, 0, 0, (pz.solution[0][0] + 1) % 3)).toBe(s);
    expect(cells(s)[0][0]).toBe(pz.solution[0][0]);
    expect(isLocked(s, 1, 0)).toBe(false);
    expect(pick(s, 1, 0, 0)).not.toBe(s);
  });

  it('LGL-08: ván đã kết thúc (giải xong hoặc xem đáp án) thì pick bị bỏ qua', () => {
    const solved = solvedAt(pz, 1);
    expect(status(solved)).toBe('solved');
    expect(pick(solved, 0, 0, (pz.solution[0][0] + 1) % 3)).toBe(solved);
    const gone = giveUp(wrongChecks(pz, 2));
    expect(status(gone)).toBe('gaveup');
    expect(pick(gone, 0, 0, (pz.solution[0][0] + 1) % 3)).toBe(gone);
  });

  it('LGL-09: check bị bỏ qua khi chưa đủ ô; số lần kiểm không đổi', () => {
    const s0 = start(pz);
    expect(canCheck(s0)).toBe(false);
    expect(check(s0)).toBe(s0);
    const partial = fillGrid(start(pz), wrongGrid(pz));
    const missing = pick(start(pz), 0, 0, 0);
    expect(check(missing)).toBe(missing);
    expect(checkCount(missing)).toBe(0);
    expect(lastCheck(missing)).toBeNull();
    expect(canCheck(partial)).toBe(true);
  });

  it('LGL-09: check tăng số lần kiểm, trả số ô đúng trên tổng; chỉ có hai số, không nói ô nào đúng', () => {
    for (const tier of [1, 2, 3]) {
      const p = generatePuzzle(tier, 9);
      const total = cellCount(p);
      for (let k = 0; k < total; k++) {
        const g = gridWith(p, k);
        const s = check(fillGrid(start(p), g));
        const want = correctOf(p, g);
        expect(want, `bộ đếm của test, tầng ${tier} k=${k}`).toBe(k);
        expect(checkCount(s)).toBe(1);
        expect(lastCheck(s)).toEqual({ correctCells: k, total });
        expect(Object.keys(lastCheck(s)).sort()).toEqual(['correctCells', 'total']);
        expect(status(s), `tầng ${tier} k=${k}`).toBe('playing');
      }
    }
    const once = justWrong(pz);
    expect(checkCount(check(once))).toBe(2); // kiểm lại không đổi gì cũng tính một lần
    expect(checkCount(check(check(once)))).toBe(3);
  });

  it('LGL-09: mọi ô đúng thì giải xong (solved), total = số người × số loại', () => {
    for (const tier of [1, 2, 3]) {
      const p = generatePuzzle(tier, 4);
      const s = check(fillGrid(start(p), p.solution));
      expect(status(s)).toBe('solved');
      expect(lastCheck(s)).toEqual({ correctCells: cellCount(p), total: cellCount(p) });
      expect(checkCount(s)).toBe(1);
    }
    expect(lastCheck(justWrong(pz)).total).toBe(6);
    expect(lastCheck(check(fillGrid(start(generatePuzzle(1, 1)), generatePuzzle(1, 1).solution))).total).toBe(3);
    expect(lastCheck(check(fillGrid(start(generatePuzzle(3, 1)), generatePuzzle(3, 1).solution))).total).toBe(8);
  });

  it('LGL-10: hint bị bỏ qua trước lần kiểm đầu, và khi đã giải xong hay xem đáp án', () => {
    const s0 = fillGrid(start(pz), wrongGrid(pz));
    expect(canHint(s0)).toBe(false);
    expect(hint(s0)).toBe(s0);
    const empty = start(pz);
    expect(hint(empty)).toBe(empty);
    const solved = solvedAt(pz, 1);
    expect(canHint(solved)).toBe(false);
    expect(hint(solved)).toBe(solved);
    const gone = giveUp(wrongChecks(pz, 2));
    expect(hint(gone)).toBe(gone);
  });

  it('LGL-10: hint điền và khóa đúng ô đầu tiên (người rồi đến loại) đang sai; không tăng số lần kiểm; chỉ một lần', () => {
    for (const tier of [2, 3]) {
      const p = generatePuzzle(tier, 6);
      for (const k of [0, 1, 2, 3]) {
        const g = gridWith(p, k);
        // Ô đầu tiên sai theo thứ tự hàng (người) rồi cột (loại), tính độc lập trong test.
        let want = null;
        for (let i = 0; i < sizeOf(p) && !want; i++) for (let c = 0; c < p.categories.length && !want; c++) if (g[c][i] !== p.solution[c][i]) want = [i, c];
        const s = check(fillGrid(start(p), g));
        expect(canHint(s)).toBe(true);
        const h = hint(s);
        expect(hintUsed(h)).toBe(true);
        expect(checkCount(h)).toBe(1);
        const [wp, wc] = want;
        expect(cells(h)[wc][wp], `tầng ${tier} k=${k}`).toBe(p.solution[wc][wp]);
        expect(isLocked(h, wp, wc)).toBe(true);
        const locked = [];
        for (let i = 0; i < sizeOf(p); i++) for (let c = 0; c < p.categories.length; c++) if (isLocked(h, i, c)) locked.push([i, c]);
        expect(locked, `tầng ${tier} k=${k}`).toEqual([want]);
        // Các ô khác giữ nguyên.
        for (let i = 0; i < sizeOf(p); i++) for (let c = 0; c < p.categories.length; c++) if (i !== wp || c !== wc) expect(cells(h)[c][i]).toBe(g[c][i]);
        expect(canHint(h)).toBe(false);
        expect(hint(h)).toBe(h);
      }
    }
  });

  it('LGL-10: sau hint, check vẫn tăng số lần kiểm bình thường và có thể giải xong', () => {
    let s = hint(wrongChecks(pz, 1));
    expect(checkCount(s)).toBe(1);
    s = fillGrid(s, pz.solution);
    expect(isLocked(s, 0, 0)).toBe(true);
    s = check(s);
    expect(status(s)).toBe('solved');
    expect(checkCount(s)).toBe(2);
    expect(hintUsed(s)).toBe(true);
  });

  it('LGL-11: giveUp chỉ chạy khi đã kiểm ít nhất 2 lần và chưa giải xong; điền đáp án, ván kết thúc gaveup', () => {
    const s0 = fillGrid(start(pz), wrongGrid(pz));
    expect(canGiveUp(s0)).toBe(false);
    expect(giveUp(s0)).toBe(s0);
    const one = wrongChecks(pz, 1);
    expect(canGiveUp(one)).toBe(false);
    expect(giveUp(one)).toBe(one);
    const two = wrongChecks(pz, 2);
    expect(canGiveUp(two)).toBe(true);
    const g = giveUp(two, 9000);
    expect(status(g)).toBe('gaveup');
    expect(cells(g)).toEqual(pz.solution);
    expect(checkCount(g)).toBe(2);
    expect(canGiveUp(g)).toBe(false);
    expect(giveUp(g)).toBe(g);
    const solved = solvedAt(pz, 3);
    expect(giveUp(solved)).toBe(solved);
    expect(status(solved)).toBe('solved');
  });

  it('LGL-12: số sao theo lần kiểm: 1 lần là 3, 2 lần là 2, từ 3 lần là 1; có gợi ý là 1; xem đáp án hay chưa xong là 0', () => {
    expect(starsFor(start(pz))).toBe(0);
    expect(starsFor(wrongChecks(pz, 2))).toBe(0);
    expect(starsFor(solvedAt(pz, 1))).toBe(3);
    expect(starsFor(solvedAt(pz, 2))).toBe(2);
    expect(starsFor(solvedAt(pz, 3))).toBe(1);
    expect(starsFor(solvedAt(pz, 4))).toBe(1);
    expect(starsFor(solvedAt(pz, 7))).toBe(1);
    expect(starsFor(solvedAt(pz, 2, { withHint: true }))).toBe(1);
    expect(starsFor(solvedAt(pz, 3, { withHint: true }))).toBe(1);
    expect(starsFor(giveUp(wrongChecks(pz, 2)))).toBe(0);
    expect(starsFor(giveUp(wrongChecks(pz, 5)))).toBe(0);
  });

  it('LGL-12: result(state) là null khi đang chơi; khi kết thúc có solved, hint, checks, stars khớp', () => {
    expect(result(start(pz))).toBeNull();
    expect(result(wrongChecks(pz, 3))).toBeNull();
    expect(result(solvedAt(pz, 2))).toEqual({ solved: true, hint: false, checks: 2, stars: 2 });
    expect(result(solvedAt(pz, 2, { withHint: true }))).toEqual({ solved: true, hint: true, checks: 2, stars: 1 });
    expect(result(giveUp(wrongChecks(pz, 3)))).toEqual({ solved: false, hint: false, checks: 3, stars: 0 });
    expect(result(giveUp(hint(wrongChecks(pz, 2))))).toEqual({ solved: false, hint: true, checks: 2, stars: 0 });
  });
});

describe('mở tầng và lưu trên máy', () => {
  // Sửa ở giai đoạn Expert (spec expert-tier.md, EXP-01..04, EXP-14): `stars` bốn số, `unlocked` tối đa 4.
  const fresh = () => ({ unlocked: 1, stars: [0, 0, 0, 0] });
  const win = (stars, extra = {}) => ({ solved: true, hint: false, stars, ...extra });

  it('LGL-13: giải xong không gợi ý ở đúng tầng cao nhất đã mở thì mở tầng kế (tối đa 4)', () => {
    let p = afterPuzzle(fresh(), 1, win(3));
    expect(p).toEqual({ unlocked: 2, stars: [3, 0, 0, 0] });
    p = afterPuzzle(p, 2, win(2));
    expect(p).toEqual({ unlocked: 3, stars: [3, 2, 0, 0] });
    p = afterPuzzle(p, 3, win(1));
    expect(p).toEqual({ unlocked: 4, stars: [3, 2, 1, 0] });
    p = afterPuzzle(p, 4, win(2));
    expect(p).toEqual({ unlocked: 4, stars: [3, 2, 1, 2] });
  });

  it('LGL-13: có gợi ý, xem đáp án, hay chơi tầng thấp hơn/cao hơn tầng đã mở thì không mở thêm', () => {
    expect(afterPuzzle(fresh(), 1, win(1, { hint: true })).unlocked).toBe(1);
    expect(afterPuzzle(fresh(), 1, { solved: false, hint: false, stars: 0 }).unlocked).toBe(1);
    expect(afterPuzzle(fresh(), 1, { solved: false, hint: true, stars: 0 }).unlocked).toBe(1);
    const two = { unlocked: 2, stars: [3, 0, 0, 0] };
    expect(afterPuzzle(two, 1, win(3)).unlocked).toBe(2);
    expect(afterPuzzle(two, 3, win(3))).toEqual({ unlocked: 2, stars: [3, 0, 3, 0] }); // tầng cao hơn qua URL: sao tăng, tầng không nhảy
  });

  it('LGL-13: sao chỉ tăng, tầng không bao giờ giảm; thuần', () => {
    const p0 = { unlocked: 4, stars: [3, 2, 1, 1] };
    const before = structuredClone(p0);
    const p1 = afterPuzzle(p0, 2, win(1));
    expect(p0).toEqual(before);
    expect(p1).toEqual({ unlocked: 4, stars: [3, 2, 1, 1] });
    expect(afterPuzzle(p0, 3, { solved: false, hint: false, stars: 0 })).toEqual(before);
    expect(afterPuzzle(p0, 3, win(3)).stars).toEqual([3, 2, 3, 1]);
    expect(afterPuzzle(p0, 1, win(1)).unlocked).toBe(4);
  });

  it('LGL-14: lưu trong khóa kl_logic_<profileId> theo hồ sơ, JSON { unlocked, stars }', () => {
    const st = memStorage();
    expect(loadProgress(st, KID_ID)).toEqual({ unlocked: 1, stars: [0, 0, 0, 0] });
    saveProgress(st, KID_ID, afterPuzzle(loadProgress(st, KID_ID), 1, win(2)));
    expect([...st.map.keys()]).toEqual([`kl_logic_${KID_ID}`]);
    const raw = JSON.parse(st.map.get(`kl_logic_${KID_ID}`));
    expect(raw).toEqual({ unlocked: 2, stars: [2, 0, 0, 0] });
    expect(Object.keys(raw).sort()).toEqual(['stars', 'unlocked']);
    expect(loadProgress(st, KID_ID)).toEqual({ unlocked: 2, stars: [2, 0, 0, 0] });
    expect(loadProgress(st, OTHER_ID)).toEqual({ unlocked: 1, stars: [0, 0, 0, 0] });
    saveProgress(st, OTHER_ID, afterPuzzle(loadProgress(st, OTHER_ID), 1, win(3)));
    expect(loadProgress(st, KID_ID)).toEqual({ unlocked: 2, stars: [2, 0, 0, 0] });
    expect(loadProgress(st, OTHER_ID)).toEqual({ unlocked: 2, stars: [3, 0, 0, 0] });
  });

  it('LGL-14: giá trị hỏng, không phải JSON, không phải object, hay ngoài khoảng thì dùng tầng 1 và 0 sao; bộ nhớ bị chặn không ném lỗi', () => {
    const key = `kl_logic_${KID_ID}`;
    const dflt = { unlocked: 1, stars: [0, 0, 0, 0] };
    for (const bad of ['not json{', '[]', '"x"', 'null', '123', 'true']) expect(loadProgress(memStorage({ [key]: bad }), KID_ID), bad).toEqual(dflt);
    const bads = [
      { unlocked: 5, stars: [0, 0, 0, 0] },
      { unlocked: 0, stars: [0, 0, 0, 0] },
      { unlocked: 1.5, stars: [0, 0, 0, 0] },
      { unlocked: '2', stars: [0, 0, 0, 0] },
      { unlocked: 2, stars: [0, 4, 0, 0] },
      { unlocked: 2, stars: [0, -1, 0, 0] },
      { unlocked: 2, stars: [0, 0] },
      { unlocked: 2, stars: [0, 0, 0, 0, 0] },
      { unlocked: 2, stars: [0, 1.5, 0, 0] },
      { unlocked: 2, stars: ['1', 0, 0, 0] },
      { unlocked: 2, stars: 'abc' },
      { unlocked: 2 },
      { stars: [1, 1, 1, 1] },
    ];
    for (const b of bads) expect(loadProgress(memStorage({ [key]: JSON.stringify(b) }), KID_ID), JSON.stringify(b)).toEqual(dflt);
    expect(loadProgress(memStorage({ [key]: JSON.stringify({ unlocked: 3, stars: [3, 0, 2, 0] }) }), KID_ID)).toEqual({ unlocked: 3, stars: [3, 0, 2, 0] });
    const throwing = { getItem: () => null, setItem: () => { throw new Error('QuotaExceededError'); } };
    expect(() => saveProgress(throwing, KID_ID, { unlocked: 2, stars: [1, 0, 0, 0] })).not.toThrow();
    const blockedRead = { getItem: () => { throw new Error('SecurityError'); }, setItem: () => {} };
    expect(loadProgress(blockedRead, KID_ID)).toEqual(dflt);
  });

  it('LGL-14: khóa và giá trị lưu không chứa tên bé hay chữ của câu đố; chỉ unlocked và stars', () => {
    const st = memStorage();
    saveProgress(st, KID_ID, afterPuzzle(loadProgress(st, KID_ID), 1, win(3)));
    const all = [...st.map.entries()].flat().join('\n');
    expect(all).not.toMatch(/Ken|Aya|Mia|Leo|clue|name/i);
    expect(Object.keys(JSON.parse(st.map.get(`kl_logic_${KID_ID}`))).sort()).toEqual(['stars', 'unlocked']);
  });
});

describe('ghi kết quả', () => {
  it('LGL-15: toAttempt là null khi ván chưa kết thúc; đủ 11 trường khi giải xong', () => {
    const pz = generatePuzzle(2, 12);
    expect(toAttempt(start(pz))).toBeNull();
    expect(toAttempt(wrongChecks(pz, 2))).toBeNull();
    const a = toAttempt(solvedAt(pz, 2));
    expect(Object.keys(a).sort()).toEqual(['answer', 'correct', 'error_code', 'game', 'hint_used', 'params', 'skill', 'step', 'template', 'tier', 'time_ms']);
    expect(a).toMatchObject({
      game: 'logic',
      skill: 'logic.deduction',
      template: 'logic.t2',
      tier: 2,
      params: { s: 12, checks: 2, hint: 0 },
      answer: '2',
      correct: true,
      error_code: null,
      step: null,
      time_ms: 4321,
      hint_used: false,
    });
    expect(Object.keys(a.params).sort()).toEqual(['checks', 'hint', 's']);
  });

  it('LGL-15: có gợi ý thì hint = 1 và hint_used true, correct vẫn true; xem đáp án thì correct false', () => {
    const pz = generatePuzzle(3, 20015);
    const withHint = toAttempt(solvedAt(pz, 3, { withHint: true }));
    expect(withHint).toMatchObject({ template: 'logic.t3', tier: 3, params: { s: 20015 % 10000, checks: 3, hint: 1 }, answer: '3', correct: true, hint_used: true });
    const gave = toAttempt(giveUp(wrongChecks(pz, 4), 7000));
    expect(gave).toMatchObject({ game: 'logic', params: { s: 20015 % 10000, checks: 4, hint: 0 }, answer: '4', correct: false, time_ms: 7000, hint_used: false, error_code: null, step: null });
    const gaveHint = toAttempt(giveUp(hint(wrongChecks(pz, 2))));
    expect(gaveHint).toMatchObject({ params: { checks: 2, hint: 1 }, correct: false, hint_used: true });
    expect(toAttempt(solvedAt(generatePuzzle(1, 3), 1))).toMatchObject({ template: 'logic.t1', tier: 1, answer: '1' });
  });

  it('LGL-15: kiểm sai rồi chơi tiếp không tạo thêm; thời gian kẹp 0–3600000', () => {
    const pz = generatePuzzle(1, 2);
    const mid = wrongChecks(pz, 3);
    expect(toAttempt(mid)).toBeNull(); // chưa kết thúc thì không có kết quả
    const long = fillGrid(mid, pz.solution);
    expect(toAttempt(check(long, 99999999)).time_ms).toBe(3600000);
    expect(toAttempt(check(long, -5)).time_ms).toBe(0);
    expect(toAttempt(check(long, NaN)).time_ms).toBe(0);
    expect(Number.isInteger(toAttempt(check(long, 1234.6)).time_ms)).toBe(true);
    expect(toAttempt(check(long)).time_ms).toBe(0); // mặc định 0
  });

  it('LGL-15: kết quả hợp lệ theo PRG-02 (qua handleAttempts), không chứa mã hồ sơ, tên người hay manh mối', async () => {
    const f = mockFetch(() => new Response(null, { status: 201 }));
    const pz = generatePuzzle(3, 31);
    const list = [toAttempt(solvedAt(pz, 2)), toAttempt(giveUp(hint(wrongChecks(pz, 2))))];
    const cookie = `kl_kid=${await signKid(FAKE_ENV, KID_ID)}`;
    const res = await handleAttempts(req('/api/attempts', { method: 'POST', body: { attempts: list }, cookie }), FAKE_ENV);
    expect(res.status).toBe(200);
    const insert = f.mock.calls.find(([url, init]) => url.endsWith('/rest/v1/kid_attempts') && init.method === 'POST');
    const rows = JSON.parse(insert[1].body);
    expect(rows).toHaveLength(2);
    expect(rows.every((r) => r.game === 'logic' && r.skill === 'logic.deduction' && r.profile_id === KID_ID)).toBe(true);
    const sent = JSON.stringify(list);
    expect(sent).not.toMatch(/profile/i);
    for (const name of pz.people) expect(sent).not.toContain(name);
    for (const cl of pz.clues) expect(sent).not.toContain(cl.text);
    for (const cat of pz.categories) for (const v of cat.values) expect(sent).not.toContain(`"${v}"`);
  });
});
