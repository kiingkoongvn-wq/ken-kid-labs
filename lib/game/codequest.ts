// Code Quest (CQ-01..15): chương trình robot sinh từ (tầng, seed), trình thông dịch chạy trên cấu trúc dữ liệu (không eval),
// phiên 5 câu, sao, mở tầng. Logic thuần, không đụng DOM: mọi hàm trả state mới, thao tác bị bỏ qua thì trả đúng state cũ.
import { rng, type Rng } from './rng.ts';
import { bumpTiers, loadTiers, saveTiers, type Tier, type TierProgress } from './tiers.ts';

export type Dir = 'N' | 'E' | 'S' | 'W';
export type Node = { op: 'move' } | { op: 'left' } | { op: 'right' } | { op: 'repeat'; n: number; body: Node[] } | { op: 'if'; then: Node[]; else: Node[] };
export type Pos = { x: number; y: number; dir: Dir };
export type Cell = { x: number; y: number };
export type Grid = { size: number; walls: readonly Cell[] };
export type Program = { tier: Tier; seed: number; size: number; walls: Cell[]; start: Pos; program: Node[] };
export type Step = Pos & { op?: 'move' | 'left' | 'right' };
export type RunResult = { final: Pos; path: Step[]; steps: number; capped: boolean };

const MAX_STEPS = 500;
const MAX_MS = 3600000;
const DELTA: Record<Dir, [number, number]> = { N: [0, -1], E: [1, 0], S: [0, 1], W: [-1, 0] };
const LEFT: Record<Dir, Dir> = { N: 'W', W: 'S', S: 'E', E: 'N' };
const RIGHT: Record<Dir, Dir> = { N: 'E', E: 'S', S: 'W', W: 'N' };
const DIRS: Dir[] = ['N', 'E', 'S', 'W'];

// ---------- trình thông dịch (CQ-06..09) ----------
export function run(program: readonly Node[], startPos: Pos, grid: Grid): RunResult {
  const walls = new Set(grid.walls.map((w) => `${w.x},${w.y}`));
  let { x, y, dir } = startPos;
  const path: Step[] = [{ x, y, dir }];
  let capped = false;
  // Ô phía trước là tường hoặc ngoài lưới?
  const blocked = () => {
    const nx = x + DELTA[dir][0];
    const ny = y + DELTA[dir][1];
    return nx < 0 || ny < 0 || nx >= grid.size || ny >= grid.size || walls.has(`${nx},${ny}`);
  };
  const exec = (nodes: readonly Node[]) => {
    for (const nd of nodes) {
      if (capped) return;
      if (nd.op === 'repeat') {
        for (let i = 0; i < nd.n && !capped; i++) exec(nd.body);
      } else if (nd.op === 'if') {
        exec(blocked() ? nd.then : nd.else);
      } else {
        if (path.length - 1 >= MAX_STEPS) {
          capped = true;
          return;
        }
        if (nd.op === 'move') {
          if (!blocked()) {
            x += DELTA[dir][0];
            y += DELTA[dir][1];
          }
        } else dir = nd.op === 'left' ? LEFT[dir] : RIGHT[dir];
        path.push({ x, y, dir, op: nd.op });
      }
    }
  };
  exec(program);
  return { final: { x, y, dir }, path, steps: path.length - 1, capped };
}

// ---------- hướng dẫn từng bước (CQ-26) ----------
const WORD: Record<Dir, string> = { N: 'north', E: 'east', S: 'south', W: 'west' };
const OPNAME = { move: 'move', left: 'turn left', right: 'turn right' } as const;
const at = (p: Pos) => `row ${p.y + 1}, column ${p.x + 1}, facing ${WORD[p.dir]}`;

// Các dòng: "Start: …", mỗi lệnh đã chạy một dòng ("<k>. <lệnh>: <vị trí>"), "Ends at …".
export function walkthrough(start: Pos, result: RunResult): string[] {
  const lines = [`Start: ${at(start)}`];
  for (let k = 1; k < result.path.length; k++) {
    const a = result.path[k - 1];
    const b = result.path[k];
    const stuck = b.op === 'move' && a.x === b.x && a.y === b.y;
    lines.push(stuck ? `${k}. move: blocked, stays at ${at(b)}` : `${k}. ${OPNAME[b.op!]}: ${at(b)}`);
  }
  lines.push(`Ends at ${at(result.final)}`);
  return lines;
}

// ---------- hiển thị chương trình (CQ-05) ----------
export function renderProgram(program: readonly Node[], depth = 0): string[] {
  const pad = '  '.repeat(depth);
  return program.flatMap((nd): string[] => {
    if (nd.op === 'move') return [`${pad}move`];
    if (nd.op === 'left') return [`${pad}turn left`];
    if (nd.op === 'right') return [`${pad}turn right`];
    if (nd.op === 'repeat') return [`${pad}repeat ${nd.n} times {`, ...renderProgram(nd.body, depth + 1), `${pad}}`];
    return [`${pad}if wall ahead {`, ...renderProgram(nd.then, depth + 1), `${pad}} else {`, ...renderProgram(nd.else, depth + 1), `${pad}}`];
  });
}

// ---------- bộ sinh (CQ-01..04) ----------
const SIZE: Record<Tier, number> = { 1: 5, 2: 6, 3: 7, 4: 7 };
const WALLS: Record<Tier, [number, number]> = { 1: [0, 0], 2: [2, 4], 3: [4, 7], 4: [5, 8] };
const CMDS: Record<Tier, [number, number]> = { 1: [4, 10], 2: [5, 12], 3: [6, 16], 4: [10, 22] };

const count = (nodes: readonly Node[]): number => nodes.reduce((a, n) => a + 1 + (n.op === 'repeat' ? count(n.body) : n.op === 'if' ? count(n.then) + count(n.else) : 0), 0);
const flat = (nodes: readonly Node[]): Node[] => nodes.flatMap((n) => [n, ...(n.op === 'repeat' ? flat(n.body) : n.op === 'if' ? [...flat(n.then), ...flat(n.else)] : [])]);

function leaf(r: Rng): Node {
  const x = r.next();
  return x < 0.55 ? { op: 'move' } : x < 0.78 ? { op: 'left' } : { op: 'right' };
}

// rep: số repeat đang bao quanh; tầng 2 chỉ cho 1 cấp (không lồng), tầng 3 cho 2 cấp; if chỉ ở tầng 3 và không lồng trong if.
function seq(r: Rng, tier: Tier, len: number, rep: number, inIf: boolean): Node[] {
  return Array.from({ length: len }, (): Node => {
    const x = r.next();
    if (tier > 1 && rep < (tier === 2 ? 1 : 2) && x < 0.3) return { op: 'repeat', n: r.int(2, 4), body: seq(r, tier, r.int(1, 3), rep + 1, inIf) };
    if (tier === 3 && !inIf && x >= 0.3 && x < 0.52) return { op: 'if', then: seq(r, tier, r.int(1, 2), rep, true), else: seq(r, tier, r.int(1, 2), rep, true) };
    return leaf(r);
  });
}

// Tầng 4 (EXP-15, EXP-16): repeat lồng tối đa 3 cấp, if lồng tối đa 2 cấp (if có thể nằm trong repeat và ngược lại).
function seq4(r: Rng, len: number, rep: number, ifs: number): Node[] {
  return Array.from({ length: len }, (): Node => {
    const x = r.next();
    if (rep < 3 && x < 0.3) return { op: 'repeat', n: r.int(2, 4), body: seq4(r, r.int(1, 3), rep + 1, ifs) };
    if (ifs < 2 && x >= 0.3 && x < 0.5) return { op: 'if', then: seq4(r, r.int(1, 2), rep, ifs + 1), else: seq4(r, r.int(1, 2), rep, ifs + 1) };
    return leaf(r);
  });
}

// Có khối điều khiển nằm trong khối điều khiển khác không?
const nested = (nodes: readonly Node[], inCtl = false): boolean =>
  nodes.some((n) => (n.op === 'repeat' ? inCtl || nested(n.body, true) : n.op === 'if' ? inCtl || nested(n.then, true) || nested(n.else, true) : false));

function shuffle<T>(r: Rng, xs: readonly T[]): T[] {
  const a = xs.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(r.next() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function generateProgram(tier: number, seed: number): Program {
  if (![1, 2, 3, 4].includes(tier)) throw new Error('Invalid tier');
  if (!Number.isInteger(seed) || seed < 1) throw new Error('Invalid seed');
  const t = tier as Tier;
  const size = SIZE[t];
  const r = rng(Math.imul(seed, 0x9e3779b1) ^ Math.imul(t, 0x85ebca6b));
  const cells: Cell[] = [];
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) cells.push({ x, y });
  for (let attempt = 0; attempt < 2000; attempt++) {
    const order = shuffle(r, cells);
    const nWalls = r.int(WALLS[t][0], WALLS[t][1]);
    const walls = order.slice(0, nWalls);
    const s = order[nWalls];
    const startPos: Pos = { x: s.x, y: s.y, dir: r.pick(DIRS) };
    const program = t === 4 ? seq4(r, r.int(3, 6), 0, 0) : seq(r, t, t === 1 ? r.int(4, 10) : t === 2 ? r.int(2, 5) : r.int(3, 6), 0, false);
    const n = count(program);
    if (n < CMDS[t][0] || n > CMDS[t][1]) continue;
    const ops = new Set(flat(program).map((nd) => nd.op));
    if (t >= 2 && !ops.has('repeat')) continue;
    if (t >= 3 && !ops.has('if')) continue;
    if (t === 4 && !nested(program)) continue;
    const out = run(program, startPos, { size, walls });
    if (out.capped || out.steps > (t === 4 ? 200 : 100) || (out.final.x === startPos.x && out.final.y === startPos.y)) continue;
    return { tier: t, seed, size, walls, start: startPos, program };
  }
  throw new Error('Cannot build program');
}

// ---------- phiên 5 câu (CQ-10..12) ----------
const ROUNDS = 5;

export function sessionSeeds(base: number): number[] {
  const r = rng(Math.imul(base, 0x9e3779b1) ^ 0x5bd1e995);
  const seeds: number[] = [];
  while (seeds.length < ROUNDS) {
    const v = r.int(1, 2 ** 30);
    if (!seeds.includes(v)) seeds.push(v);
  }
  return seeds;
}

type Slot = { puzzle: Program; result: RunResult; pick: { x: number; y: number; ms: number } | null };
export type State = { tier: Tier; pos: number; slots: Slot[]; base?: number; skipped?: boolean };

export function start(tier: number, base: number): State {
  const slots = sessionSeeds(base).map((seed): Slot => {
    const puzzle = generateProgram(tier, seed);
    return { puzzle, result: run(puzzle.program, puzzle.start, puzzle), pick: null };
  });
  return { tier: tier as Tier, pos: 0, slots, base };
}

export const question = (s: State) => ({ number: s.pos + 1, of: ROUNDS as 5, puzzle: s.slots[s.pos].puzzle, result: s.slots[s.pos].result });
export const isDone = (s: State) => s.pos === ROUNDS - 1 && s.slots[s.pos].pick !== null;

export function feedback(s: State): { ok: boolean; x: number; y: number; final: Pos } | null {
  const { pick, result } = s.slots[s.pos];
  if (!pick) return null;
  return { ok: pick.x === result.final.x && pick.y === result.final.y, x: pick.x, y: pick.y, final: result.final };
}

export function answer(s: State, x: number, y: number, elapsedMs = 0): State {
  const slot = s.slots[s.pos];
  const { size, walls } = slot.puzzle;
  if (slot.pick) return s;
  if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || y < 0 || x >= size || y >= size) return s;
  if (walls.some((w) => w.x === x && w.y === y)) return s;
  const ms = Math.max(0, Math.min(MAX_MS, Math.round(Number.isFinite(elapsedMs) ? elapsedMs : 0)));
  const slots = s.slots.slice();
  slots[s.pos] = { ...slot, pick: { x, y, ms } };
  return { ...s, slots };
}

// Skip (SKP-03): một lần mỗi phiên, câu chưa trả lời; câu thay sinh từ một seed khác 5 seed của phiên.
export const canSkip = (s: State) => !s.skipped && !isDone(s) && s.slots[s.pos].pick === null;
export function skip(s: State): State {
  if (!canSkip(s)) return s;
  const taken = new Set(s.slots.map((q) => q.puzzle.seed));
  const r = rng(Math.imul((s.base ?? s.slots[0].puzzle.seed) + s.pos + 1, 0x85ebca6b) ^ 0x27d4eb2f);
  let seed = r.int(1, 2 ** 30);
  while (taken.has(seed)) seed = r.int(1, 2 ** 30);
  const puzzle = generateProgram(s.tier, seed);
  const slots = s.slots.slice();
  slots[s.pos] = { puzzle, result: run(puzzle.program, puzzle.start, puzzle), pick: null };
  return { ...s, slots, skipped: true };
}

export function next(s: State): State {
  if (isDone(s) || !s.slots[s.pos].pick) return s;
  return { ...s, pos: s.pos + 1 };
}

export function finish(s: State) {
  if (!isDone(s)) return null;
  const correct = s.slots.filter((q) => q.pick && q.pick.x === q.result.final.x && q.pick.y === q.result.final.y).length;
  const stars = (correct <= 2 ? 0 : correct - 2) as 0 | 1 | 2 | 3;
  return { correct, total: ROUNDS as 5, stars };
}
export type SessionResult = NonNullable<ReturnType<typeof finish>>;

// ---------- tiến độ trên máy (CQ-13, CQ-14) ----------
export type Progress = TierProgress;
const progressKey = (profileId: string) => `kl_code_${profileId}`;
export const loadProgress = (storage: Parameters<typeof loadTiers>[0], profileId: string): Progress => loadTiers(storage, progressKey(profileId));
export const saveProgress = (storage: Parameters<typeof saveTiers>[0], profileId: string, progress: Progress): void => saveTiers(storage, progressKey(profileId), progress);

// ≥ 3 đúng ở tầng cao nhất đã mở thì mở tầng kế; sao chỉ tăng.
export const afterSession = (progress: Progress, tier: Tier, r: { correct: number; stars?: number }): Progress =>
  bumpTiers(progress, tier, r.stars ?? (r.correct <= 2 ? 0 : r.correct - 2), r.correct >= 3);

// ---------- kết quả gửi lên (CQ-15) ----------
const SKILL: Record<Tier, string> = { 1: 'code.basic', 2: 'code.loop', 3: 'code.cond', 4: 'code.expert' };
export function toAttempts(s: State) {
  return s.slots.flatMap((q, i) => {
    if (!q.pick) return [];
    const { x, y, ms } = q.pick;
    return [
      {
        game: 'code' as const,
        skill: SKILL[s.tier],
        template: `code.t${s.tier}`,
        tier: s.tier,
        params: { x, y, n: i + 1 },
        answer: `${x},${y}`,
        correct: x === q.result.final.x && y === q.result.final.y,
        error_code: null,
        step: null,
        time_ms: ms,
        hint_used: false,
      },
    ];
  });
}
