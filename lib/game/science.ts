// Science Quiz (SCI-04..12): chia trạm 10 câu, trả lời, hỏi lại câu sai, 50:50, sao, mở tầng, lưu tầng trên máy.
// Logic thuần, không đụng DOM: mọi hàm trả state mới, thao tác bị bỏ qua thì trả đúng state cũ.
import content from '../../content/science.json';
import content5 from '../../content/science-5.json';
import { rng, type Rng } from './rng.ts';

export const TOPICS = ['life', 'matter', 'earth_space', 'body', 'energy'] as const;
export type Topic = (typeof TOPICS)[number];
export type SciTier = 1 | 2 | 3 | 4 | 5;
export type RawQuestion = { id: string; question: string; choices: string[]; answer: number; explanation: string };
export type Question = {
  id: string;
  q: number; // vị trí trong danh sách (chủ đề, tầng) theo thứ tự trong file (SCI-12)
  question: string;
  choices: string[]; // đã xáo
  answer: number; // chỉ số đáp án đúng trong `choices` đã xáo
  order: number[]; // order[i] = chỉ số trong choices gốc của lựa chọn đang ở vị trí i
  explanation: string;
};
export type Station = { topic: Topic; tier: SciTier; seed: number; questions: Question[] };

const BANK = content as unknown as Record<Topic, Record<string, RawQuestion[]>>;
export const isTopic = (t: unknown): t is Topic => typeof t === 'string' && (TOPICS as readonly string[]).includes(t);
// Tầng 5 "Chuyên gia" nằm ở file riêng, chỉ vài chủ đề có (MHA-08).
const BANK5 = content5 as Partial<Record<Topic, RawQuestion[]>>;
export const hasMaster = (topic: Topic) => !!BANK5[topic];
export const bankOf = (topic: Topic, tier: SciTier): RawQuestion[] => (tier === 5 ? (BANK5[topic] ?? []) : BANK[topic][String(tier)]);

const STATION_SIZE = 10;
const MAX_MS = 3600000;

export function shuffle<T>(r: Rng, xs: readonly T[]): T[] {
  const a = xs.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(r.next() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// Dựng một câu với thứ tự lựa chọn xáo theo r (dùng cả cho Daily, DLY-05).
export function makeQuestion(topic: Topic, tier: SciTier, q: number, r: Rng): Question {
  const raw = bankOf(topic, tier)[q];
  const order = shuffle(r, raw.choices.map((_, i) => i));
  return {
    id: raw.id,
    q,
    question: raw.question,
    choices: order.map((o) => raw.choices[o]),
    answer: order.indexOf(raw.answer),
    order,
    explanation: raw.explanation,
  };
}

export function buildStation(topic: Topic, tier: SciTier, seed: number): Station {
  // Tầng lạ (kể cả chuỗi '4', hay tầng 5 của chủ đề không có) là lỗi, không trả trạm rỗng (EXP-08, MHA-08).
  if (![1, 2, 3, 4].includes(tier as number) && !(tier === 5 && hasMaster(topic))) throw new Error('tier không hợp lệ');
  const r = rng(seed * 31 + TOPICS.indexOf(topic) * 7919 + tier);
  const picked = shuffle(r, bankOf(topic, tier).map((_, i) => i)).slice(0, STATION_SIZE);
  return { topic, tier, seed, questions: picked.map((q) => makeQuestion(topic, tier, q, r)) };
}

// ---------- trạng thái một trạm ----------
// asked: 10 ô lượt đầu, thêm các ô hỏi lại (câu sai, theo thứ tự đã sai) sau khi trả lời câu cuối của lượt đầu.
type Slot = { qi: number; retry: boolean; pick: number | null; ms: number; hint?: boolean };
export type State = { station: Station; asked: Slot[]; pos: number; help: { used: boolean; pos: number; gone: number[] }; skipped?: boolean };

export const start = (station: Station): State => ({
  station,
  asked: station.questions.map((_, qi) => ({ qi, retry: false, pick: null, ms: 0 })),
  pos: 0,
  help: { used: false, pos: -1, gone: [] },
});

const total = (s: State) => s.station.questions.length;
const slotOf = (s: State) => s.asked[s.pos];
export const isDone = (s: State) => s.pos === s.asked.length - 1 && slotOf(s).pick !== null;

export function current(s: State) {
  const slot = slotOf(s);
  const n = total(s);
  return slot.retry
    ? { question: s.station.questions[slot.qi], retry: true, number: s.pos - n + 1, of: s.asked.length - n }
    : { question: s.station.questions[slot.qi], retry: false, number: s.pos + 1, of: n };
}

export function feedback(s: State): { ok: boolean; pick: number; explanation: string } | null {
  const slot = slotOf(s);
  if (slot.pick === null) return null;
  const q = s.station.questions[slot.qi];
  return { ok: slot.pick === q.answer, pick: slot.pick, explanation: q.explanation };
}

export const eliminated = (s: State): number[] => (s.help.used && s.help.pos === s.pos ? s.help.gone : []);
export const canHelp = (s: State) => !s.help.used && slotOf(s).pick === null && !isDone(s);

export function answer(s: State, i: number, elapsedMs = 0): State {
  const slot = slotOf(s);
  const q = s.station.questions[slot.qi];
  if (isDone(s) || slot.pick !== null) return s;
  if (!Number.isInteger(i) || i < 0 || i >= q.choices.length || eliminated(s).includes(i)) return s;
  const ms = Math.max(0, Math.min(MAX_MS, Math.round(Number.isFinite(elapsedMs) ? elapsedMs : 0)));
  const asked = s.asked.slice();
  asked[s.pos] = { ...slot, pick: i, ms };
  // Hết lượt đầu: đưa các câu sai vào hàng đợi hỏi lại, mỗi câu một lần (SCI-07).
  if (!slot.retry && s.pos === total(s) - 1) {
    for (const x of asked.slice(0, total(s))) {
      if (x.pick !== s.station.questions[x.qi].answer) asked.push({ qi: x.qi, retry: true, pick: null, ms: 0 });
    }
  }
  return { ...s, asked };
}

// Đã xem thẻ Hint ở câu này (MHA-03): câu đúng không tính là đúng sạch.
export function markHint(s: State): State {
  const slot = slotOf(s);
  if (slot.pick !== null || slot.hint) return s;
  const asked = s.asked.slice();
  asked[s.pos] = { ...slot, hint: true };
  return { ...s, asked };
}

export function next(s: State): State {
  if (isDone(s) || slotOf(s).pick === null) return s;
  return { ...s, pos: s.pos + 1 };
}

// Skip (SKP-01, SKP-02): một lần mỗi trạm, câu chưa trả lời, không phải câu hỏi lại, còn câu chưa dùng trong ngân hàng.
const spareIndexes = (s: State): number[] => {
  const used = new Set(s.station.questions.map((q) => q.id));
  return bankOf(s.station.topic, s.station.tier).map((_, i) => i).filter((i) => !used.has(bankOf(s.station.topic, s.station.tier)[i].id));
};
export const canSkip = (s: State) => !s.skipped && !isDone(s) && !slotOf(s).retry && slotOf(s).pick === null && spareIndexes(s).length > 0;

// Thay câu hiện tại bằng một câu chưa có trong trạm, chọn theo seed của trạm và vị trí nên cùng đầu vào cho cùng câu thay.
export function skip(s: State): State {
  if (!canSkip(s)) return s;
  const { topic, tier, seed } = s.station;
  const r = rng(seed * 257 + s.pos * 31 + 9);
  const spare = spareIndexes(s);
  const q = spare[Math.floor(r.next() * spare.length)];
  const questions = s.station.questions.slice();
  questions[slotOf(s).qi] = makeQuestion(topic, tier, q, r);
  // 50:50 đã dùng cho câu cũ thì không áp sang câu mới.
  const help = s.help.pos === s.pos ? { used: s.help.used, pos: -1, gone: [] } : s.help;
  // Câu mới chưa dùng thẻ Hint (MHA-03).
  const asked = s.asked.map((x, i) => (i === s.pos ? { ...x, hint: false } : x));
  return { ...s, station: { ...s.station, questions }, asked, help, skipped: true };
}

// 50:50 (SCI-08): loại floor(n/2) lựa chọn sai, chọn theo seed của trạm và vị trí câu nên cùng seed thì cùng kết quả.
export function help5050(s: State): State {
  if (!canHelp(s)) return s;
  const q = current(s).question;
  const r = rng(s.station.seed * 131 + s.pos * 17 + 5);
  const wrong = q.choices.map((_, i) => i).filter((i) => i !== q.answer);
  const gone = shuffle(r, wrong).slice(0, Math.floor(q.choices.length / 2)).sort((a, b) => a - b);
  return { ...s, help: { used: true, pos: s.pos, gone } };
}

export function finish(s: State) {
  if (!isDone(s)) return null;
  const n = total(s);
  const first = s.asked.slice(0, n);
  const wrongIds = first.filter((x) => x.pick !== s.station.questions[x.qi].answer).map((x) => s.station.questions[x.qi].id);
  const correct = n - wrongIds.length;
  const stars = (correct <= 5 ? 0 : correct <= 7 ? 1 : correct <= 9 ? 2 : 3) as 0 | 1 | 2 | 3;
  return { correct, total: n as 10, stars, wrongIds };
}
export type StationResult = NonNullable<ReturnType<typeof finish>>;

// ---------- tiến độ trên máy (SCI-10, SCI-11) ----------
export type TopicProgress = { unlocked: SciTier; stars: number[] };
export type Progress = Record<Topic, TopicProgress>;
type Storage = { getItem(k: string): string | null; setItem(k: string, v: string): void };
const progressKey = (profileId: string) => `kl_science_${profileId}`;
const fresh = (): TopicProgress => ({ unlocked: 1, stars: [0, 0, 0, 0] });

function validTopic(v: unknown): TopicProgress | null {
  if (!v || typeof v !== 'object') return null;
  const { unlocked, stars } = v as { unlocked?: unknown; stars?: unknown };
  if (![1, 2, 3, 4].includes(unlocked as number)) return null;
  // Bản ghi cũ có 3 sao: đệm sao tầng 4 là 0 (EXP-09). Đã chơi tầng 5 thì có 5 sao (MHA-10).
  if (!Array.isArray(stars) || stars.length < 3 || stars.length > 5) return null;
  if (!stars.every((x) => Number.isInteger(x) && x >= 0 && x <= 3)) return null;
  return { unlocked: unlocked as SciTier, stars: stars.length === 3 ? [...stars, 0] : stars.slice() };
}

export function loadProgress(storage: Storage, profileId: string): Progress {
  let raw: unknown = null;
  try {
    raw = JSON.parse(storage.getItem(progressKey(profileId)) ?? 'null');
  } catch {
    raw = null;
  }
  const obj = raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  return Object.fromEntries(TOPICS.map((t) => [t, validTopic(obj[t]) ?? fresh()])) as Progress;
}

export function saveProgress(storage: Storage, profileId: string, progress: Progress): void {
  try {
    storage.setItem(progressKey(profileId), JSON.stringify(progress));
  } catch {
    // Bộ nhớ bị chặn hoặc đầy: bỏ qua, lần sau dùng tầng mặc định.
  }
}

// Sao chỉ tăng; ≥ 6 đúng ở tầng cao nhất đã mở thì mở tầng kế (tối đa 4).
export function afterStation(progress: Progress, topic: Topic, tier: SciTier, result: { correct: number; stars: number }): Progress {
  const cur = progress[topic];
  const stars = cur.stars.slice();
  stars[tier - 1] = Math.max(stars[tier - 1] ?? 0, result.stars);
  const unlocked = result.correct >= 6 && tier === cur.unlocked ? (Math.min(4, cur.unlocked + 1) as SciTier) : cur.unlocked;
  return { ...progress, [topic]: { unlocked, stars } };
}

// ---------- kết quả gửi lên (SCI-12) ----------
export function toAttempts(s: State) {
  const { station } = s;
  return s.asked
    .slice(0, total(s))
    .filter((x) => x.pick !== null)
    .map((x, idx) => {
      const q = station.questions[x.qi];
      const pick = q.order[x.pick as number]; // theo thứ tự gốc của choices
      const ok = x.pick === q.answer;
      return {
        game: 'science' as const,
        skill: `science.${station.topic}`,
        template: 'science.q',
        tier: station.tier,
        params: { q: q.q, pick, ok: ok ? 1 : 0 },
        answer: String(pick),
        correct: ok,
        error_code: null,
        step: null,
        time_ms: x.ms,
        hint_used: x.hint === true || (s.help.used && s.help.pos === idx),
      };
    });
}
