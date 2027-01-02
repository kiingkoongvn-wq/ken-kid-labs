// Brain Battle (specs/battle.md, BTL-01..08, BTL-14): logic thuần của trận đối kháng với máy.
// Không đụng DOM, không đọc giờ: component gọi tick(b, số mili giây đã trôi). Mọi hàm trả trận mới, thao tác bị bỏ qua thì trả đúng trận cũ.
import { rng, type Rng } from './rng.ts';
import { fmt, generate, type Template } from './templates.ts';
import { languageQuestion } from './language.ts';
import type { Bonus } from './gear.ts';
import { TOPICS, bankOf, makeQuestion, shuffle } from './science.ts';

// Môn mới thêm vào cuối: thứ tự này nằm trong seed của trận.
export const SUBJECTS = ['math', 'science', 'mix', 'english', 'vietnamese'] as const;
export type Subject = (typeof SUBJECTS)[number];
export type Level = 1 | 2 | 3;
const MIX = ['math', 'science', 'english', 'vietnamese'] as const; // thứ tự các câu của trận Mix
export const isSubject = (s: unknown): s is Subject => typeof s === 'string' && (SUBJECTS as readonly string[]).includes(s);

export const ROUNDS = 15;
export const MAX_HP = 100;
export const WINDUP_MS = 1500; // máy vung tay trước khi chém: lúc này trả lời đúng là đỡ được
export const BLOCK_DAMAGE = 2;
export const SPECIAL_EVERY = 3;
const MAX_TICK = 250; // BTL-14
const MATH: Template[] = ['neg.add', 'neg.sub', 'neg.mul', 'neg.div', 'neg.order', 'neg.pow'];
const FOE: Record<Level, { accuracy: number; from: number; to: number; damage: number }> = {
  1: { accuracy: 0.5, from: 0.55, to: 0.8, damage: 9 },
  2: { accuracy: 0.65, from: 0.45, to: 0.75, damage: 11 },
  3: { accuracy: 0.8, from: 0.35, to: 0.7, damage: 13 },
};

// fix: cách viết đúng khi đáp án là một từ viết sai (BTL-27).
// ms: giờ riêng của câu (bản đồ); không có thì theo môn và mức.
// skill: dạng toán, chủ đề khoa học, chủ đề từ vựng hay chương chính tả, để biết bé hay sai phần nào (SAV-13).
export type BattleQuestion = { subject: (typeof MIX)[number]; skill: string; prompt: string; choices: string[]; answer: number; why: string[]; fix?: string; ms?: number };
// Luật riêng của trận: Quick Fight dùng số cố định, bản đồ thay theo chặng (MAP-02, MAP-03).
export type Rules = { foeMax: number; damage: number; windup: number; extra: number; rage?: boolean; gear?: Bonus }; // rage: boss đổi dạng khi còn nửa máu (MAP-22); gear: phần cộng của trang bị, chỉ ở bản đồ (MAP-28)
export type Battle = {
  level: Level;
  rules: Rules;
  questions: BattleQuestion[];
  foePlan: { hits: boolean; at: number }[]; // máy đúng hay sai ở từng câu và ra đòn lúc nào (ms)
  round: number;
  elapsed: number;
  hp: number;
  foeHp: number;
  streak: number;
  bestStreak: number;
  foeMove: 'wait' | 'windup' | 'done';
  phase: 'ask' | 'reveal';
  status: 'play' | 'won' | 'lost' | 'draw';
  answers: { round: number; picked: number | null; correct: boolean }[];
  spare?: { hit: number; hurt: number }; // phần trăm lẻ của trang bị, dồn sang đòn sau (MAP-28)
  times: number[]; // mili giây đã dùng cho từng câu trong answers
};
// Điều vừa xảy ra, để giao diện diễn: damage là máu đối thủ mất, taken là máu bé mất.
export type Hit = { damage: number; taken: number; special: boolean; blocked: boolean };
const NO_HIT: Hit = { damage: 0, taken: 0, special: false, blocked: false };

export const limitFor = (q: BattleQuestion, level: Level) => (q.subject === 'math' ? 15000 : q.subject === 'science' && level === 3 ? 30000 : 20000);
export const limitMs = (b: Battle) => (b.questions[b.round].ms ?? limitFor(b.questions[b.round], b.level)) + b.rules.extra;

// Lựa chọn của bài toán: a, −a, b, −b (b gần a). Bốn số đối xứng quanh 0 nên nhìn lựa chọn không đoán được đáp án (BTL-01).
export function mathChoices(answer: number, r: Rng): number[] {
  const a = Math.abs(answer);
  const near = shuffle(r, [a + 1, a - 1, a + 2, a - 2, a + 10, a - 10].filter((n) => n > 0));
  const [b, c] = near;
  return shuffle(r, a === 0 ? [0, b, -b, c] : [a, -a, b, -b]);
}

function mathQuestion(n: number, level: Level, r: Rng): BattleQuestion {
  const skill = MATH[n % MATH.length];
  const p = generate(skill, level, r.int(1, 2 ** 30));
  if (p.kind !== 'value') throw new Error('mẫu toán phải có một đáp số');
  const nums = mathChoices(p.answer, r);
  return { subject: 'math', skill, prompt: p.prompt, choices: nums.map(fmt), answer: nums.indexOf(p.answer), why: p.steps };
}

// Máu đầy của bé, gồm phần áo và mũ cộng thêm.
export const maxHp = (b: Pick<Battle, 'rules'>) => MAX_HP + (b.rules.gear?.hp ?? 0);

export const startBattle = (level: Level, questions: BattleQuestion[], foePlan: Battle['foePlan'], rules: Rules): Battle => ({
  level, rules, questions, foePlan, round: 0, elapsed: 0, hp: maxHp({ rules }), foeHp: rules.foeMax, streak: 0, bestStreak: 0, foeMove: 'wait', phase: 'ask', status: 'play', answers: [], times: [],
});

export function newBattle({ subject, level, seed }: { subject: Subject; level: Level; seed: number }): Battle {
  const r = rng(seed * 37 + level * 7919 + SUBJECTS.indexOf(subject));
  const topicStart = r.int(0, TOPICS.length - 1);
  const mathStart = r.int(0, MATH.length - 1);
  const wordStart = subject === 'math' || subject === 'science' ? 0 : r.int(0, 99);
  const questions: BattleQuestion[] = [];
  const seen = new Set<string>();
  for (let n = 0; n < ROUNDS; n++) {
    const s = subject === 'mix' ? MIX[n % MIX.length] : subject;
    const turn = subject === 'mix' ? Math.floor(n / MIX.length) : n; // câu thứ mấy của riêng môn này
    let q: BattleQuestion;
    do {
      if (s === 'math') q = mathQuestion(mathStart + turn, level, r);
      else if (s !== 'science') q = languageQuestion(s, level, wordStart + turn, r);
      else {
        const topic = TOPICS[(topicStart + turn) % TOPICS.length];
        const made = makeQuestion(topic, level, r.int(0, bankOf(topic, level).length - 1), r);
        q = { subject: s, skill: topic, prompt: made.question, choices: made.choices, answer: made.answer, why: [made.explanation] };
      }
    } while (seen.has(q.prompt));
    seen.add(q.prompt);
    questions.push(q);
  }
  const foe = FOE[level];
  const foePlan = questions.map((q) => ({ hits: r.next() < foe.accuracy, at: Math.round(limitFor(q, level) * (foe.from + r.next() * (foe.to - foe.from))) }));
  return startBattle(level, questions, foePlan, { foeMax: MAX_HP, damage: foe.damage, windup: WINDUP_MS, extra: 0 });
}

export const foePercent = (b: Battle) => Math.ceil((b.foeHp * 100) / b.rules.foeMax);

// K.O. hoặc hết câu (BTL-06): hết câu thì so phần máu còn lại; Quick Fight hai bên cùng 100 máu nên là so máu. Đòn K.O. giữa câu thì sang phần giải thích luôn.
function settle(b: Battle): Battle {
  if (b.foeHp <= 0) return { ...b, status: 'won', phase: 'reveal' };
  if (b.hp <= 0) return { ...b, status: 'lost', phase: 'reveal' };
  if (b.phase === 'reveal' && b.round === b.questions.length - 1) {
    const [me, foe] = [b.hp / maxHp(b), b.foeHp / b.rules.foeMax];
    return { ...b, status: me > foe ? 'won' : me < foe ? 'lost' : 'draw' };
  }
  return b;
}

// Boss còn từ nửa máu trở xuống: vung tay nhanh hơn 20%, đòn mạnh hơn 25% (MAP-22). Máu quái vật không bao giờ hồi nên không quay lại.
export const raging = (b: Battle) => b.rules.rage === true && b.foeHp * 2 <= b.rules.foeMax;
const windupOf = (b: Battle) => (raging(b) ? Math.round(b.rules.windup * 0.8) : b.rules.windup);
const damageOf = (b: Battle) => (raging(b) ? Math.round(b.rules.damage * 1.25) : b.rules.damage);
// Nhân sức đánh với phần trăm của trang bị, chỉ khi bé vừa trả lời đúng (streak còn), để bấm bừa không được lợi; phần lẻ để dành cho đòn sau, nên cả trận vẫn đúng phần trăm dù mỗi đòn nhỏ.
function geared(b: Battle, base: number, kind: 'hit' | 'hurt'): { amount: number; spare?: Battle['spare'] } {
  const g = b.rules.gear;
  if (!g || b.streak < 1) return { amount: base };
  const spare = b.spare ?? { hit: 0, hurt: 0 };
  const total = base * (kind === 'hit' ? 100 + g.attack : 100 - g.block) + spare[kind];
  return { amount: Math.floor(total / 100), spare: { ...spare, [kind]: total % 100 } };
}
function foeStrikes(b: Battle): Battle {
  const { amount, spare } = geared(b, damageOf(b), 'hurt');
  return { ...b, foeMove: 'done', hp: Math.max(0, b.hp - amount), ...(spare && { spare }) };
}
const log = (b: Battle, picked: number | null, correct: boolean) => ({ answers: [...b.answers, { round: b.round, picked, correct }], times: [...b.times, Math.round(b.elapsed)] });

export function tick(b: Battle, dt: number): { battle: Battle; hit: Hit } {
  if (b.status !== 'play' || b.phase !== 'ask') return { battle: b, hit: NO_HIT };
  const step = Number.isFinite(dt) ? Math.max(0, Math.min(MAX_TICK, dt)) : 0;
  let s: Battle = { ...b, elapsed: Math.min(limitMs(b), b.elapsed + step) };
  const plan = b.foePlan[b.round];
  if (plan.hits && s.foeMove === 'wait' && s.elapsed >= plan.at) s = { ...s, foeMove: 'windup' };
  if (s.foeMove === 'windup' && s.elapsed >= plan.at + windupOf(b)) s = foeStrikes(s);
  // Hết giờ mà máy chưa đánh lần nào thì đánh luôn (BTL-31).
  if (s.elapsed >= limitMs(b) && s.foeMove !== 'done') s = foeStrikes(s);
  // Bị K.O. khi chưa kịp trả lời, hoặc hết giờ: câu này tính là lỡ.
  if (s.hp <= 0 || s.elapsed >= limitMs(b)) s = { ...s, phase: 'reveal', streak: 0, ...log(s, null, false) };
  return { battle: settle(s), hit: { ...NO_HIT, taken: b.hp - s.hp } };
}

export function answer(b: Battle, picked: number): { battle: Battle; hit: Hit } {
  const q = b.questions[b.round];
  if (b.status !== 'play' || b.phase !== 'ask' || !Number.isInteger(picked) || picked < 0 || picked >= q.choices.length) return { battle: b, hit: NO_HIT };
  const correct = picked === q.answer;
  const base: Battle = { ...b, phase: 'reveal', ...log(b, picked, correct) };
  if (!correct) {
    const s = foeStrikes({ ...base, streak: 0 }); // sai thì luôn bị đánh, dù máy định bỏ câu này hay đã đánh rồi (BTL-31)
    return { battle: settle(s), hit: { ...NO_HIT, taken: b.hp - s.hp } };
  }
  const streak = b.streak + 1;
  const special = streak % SPECIAL_EVERY === 0;
  const power = 8 + Math.round(8 * (1 - b.elapsed / limitMs(b)));
  const { amount, spare } = geared(b, special ? Math.round(power * 1.5) : power, 'hit');
  const damage = Math.min(b.foeHp, amount);
  const blocked = b.foeMove === 'windup';
  const hp = blocked ? Math.max(1, b.hp - BLOCK_DAMAGE) : b.hp;
  const s: Battle = { ...base, streak, bestStreak: Math.max(b.bestStreak, streak), foeMove: 'done', hp, foeHp: b.foeHp - damage, ...(spare && { spare }) };
  return { battle: settle(s), hit: { damage, taken: b.hp - hp, special, blocked } };
}

export function next(b: Battle): Battle {
  if (b.status !== 'play' || b.phase !== 'reveal') return b;
  return { ...b, round: b.round + 1, elapsed: 0, foeMove: 'wait', phase: 'ask' };
}

// ---------- thành tích trên máy (BTL-08) ----------
export type BattleRecord = { wins: number; losses: number; draws: number; streak: number; best: number };
type Storage = { getItem(k: string): string | null; setItem(k: string, v: string): void };
const FIELDS = ['wins', 'losses', 'draws', 'streak', 'best'] as const;
const MAX_COUNT = 9999;
const recordKey = (profileId: string) => `kl_battle_${profileId}`;

export function loadRecord(storage: Storage, profileId: string): BattleRecord {
  let raw: Record<string, unknown> = {};
  try {
    const v: unknown = JSON.parse(storage.getItem(recordKey(profileId)) ?? 'null');
    if (v && typeof v === 'object') raw = v as Record<string, unknown>;
  } catch {
    // Dữ liệu hỏng hoặc bộ nhớ bị chặn: bắt đầu từ 0.
  }
  const count = (v: unknown) => (typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= MAX_COUNT ? v : 0);
  return Object.fromEntries(FIELDS.map((f) => [f, count(raw[f])])) as BattleRecord;
}

export function saveRecord(storage: Storage, profileId: string, record: BattleRecord): void {
  try {
    storage.setItem(recordKey(profileId), JSON.stringify(Object.fromEntries(FIELDS.map((f) => [f, record[f]]))));
  } catch {
    // Bộ nhớ đầy hoặc bị chặn: bỏ qua, vẫn chơi được.
  }
}

export function recordBattle(r: BattleRecord, status: Battle['status']): BattleRecord {
  const up = (n: number) => Math.min(MAX_COUNT, n + 1);
  if (status === 'won') return { ...r, wins: up(r.wins), streak: up(r.streak), best: Math.max(r.best, up(r.streak)) };
  if (status === 'lost') return { ...r, losses: up(r.losses), streak: 0 };
  return status === 'draw' ? { ...r, draws: up(r.draws) } : r;
}

// ---------- kết quả gửi lên (SAV-13) ----------
// Câu Toán gửi con số bé chọn; các môn khác chỉ gửi vị trí lựa chọn. Hết giờ thì đáp án để trống.
export function toAttempts(b: Battle) {
  return b.answers.map(({ round, picked, correct }, i) => {
    const q = b.questions[round];
    return {
      game: 'battle' as const,
      skill: `battle.${q.skill}`,
      template: `battle.${q.subject}`,
      tier: b.level,
      params: { n: round + 1, pick: picked ?? -1 },
      answer: picked === null ? '' : q.subject === 'math' ? q.choices[picked] : String(picked),
      correct,
      error_code: null,
      step: null,
      time_ms: Math.min(3_600_000, Math.max(0, Math.round(b.times[i] ?? 0))),
      hint_used: false,
    };
  });
}

export type BattleRow = { id: string; subject: Subject; level: Level; fighter: string; foe: string; result: 'won' | 'lost' | 'draw'; hp: number; foe_hp: number; rounds: number; correct: number; best_streak: number; played_at: string; stage?: number };
export function toBattleRow(b: Battle, info: { id: string; subject: Subject; fighter: string; foe: string; played_at: string; stage?: number }): BattleRow | null {
  if (b.status === 'play') return null;
  const { id, subject, fighter, foe, played_at, stage } = info;
  return { id, subject, level: b.level, fighter, foe, result: b.status, hp: Math.ceil((b.hp * 100) / maxHp(b)), foe_hp: foePercent(b), rounds: b.answers.length, correct: b.answers.filter((a) => a.correct).length, best_streak: b.bestStreak, played_at, ...(stage ? { stage } : {}) };
}
