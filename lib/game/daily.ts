// Daily Challenge (DLY-01..12): đề 5 câu theo ngày giờ Nhật, chơi một lần mỗi ngày, chuỗi ngày, kết quả gửi lên.
// Logic thuần: buildDaily chỉ nhận ngày (không đọc giờ, múi giờ hay hồ sơ) nên mọi bé và mọi máy có cùng đề.
import { addDays, tokyoToday } from './schedule.ts';
import { rng } from './rng.ts';
import { generate, type Params, type Template } from './templates.ts';
import { generateLogic, KINDS, type Kind } from './logic.ts';
import { TOPICS, bankOf, makeQuestion, type Question, type Topic } from './science.ts';

export type DailyMath = { n: number; type: 'math'; template: Template; seed: number; prompt: string; answer: number; params: Params };
export type DailyScience = Question & { n: number; type: 'science'; topic: Topic };
export type DailyLogic = { n: number; type: 'logic'; seed: number; kind: Kind; params: Record<string, number>; seq: number[]; answer: number; explain: string };
export type DailyQuestion = DailyMath | DailyScience | DailyLogic;
export type DailyRecord = { lastDate: string; streak: number; best: number; correct: number; stars: number };
export type DailyAnswer = { given: string; correct: boolean; time_ms: number };

// Chỉ các mẫu một ô số nguyên (kind 'value'), để dùng Keypad đơn giản (DLY-04).
const MATH_TEMPLATES: Template[] = ['neg.add', 'neg.sub', 'neg.mul', 'neg.div', 'neg.order', 'neg.pow'];
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const MAX_MS = 3600000;

export const dailyKey = (now?: Date) => tokyoToday(now);

// Ngày có thật: dựng lại từ số rồi so với chuỗi gốc (loại 2026-02-30).
const isRealDate = (d: unknown): d is string => typeof d === 'string' && DATE_RE.test(d) && !Number.isNaN(Date.parse(`${d}T00:00:00Z`)) && addDays(d, 0) === d;

// Băm FNV-1a ổn định của chuỗi ngày.
function hash(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193);
  return h >>> 0;
}

export function buildDaily(date: string): DailyQuestion[] {
  if (!isRealDate(date)) throw new Error('Invalid date');
  const r = rng(hash(date));
  const seed = () => r.int(1, 2 ** 30);

  // Hai câu toán từ hai mẫu khác nhau, tầng 1.
  const t1 = r.int(0, MATH_TEMPLATES.length - 1);
  const t2 = (t1 + r.int(1, MATH_TEMPLATES.length - 1)) % MATH_TEMPLATES.length;
  const math = (n: number, template: Template): DailyMath => {
    const sd = seed();
    const p = generate(template, 1, sd);
    if (p.kind !== 'value') throw new Error('Math template must have one numeric answer');
    return { n, type: 'math', template, seed: sd, prompt: p.prompt, answer: p.answer, params: p.params };
  };

  // Hai câu khoa học từ kho tầng 2, hai chủ đề khác nhau.
  const c1 = r.int(0, TOPICS.length - 1);
  const c2 = (c1 + r.int(1, TOPICS.length - 1)) % TOPICS.length;
  const science = (n: number, topic: Topic): DailyScience => {
    const q = r.int(0, bankOf(topic, 2).length - 1);
    return { ...makeQuestion(topic, 2, q, r), n, type: 'science', topic };
  };

  const m1 = math(1, MATH_TEMPLATES[t1]);
  const s1 = science(2, TOPICS[c1]);
  const m2 = math(3, MATH_TEMPLATES[t2]);
  const s2 = science(4, TOPICS[c2]);
  const lseed = seed();
  return [m1, s1, m2, s2, { n: 5, type: 'logic', seed: lseed, ...generateLogic(lseed) }];
}

// ---------- Câu Trùm (MHA-20, MHA-21) ----------
export type BossQuestion = Question & { topic: Topic };
const BOSS_TIER = 3; // câu khoa học trong ngày ở tầng 2

// Một câu theo ngày, seed riêng nên 5 câu trong ngày không đổi; khác chủ đề với hai câu khoa học trong ngày.
export function buildBoss(date: string): BossQuestion {
  const used = buildDaily(date).flatMap((q) => (q.type === 'science' ? [q.topic] : []));
  const r = rng(hash(`${date}:boss`));
  const topics = TOPICS.filter((t) => !used.includes(t));
  const topic = topics[r.int(0, topics.length - 1)];
  const q = r.int(0, bankOf(topic, BOSS_TIER).length - 1);
  return { ...makeQuestion(topic, BOSS_TIER, q, r), topic };
}

export function bossAttempt(q: BossQuestion, picked: number, timeMs: number) {
  const pick = q.order[picked];
  return {
    game: 'daily' as const,
    skill: 'daily.science',
    template: 'science.q',
    tier: BOSS_TIER,
    params: { n: 6, q: q.q, pick },
    step: null,
    answer: String(pick),
    correct: picked === q.answer,
    error_code: null,
    time_ms: Math.max(0, Math.min(MAX_MS, Math.round(timeMs))),
    hint_used: false,
  };
}

// Xu của ngày, vào ví xu của Quái Vật Tiếng Việt; đúng Câu Trùm thì nhận thêm đúng số này.
export const COINS_PER_CORRECT = 5;
export const dailyCoins = (correct: number) => correct * COINS_PER_CORRECT;

// ---------- chơi một lần mỗi ngày và chuỗi ngày ----------
export const canPlay = (prev: { lastDate: string } | null, today: string) => !prev || prev.lastDate !== today;

export function streakAfter(prev: { lastDate: string; streak: number; best: number } | null, today: string) {
  if (!prev) return { lastDate: today, streak: 1, best: 1 };
  if (prev.lastDate === today) return { lastDate: prev.lastDate, streak: prev.streak, best: prev.best };
  const streak = addDays(prev.lastDate, 1) === today ? prev.streak + 1 : 1;
  return { lastDate: today, streak, best: Math.max(prev.best, streak) };
}

export function finishDaily(answers: { correct: boolean }[]): { correct: number; stars: 0 | 1 | 2 | 3 } | null {
  if (answers.length !== 5) return null;
  const correct = answers.filter((a) => a.correct).length;
  return { correct, stars: (correct <= 2 ? 0 : correct - 2) as 0 | 1 | 2 | 3 };
}

// ---------- lưu trên máy (DLY-10) ----------
type Storage = { getItem(k: string): string | null; setItem(k: string, v: string): void };
const dailyStoreKey = (profileId: string) => `kl_daily_${profileId}`;
const int = (v: unknown, lo: number, hi: number): v is number => Number.isInteger(v) && (v as number) >= lo && (v as number) <= hi;

export function loadDaily(storage: Storage, profileId: string): DailyRecord | null {
  try {
    const v = JSON.parse(storage.getItem(dailyStoreKey(profileId)) as string) as Record<string, unknown> | null;
    if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
    if (!isRealDate(v.lastDate) || !int(v.streak, 0, 99999) || !int(v.best, 0, 99999) || !int(v.correct, 0, 5) || !int(v.stars, 0, 3)) return null;
    return { lastDate: v.lastDate, streak: v.streak, best: v.best, correct: v.correct, stars: v.stars };
  } catch {
    return null;
  }
}

export function saveDaily(storage: Storage, profileId: string, record: DailyRecord): void {
  try {
    const { lastDate, streak, best, correct, stars } = record;
    storage.setItem(dailyStoreKey(profileId), JSON.stringify({ lastDate, streak, best, correct, stars }));
  } catch {
    // Bộ nhớ bị chặn hoặc đầy: bỏ qua, ngày mai vẫn chơi được.
  }
}

// ---------- kết quả gửi lên (DLY-12) ----------
export function toAttempts(deck: DailyQuestion[], answers: DailyAnswer[]) {
  return deck.map((q, i) => {
    const a = answers[i];
    const base = { game: 'daily' as const, error_code: null, step: null, correct: a.correct, time_ms: Math.max(0, Math.min(MAX_MS, Math.round(a.time_ms))) };
    if (q.type === 'math') return { ...base, skill: 'daily.math', template: q.template, tier: 1, params: { n: q.n }, answer: a.given.slice(0, 12) };
    if (q.type === 'science') {
      const pick = q.order[Number(a.given)] ?? 0; // theo thứ tự gốc của choices
      return { ...base, skill: 'daily.science', template: 'science.q', tier: 2, params: { n: q.n, q: q.q, pick }, answer: String(pick) };
    }
    return { ...base, skill: 'daily.logic', template: 'daily.logic', tier: 1, params: { n: q.n, kind: KINDS.indexOf(q.kind) }, answer: a.given.slice(0, 12) };
  });
}
