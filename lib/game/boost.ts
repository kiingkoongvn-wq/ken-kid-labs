// Hiệu ứng động viên sau mỗi câu (BST-01..08): Power up! khi đúng câu khó, Comeback! khi đúng ngay sau câu sai,
// mốc chuỗi đúng liên tiếp; báo tiến hóa nhân vật (CMP-34). Logic thuần, xác định: cùng đầu vào thì cùng kết quả.
import { stageFor, type Stage } from './companions.ts';

export type BoostState = { streak: number; missed: boolean; best: number };
export type BoostKind = 'hard' | 'comeback' | 'streak';
export type Boost = { kind: BoostKind; title: string; line: string; streak: number; stage: Stage; evolved?: true };

export const BOOST_LINES: Record<BoostKind, string[]> = {
  hard: ['You cracked a tough one!', 'Super brain power!', 'That was a hard one. Amazing!', 'Level up! You are getting stronger!'],
  comeback: ['You kept trying and got it!', 'Never give up. That is the way!', 'Bounce back power!', 'Mistakes make you stronger!'],
  streak: ['You are on fire!', 'Keep the chain going!', 'Unstoppable!', 'Wow, look at that streak!'],
};

export const initialBoost = (): BoostState => ({ streak: 0, missed: false, best: 0 });

function clean(s: unknown): BoostState {
  if (!s || typeof s !== 'object') return initialBoost();
  const { streak, missed, best } = s as Partial<BoostState>;
  const n = (v: unknown) => (typeof v === 'number' && Number.isInteger(v) && v > 0 ? v : 0);
  return { streak: n(streak), missed: missed === true, best: Math.max(n(best), n(streak)) };
}

const milestone = (n: number) => n === 3 || n === 5 || n === 10 || (n > 10 && n % 5 === 0);
const lineFor = (kind: BoostKind, n: number) => BOOST_LINES[kind][n % BOOST_LINES[kind].length];

export function nextBoost(state: unknown, answer: unknown): { state: BoostState; boost: Boost | null } {
  const s = clean(state);
  const a = (answer && typeof answer === 'object' ? answer : {}) as { ok?: unknown; hard?: unknown };
  if (a.ok !== true) return { state: { streak: 0, missed: true, best: s.best }, boost: null };
  const streak = s.streak + 1;
  const best = Math.max(s.best, streak);
  const next = { streak, missed: false, best };
  const stage = stageFor(best);
  const evo = stage > stageFor(s.best) ? { evolved: true as const } : {};
  const make = (kind: BoostKind, title: string): Boost => ({ kind, title, line: lineFor(kind, streak), streak, stage, ...evo });
  if (a.hard === true) return { state: next, boost: make('hard', 'Power up!') };
  if (s.missed) return { state: next, boost: make('comeback', 'Comeback!') };
  if (milestone(streak) || evo.evolved) return { state: next, boost: make('streak', `${streak} in a row!`) };
  return { state: next, boost: null };
}

// Câu khó theo game (BST-07): science, code từ tầng 3; reading từ cấp B2; math tầng 3.
export function isHard(game: unknown, level: unknown): boolean {
  if (typeof level !== 'number' || !Number.isInteger(level)) return false;
  if (game === 'science' || game === 'code') return level >= 3;
  if (game === 'reading') return level >= 2;
  if (game === 'math') return level >= 3;
  return false;
}
