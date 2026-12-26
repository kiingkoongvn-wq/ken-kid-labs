// Logic Lab, "Thám tử phá án" (specs/tham-tu.md): dựng vụ án, bảng ✗/✓, chỉ ra người làm, gợi ý, sao và cấp bậc.
// Logic thuần, không đụng DOM. Mỗi vụ dựng từ số thứ tự nên luôn giống nhau; chỉ nhận bộ thẻ giải được bằng loại trừ từng bước.
import { rng, type Rng } from './rng.ts';
import { BOOKS, SPOTS, type Story } from './caseList.ts';
import type { Tier } from './tiers.ts';

// ---------- dữ liệu cố định ----------
export const CAST = [
  { name: 'Mia', icon: '🐱' },
  { name: 'Leo', icon: '🦁' },
  { name: 'Zoe', icon: '🐰' },
  { name: 'Sam', icon: '🐶' },
  { name: 'Ava', icon: '🦊' },
  { name: 'Ben', icon: '🐻' },
  { name: 'Kai', icon: '🐼' },
  { name: 'Lily', icon: '🐸' },
] as const;

type Value = { name: string; icon: string; short: string };
const v = (name: string, icon: string, short = name.replace(/^(in the|at the|an?) /, '')): Value => ({ name, icon, short });
// yes / no: phần đầu của câu khẳng định và phủ định, ghép với tên giá trị.
export const FACTS = {
  place: { title: 'Where?', yes: 'was', no: 'was not', values: [v('in the kitchen', '🍳'), v('in the garden', '🌳'), v('in the library', '📚'), v('in the bathroom', '🛁'), v('at the beach', '🏖️'), v('at the zoo', '🦓')] },
  drink: { title: 'Drink?', yes: 'drank', no: 'did not drink', values: [v('milk', '🥛'), v('juice', '🧃'), v('tea', '🍵'), v('soda', '🥤'), v('coconut water', '🥥', 'coconut')] },
  wear: { title: 'Wore?', yes: 'wore', no: 'did not wear', values: [v('a hat', '🎩'), v('a scarf', '🧣'), v('glasses', '👓'), v('gloves', '🧤'), v('a crown', '👑')] },
  hold: { title: 'Had?', yes: 'had', no: 'did not have', values: [v('an umbrella', '☂️'), v('a bag', '🎒'), v('a camera', '📷'), v('a candle', '🕯️'), v('a trumpet', '🎺')] },
} as const;
export type FactKey = keyof typeof FACTS;
const KEYS = Object.keys(FACTS) as FactKey[];

const SHAPE: Record<Tier, { n: number; k: number; lo: number; hi: number; direct: number; cross: number; proof: number }> = {
  1: { n: 3, k: 1, lo: 3, hi: 3, direct: 1, cross: 0, proof: 3 },
  2: { n: 3, k: 2, lo: 4, hi: 6, direct: 1, cross: 1, proof: 3 },
  3: { n: 4, k: 2, lo: 5, hi: 8, direct: 1, cross: 2, proof: 4 },
  4: { n: 4, k: 3, lo: 7, hi: 11, direct: 2, cross: 3, proof: 4 },
};

// ---------- kiểu ----------
export type Person = { name: string; icon: string };
export type Fact = { key: FactKey; title: string; values: Value[] };
// who: người p có (hay không có, nếu neg) giá trị v; cross: người có v1 cũng có (hay không có) v2; did: người làm có (hay không có) v.
type Bare = { kind: 'who'; p: number; c: number; v: number; neg: boolean } | { kind: 'cross'; c1: number; v1: number; c2: number; v2: number; neg: boolean } | { kind: 'did'; c: number; v: number; neg: boolean };
export type Card = Bare & { text: string; icons: string; spot: (typeof SPOTS)[number] };
export type Case = {
  id: string; // '<tập>-<số>'
  index: number;
  book: Tier;
  number: number;
  story: Story;
  people: Person[];
  facts: Fact[];
  cards: Card[];
  solution: number[][]; // [dữ kiện][người] là số thứ tự giá trị
  culprit: number;
};
export type Cell = { c: number; p: number; v: number };

// ---------- suy luận từng bước (DET-03) ----------
// Mỗi bước là một ô vừa biết chắc và thẻ dẫn tới nó; card null là do loại trừ trong hàng hay cột.
type Step = Cell & { yes: boolean; card: number | null };
type Known = { steps: Step[]; can: boolean[][][]; suspects: boolean[] };

function deduce(n: number, k: number, cards: readonly Bare[]): Known {
  const can = Array.from({ length: k }, () => Array.from({ length: n }, () => Array<boolean>(n).fill(true)));
  const placed = Array.from({ length: k }, () => Array<boolean>(n).fill(false)); // đã có ✓
  const steps: Step[] = [];
  const suspects = Array<boolean>(n).fill(true);
  const all = Array.from({ length: n }, (_, i) => i);
  const sure = (c: number, p: number, x: number) => can[c][p][x] && all.every((y) => y === x || !can[c][p][y]);
  let moved = true;
  const drop = (c: number, p: number, x: number, card: number | null) => {
    if (!can[c][p][x]) return;
    can[c][p][x] = false;
    moved = true;
    steps.push({ c, p, v: x, yes: false, card });
  };
  const set = (c: number, p: number, x: number, card: number | null) => {
    if (placed[c][p]) return;
    placed[c][p] = true;
    steps.push({ c, p, v: x, yes: true, card });
    moved = true;
    for (const y of all) {
      if (y !== x) can[c][p][y] = false;
      if (y !== p) can[c][y][x] = false;
    }
  };
  while (moved) {
    moved = false;
    cards.forEach((cl, i) => {
      if (cl.kind === 'who') return cl.neg ? drop(cl.c, cl.p, cl.v, i) : set(cl.c, cl.p, cl.v, i);
      if (cl.kind === 'did') return;
      for (const p of all) {
        const { c1, v1, c2, v2 } = cl;
        if (cl.neg) {
          if (sure(c1, p, v1)) drop(c2, p, v2, i);
          if (sure(c2, p, v2)) drop(c1, p, v1, i);
        } else {
          if (!can[c1][p][v1]) drop(c2, p, v2, i);
          if (!can[c2][p][v2]) drop(c1, p, v1, i);
        }
      }
    });
    // Hàng hay cột chỉ còn một chỗ.
    for (let c = 0; c < k; c++) {
      for (const a of all) {
        const row = all.filter((x) => can[c][a][x]);
        if (row.length === 1) set(c, a, row[0], null);
        const col = all.filter((p) => can[c][p][a]);
        if (col.length === 1) set(c, col[0], a, null);
      }
    }
  }
  for (const cl of cards) {
    if (cl.kind !== 'did') continue;
    for (const p of all) if (cl.neg ? sure(cl.c, p, cl.v) : !can[cl.c][p][cl.v]) suspects[p] = false;
  }
  return { steps, can, suspects };
}
const solved = (k: Known) => k.suspects.filter(Boolean).length === 1 && k.can.every((c) => c.every((row) => row.filter(Boolean).length === 1));

// ---------- dựng vụ án ----------
function shuffle<T>(r: Rng, xs: readonly T[]): T[] {
  const a = xs.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = r.int(0, i);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function textOf(people: Person[], facts: Fact[], did: string, cl: Bare): string {
  const say = (c: number, x: number, neg: boolean) => `${FACTS[facts[c].key][neg ? 'no' : 'yes']} ${facts[c].values[x].name}`;
  if (cl.kind === 'who') return `${people[cl.p].name} ${say(cl.c, cl.v, cl.neg)}.`;
  if (cl.kind === 'did') return `The one who ${did} ${say(cl.c, cl.v, cl.neg)}.`;
  return `The one who ${say(cl.c1, cl.v1, false)} ${say(cl.c2, cl.v2, cl.neg)}.`;
}
function iconsOf(people: Person[], facts: Fact[], icon: string, cl: Bare): string {
  const sign = cl.neg ? '✗' : '✓';
  if (cl.kind === 'who') return `${people[cl.p].icon} ${sign} ${facts[cl.c].values[cl.v].icon}`;
  if (cl.kind === 'did') return `${icon} ${sign} ${facts[cl.c].values[cl.v].icon}`;
  return `${facts[cl.c1].values[cl.v1].icon} ${sign} ${facts[cl.c2].values[cl.v2].icon}`;
}

function build(index: number, seed: number): Case | null {
  const book = (Math.floor(index / 8) + 1) as Tier;
  const number = (index % 8) + 1;
  const story = BOOKS[book - 1].cases[number - 1];
  const { n, k, lo, hi, direct, cross, proof } = SHAPE[book];
  const r = rng(seed);
  const people = shuffle(r, CAST).slice(0, n);
  const facts: Fact[] = shuffle(r, KEYS).slice(0, k).map((key) => ({ key, title: FACTS[key].title, values: shuffle<Value>(r, FACTS[key].values).slice(0, n) }));
  const all = Array.from({ length: n }, (_, i) => i);
  const solution = facts.map(() => shuffle(r, all));
  const culprit = r.int(0, n - 1);

  // Không thẻ nào nói thẳng dữ kiện của người làm, để bé phải suy ra.
  const yes: Bare[] = [];
  const no: Bare[] = [];
  const link: Bare[] = [];
  for (let c = 0; c < k; c++) {
    for (const p of all) for (const x of all) solution[c][p] === x ? yes.push({ kind: 'who', p, c, v: x, neg: false }) : no.push({ kind: 'who', p, c, v: x, neg: true });
    for (let d = 0; d < c; d++) {
      for (const a of all) for (const b of all) {
        const neg = solution[d][solution[c].indexOf(a)] !== b;
        link.push(r.next() < 0.5 ? { kind: 'cross', c1: c, v1: a, c2: d, v2: b, neg } : { kind: 'cross', c1: d, v1: b, c2: c, v2: a, neg });
      }
    }
  }
  const c = r.int(0, k - 1);
  const did: Bare = { kind: 'did', c, v: solution[c][culprit], neg: false };
  // Bỏ dần từng thẻ, thẻ nối hai dữ kiện bỏ sau cùng, tới khi không bỏ thêm được nữa (DET-04).
  let cards: Bare[] = [did, ...shuffle(r, yes.filter((x) => x.kind === 'who' && x.p !== culprit)).slice(0, direct), ...shuffle(r, no), ...shuffle(r, link)];
  if (!solved(deduce(n, k, cards))) return null;
  for (const cl of [...shuffle(r, no), ...shuffle(r, link), ...yes]) {
    const less = cards.filter((x) => x !== cl);
    if (less.length < cards.length && solved(deduce(n, k, less))) cards = less;
  }
  if (cards.length < lo || cards.length > hi || cards.filter((x) => x.kind === 'cross').length < cross) return null;
  const spots = shuffle(r, SPOTS);
  const full = shuffle(r, cards).map((cl, i) => ({ ...cl, text: textOf(people, facts, story.did, cl), icons: iconsOf(people, facts, story.icon, cl), spot: spots[i] }) as Card);
  const made = { id: `${book}-${number}`, index, book, number, story, people, facts, cards: full, solution, culprit };
  // Chỉ nhầm ai cũng phải chứng minh được bằng vài thẻ, không đưa ra cả xấp (DET-07).
  return all.every((p) => proofFor(made, p).length <= proof) ? made : null;
}

export const CASE_COUNT = BOOKS.length * 8;
const cache = new Map<number, Case>();
export function caseAt(index: number): Case {
  let c = cache.get(index) ?? null;
  for (let a = 0; !c && a < 5000; a++) c = build(index, (index + 1) * 7919 + a * 104729);
  if (!c) throw new Error('Cannot build case');
  cache.set(index, c);
  return c;
}
export function caseById(id: string | null): Case | null {
  const m = /^([1-4])-([1-8])$/.exec(id ?? '');
  return m ? caseAt((Number(m[1]) - 1) * 8 + Number(m[2]) - 1) : null;
}

// ---------- bảng (DET-06) ----------
export type Mark = 'yes' | 'no' | null;
export type Board = Mark[][][]; // [dữ kiện][người][giá trị], chỉ dấu bé tự đặt
export const emptyBoard = (k: Case): Board => k.facts.map(() => k.people.map(() => k.people.map(() => null)));
// Dấu đang hiện: ô trống cùng hàng hay cột với ✓ thì tự là ✗.
export const markAt = (b: Board, { c, p, v: x }: Cell): Mark => b[c][p][x] ?? (b[c][p].includes('yes') || b[c].some((row) => row[x] === 'yes') ? 'no' : null);
export function tap(b: Board, at: Cell): Board {
  const now = markAt(b, at);
  const next: Mark = now === null ? 'no' : now === 'no' ? 'yes' : null;
  return b.map((grid, c) => (c !== at.c ? grid : grid.map((row, p) => row.map((m, x) => {
    if (p === at.p && x === at.v) return next;
    return next === 'yes' && m === 'yes' && (p === at.p || x === at.v) ? null : m; // mỗi hàng, cột một ✓
  }))));
}
export const rowDone = (k: Case, b: Board, p: number) => k.facts.every((_, c) => markAt(b, { c, p, v: k.solution[c][p] }) === 'yes');

// ---------- chỉ nhầm: thẻ chứng minh (DET-07) ----------
export function proofFor(k: Case, p: number): number[] {
  if (p === k.culprit) return [];
  const ids = k.cards.map((_, i) => i);
  const proves = (set: number[]) => !deduce(k.people.length, k.facts.length, set.map((i) => k.cards[i])).suspects[p];
  const search = (size: number, from: number, set: number[]): number[] | null => {
    if (set.length === size) return proves(set) ? set : null;
    for (let i = from; i < ids.length; i++) {
      const hit = search(size, i + 1, [...set, i]);
      if (hit) return hit;
    }
    return null;
  };
  for (let size = 1; size < ids.length; size++) {
    const hit = search(size, 0, []);
    if (hit) return hit;
  }
  return ids;
}

// ---------- gợi ý (DET-09) ----------
export type Hint = { kind: 'wrong'; c: number; p: number } | { kind: 'card'; card: number; cell: Cell; yes: boolean } | { kind: 'line'; cell: Cell; yes: boolean; by: 'row' | 'column' } | { kind: 'accuse'; card: number };
export function hintFor(k: Case, b: Board): Hint {
  for (const [c, grid] of b.entries()) {
    for (const [p, row] of grid.entries()) {
      if (row.some((m, x) => m && (m === 'yes') !== (k.solution[c][p] === x))) return { kind: 'wrong', c, p };
    }
  }
  for (const { card, yes, ...cell } of deduce(k.people.length, k.facts.length, k.cards).steps) {
    if (markAt(b, cell) === (yes ? 'yes' : 'no')) continue;
    // Loại bằng ✗ mà ô đó đã là ✓ thì không thể xảy ra: dấu sai đã báo ở trên.
    if (card !== null) return { kind: 'card', card, cell, yes };
    // Hàng của người đó hay cột của giá trị đó chỉ còn một ô: nói đúng chỗ bé cần nhìn.
    const row = k.people.every((_, x) => x === cell.v || markAt(b, { ...cell, v: x }) === 'no');
    return { kind: 'line', cell, yes, by: row ? 'row' : 'column' };
  }
  return { kind: 'accuse', card: k.cards.findIndex((x) => x.kind === 'did') };
}

// ---------- sao (DET-08), cấp bậc (DET-12), bản lưu (DET-10) ----------
export type Goals = { first: boolean; board: boolean; stars: number };
export function goalsOf(k: Case, b: Board, wrong: number): Goals {
  const first = wrong === 0;
  const board = rowDone(k, b, k.culprit);
  return { first, board, stars: 1 + Number(first) + Number(board) };
}

export const RANKS = [
  { name: 'Rookie', need: 0 },
  { name: 'Helper', need: 10 },
  { name: 'Detective', need: 24 },
  { name: 'Inspector', need: 44 },
  { name: 'Chief', need: 66 },
  { name: 'Master', need: 90 },
] as const;
export const totalOf = (stars: readonly number[]) => stars.reduce((a, b) => a + b, 0);
export const rankOf = (stars: readonly number[]) => RANKS.reduce((best, x, i) => (totalOf(stars) >= x.need ? i : best), 0);

export type CaseSave = { stars: number[] };
type Storage = { getItem(k: string): string | null; setItem(k: string, v: string): void };
const saveKey = (profileId: string) => `kl_cases_${profileId}`;

export function cleanCases(raw: unknown): CaseSave {
  const list = raw && typeof raw === 'object' && Array.isArray((raw as { stars?: unknown }).stars) ? (raw as { stars: unknown[] }).stars : [];
  return { stars: Array.from({ length: CASE_COUNT }, (_, i) => ([1, 2, 3].includes(list[i] as number) ? (list[i] as number) : 0)) };
}
export function loadCases(storage: Pick<Storage, 'getItem'>, profileId: string): CaseSave {
  try {
    return cleanCases(JSON.parse(storage.getItem(saveKey(profileId)) ?? 'null'));
  } catch {
    return cleanCases(null);
  }
}
export function saveCases(storage: Storage, profileId: string, s: CaseSave): void {
  try {
    storage.setItem(saveKey(profileId), JSON.stringify({ stars: s.stars }));
  } catch {
    // Bộ nhớ đầy hoặc bị chặn: vẫn chơi được.
  }
}
export const recordStars = (s: CaseSave, index: number, stars: number): CaseSave => (stars > s.stars[index] ? { stars: s.stars.map((n, i) => (i === index ? stars : n)) } : s);
export const keepBest = (a: CaseSave, b: CaseSave): CaseSave => ({ stars: a.stars.map((n, i) => Math.max(n, b.stars[i])) });

// Vụ nên phá tiếp: vụ đầu tiên chưa có sao; xong hết thì vụ đầu tiên chưa đủ 3 sao.
export function nextCase(stars: readonly number[]): number | null {
  const fresh = stars.findIndex((n) => !n);
  const i = fresh >= 0 ? fresh : stars.findIndex((n) => n < 3);
  return i >= 0 ? i : null;
}
export const idOf = (index: number) => `${Math.floor(index / 8) + 1}-${(index % 8) + 1}`;
export const storyOf = (index: number) => BOOKS[Math.floor(index / 8)].cases[index % 8];

// ---------- kết quả gửi lên (DET-13) ----------
export function toAttempt(k: Case, r: { stars: number; wrong: number; hint: boolean; ms: number }) {
  return {
    game: 'logic' as const,
    skill: 'logic.deduction',
    template: `logic.t${k.book}`,
    tier: k.book,
    params: { s: k.index + 1, stars: r.stars, checks: r.wrong + 1, hint: r.hint ? 1 : 0 },
    answer: k.id,
    correct: r.wrong === 0,
    error_code: null,
    step: null,
    time_ms: Math.max(0, Math.min(3600000, Math.round(Number.isFinite(r.ms) ? r.ms : 0))),
    hint_used: r.hint,
  };
}
