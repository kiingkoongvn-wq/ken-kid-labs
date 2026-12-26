// Code Quest, robot đi cứu kho báu (specs/robot-kho-bau.md, RBT-01..13): luật chơi, ghép khối, sao, tiến độ. Logic thuần, không đụng DOM.
// Chương trình bé viết là một dãy khối phẳng: repeat … end, if … else … end. Thêm và xóa luôn theo cặp nên lúc nào cũng chạy được.
import { WORLDS, type StageData } from './robotStages.ts';

export type Dir = 'N' | 'E' | 'S' | 'W';
export type Block = 'move' | 'left' | 'right' | 'repeat' | 'if';
export type Token = { k: 'move' | 'left' | 'right' | 'if' | 'else' | 'end' } | { k: 'repeat'; n: number };
export type Node =
  | { k: 'move' | 'left' | 'right'; at: number }
  | { k: 'repeat'; at: number; end: number; n: number; body: Node[] }
  | { k: 'if'; at: number; mid: number; end: number; then: Node[]; else: Node[] };
export type Tile = '.' | '#' | '~' | 'b' | 'D' | 'G' | '*';
export type Level = { cols: number; rows: number; tiles: Tile[][]; start: { x: number; y: number; dir: Dir }; goal: { x: number; y: number }; gems: { x: number; y: number }[] };
export type Frame = { x: number; y: number; dir: Dir; at: number; event: 'bump' | 'slide' | null; gems: number[]; open: boolean };
export type Run = { frames: Frame[]; won: boolean; capped: boolean };
export type World = 1 | 2 | 3 | 4;
export type Stage = StageData & { index: number; id: string; world: World; number: number; level: Level; par: number };

export const MAX_BLOCKS = 40;
export const MIN_REPEAT = 2;
export const MAX_REPEAT = 12;
const MAX_FRAMES = 400;

const STEP: Record<Dir, [number, number]> = { N: [0, -1], E: [1, 0], S: [0, 1], W: [-1, 0] };
const DIRS: Dir[] = ['N', 'E', 'S', 'W'];
const turn = (d: Dir, by: 1 | 3): Dir => DIRS[(DIRS.indexOf(d) + by) % 4];
const FACING: Record<string, Dir> = { '^': 'N', '>': 'E', v: 'S', '<': 'W' };

// ---------- màn chơi (RBT-01..03) ----------
export function parseMap(map: readonly string[]): Level {
  let start: Level['start'] = { x: 0, y: 0, dir: 'E' };
  let goal = { x: -1, y: -1 };
  const gems: Level['gems'] = [];
  const tiles = map.map((row, y) =>
    [...row].map((c, x): Tile => {
      if (FACING[c]) {
        start = { x, y, dir: FACING[c] };
        return '.';
      }
      if (c === 'G') goal = { x, y };
      if (c === '*') gems.push({ x, y });
      return c as Tile;
    }),
  );
  return { cols: map[0].length, rows: map.length, tiles, start, goal, gems };
}

// Lời giải mẫu viết gọn thành dãy khối: M L R, 4(…), ?(tường:không tường).
export function compile(sol: string): Token[] {
  const out: Token[] = [];
  for (const [part] of sol.matchAll(/\d+\(|\?\(|[MLR:)]/g)) {
    if (part === 'M') out.push({ k: 'move' });
    else if (part === 'L') out.push({ k: 'left' });
    else if (part === 'R') out.push({ k: 'right' });
    else if (part === ')') out.push({ k: 'end' });
    else if (part === ':') out.push({ k: 'else' });
    else if (part === '?(') out.push({ k: 'if' });
    else out.push({ k: 'repeat', n: parseInt(part, 10) });
  }
  return out;
}

export const countBlocks = (tokens: readonly Token[]) => tokens.filter((t) => t.k !== 'else' && t.k !== 'end').length;

export const STAGES: Stage[] = WORLDS.flatMap((w, i) =>
  w.stages.map((s: StageData, j) => ({ ...s, index: i * 8 + j, id: `${i + 1}-${j + 1}`, world: (i + 1) as World, number: j + 1, level: parseMap(s.map), par: countBlocks(compile(s.sol)) })),
);
export const stageById = (id: string | null) => STAGES.find((s) => s.id === id) ?? null;

export const PALETTE: Record<World, Block[]> = {
  1: ['move', 'left', 'right'],
  2: ['move', 'left', 'right', 'repeat'],
  3: ['move', 'left', 'right', 'repeat', 'if'],
  4: ['move', 'left', 'right', 'repeat', 'if'],
};

// ---------- chạy chương trình (RBT-04..06) ----------
export function parse(tokens: readonly Token[]): Node[] {
  let i = 0;
  const list = (): Node[] => {
    const out: Node[] = [];
    while (i < tokens.length) {
      const t = tokens[i];
      if (t.k === 'end' || t.k === 'else') break;
      const at = i++;
      if (t.k === 'repeat') {
        const body = list();
        out.push({ k: 'repeat', at, n: t.n, body, end: i++ });
      } else if (t.k === 'if') {
        const then = list();
        const mid = i++;
        out.push({ k: 'if', at, then, mid, else: list(), end: i++ });
      } else out.push({ k: t.k, at });
    }
    return out;
  };
  return list();
}

export function runRobot(tokens: readonly Token[], level: Level): Run {
  let { x, y, dir } = level.start;
  let open = false;
  let gems: number[] = [];
  let won = false;
  let capped = false;
  let work = 0; // đếm cả khối rỗng, để Repeat lồng nhau mà không có lệnh nào vẫn dừng
  const frames: Frame[] = [{ x, y, dir, at: -1, event: null, gems, open }];
  const ahead = () => [x + STEP[dir][0], y + STEP[dir][1]] as const;
  const blocked = () => {
    const [nx, ny] = ahead();
    const tile = level.tiles[ny]?.[nx];
    return tile === undefined || tile === '#' || (tile === 'D' && !open);
  };
  const push = (at: number, event: Frame['event']) => frames.push({ x, y, dir, at, event, gems, open });
  const enter = (at: number, event: Frame['event']) => {
    [x, y] = ahead();
    const gem = level.gems.findIndex((g) => g.x === x && g.y === y);
    if (gem >= 0 && !gems.includes(gem)) gems = [...gems, gem];
    if (level.tiles[y][x] === 'b') open = true;
    if (x === level.goal.x && y === level.goal.y) won = true;
    push(at, event);
  };
  const stop = () => won || capped;
  const exec = (nodes: readonly Node[]) => {
    for (const nd of nodes) {
      if (stop()) return;
      if (frames.length > MAX_FRAMES || ++work > MAX_FRAMES * 10) {
        capped = true;
        return;
      }
      if (nd.k === 'repeat') for (let i = 0; i < nd.n && !stop(); i++) exec(nd.body);
      else if (nd.k === 'if') exec(blocked() ? nd.then : nd.else);
      else if (nd.k !== 'move') {
        dir = turn(dir, nd.k === 'right' ? 1 : 3);
        push(nd.at, null);
      } else if (blocked()) push(nd.at, 'bump');
      else {
        enter(nd.at, null);
        while (!won && level.tiles[y][x] === '~' && !blocked()) enter(nd.at, 'slide');
      }
    }
  };
  exec(parse(tokens));
  return { frames, won, capped };
}

// ---------- sao (RBT-07) ----------
export type Goals = { chest: boolean; gems: boolean; blocks: boolean; stars: 0 | 1 | 2 | 3 };
export function goalsOf(stage: Pick<Stage, 'level' | 'par'>, tokens: readonly Token[], r: Run): Goals {
  const gems = r.frames[r.frames.length - 1].gems.length === stage.level.gems.length;
  const blocks = countBlocks(tokens) <= stage.par;
  return { chest: r.won, gems, blocks, stars: (r.won ? 1 + Number(gems) + Number(blocks) : 0) as Goals['stars'] };
}

// ---------- ghép khối (RBT-08) ----------
export type Draft = { tokens: Token[]; cursor: number };
export const emptyDraft = (): Draft => ({ tokens: [], cursor: 0 });

export function addBlock(d: Draft, k: Block): Draft {
  if (countBlocks(d.tokens) >= MAX_BLOCKS) return d;
  const put: Token[] = k === 'repeat' ? [{ k, n: MIN_REPEAT }, { k: 'end' }] : k === 'if' ? [{ k }, { k: 'else' }, { k: 'end' }] : [{ k }];
  return { tokens: [...d.tokens.slice(0, d.cursor), ...put, ...d.tokens.slice(d.cursor)], cursor: d.cursor + 1 };
}

// Ba đầu mối của một khối chứa: vị trí mở, else (nếu có) và end của khối mà token i thuộc về.
function partsOf(tokens: readonly Token[], i: number): number[] {
  const stack: number[][] = [];
  for (let j = 0; j < tokens.length; j++) {
    const { k } = tokens[j];
    if (k === 'repeat' || k === 'if') stack.push([j]);
    else if (k === 'else') stack[stack.length - 1].push(j);
    else if (k === 'end') {
      const parts = [...stack.pop()!, j];
      if (parts.includes(i)) return parts;
    }
  }
  return [i];
}

// Xóa khối ngay trước con trỏ. Xóa Repeat hay If thì giữ các khối bên trong.
export function removeBlock(d: Draft): Draft {
  if (d.cursor === 0) return d;
  const gone = partsOf(d.tokens, d.cursor - 1);
  return { tokens: d.tokens.filter((_, i) => !gone.includes(i)), cursor: d.cursor - gone.filter((i) => i < d.cursor).length };
}

export function setRepeat(d: Draft, at: number, n: number): Draft {
  if (d.tokens[at]?.k !== 'repeat' || !Number.isInteger(n) || n < MIN_REPEAT || n > MAX_REPEAT) return d;
  return { ...d, tokens: d.tokens.map((t, i) => (i === at ? { k: 'repeat', n } : t)) };
}

export const moveCursor = (d: Draft, cursor: number): Draft => ({ ...d, cursor: Math.max(0, Math.min(d.tokens.length, cursor)) });

// ---------- trang phục và tiến độ (RBT-09..11) ----------
export const SKINS = [
  { name: 'Sunny', need: 0 },
  { name: 'Minty', need: 8 },
  { name: 'Pirate', need: 20 },
  { name: 'Ninja', need: 36 },
  { name: 'Astro', need: 56 },
  { name: 'King', need: 80 },
] as const;

export type RobotSave = { stars: number[]; skin: number };
type Storage = { getItem(k: string): string | null; setItem(k: string, v: string): void };
const saveKey = (profileId: string) => `kl_robot_${profileId}`;
export const totalOf = (stars: readonly number[]) => stars.reduce((a, b) => a + b, 0);
export const canWear = (stars: readonly number[], skin: number) => skin in SKINS && totalOf(stars) >= SKINS[skin].need;

export function cleanRobot(raw: unknown): RobotSave {
  const r = (raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}) as Record<string, unknown>;
  const list = Array.isArray(r.stars) ? r.stars : [];
  const stars = STAGES.map((_, i) => ([1, 2, 3].includes(list[i]) ? (list[i] as number) : 0));
  const skin = typeof r.skin === 'number' && Number.isInteger(r.skin) && canWear(stars, r.skin) ? r.skin : 0;
  return { stars, skin };
}

export function loadRobot(storage: Pick<Storage, 'getItem'>, profileId: string): RobotSave {
  try {
    return cleanRobot(JSON.parse(storage.getItem(saveKey(profileId)) ?? 'null'));
  } catch {
    return cleanRobot(null);
  }
}

export function saveRobot(storage: Storage, profileId: string, s: RobotSave): void {
  try {
    storage.setItem(saveKey(profileId), JSON.stringify({ stars: s.stars, skin: s.skin }));
  } catch {
    // Bộ nhớ đầy hoặc bị chặn: vẫn chơi được.
  }
}

export const recordStars = (s: RobotSave, index: number, stars: number): RobotSave => (stars > s.stars[index] ? { ...s, stars: s.stars.map((n, i) => (i === index ? stars : n)) } : s);
// Trang phục của `mine`, sao cao hơn ở từng màn của hai bản.
export const keepBest = (mine: RobotSave, other: RobotSave): RobotSave => ({ ...mine, stars: mine.stars.map((n, i) => Math.max(n, other.stars[i])) });
export const wear = (s: RobotSave, skin: number): RobotSave => (canWear(s.stars, skin) ? { ...s, skin } : s);

// Màn nên chơi tiếp: màn đầu tiên chưa có sao; xong hết thì màn đầu tiên chưa đủ 3 sao.
export function nextStage(stars: readonly number[]): Stage | null {
  return STAGES.find((s) => !stars[s.index]) ?? STAGES.find((s) => stars[s.index] < 3) ?? null;
}

// ---------- kết quả gửi lên (RBT-13) ----------
const SKILL: Record<World, string> = { 1: 'code.basic', 2: 'code.loop', 3: 'code.cond', 4: 'code.expert' };
export function toAttempt(stage: Stage, r: { stars: number; runs: number; blocks: number; hint: boolean; ms: number }) {
  return {
    game: 'code' as const,
    skill: SKILL[stage.world],
    template: `code.q${stage.world}`,
    tier: stage.world,
    params: { s: stage.index + 1, stars: r.stars, runs: Math.min(999, r.runs), blocks: r.blocks },
    answer: stage.id,
    correct: true,
    error_code: null,
    step: null,
    time_ms: Math.max(0, Math.min(3600000, Math.round(Number.isFinite(r.ms) ? r.ms : 0))),
    hint_used: r.hint,
  };
}
