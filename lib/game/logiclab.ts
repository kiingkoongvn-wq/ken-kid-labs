// Logic Lab (LGL-01..15): câu đố lưới suy luận tiếng Anh, sinh từ (tầng, seed), luôn có đúng một đáp án.
// Logic thuần, không đụng DOM: mọi hàm trả state mới, thao tác bị bỏ qua thì trả đúng state cũ (cùng tham chiếu).
import { rng, type Rng } from './rng.ts';
import { bumpTiers, loadTiers, saveTiers, type Tier, type TierProgress } from './tiers.ts';

// ---------- dữ liệu cố định (LGL-01) ----------
export const NAMES = ['Mia', 'Leo', 'Zoe', 'Sam', 'Ava', 'Ben', 'Eli', 'Amy', 'Max', 'Ivy', 'Kai', 'Lily', 'Noah', 'Ruby', 'Jack', 'Anna'];

export const POOLS = {
  pet: ['cat', 'dog', 'fish', 'bird', 'rabbit', 'turtle', 'hamster', 'horse'],
  drink: ['milk', 'tea', 'juice', 'water', 'cocoa', 'soda', 'lemonade', 'smoothie'],
  hobby: ['reading', 'drawing', 'painting', 'dancing', 'singing', 'cooking', 'hiking', 'swimming'],
  color: ['red', 'blue', 'green', 'yellow', 'purple', 'orange', 'pink', 'white'],
  fruit: ['apples', 'bananas', 'grapes', 'oranges', 'peaches', 'melons', 'cherries', 'mangoes'],
  sport: ['tennis', 'soccer', 'baseball', 'basketball', 'volleyball', 'golf', 'badminton', 'cricket'],
} as const;
export type Key = keyof typeof POOLS;
const KEYS = Object.keys(POOLS) as Key[];
// Động từ nguyên mẫu / ngôi thứ ba theo loại (LGL-07).
const VERB: Record<Key, [string, string]> = {
  pet: ['own', 'owns'],
  drink: ['drink', 'drinks'],
  hobby: ['enjoy', 'enjoys'],
  color: ['like', 'likes'],
  fruit: ['eat', 'eats'],
  sport: ['play', 'plays'],
};

// ---------- kiểu dữ liệu ----------
export type Category = { key: Key; values: string[] };
type Plain = { kind: 'direct' | 'negative'; p: number; c: number; v: number };
type Cross = { kind: 'cross'; c1: number; v1: number; c2: number; v2: number; neg: boolean };
type Bare = Plain | Cross;
export type Clue = Bare & { text: string };
export type Puzzle = { tier: Tier; seed: number; people: string[]; categories: Category[]; clues: Clue[]; solution: number[][] };
type Solvable = { people: string[]; categories: Category[]; clues: Clue[] };

const SHAPE: Record<Tier, { n: number; k: number; lo: number; hi: number }> = {
  1: { n: 3, k: 1, lo: 3, hi: 4 },
  2: { n: 3, k: 2, lo: 5, hi: 6 },
  3: { n: 4, k: 2, lo: 7, hi: 8 },
  4: { n: 4, k: 3, lo: 10, hi: 13 }, // EXP-12: 4 người × 3 loại, 13824 cách gán
};
const MAX_MS = 3600000;

// ---------- bộ giải ----------
const permCache = new Map<number, number[][]>();
function permsOf(n: number): number[][] {
  let ps = permCache.get(n);
  if (!ps) {
    ps = n === 0 ? [[]] : permsOf(n - 1).flatMap((p) => Array.from({ length: n }, (_, i) => [...p.slice(0, i), n - 1, ...p.slice(i)]));
    permCache.set(n, ps);
  }
  return ps;
}

// Manh mối đúng với lời giải `sol` (sol[c][p] = giá trị của người p ở loại c) không?
function holds(cl: Bare, sol: number[][]): boolean {
  if (cl.kind !== 'cross') return (sol[cl.c][cl.p] === cl.v) === (cl.kind === 'direct');
  const q = sol[cl.c1].indexOf(cl.v1); // người có giá trị v1 ở loại c1
  const same = sol[cl.c2][q] === cl.v2;
  return cl.neg ? !same : same;
}

// Mọi lời giải thỏa mọi manh mối; chỉ đọc people, categories, clues. Kiểm manh mối ngay khi đã gán đủ các loại nó cần.
export function solve(puzzle: Solvable): number[][][] {
  const K = puzzle.categories.length;
  const ps = permsOf(puzzle.people.length);
  const levelOf = (cl: Clue) => (cl.kind === 'cross' ? Math.max(cl.c1, cl.c2) : cl.c);
  const byLevel = Array.from({ length: K }, (_, c) => puzzle.clues.filter((cl) => levelOf(cl) === c));
  const out: number[][][] = [];
  const go = (c: number, acc: number[][]) => {
    if (c === K) return void out.push(acc.map((p) => p.slice()));
    for (const p of ps) {
      const next = [...acc, p];
      if (byLevel[c].every((cl) => holds(cl, next))) go(c + 1, next);
    }
  };
  go(0, []);
  return out;
}

// ---------- bộ sinh ----------
const obj = (cat: Category, v: number) => (cat.key === 'pet' ? `the ${cat.values[v]}` : cat.values[v]);

function textOf(people: string[], cats: Category[], cl: Bare): string {
  if (cl.kind === 'cross') {
    const a = cats[cl.c1];
    const b = cats[cl.c2];
    const verb2 = cl.neg ? `does not ${VERB[b.key][0]}` : VERB[b.key][1];
    return `The person who ${VERB[a.key][1]} ${obj(a, cl.v1)} ${verb2} ${obj(b, cl.v2)}.`;
  }
  const cat = cats[cl.c];
  const [inf, third] = VERB[cat.key];
  return cl.kind === 'direct' ? `${people[cl.p]} ${third} ${obj(cat, cl.v)}.` : `${people[cl.p]} does not ${inf} ${obj(cat, cl.v)}.`;
}

function shuffle<T>(r: Rng, xs: readonly T[]): T[] {
  const a = xs.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(r.next() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// Seed dẫn xuất xác định cho mỗi lần thử.
const derive = (seed: number, tier: number, attempt: number) => (Math.imul(seed ^ Math.imul(tier, 0x85ebca6b), 0x9e3779b1) ^ Math.imul(attempt + 1, 0x27d4eb2f)) >>> 0;

function attempt(tier: Tier, seed: number, a: number): Puzzle | null {
  const { n, k, lo, hi } = SHAPE[tier];
  const r = rng(derive(seed, tier, a));
  const people = shuffle(r, NAMES).slice(0, n);
  const categories: Category[] = shuffle(r, KEYS)
    .slice(0, k)
    .map((key) => ({ key, values: shuffle(r, POOLS[key]).slice(0, n) }));
  const solution = categories.map(() => shuffle(r, permsOf(n)[0]));

  // Mọi manh mối đúng với đáp án.
  const pool: Bare[] = [];
  for (let c = 0; c < k; c++) {
    for (let p = 0; p < n; p++) {
      for (let v = 0; v < n; v++) pool.push({ kind: solution[c][p] === v ? 'direct' : 'negative', p, c, v });
    }
  }
  if (tier > 1) {
    for (let c1 = 0; c1 < k; c1++) {
      for (let c2 = 0; c2 < k; c2++) {
        if (c1 === c2) continue;
        for (let v1 = 0; v1 < n; v1++) {
          for (let v2 = 0; v2 < n; v2++) {
            const same = solution[c2][solution[c1].indexOf(v1)] === v2;
            pool.push({ kind: 'cross', c1, v1, c2, v2, neg: !same });
          }
        }
      }
    }
  }

  // Thêm manh mối (chọn tốt nhất trong vài ứng viên ngẫu nhiên) cho tới khi còn đúng một lời giải.
  let left: number[][][] = [[]];
  for (let c = 0; c < k; c++) left = left.flatMap((acc) => permsOf(n).map((p) => [...acc, p]));
  const chosen: Bare[] = [];
  while (left.length > 1 && chosen.length < hi) {
    const needCross = tier > 1 && chosen.length === 0;
    const cands = pool.filter((cl) => !chosen.includes(cl) && (!needCross || cl.kind === 'cross'));
    let best: { cl: Bare; rest: number[][][] } | null = null;
    for (let i = 0; i < 8; i++) {
      const cl = r.pick(cands);
      const rest = left.filter((s) => holds(cl, s));
      if (rest.length < left.length && (!best || rest.length < best.rest.length)) best = { cl, rest };
    }
    if (!best) continue;
    chosen.push(best.cl);
    left = best.rest;
  }
  if (left.length !== 1) return null;

  // Đủ số manh mối tối thiểu của tầng: thêm manh mối đúng (thừa), không làm mất tính duy nhất.
  const want = Math.max(chosen.length, r.int(lo, hi));
  while (chosen.length < want) {
    const cl = r.pick(pool);
    if (!chosen.includes(cl) && (tier > 1 || cl.kind !== 'cross')) chosen.push(cl);
  }
  // Tầng 4 cần suy luận chéo giữa các loại: ít nhất 3 manh mối cross (EXP-13).
  if (tier === 4 && chosen.filter((cl) => cl.kind === 'cross').length < 3) return null;
  const clues = shuffle(r, chosen).map((cl) => ({ ...cl, text: textOf(people, categories, cl) }) as Clue);
  const puzzle: Puzzle = { tier, seed, people, categories, clues, solution };
  // Chứng minh duy nhất bằng chính bộ giải của sản phẩm trước khi trả về.
  const sols = solve(puzzle);
  return sols.length === 1 && sols[0].every((row, c) => row.every((v, p) => v === solution[c][p])) ? puzzle : null;
}

export function generatePuzzle(tier: number, seed: number): Puzzle {
  if (![1, 2, 3, 4].includes(tier)) throw new Error('Invalid tier');
  if (!Number.isInteger(seed) || seed < 1) throw new Error('Invalid seed');
  for (let a = 0; a < 500; a++) {
    const pz = attempt(tier as Tier, seed, a);
    if (pz) return pz;
  }
  throw new Error('Cannot build puzzle');
}

// ---------- trạng thái một ván (LGL-08..12) ----------
export type State = {
  puzzle: Puzzle;
  grid: (number | null)[][]; // [c][p]
  locked: boolean[][]; // [c][p], ô bị khóa do gợi ý
  checks: number;
  last: { correctCells: number; total: number } | null;
  hinted: boolean;
  end: 'solved' | 'gaveup' | null;
  ms: number;
};

const dims = (s: State) => ({ n: s.puzzle.people.length, k: s.puzzle.categories.length });
const clampMs = (ms: number) => Math.max(0, Math.min(MAX_MS, Math.round(Number.isFinite(ms) ? ms : 0)));

export function start(puzzle: Puzzle): State {
  const n = puzzle.people.length;
  const k = puzzle.categories.length;
  return {
    puzzle,
    grid: Array.from({ length: k }, () => Array<number | null>(n).fill(null)),
    locked: Array.from({ length: k }, () => Array<boolean>(n).fill(false)),
    checks: 0,
    last: null,
    hinted: false,
    end: null,
    ms: 0,
  };
}

export const status = (s: State): 'playing' | 'solved' | 'gaveup' => s.end ?? 'playing';
export const cells = (s: State) => s.grid;
export const isLocked = (s: State, p: number, c: number) => !!s.locked[c]?.[p];
export const checkCount = (s: State) => s.checks;
export const lastCheck = (s: State) => s.last;
export const hintUsed = (s: State) => s.hinted;
export const canCheck = (s: State) => s.end === null && s.grid.every((row) => row.every((v) => v !== null));
export const canHint = (s: State) => s.end === null && s.checks >= 1 && !s.hinted;
export const canGiveUp = (s: State) => s.end === null && s.checks >= 2;

export function pick(s: State, p: number, c: number, v: number): State {
  const { n, k } = dims(s);
  if (s.end !== null) return s;
  if (![p, v].every((x) => Number.isInteger(x) && x >= 0 && x < n) || !Number.isInteger(c) || c < 0 || c >= k) return s;
  if (s.locked[c][p] || s.grid[c][p] === v) return s;
  const grid = s.grid.map((row) => row.slice());
  grid[c][p] = v;
  return { ...s, grid };
}

export function check(s: State, elapsedMs = 0): State {
  if (!canCheck(s)) return s;
  const { puzzle } = s;
  const total = s.grid.length * puzzle.people.length;
  const correctCells = s.grid.reduce((a, row, c) => a + row.filter((v, p) => v === puzzle.solution[c][p]).length, 0);
  const solved = correctCells === total;
  return { ...s, checks: s.checks + 1, last: { correctCells, total }, end: solved ? 'solved' : null, ms: solved ? clampMs(elapsedMs) : s.ms };
}

// Điền và khóa ô đầu tiên (người rồi đến loại) đang trống hoặc sai.
export function hint(s: State): State {
  if (!canHint(s)) return s;
  const { n, k } = dims(s);
  for (let p = 0; p < n; p++) {
    for (let c = 0; c < k; c++) {
      if (s.grid[c][p] === s.puzzle.solution[c][p]) continue;
      const grid = s.grid.map((row) => row.slice());
      const locked = s.locked.map((row) => row.slice());
      grid[c][p] = s.puzzle.solution[c][p];
      locked[c][p] = true;
      return { ...s, grid, locked, hinted: true };
    }
  }
  return s;
}

export function giveUp(s: State, elapsedMs = 0): State {
  if (!canGiveUp(s)) return s;
  return { ...s, grid: s.puzzle.solution.map((row) => row.slice()), end: 'gaveup', ms: clampMs(elapsedMs) };
}

export function starsFor(s: State): 0 | 1 | 2 | 3 {
  if (s.end !== 'solved') return 0;
  if (s.hinted) return 1;
  return s.checks === 1 ? 3 : s.checks === 2 ? 2 : 1;
}

export function result(s: State) {
  if (s.end === null) return null;
  return { solved: s.end === 'solved', hint: s.hinted, checks: s.checks, stars: starsFor(s) as number };
}
export type PuzzleResult = NonNullable<ReturnType<typeof result>>;

// ---------- tiến độ trên máy (LGL-13, LGL-14) ----------
export type Progress = TierProgress;
const progressKey = (profileId: string) => `kl_logic_${profileId}`;
export const loadProgress = (storage: Parameters<typeof loadTiers>[0], profileId: string): Progress => loadTiers(storage, progressKey(profileId));
export const saveProgress = (storage: Parameters<typeof saveTiers>[0], profileId: string, progress: Progress): void => saveTiers(storage, progressKey(profileId), progress);

// Giải xong không dùng gợi ý ở tầng cao nhất đã mở thì mở tầng kế.
export const afterPuzzle = (progress: Progress, tier: Tier, r: { solved: boolean; hint: boolean; stars: number }): Progress => bumpTiers(progress, tier, r.stars, r.solved && !r.hint);

// ---------- kết quả gửi lên (LGL-15) ----------
export function toAttempt(s: State) {
  if (s.end === null) return null;
  return {
    game: 'logic' as const,
    skill: 'logic.deduction',
    template: `logic.t${s.puzzle.tier}`,
    tier: s.puzzle.tier,
    params: { s: s.puzzle.seed % 10000, checks: s.checks, hint: s.hinted ? 1 : 0 },
    answer: String(s.checks),
    correct: s.end === 'solved',
    error_code: null,
    step: null,
    time_ms: s.ms,
    hint_used: s.hinted,
  };
}
