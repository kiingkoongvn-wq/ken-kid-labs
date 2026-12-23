// Memory Match (MEM-03..10, MEM-15): chia thẻ, luật lật, tính sao, đổi tầng, lưu tầng trên máy. Logic thuần, không đụng DOM.
import content from '../../content/memory.json';
import concepts from '../../content/memory-concepts.json';
import { rng, type Rng } from './rng.ts';

export const THEMES = ['planets', 'animals', 'body', 'weather', 'plants'] as const;
export type Theme = (typeof THEMES)[number];
export type MemTier = 1 | 2 | 3;
// name: tên con vật cho trình đọc màn hình khi `word` là khái niệm (MHA-19).
export type Pair = { id: string; word: string; emoji: string; fact: string; clue: string; name?: string };
export type Card = { pair: string; kind: 'picture' | 'text'; label: string };
export type Dealt = { theme: Theme; tier: MemTier; seed: number; cols: number; rows: number; cards: Card[] };
export type CardStatus = 'down' | 'up' | 'matched';
export type GameState = { cards: Card[]; status: CardStatus[]; turns: number };
export type Result = { turns: number; time_ms: number; stars: 1 | 2 | 3 };
export type TierState = { tier: MemTier; ones: number };

export const PAIRS: Record<Theme, Pair[]> = content as Record<Theme, Pair[]>;
export const isTheme = (t: unknown): t is Theme => typeof t === 'string' && (THEMES as readonly string[]).includes(t);
// Động vật (MHA-19): mỗi tầng một bộ 8 cặp khái niệm, thay cho cặp hình và từ.
const CONCEPTS = concepts as Record<string, Pair[]>;
const setOf = (theme: Theme, tier: MemTier) => (theme === 'animals' ? CONCEPTS[tier] : PAIRS[theme]);
export const pairById = (theme: Theme, id: string) => (theme === 'animals' ? Object.values(CONCEPTS).flat() : PAIRS[theme]).find((p) => p.id === id);

// Kích thước lưới theo tầng: 3×4 (6 cặp), 4×4 (8 cặp), 4×5 (10 cặp).
export const GRID: Record<MemTier, { cols: number; rows: number }> = { 1: { cols: 3, rows: 4 }, 2: { cols: 4, rows: 4 }, 3: { cols: 4, rows: 5 } };
const MAX_MS = 3600000;

function shuffle<T>(r: Rng, xs: readonly T[]): T[] {
  const a = xs.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(r.next() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function deal(theme: Theme, tier: MemTier, seed: number): Dealt {
  const { cols, rows } = theme === 'animals' ? GRID[2] : GRID[tier];
  const r = rng(seed * 31 + THEMES.indexOf(theme) * 7919 + tier);
  const chosen = shuffle(r, setOf(theme, tier)).slice(0, (cols * rows) / 2);
  // Tầng 3: thẻ chữ hiện câu đố thay cho từ (MEM-05).
  const cards = shuffle(
    r,
    chosen.flatMap((p): Card[] => [
      { pair: p.id, kind: 'picture', label: p.emoji },
      { pair: p.id, kind: 'text', label: tier === 3 ? p.clue : p.word },
    ]),
  );
  return { theme, tier, seed, cols, rows, cards };
}

export const start = (d: Dealt): GameState => ({ cards: d.cards, status: d.cards.map(() => 'down'), turns: 0 });

const upIndexes = (s: GameState) => s.status.flatMap((x, i) => (x === 'up' ? [i] : []));

// Lật một thẻ (MEM-06, MEM-07). Lần lật bị bỏ qua thì trả lại đúng state cũ.
export function flip(s: GameState, index: number): GameState {
  if (s.status[index] !== 'down') return s;
  const up = upIndexes(s);
  if (up.length >= 2) return s;
  const status = s.status.slice();
  status[index] = 'up';
  if (up.length === 0) return { ...s, status };
  const other = up[0];
  if (s.cards[other].pair === s.cards[index].pair) {
    status[other] = 'matched';
    status[index] = 'matched';
  }
  return { ...s, status, turns: s.turns + 1 };
}

// Úp lại hai thẻ đang ngửa chưa ghép.
export function hide(s: GameState): GameState {
  if (upIndexes(s).length < 2) return s;
  return { ...s, status: s.status.map((x) => (x === 'up' ? 'down' : x)) };
}

export const isDone = (s: GameState) => s.status.length > 0 && s.status.every((x) => x === 'matched');

export function starsFor(turns: number, pairs: number): 1 | 2 | 3 {
  if (turns <= pairs + 2) return 3;
  if (turns <= 2 * pairs) return 2;
  return 1;
}

export function result(s: GameState, elapsedMs: number): Result | null {
  if (!isDone(s)) return null;
  return { turns: s.turns, time_ms: Math.max(0, Math.min(MAX_MS, Math.round(elapsedMs))), stars: starsFor(s.turns, s.cards.length / 2) };
}

// Đổi tầng (MEM-09): 3 sao lên tầng; hai ván 1 sao liền nhau xuống tầng; 2, 3 sao ngắt chuỗi 1 sao.
export function nextTier({ tier, ones }: TierState, stars: number): TierState {
  if (stars >= 3) return { tier: Math.min(3, tier + 1) as MemTier, ones: 0 };
  if (stars === 1) return ones >= 1 ? { tier: Math.max(1, tier - 1) as MemTier, ones: 0 } : { tier, ones: 1 };
  return { tier, ones: 0 };
}

type Storage = { getItem(k: string): string | null; setItem(k: string, v: string): void };
const tierKey = (profileId: string) => `kl_memory_${profileId}`;
const DEFAULT: TierState = { tier: 1, ones: 0 };

function readAll(storage: Storage, profileId: string): Record<string, unknown> {
  try {
    const v = JSON.parse(storage.getItem(tierKey(profileId)) ?? '{}');
    return v && typeof v === 'object' && !Array.isArray(v) ? v : {};
  } catch {
    return {};
  }
}

// Đọc tầng của một chủ đề (MEM-10). Giá trị hỏng hoặc ngoài 1–3 thì về tầng 1.
export function loadTier(storage: Storage, profileId: string, theme: string): TierState {
  const v = readAll(storage, profileId)[theme] as { tier?: unknown; ones?: unknown } | undefined;
  if (!v || typeof v !== 'object' || ![1, 2, 3].includes(v.tier as number)) return { ...DEFAULT };
  return { tier: v.tier as MemTier, ones: v.ones === 1 ? 1 : 0 };
}

export function saveTier(storage: Storage, profileId: string, theme: string, t: TierState): void {
  try {
    const all = readAll(storage, profileId);
    all[theme] = { tier: t.tier, ones: t.ones };
    storage.setItem(tierKey(profileId), JSON.stringify(all));
  } catch {
    // Bộ nhớ bị chặn hoặc đầy: bỏ qua, ván sau dùng tầng mặc định.
  }
}

// Kết quả gửi /api/attempts (MEM-15): chỉ số liệu của ván, không chữ của thẻ, không mã hồ sơ.
export function toAttempt(d: Dealt, r: Result) {
  const pairs = d.cards.length / 2;
  return {
    game: 'memory' as const,
    skill: `memory.${d.theme}`,
    template: 'memory.pairs',
    tier: d.tier,
    params: { pairs, turns: r.turns, stars: r.stars },
    answer: String(r.turns),
    correct: r.stars >= 2,
    error_code: null,
    step: null,
    time_ms: Math.min(MAX_MS, r.time_ms),
  };
}
