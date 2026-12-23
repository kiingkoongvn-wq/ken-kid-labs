// Quái Vật Tiếng Việt (specs/quai-vat.md, QVT-04..14, QVT-25..29): logic thuần của trận đấu chính tả và tiến độ.
// Không đụng DOM, không gọi mạng. Tiến độ lưu trong localStorage; component gửi bản đã làm sạch lên /api/spelling (QVT-27).
import content from '../../content/spelling.json';
import content2 from '../../content/spelling-2.json';
import { rng } from './rng.ts';

export type Monster = {
  id: string;
  chapter: number;
  land: string;
  name: string;
  short: string;
  error: string;
  taunt: string;
  lose: string;
  hit: string;
  miss: string;
  tip: string;
};
export type PickQ = { id: string; monster: string; type: 'pick'; text: string; options: string[]; answer: string; why: string };
export type FindQ = { id: string; monster: string; type: 'find'; text: string; wrong: string; answer: string; why: string };
export type SentenceQ = { id: string; monster: string; type: 'sentence'; options: string[]; answer: string; why: string };
// Sửa 12/2026 (QVT-28): Ghép chữ (mảnh nối liền) và Ghép câu (từ nối bằng dấu cách); `extra` là mảnh nhiễu.
export type BuildQ = { id: string; monster: string; type: 'build'; text: string; parts: string[]; extra: string[]; answer: string; why: string };
export type OrderQ = { id: string; monster: string; type: 'order'; words: string[]; extra: string[]; answer: string; why: string };
// MHA-23: điền âm, vần vào chỗ "_"; `full` là cả chữ sau khi điền.
export type FillQ = { id: string; monster: string; type: 'fill'; text: string; options: string[]; answer: string; full: string; why: string };
export type Question = FillQ | PickQ | FindQ | SentenceQ | BuildQ | OrderQ;
export const isTiles = (q: Question): q is BuildQ | OrderQ => q.type === 'build' || q.type === 'order';
// Các mảnh cần chạm theo thứ tự để ghép ra đáp án.
export const tilesOf = (q: BuildQ | OrderQ) => (q.type === 'build' ? q.parts : q.words);
export const joinTiles = (q: BuildQ | OrderQ, pieces: string[]) => pieces.join(q.type === 'build' ? '' : ' ');

// Mùa 1 (Vương quốc Chữ Việt) và mùa 2 (Lâu Đài Hỏi Ngã, MHA-22), mỗi mùa 10 quái.
export const SEASONS: Monster[][] = [(content as { monsters: Monster[] }).monsters, (content2 as { monsters: Monster[] }).monsters];
export const MONSTERS: Monster[] = SEASONS.flat();
const SEASON1 = (content as { questions: Question[] }).questions;
export const QUESTIONS: Question[] = [...SEASON1, ...(content2 as { questions: Question[] }).questions];
const BY_ID = new Map(QUESTIONS.map((q) => [q.id, q]));
export const questionById = (id: string): Question => {
  const q = BY_ID.get(id);
  if (!q) throw new Error(`không có câu ${id}`);
  return q;
};
export const monsterById = (id: string) => MONSTERS.find((m) => m.id === id);
export const isMonster = (id: unknown): id is string => typeof id === 'string' && MONSTERS.some((m) => m.id === id);

export const BOSS = 'phu-thuy';
export const HEARTS = 5;
export const BAR = 5; // một thanh máu của trùm (QVT-10)
// QVT-33: quái 1–9 có 13 máu để mỗi màn cần ít nhất 10 câu đúng (Đòn Bút Thần ở chuỗi 3, 6, 9 gây 2 máu).
export const MONSTER_HP = 13;
export const RETRY_AFTER = 2; // QVT-07: câu sai quay lại sau 2 câu khác
export const SCARVES = ['#E5484D', '#30A46C', '#6B4EFF', '#FF8A3D'] as const;
export const SCARF_NAMES = ['đỏ', 'xanh lá', 'tím', 'cam'] as const;

// Từ trong câu "tìm từ sai": bỏ dấu câu dính ở đầu, cuối.
export const stripWord = (w: string) => w.replace(/[.,!?;:"]/g, '');
export const wordsOf = (q: FindQ) => q.text.split(' ');

export type Battle = {
  monster: string;
  seed: number;
  turn: number;
  hp: number;
  maxHp: number;
  hearts: number;
  heartsLost: number;
  streak: number;
  bestStreak: number;
  shield: boolean;
  lensUsed: boolean;
  removed: string | null;
  correct: number;
  answered: number;
  phase: number;
  deck: string[];
  retry: { id: string; after: number }[];
  prefer: string[];
  current: string;
  options: string[];
  missed: { id: string; chosen: string }[];
  status: 'play' | 'won' | 'rest';
};

export type Outcome = { correct: boolean; damage: number; combo: boolean; shieldGained: boolean; shieldUsed: boolean; heartLost: boolean };

function shuffle<T>(xs: readonly T[], seed: number): T[] {
  const r = rng(seed);
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = r.int(0, i);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// QVT-10: giai đoạn của trùm theo máu còn lại; quái thường luôn giai đoạn 1.
const phaseOf = (monster: string, hp: number) => (monster !== BOSS ? 1 : hp > 2 * BAR ? 1 : hp > BAR ? 2 : 3);

// Sửa 12/2026 (QVT-10): trùm giai đoạn 1 hỏi pick và build, giai đoạn 2 find (của chương 1–9), giai đoạn 3 sentence và order của trùm.
function bankFor(monster: string, phase: number): string[] {
  if (monster !== BOSS) return QUESTIONS.filter((q) => q.monster === monster).map((q) => q.id);
  const types: string[] = phase === 1 ? ['pick', 'build'] : phase === 2 ? ['find'] : ['sentence', 'order'];
  return SEASON1.filter((q) => types.includes(q.type) && (phase === 3 ? q.monster === BOSS : q.monster !== BOSS)).map((q) => q.id);
}

function makeDeck(b: Pick<Battle, 'monster' | 'seed' | 'turn' | 'prefer'>, phase: number, avoid?: string): string[] {
  const bank = bankFor(b.monster, phase);
  const deck = shuffle(bank, b.seed * 7919 + b.turn * 31 + phase);
  // Trùm giai đoạn 1: câu bé từng trượt lên trước (QVT-10).
  const first = phase === 1 && b.monster === BOSS ? b.prefer.filter((id) => bank.includes(id)) : [];
  const rest = deck.filter((id) => !first.includes(id));
  if (avoid && rest.length > 1 && rest[0] === avoid && first.length === 0) rest.push(rest.shift() as string);
  return [...first, ...rest];
}

function optionsFor(id: string, seed: number): string[] {
  const q = questionById(id);
  if (q.type === 'find') return wordsOf(q).map(stripWord);
  if (isTiles(q)) return shuffle([...tilesOf(q), ...q.extra], seed);
  return shuffle(q.options, seed);
}

// Chọn câu kế tiếp: câu sai đã chờ đủ thì hỏi lại, không thì rút từ bộ câu (hết thì xáo lại).
function advance(b: Battle): Battle {
  const phase = phaseOf(b.monster, b.hp);
  let deck = phase === b.phase ? b.deck : makeDeck(b, phase);
  // Câu sai của giai đoạn trước không hỏi lại ở giai đoạn sau của trùm (dạng câu khác).
  let retry = phase === b.phase ? b.retry : [];
  const turn = b.turn + 1;
  let current: string;
  const due = retry.find((r) => r.after <= 0);
  if (due) {
    current = due.id;
    retry = retry.filter((r) => r !== due);
  } else {
    if (deck.length === 0) deck = makeDeck({ ...b, turn, prefer: [] }, phase, b.current);
    current = deck[0];
    deck = deck.slice(1);
    retry = retry.map((r) => ({ ...r, after: r.after - 1 }));
  }
  return { ...b, phase, deck, retry, turn, current, options: optionsFor(current, b.seed * 131 + turn), removed: null };
}

export function newBattle(monster: string, seed: number, prefer: string[] = []): Battle {
  const maxHp = monster === BOSS ? 3 * BAR : MONSTER_HP;
  const base: Battle = {
    monster,
    seed,
    turn: 0,
    hp: maxHp,
    maxHp,
    hearts: HEARTS,
    heartsLost: 0,
    streak: 0,
    bestStreak: 0,
    shield: false,
    lensUsed: false,
    removed: null,
    correct: 0,
    answered: 0,
    phase: 0,
    deck: [],
    retry: [],
    prefer: [...prefer],
    current: '',
    options: [],
    missed: [],
    status: 'play',
  };
  return advance(base);
}

// Lựa chọn đúng của câu hiện tại: câu "tìm từ sai" thì là chữ sai cần bấm vào.
export function correctChoice(b: Battle): string {
  const q = questionById(b.current);
  return q.type === 'find' ? q.wrong : q.answer;
}

// Chữ viết đúng để hiện cho bé sau khi trả lời.
export function rightSpelling(q: Question): string {
  return q.type === 'fill' ? q.full : q.answer;
}

export function answer(b: Battle, choice: string): { battle: Battle; outcome: Outcome } {
  const none: Outcome = { correct: false, damage: 0, combo: false, shieldGained: false, shieldUsed: false, heartLost: false };
  if (b.status !== 'play') return { battle: b, outcome: none };
  const ok = choice === correctChoice(b);
  if (ok) {
    const streak = b.streak + 1;
    const combo = streak % 3 === 0;
    const damage = combo ? 2 : 1;
    const hp = Math.max(0, b.hp - damage);
    const shieldGained = streak % 5 === 0 && !b.shield;
    const next: Battle = {
      ...b,
      hp,
      streak,
      bestStreak: Math.max(b.bestStreak, streak),
      shield: b.shield || streak % 5 === 0,
      correct: b.correct + 1,
      answered: b.answered + 1,
      status: hp === 0 ? 'won' : 'play',
    };
    return { battle: hp === 0 ? next : advance(next), outcome: { ...none, correct: true, damage, combo, shieldGained } };
  }
  if (b.shield) {
    const next: Battle = { ...b, shield: false, streak: 0, answered: b.answered + 1 };
    return { battle: advance(next), outcome: { ...none, shieldUsed: true } };
  }
  const hearts = b.hearts - 1;
  const next: Battle = {
    ...b,
    hearts,
    heartsLost: b.heartsLost + 1,
    streak: 0,
    answered: b.answered + 1,
    missed: [...b.missed, { id: b.current, chosen: choice }],
    retry: [...b.retry.filter((r) => r.id !== b.current), { id: b.current, after: RETRY_AFTER }],
    status: hearts <= 0 ? 'rest' : 'play',
  };
  return { battle: advance(next), outcome: { ...none, heartLost: true } };
}

// QVT-09: Kính Lúp, một lần mỗi trận, tắt một lựa chọn sai (không cho câu "tìm từ sai").
export function useLens(b: Battle): Battle {
  if (b.lensUsed || b.status !== 'play') return b;
  const q = questionById(b.current);
  if (q.type === 'find') return b;
  // Câu ghép: chỉ bỏ mảnh nhiễu (QVT-29).
  const wrongs = isTiles(q) ? b.options.filter((o) => q.extra.includes(o)) : b.options.filter((o) => o !== q.answer);
  if (wrongs.length === 0) return b;
  const removed = wrongs[rng(b.seed * 17 + b.turn).int(0, wrongs.length - 1)];
  return { ...b, lensUsed: true, removed };
}

export const canUseLens = (b: Battle) => !b.lensUsed && b.status === 'play' && questionById(b.current).type !== 'find';

// QVT-08: nghỉ xong hồi đủ tim, quái giữ nguyên máu đã mất.
export const rest = (b: Battle): Battle => (b.status === 'rest' ? { ...b, hearts: HEARTS, streak: 0, status: 'play' } : b);

export const drinkPotion = (b: Battle): Battle => ({ ...b, hearts: Math.min(HEARTS, b.hearts + 1) });

// QVT-11
export const starsFor = (heartsLost: number): 1 | 2 | 3 => (heartsLost <= 0 ? 3 : heartsLost <= 2 ? 2 : 1);

// QVT-14: phần giống ở đầu và cuối, phần khác ở giữa (so theo ký tự NFC).
export function diffParts(right: string, wrong: string): { text: string; diff: boolean }[] {
  const a = [...right.normalize('NFC')];
  const b = [...wrong.normalize('NFC')];
  let p = 0;
  while (p < a.length && p < b.length && a[p] === b[p]) p++;
  let s = 0;
  while (s < a.length - p && s < b.length - p && a[a.length - 1 - s] === b[b.length - 1 - s]) s++;
  const parts = [
    { text: a.slice(0, p).join(''), diff: false },
    { text: a.slice(p, a.length - s).join(''), diff: true },
    { text: a.slice(a.length - s).join(''), diff: false },
  ];
  return parts.filter((x) => x.text.length > 0);
}

// ---------- Tiến độ trên máy (QVT-12, QVT-13) ----------

export type Progress = {
  hero: { name: string; scarf: string } | null;
  story: boolean;
  stars: Record<string, number>;
  coins: number;
  cards: string[];
  potions: number; // tổng Bình Tim đã nhận (QVT-32)
  potionsUsed: number; // tổng Bình Tim đã dùng; còn lại = potions − potionsUsed
  missed: string[];
};

export const MAX_NAME = 12;
export const MAX_MISSED = 30;
export const DEFAULT_NAME = 'Dũng sĩ';
export const progressKey = (profileId: string) => `kl_spelling_${profileId}`;

export const emptyProgress = (): Progress => ({ hero: null, story: false, stars: {}, coins: 0, cards: [], potions: 0, potionsUsed: 0, missed: [] });

const cleanName = (name: unknown) => {
  // Bỏ ký tự điều khiển và ký tự định dạng ẩn (đảo chiều chữ, khoảng trắng rỗng) trước khi cắt (QVT-22).
  const n = typeof name === 'string' ? [...name.replace(/[\p{Cc}\p{Cf}]/gu, '').trim()].slice(0, MAX_NAME).join('') : '';
  return n.length > 0 ? n : DEFAULT_NAME;
};
const cleanScarf = (scarf: unknown) => ((SCARVES as readonly string[]).includes(scarf as string) ? (scarf as string) : SCARVES[0]);

export function setHero(p: Progress, name: string, scarf: string): Progress {
  return { ...p, hero: { name: cleanName(name), scarf: cleanScarf(scarf) } };
}

const nat = (v: unknown, max: number) => (typeof v === 'number' && Number.isInteger(v) && v >= 0 ? Math.min(v, max) : 0);

export function loadProgress(storage: Pick<Storage, 'getItem'>, profileId: string): Progress {
  let raw: unknown;
  try {
    raw = JSON.parse(storage.getItem(progressKey(profileId)) ?? 'null');
  } catch {
    return emptyProgress();
  }
  return cleanProgress(raw);
}

// QVT-25: làm sạch tiến độ chưa tin cậy (localStorage hoặc máy chủ) theo QVT-13/QVT-22; chỉ giữ các khóa cho phép.
export function cleanProgress(raw: unknown): Progress {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return emptyProgress();
  const o = raw as Record<string, unknown>;
  const p = emptyProgress();
  const h = o.hero as Record<string, unknown> | null;
  if (h && typeof h === 'object' && typeof h.name === 'string') p.hero = { name: cleanName(h.name), scarf: cleanScarf(h.scarf) };
  p.story = o.story === true;
  if (o.stars && typeof o.stars === 'object' && !Array.isArray(o.stars)) {
    for (const m of MONSTERS) {
      const v = nat((o.stars as Record<string, unknown>)[m.id], 3);
      if (v > 0) p.stars[m.id] = v;
    }
  }
  p.coins = nat(o.coins, MAX_COINS);
  p.potions = nat(o.potions, 9999);
  p.potionsUsed = nat(o.potionsUsed, 9999);
  if (Array.isArray(o.cards)) p.cards = MONSTERS.map((m) => m.id).filter((id) => (o.cards as unknown[]).includes(id));
  if (Array.isArray(o.missed)) p.missed = [...new Set((o.missed as unknown[]).filter((id): id is string => typeof id === 'string' && BY_ID.has(id)))].slice(0, MAX_MISSED);
  return p;
}

// QVT-25: gộp hai bản tiến độ (ví dụ máy chủ và máy bé) mà không mất gì bé đã đạt.
export function mergeProgress(a: unknown, b: unknown): Progress {
  const x = cleanProgress(a);
  const y = cleanProgress(b);
  const stars: Record<string, number> = { ...y.stars };
  for (const [id, n] of Object.entries(x.stars)) stars[id] = Math.max(n, stars[id] ?? 0);
  return cleanProgress({
    hero: x.hero ?? y.hero,
    story: x.story || y.story,
    stars,
    coins: Math.max(x.coins, y.coins),
    potions: Math.max(x.potions, y.potions),
    potionsUsed: Math.max(x.potionsUsed, y.potionsUsed),
    cards: [...x.cards, ...y.cards],
    missed: [...new Set([...x.missed, ...y.missed])],
  });
}

// QVT-27: một câu trả lời thành bản ghi gửi /api/attempts (khớp ràng buộc của bảng kết quả trên máy chủ). `b` là trận trước khi trả lời.
export function toAttempt(b: Pick<Battle, 'monster' | 'current'>, _choice: string, correct: boolean, timeMs: number) {
  const q = questionById(b.current);
  const ms = Number.isFinite(timeMs) ? Math.min(3_600_000, Math.max(0, Math.round(timeMs))) : 0;
  return {
    game: 'spelling',
    skill: `spelling.${b.monster.replace(/-/g, '_')}`,
    template: `spelling.${q.type}`,
    tier: 1,
    params: {},
    step: null,
    answer: q.id,
    correct,
    error_code: correct ? null : 'spelling_miss',
    time_ms: ms,
    hint_used: false,
  };
}

export function saveProgress(storage: Pick<Storage, 'setItem'>, profileId: string, p: Progress): void {
  try {
    storage.setItem(progressKey(profileId), JSON.stringify(p));
  } catch {
    // localStorage đầy hoặc bị chặn: bỏ qua, game vẫn chơi được.
  }
}

// QVT-32: Bình Tim còn lại và dùng một bình (hai số chỉ tăng nên gộp lấy số lớn hơn không làm bình quay lại).
export const potionsLeft = (p: Pick<Progress, 'potions' | 'potionsUsed'>) => Math.max(0, p.potions - p.potionsUsed);
export const usePotion = (p: Progress): Progress => (potionsLeft(p) > 0 ? { ...p, potionsUsed: p.potionsUsed + 1 } : p);

export function recordWin(p: Progress, monster: string, stars: number, missedIds: string[]) {
  const coins = stars * 10;
  const newCard = !p.cards.includes(monster);
  const potion = stars === 3;
  const missed = [...new Set([...missedIds, ...p.missed])].slice(0, MAX_MISSED);
  const progress: Progress = {
    ...p,
    stars: { ...p.stars, [monster]: Math.max(p.stars[monster] ?? 0, stars) },
    coins: p.coins + coins,
    cards: newCard ? MONSTERS.map((m) => m.id).filter((id) => id === monster || p.cards.includes(id)) : p.cards,
    potions: p.potions + (potion ? 1 : 0),
    missed,
  };
  return { progress, reward: { coins, newCard, potion } };
}

// Chương đầu mỗi mùa luôn mở; chương sau mở khi đã thắng chương trước (MHA-24).
export function isUnlocked(p: Progress, monster: string): boolean {
  const season = SEASONS.find((s) => s.some((m) => m.id === monster));
  if (!season) return false;
  const i = season.findIndex((m) => m.id === monster);
  return i === 0 || (p.stars[season[i - 1].id] ?? 0) > 0;
}

export const pagesWon = (p: Progress, season = 0) => SEASONS[season].filter((m) => (p.stars[m.id] ?? 0) > 0).length;

// MHA-21: xu thưởng từ Daily Challenge vào cùng ví.
export const MAX_COINS = 1_000_000;
// Ví chờ (MHA-21): xu của Daily Challenge ghi ngay ở đây, chuyển vào ví khi đã gộp được với máy chủ.
type Store = { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void };
const pendingKey = (profileId: string) => `kl_coins_${profileId}`;
export function pendingCoins(storage: Store, profileId: string): number {
  try {
    const n = Number(storage.getItem(pendingKey(profileId)));
    return Number.isInteger(n) && n > 0 ? Math.min(MAX_COINS, n) : 0;
  } catch {
    return 0;
  }
}
export function holdCoins(storage: Store, profileId: string, n: number): void {
  try {
    storage.setItem(pendingKey(profileId), String(pendingCoins(storage, profileId) + n));
  } catch {
    // Bộ nhớ bị chặn: chơi bình thường, chỉ không giữ được xu.
  }
}
// Chuyển xu chờ vào tiến độ rồi lưu; lấy ra khỏi ví chờ cùng lúc nên không cộng hai lần.
export function collectCoins(storage: Store, profileId: string, p: Progress): Progress {
  const next = addCoins(p, pendingCoins(storage, profileId));
  saveProgress(storage, profileId, next);
  try {
    storage.removeItem(pendingKey(profileId));
  } catch {
    // như trên
  }
  return next;
}
export const addCoins = (p: Progress, n: number): Progress => (Number.isInteger(n) && n > 0 ? { ...p, coins: Math.min(MAX_COINS, p.coins + n) } : p);
