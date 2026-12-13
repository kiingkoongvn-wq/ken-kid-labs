// Hiệu ứng động viên sau mỗi câu (BST-01..08): Power up! khi đúng câu khó, Comeback! khi đúng ngay sau câu sai,
// mốc chuỗi đúng liên tiếp. Logic thuần, xác định: cùng đầu vào thì cùng kết quả.

export type BoostState = { streak: number; missed: boolean };
export type BoostKind = 'hard' | 'comeback' | 'streak';
export type Boost = { kind: BoostKind; title: string; line: string; streak: number };

export const BOOST_LINES: Record<BoostKind, string[]> = {
  hard: ['You cracked a tough one!', 'Super brain power!', 'That was a hard one. Amazing!', 'Level up! You are getting stronger!'],
  comeback: ['You kept trying and got it!', 'Never give up. That is the way!', 'Bounce back power!', 'Mistakes make you stronger!'],
  streak: ['You are on fire!', 'Keep the chain going!', 'Unstoppable!', 'Wow, look at that streak!'],
};

export const initialBoost = (): BoostState => ({ streak: 0, missed: false });

function clean(s: unknown): BoostState {
  if (!s || typeof s !== 'object') return initialBoost();
  const { streak, missed } = s as Partial<BoostState>;
  return {
    streak: typeof streak === 'number' && Number.isInteger(streak) && streak > 0 ? streak : 0,
    missed: missed === true,
  };
}

const milestone = (n: number) => n === 3 || n === 5 || n === 10 || (n > 10 && n % 5 === 0);
const lineFor = (kind: BoostKind, n: number) => BOOST_LINES[kind][n % BOOST_LINES[kind].length];

export function nextBoost(state: unknown, answer: unknown): { state: BoostState; boost: Boost | null } {
  const s = clean(state);
  const a = (answer && typeof answer === 'object' ? answer : {}) as { ok?: unknown; hard?: unknown };
  if (a.ok !== true) return { state: { streak: 0, missed: true }, boost: null };
  const streak = s.streak + 1;
  const next = { streak, missed: false };
  if (a.hard === true) return { state: next, boost: { kind: 'hard', title: 'Power up!', line: lineFor('hard', streak), streak } };
  if (s.missed) return { state: next, boost: { kind: 'comeback', title: 'Comeback!', line: lineFor('comeback', streak), streak } };
  if (milestone(streak)) return { state: next, boost: { kind: 'streak', title: `${streak} in a row!`, line: lineFor('streak', streak), streak } };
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
