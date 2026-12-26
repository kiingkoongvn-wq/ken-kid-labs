// Dựng trận của một chặng trên bản đồ (specs/ban-do.md, MAP-01, MAP-02, MAP-07): câu lấy từ kho chung của các trò khác,
// riêng Toán và Khoa học 小4–小6 ở elementary.ts và content/science-elementary.json.
import content from '../../content/science-elementary.json';
import { stageInfo, type Stage } from './adventure.ts';
import { limitMs, mathChoices, startBattle, type Battle, type BattleQuestion, type Level } from './battle.ts';
import { ELEMENTARY_NAMES, MATH_SKILLS, elementaryMath, type Grade } from './elementary.ts';
import type { Bonus } from './gear.ts';
import { languageQuestion } from './language.ts';
import { MATH_NAMES } from './levels.ts';
import { rng, type Rng } from './rng.ts';
import { TOPICS, bankOf, makeQuestion, shuffle, type RawQuestion, type SciTier } from './science.ts';
import { fmt, generate, type Template } from './templates.ts';

const MIX = ['math', 'science', 'english', 'math', 'science', 'vietnamese'] as const;
const CHU = 3; // vùng thứ 3 (từ 0) trở đi là 中学
const ELEMENTARY = content as unknown as Record<string, Record<string, (RawQuestion & { topic: string })[]>>;
const MATH_CHU: Template[][] = [
  ['neg.order', 'eq.basic', 'expr.subst', 'neg.mul', 'eq.both', 'prop.direct', 'neg.pow', 'prop.inverse'],
  ['expr.xy', 'func.linear', 'eq.paren', 'neg.order', 'expr.xy', 'func.linear', 'eq.both'],
];
const LANGUAGE_LEVEL: Level[] = [1, 1, 2, 2, 3];

const mathSkills = (region: number): readonly string[] => (region < CHU ? MATH_SKILLS[(region + 4) as Grade] : MATH_CHU[region - CHU]);

function math(region: number, skill: string, level: Level, r: Rng): BattleQuestion {
  if (region < CHU) return { ...elementaryMath(skill, level, r), ms: 25000 };
  const p = generate(skill as Template, skill.startsWith('prop.') ? (Math.min(level, 2) as Level) : level, r.int(1, 2 ** 30));
  const right = p.kind === 'value' ? p.answer : p.kind === 'equation' ? p.solution.x : NaN;
  if (!Number.isInteger(right)) throw new Error(`mẫu ${skill} phải có đáp số nguyên`);
  const nums = mathChoices(right, r);
  return { subject: 'math', skill, prompt: p.kind === 'equation' ? `${p.prompt}. What is x?` : p.prompt, choices: nums.map(fmt), answer: nums.indexOf(right), why: p.steps, ms: 30000 };
}

// Câu Khoa học của chặng, đã xáo: mỗi chủ đề một câu rồi mới quay vòng, để một trận không hỏi mãi một chủ đề.
function sciencePool(stage: Stage, r: Rng): BattleQuestion[] {
  const { region, level, boss } = stage;
  const levels: Level[] = boss ? [1, 2, 3] : [level];
  const all =
    region < CHU
      ? levels.flatMap((l) =>
          ELEMENTARY[`e${region + 4}`][String(l)].map((q) => () => {
            const order = shuffle(r, [0, 1, 2, 3]);
            return { topic: q.topic, prompt: q.question, choices: order.map((o) => q.choices[o]), answer: order.indexOf(q.answer), why: [q.explanation] };
          }),
        )
      : scienceTiers(stage).flatMap((t) =>
          TOPICS.flatMap((topic) =>
            bankOf(topic, t).map((_, i) => () => {
              const q = makeQuestion(topic, t, i, r);
              return { topic, prompt: q.question, choices: q.choices, answer: q.answer, why: [q.explanation] };
            }),
          ),
        );
  const left = shuffle(r, all).map((make) => make());
  const out: BattleQuestion[] = [];
  let used = new Set<string>();
  while (left.length) {
    let i = left.findIndex((q) => !used.has(q.topic));
    if (i < 0) [used, i] = [new Set(), 0];
    const [{ topic, ...q }] = left.splice(i, 1);
    used.add(topic);
    out.push({ subject: 'science', skill: topic, ...q, ms: region >= CHU ? 30000 : 25000 });
  }
  return out;
}
// Tầng Science Quiz của 中1 và 中2, khó hơn 小6 (MAP-07).
const scienceTiers = ({ region, level, boss }: Stage): SciTier[] => {
  if (region === CHU) return level === 3 || boss ? [3, 4] : [3];
  return level === 1 && !boss ? [3, 4] : [4];
};

// Chủ đề hiện ở bảng chặng, theo vùng.
const SCIENCE_LINE = ['circuits, water and air, stars', 'pendulums, solutions, seeds, weather', 'levers, burning, body, rocks', 'life, matter, Earth, body, energy', 'life, matter, Earth, body, energy (hard)'];
const nameOf = (skill: string) => (Object.hasOwn(ELEMENTARY_NAMES, skill) ? ELEMENTARY_NAMES[skill].replace(/ \(小\d\)$/, '') : MATH_NAMES[skill as Template]);
export const stageTopics = (region: number): string => `Math: ${[...new Set(mathSkills(region))].map(nameOf).join(', ')}. Science: ${SCIENCE_LINE[region]}. English and Vietnamese words.`;

export function newStageBattle({ stage: n, seed, extra = 0, gear }: { stage: number; seed: number; extra?: number; gear?: Bonus }): Battle {
  const stage = stageInfo(n);
  const { region, boss } = stage;
  const r = rng(seed * 41 + n * 104729);
  const skills = mathSkills(region);
  const pool = sciencePool(stage, r);
  const at = { math: r.int(0, 99), science: 0, english: r.int(0, 99), vietnamese: r.int(0, 99) };
  const questions: BattleQuestion[] = [];
  const seen = new Set<string>();
  for (let i = 0; i < stage.questions; i++) {
    const subject = MIX[i % MIX.length];
    const turn = at[subject]++;
    const level: Level = boss ? (((Math.floor(i / 2) % 3) + 1) as Level) : stage.level;
    let q: BattleQuestion;
    do {
      if (subject === 'math') q = math(region, skills[turn % skills.length], level, r);
      else if (subject === 'science') q = pool.shift() as BattleQuestion;
      else q = { ...languageQuestion(subject, LANGUAGE_LEVEL[region], turn, r), ms: 20000 };
    } while (seen.has(q.prompt));
    seen.add(q.prompt);
    questions.push(q);
  }
  const rules = { foeMax: stage.foeMax, damage: stage.damage, windup: stage.windup, extra, ...(boss ? { rage: true } : {}), ...(gear ? { gear } : {}) };
  const b = startBattle(stage.level, questions, [], rules);
  // Thêm giờ (MAP-06) là cho bé, nên quái vật ra đòn theo giờ gốc.
  const foePlan = questions.map((_, round) => ({ hits: r.next() < stage.accuracy, at: Math.round((limitMs({ ...b, round }) - extra) * (stage.from + r.next() * (stage.to - stage.from))) }));
  return { ...b, foePlan };
}
