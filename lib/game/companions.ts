// Nhân vật bạn đồng hành (CMP-01..08): bảng tên, biểu cảm, lời thoại tĩnh và chọn lời xác định.
// Không dùng ngẫu nhiên hay giờ: cùng (nhân vật, loại, index) thì cùng một câu.

export const NAMES = ['Aquo', 'Fuwa', 'Mebu', 'Pip'] as const;
export type Name = (typeof NAMES)[number];
export const EXPRESSIONS = ['happy', 'thinking', 'cheer'] as const;
export type Expression = (typeof EXPRESSIONS)[number];
export type Kind = 'start' | 'correct' | 'wrong';
export type Stage = 1 | 2 | 3;

// Nhân vật riêng của Kids Lab (không dùng nhân vật có bản quyền). Aquo = math, Fuwa = memory, Mebu = science + reading,
// Pip = logic + code + daily (và mặc định).
const CAST: Record<string, Name> = {
  math: 'Aquo',
  memory: 'Fuwa',
  science: 'Mebu',
  reading: 'Mebu',
  logic: 'Pip',
  code: 'Pip',
  daily: 'Pip',
};

export function companionFor(game: unknown): Name {
  return typeof game === 'string' && Object.prototype.hasOwnProperty.call(CAST, game) ? CAST[game] : 'Pip';
}

// Tiến hóa (CMP-32): tên ba dạng; dạng theo chuỗi đúng dài nhất của lượt.
export const STAGE_NAMES: Record<Name, [string, string, string]> = {
  Aquo: ['Aquo', 'Rippo', 'Tsunamo'],
  Fuwa: ['Fuwa', 'Yurei', 'Phantomo'],
  Mebu: ['Mebu', 'Leafy', 'Sylvagon'],
  Pip: ['Pip', 'Voltowl', 'Thundra'],
};

export function stageFor(best: unknown): Stage {
  if (typeof best !== 'number' || !Number.isFinite(best)) return 1;
  return best >= 5 ? 3 : best >= 3 ? 2 : 1;
}

export const isName = (n: unknown): n is Name => typeof n === 'string' && (NAMES as readonly string[]).includes(n);
export const isStage = (s: unknown): s is Stage => s === 1 || s === 2 || s === 3;

export function stageName(name: unknown, stage: unknown): string {
  return STAGE_NAMES[isName(name) ? name : 'Pip'][(isStage(stage) ? stage : 1) - 1];
}

export const LINES: Record<Name, Record<Kind, string[]>> = {
  Aquo: {
    start: ['splash! ninja math time.', 'ready? swim through each step!', "let's make some waves!", 'one step at a time, ninja!'],
    correct: ['splash-tastic! you got it!', 'ninja speed! great work!', 'wave power, nice one!', 'yes! smooth as water!'],
    wrong: ["nice try! let's look again.", 'almost there, try once more.', "that's okay, ninjas train every day.", 'close! check each step.'],
  },
  Fuwa: {
    start: ['boo! let\'s find the pairs.', 'whoosh... where are they hiding?', 'ready to play?', 'look closely at each card!'],
    correct: ['boo-yah! a perfect pair!', 'spooky good memory!', 'you found a match!', 'floating with joy!'],
    wrong: ['nice try! look again.', "almost! let's remember them.", "that's okay, flip two more.", 'close one, try next time!'],
  },
  Mebu: {
    start: ["sprout! let's explore.", 'time to grow some ideas!', 'ready to learn something cool?', "let's dig into science!"],
    correct: ['you are growing so fast!', 'leaf-tastic answer!', 'what a bright mind!', 'blooming brilliant, friend!'],
    wrong: ["nice try! let's look again.", 'almost! read it once more.', 'every tree starts as a seed, try again.', "that's okay, we learn together."],
  },
  Pip: {
    start: ['zap! time to think.', "let's puzzle it out!", 'ready for a brain spark?', 'one clue at a time.'],
    correct: ['zap zap! you did it!', 'electric thinking!', 'smart thinking, friend!', 'your brain is sparking!'],
    wrong: ["nice try! let's look again.", 'almost! check the clues.', "that's okay, think it through.", 'close! try another way.'],
  },
};

export function pickLine(character: unknown, kind: unknown, index: unknown): string {
  const name: Name = isName(character) ? character : 'Pip';
  const k: Kind = kind === 'correct' || kind === 'wrong' ? kind : 'start';
  const list = LINES[name][k];
  const i = typeof index === 'number' && Number.isFinite(index) ? Math.floor(index) : 0;
  return list[((i % list.length) + list.length) % list.length];
}
