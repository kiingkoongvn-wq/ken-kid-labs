// Câu tiếng Anh, tiếng Việt cho Brain Battle (specs/battle.md, BTL-26, BTL-27): dựng từ kho câu của các trò khác, không soạn mới.
import type { Rng } from './rng.ts';
import { PAIRS, THEMES } from './memory.ts';
import { TOPICS, passagesOf } from './reading.ts';
import { shuffle } from './science.ts';
import { MONSTERS, QUESTIONS, stripWord, wordsOf } from './spelling.ts';

type Level = 1 | 2 | 3;
export type LanguageQuestion = { subject: 'english' | 'vietnamese'; skill: string; prompt: string; choices: string[]; answer: number; why: string[]; fix?: string };
// fix: cách viết đúng, khi đáp án là một từ viết sai.
type Item = { prompt: string; right: string; wrong: string[]; why: string[]; fix?: string };
type Group = { skill: string; items: Item[] };

// ---------- Tiếng Anh ----------
type Word = { word: string; meaning: string; why: string[] };

// Từ nghĩa gần nhau: đứng chung một câu thì có thể có hai đáp án đúng.
const NEAR = [
  ['Tree', 'Maple', 'Bamboo', 'Cherry blossom', 'Apple'],
  ['Moon', 'Satellite'],
  ['Sun', 'Star'],
  ['Satellite', 'Rocket', 'Telescope'],
  ['Meteor', 'Comet'],
  ['Fog', 'Cloud'],
  ['Tongue', 'Nose'],
  ['Lungs', 'Nose'],
  ['Snow', 'Hail'],
  ['Tornado', 'Typhoon', 'Wind'],
  ['nerves', 'neurons'],
  ['neurons', 'memory cells', 'memories'],
  ['lungs', 'diaphragm'],
  ['emissions', 'greenhouse gases', 'water vapor', 'atmosphere'],
  ['water vapor', 'evaporation'],
  ['water vapor', 'condensation'],
  ['fossil fuels', 'non-renewable'],
  ['habitats', 'marshes'],
  ['bleaching', 'fades'],
  ['algae', 'polyp'],
  ['producers', 'algae'],
  ['multiply', 'exponential growth', 'double'],
  ['pattern', 'multiples', 'factors'],
  ['divisors', 'factor'],
  ['bends', 'bounces'],
  ['rusts', 'rusted'],
  ['shadow', 'eclipse'],
  ['axis', 'orbit'],
  ['destination', 'target'],
  ['packets', 'byte', 'bit'],
  ['sensor', 'sensors', 'microphone', 'antenna'],
  ['router', 'routers', 'antenna', 'satellites'],
];
// Từ có nghĩa chỉ hiểu được trong bài đọc, hay đề gần như nói ra đáp án.
const SKIP = ['place', 'thin', 'curiosity', 'target', 'massive', 'keystone', 'slingshot', 'sieve'];
const LONGEST_EXAMPLE = 140;
const stem = (w: string) => w.toLowerCase().replace(/s$/, '');
const clash = (a: Word, b: Word) => stem(a.word) === stem(b.word) || a.meaning === b.meaning || NEAR.some((g) => g.includes(a.word) && g.includes(b.word));

// Câu trong bài đọc có dùng từ đó, làm ví dụ. Câu mở đầu bằng This, It… thì cụt nghĩa khi đứng riêng nên không lấy.
function example(text: string[], word: string): string[] {
  const has = new RegExp(`\\b${word}\\b`, 'i');
  const found = text.flatMap((p) => p.split(/(?<=[.!?])\s+/)).find((s) => has.test(s) && s.length <= LONGEST_EXAMPLE && !/^(This|That|These|Those|They|It|Its|Their)\b/.test(s));
  return found ? [`Example: ${found}`] : [];
}

const wordGroup = (name: string, words: Word[], ask: (meaning: string) => string): Group => ({
  skill: `en_${name}`,
  items: words
    .filter((w, i) => !SKIP.includes(w.word) && words.findIndex((x) => x.word === w.word && x.meaning === w.meaning) === i)
    .map((w) => ({ prompt: ask(w.meaning), right: w.word, wrong: words.filter((x) => !clash(x, w)).map((x) => x.word), why: w.why })),
});

const glossary = (levels: Level[]): Group[] =>
  TOPICS.map((topic) =>
    wordGroup(
      topic,
      levels.flatMap((l) => passagesOf(topic, l)).flatMap((p) => p.glossary.map(({ word, meaning }) => ({ word, meaning, why: [`${word}: ${meaning}`, ...example(p.text, word)] }))),
      (meaning) => `Which word means “${meaning}”?`,
    ),
  );

const ENGLISH: Record<Level, Group[]> = {
  1: THEMES.map((theme) => wordGroup(theme, PAIRS[theme].map((p) => ({ word: p.word, meaning: p.clue, why: [`${p.word}: ${p.clue}`, p.fact] })), (clue) => `Which word fits the clue “${clue}”?`)),
  2: glossary([1, 2]),
  3: glossary([3]),
};

// ---------- Tiếng Việt ----------
const CHAPTERS: Record<Level, [number, number]> = { 1: [1, 5], 2: [6, 9], 3: [11, 20] };
const viSkill = (monster: string) => `vi_${monster.replace(/-/g, '_')}`;

function spellingItems(monster: string): Item[] {
  return QUESTIONS.filter((q) => q.monster === monster).flatMap((q): Item[] => {
    if (q.type === 'pick') return [{ prompt: q.text, right: q.answer, wrong: q.options.filter((o) => o !== q.answer), why: [q.why] }];
    if (q.type === 'find') {
      const others = wordsOf(q).map(stripWord).filter((w) => w && w !== q.wrong);
      return [{ prompt: `Từ nào viết sai? “${q.text}”`, right: q.wrong, wrong: others, why: [q.why], fix: q.answer }];
    }
    if (q.type === 'fill') {
      // "r_ ràng" với "õ / ỏ" thành "___ ràng" với "rõ / rỏ", để lựa chọn là cả tiếng.
      const gap = /[^\s.,!?;:"]*_[^\s.,!?;:"]*/;
      const word = gap.exec(q.text)?.[0] ?? '_';
      return [{ prompt: q.text.replace(gap, '___'), right: q.full, wrong: q.options.filter((o) => o !== q.answer).map((o) => word.replace('_', o)), why: [q.why] }];
    }
    return [];
  }).filter((q) => q.fix !== undefined || !q.prompt.toLowerCase().split(/[\s.,!?;:"]+/).includes(q.right.toLowerCase()));
}

const chapters = ([from, to]: [number, number]): Group[] => MONSTERS.filter((m) => m.chapter >= from && m.chapter <= to).map((m) => ({ skill: viSkill(m.id), items: spellingItems(m.id) }));
const VIETNAMESE: Record<Level, Group[]> = { 1: chapters(CHAPTERS[1]), 2: chapters(CHAPTERS[2]), 3: chapters(CHAPTERS[3]) };

// ---------- dùng chung ----------
// turn: câu thứ mấy của môn này trong trận (cộng điểm xuất phát), để các chủ đề hay chương lần lượt nhau.
export function languageQuestion(subject: 'english' | 'vietnamese', level: Level, turn: number, r: Rng): LanguageQuestion {
  const groups = (subject === 'english' ? ENGLISH : VIETNAMESE)[level];
  const { skill, items } = groups[turn % groups.length];
  const item = items[r.int(0, items.length - 1)];
  // Bỏ từ trùng, kể cả chỉ khác chữ hoa, rồi lấy nhiều nhất ba lựa chọn sai.
  const wrong = item.wrong.filter((w, i) => w.toLowerCase() !== item.right.toLowerCase() && item.wrong.findIndex((x) => stem(x) === stem(w)) === i);
  const choices = shuffle(r, [item.right, ...shuffle(r, wrong).slice(0, 3)]);
  return { subject, skill, prompt: item.prompt, choices, answer: choices.indexOf(item.right), why: item.why, ...(item.fix === undefined ? {} : { fix: item.fix }) };
}

// Tên hiện cho bố mẹ ở phần "hay sai trong trận" (SAV-16).
const TOPIC_VI: Record<string, string> = {
  planets: 'hành tinh',
  animals: 'động vật',
  body: 'cơ thể',
  weather: 'thời tiết',
  plants: 'cây cối',
  space: 'vũ trụ',
  technology: 'công nghệ',
  environment: 'môi trường',
  math_logic: 'toán và logic',
};
export const LANGUAGE_NAMES: Record<string, string> = {
  ...Object.fromEntries([...THEMES, ...TOPICS].map((t) => [`en_${t}`, `Từ vựng tiếng Anh: ${TOPIC_VI[t]}`])),
  ...Object.fromEntries(MONSTERS.map((m) => [viSkill(m.id), `Chính tả: ${m.error}`])),
};
