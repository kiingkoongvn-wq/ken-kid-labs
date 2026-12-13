// Gợi ý cách nghĩ và lời cổ vũ khi chạm nhân vật (HLP-01..03). Chuỗi tĩnh, hàm thuần, không ngẫu nhiên, không giờ.
// Gợi ý dùng chung cho mọi câu của game nên không bao giờ chứa đáp án của một câu cụ thể.
import { isName, type Name } from './companions.ts';

export const HINT_LIMIT = 3;
export type HelpGame = 'math' | 'science' | 'reading' | 'code';

export const HINTS: Record<HelpGame, [string, string, string]> = {
  math: [
    'Read the problem slowly. What is it asking you to find?',
    'Break it into small steps and do one step at a time. Watch each plus and minus sign.',
    'Look at the worked example again, then use the same steps on this problem.',
  ],
  science: [
    'Read the question again and find the key word.',
    'Cross out the choices that sound wrong. What is left?',
    'Think about what you learned about this topic. Which choice fits best?',
  ],
  reading: [
    'Look back at the passage and find the sentence with the key word from the question.',
    'Read that sentence together with the one before it and the one after it.',
    'Check each choice against the passage. The right one matches what the text says.',
  ],
  code: [
    'Start at the first command and follow the robot one step at a time.',
    'Say each command out loud and move your finger on the grid as the robot moves.',
    'Watch for repeat and if blocks: do what is inside, then check the rule again.',
  ],
};

const own = (o: object, k: unknown): k is string => typeof k === 'string' && Object.prototype.hasOwnProperty.call(o, k);
const validUsed = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 0;

// Số lần còn lại, kẹp 0..3; giá trị lạ coi như đã dùng hết.
export const hintsLeft = (used: unknown): number => (validUsed(used) ? Math.max(0, HINT_LIMIT - used) : 0);

// Gợi ý thứ used + 1 của game; null khi hết lượt, used lạ hoặc game không có gợi ý.
export function hintAt(game: unknown, used: unknown): string | null {
  if (!own(HINTS, game) || !validUsed(used) || used >= HINT_LIMIT) return null;
  return HINTS[game as HelpGame][used];
}

export const CHEERS: Record<Name, [string, string, string, string]> = {
  Aquo: ['splash! you can do this!', 'ninja math is easy for you!', 'keep swimming, you are doing great!', 'one wave at a time, ninja!'],
  Fuwa: ['boo! I believe in you!', 'floating with pride for you!', 'your memory is super spooky good!', 'you are a star, keep going!'],
  Mebu: ['sprout! you are growing fast!', 'every question makes you smarter!', 'what a bright mind you have!', 'keep digging, you will find it!'],
  Pip: ['zap! you are doing great!', 'spark your brain, you got this!', 'full power, keep going!', 'thunder brain, go go go!'],
};

export function cheerLine(name: unknown, n: unknown): string {
  const list = CHEERS[isName(name) ? name : 'Pip'];
  return list[validUsed(n) ? n % 4 : 0];
}
