// Nhân vật bạn đồng hành (CMP-01..08): bảng tên, biểu cảm, lời thoại tĩnh và chọn lời xác định.
// Không dùng ngẫu nhiên hay giờ: cùng (nhân vật, loại, index) thì cùng một câu.

export const NAMES = ['Mochi', 'Pochi', 'Hoshi', 'Kumo'] as const;
export type Name = (typeof NAMES)[number];
export const EXPRESSIONS = ['happy', 'thinking', 'cheer'] as const;
export type Expression = (typeof EXPRESSIONS)[number];
export type Kind = 'start' | 'correct' | 'wrong';

// Mochi = math, Pochi = memory, Hoshi = science + reading, Kumo = logic + code + daily (và mặc định).
const CAST: Record<string, Name> = {
  math: 'Mochi',
  memory: 'Pochi',
  science: 'Hoshi',
  reading: 'Hoshi',
  logic: 'Kumo',
  code: 'Kumo',
  daily: 'Kumo',
};

export function companionFor(game: unknown): Name {
  return typeof game === 'string' && Object.prototype.hasOwnProperty.call(CAST, game) ? CAST[game] : 'Kumo';
}

export const LINES: Record<Name, Record<Kind, string[]>> = {
  Mochi: {
    start: ["meow! let's count together.", 'ready when you are!', 'purr... numbers are fun!', "let's solve one step at a time."],
    correct: ['purr-fect! you got it!', 'meow-velous work!', 'yes! great counting!', 'nice one, keep going!'],
    wrong: ["nice try! let's look again.", 'almost there, try once more.', "that's okay, we learn together.", 'close! check each step.'],
  },
  Pochi: {
    start: ["woof! let's find the pairs.", 'sniff sniff... where are they?', 'ready to play?', 'look closely at each card!'],
    correct: ['woof! a perfect pair!', 'great memory, friend!', 'you found a match!', 'tail wag time!'],
    wrong: ['nice try! look again.', "almost! let's remember them.", "that's okay, flip two more.", 'close one, try next time!'],
  },
  Hoshi: {
    start: ["twinkle! let's explore.", 'a new quest for the stars!', 'ready to learn something cool?', "let's shine bright today!"],
    correct: ['you shine so bright!', 'stellar answer!', 'what a smart star you are!', 'bright thinking, friend!'],
    wrong: ["nice try! let's look again.", 'almost! read it once more.', 'every star starts small, try again.', "that's okay, we learn together."],
  },
  Kumo: {
    start: ['floof! time to think.', "let's puzzle it out!", 'ready for a brain stretch?', 'one clue at a time.'],
    correct: ['yay! clouds of joy!', 'you did it, friend!', 'smart thinking, friend!', 'floating on happy thoughts!'],
    wrong: ["nice try! let's look again.", 'almost! check the clues.', "that's okay, think it through.", 'close! try another way.'],
  },
};

export function pickLine(character: unknown, kind: unknown, index: unknown): string {
  const name: Name = typeof character === 'string' && (NAMES as readonly string[]).includes(character) ? (character as Name) : 'Kumo';
  const k: Kind = kind === 'correct' || kind === 'wrong' ? kind : 'start';
  const list = LINES[name][k];
  const i = typeof index === 'number' && Number.isFinite(index) ? Math.floor(index) : 0;
  return list[((i % list.length) + list.length) % list.length];
}
