// Lịch sử chơi (SAV-15, SAV-16): hàm thuần, gom kết quả theo ngày và trò, tìm dạng câu hay sai trong Brain Battle.
import { tokyoToday, addDays } from './schedule.ts';
import { WINDOW_DAYS } from './stats.ts';
import { battleTotals, type Save } from './save.ts';
import { LEVEL_TOPICS, MATH_NAMES } from './levels.ts';
import type { Best } from './celebration.ts';
import { isSubject, type BattleRecord, type Subject } from './battle.ts';
import { ELEMENTARY_NAMES } from './elementary.ts';
import { STAGES, totalStars } from './adventure.ts';
import { LANGUAGE_NAMES } from './language.ts';

export const HISTORY_GAMES = ['math', 'battle', 'memory', 'science', 'daily', 'logic', 'code', 'reading', 'spelling'] as const;
export type HistoryGame = (typeof HISTORY_GAMES)[number];
export type DayPlay = { date: string; game: HistoryGame; questions: number; correct: number };
export type BattleItem = { subject: Subject; level: number; foe: string; result: 'won' | 'lost' | 'draw'; hp: number; foe_hp: number; rounds: number; correct: number; played_at: string; stage: number | null };
export type Records = { battle: BattleRecord; stars: number; best: Best; daily: number; warmup: number | null };
export type History = { days: DayPlay[]; battles: BattleItem[]; records: Records };
export type WeakSpot = { name: string; questions: number; accuracy: number };

const isInt = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0;
const isGame = (g: unknown): g is HistoryGame => typeof g === 'string' && (HISTORY_GAMES as readonly string[]).includes(g);
const list = (v: unknown): Record<string, unknown>[] => (Array.isArray(v) ? v.filter((r) => r && typeof r === 'object') : []);

// Mỗi ngày mỗi trò một dòng, ngày mới trước; chỉ trong 14 ngày gần nhất theo giờ Nhật.
export function playsByDay(rows: unknown, now: Date): DayPlay[] {
  const first = addDays(tokyoToday(now), 1 - WINDOW_DAYS);
  const last = tokyoToday(now);
  const out = new Map<string, DayPlay>();
  for (const { game, correct, created_at: at } of list(rows)) {
    const t = typeof at === 'string' ? Date.parse(at) : NaN;
    if (!isGame(game) || typeof correct !== 'boolean' || !Number.isFinite(t)) continue;
    const date = tokyoToday(new Date(t));
    if (date < first || date > last) continue;
    const key = `${date} ${game}`;
    const play = out.get(key) ?? { date, game, questions: 0, correct: 0 };
    play.questions++;
    if (correct) play.correct++;
    out.set(key, play);
  }
  return [...out.values()].sort((a, b) => (a.date === b.date ? HISTORY_GAMES.indexOf(a.game) - HISTORY_GAMES.indexOf(b.game) : a.date < b.date ? 1 : -1));
}

export function cleanBattles(rows: unknown): BattleItem[] {
  return list(rows).flatMap((r) => {
    const { subject, level, foe, result, hp, foe_hp, rounds, correct, played_at, stage } = r;
    if (!isSubject(subject)) return [];
    if (result !== 'won' && result !== 'lost' && result !== 'draw') return [];
    if (!isInt(level) || !isInt(hp) || !isInt(foe_hp) || !isInt(rounds) || !isInt(correct)) return [];
    if (typeof foe !== 'string' || !/^[a-z]{1,20}$/.test(foe) || typeof played_at !== 'string' || !Number.isFinite(Date.parse(played_at))) return [];
    return [{ subject, level, foe, result, hp, foe_hp, rounds, correct, played_at, stage: isInt(stage) && stage >= 1 && stage <= STAGES ? stage : null }];
  });
}

export const recordsOf = (s: Save): Records => ({ battle: battleTotals(s), stars: totalStars(s.map.stars), best: s.best, daily: s.daily?.best ?? 0, warmup: s.warmup });

// Dạng câu hay sai trong trận: từ 3 câu trở lên, đúng dưới 70%, yếu nhất trước.
const NAMES: Record<string, string> = { ...MATH_NAMES, ...Object.fromEntries(LEVEL_TOPICS.map((t) => [t.id, t.name])), ...LANGUAGE_NAMES, ...ELEMENTARY_NAMES };
export function battleWeakSpots(rows: unknown): WeakSpot[] {
  const by = new Map<string, { n: number; ok: number }>();
  for (const { skill, correct } of list(rows)) {
    if (typeof skill !== 'string' || !skill.startsWith('battle.') || typeof correct !== 'boolean') continue;
    const key = skill.slice(7);
    if (!Object.hasOwn(NAMES, key)) continue;
    const name = NAMES[key];
    const c = by.get(name) ?? { n: 0, ok: 0 };
    by.set(name, { n: c.n + 1, ok: c.ok + (correct ? 1 : 0) });
  }
  return [...by]
    .map(([name, { n, ok }]) => ({ name, questions: n, accuracy: Math.round((ok * 100) / n) }))
    .filter((w) => w.questions >= 3 && w.accuracy < 70)
    .sort((a, b) => a.accuracy - b.accuracy || b.questions - a.questions)
    .slice(0, 5);
}
