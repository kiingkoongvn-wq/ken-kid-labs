// STEM Reading (RDG-07..15): chọn đoạn, dựng bài 4 câu, trả lời, sao, mở B2/B3, lưu tiến độ trên máy.
// Logic thuần, không đụng DOM: mọi hàm trả state mới, thao tác bị bỏ qua thì trả đúng state cũ.
import content from '../../content/reading.json';
import { rng } from './rng.ts';
import { shuffle } from './science.ts';

export const TOPICS = ['space', 'technology', 'body', 'environment', 'math_logic'] as const;
export type Topic = (typeof TOPICS)[number];
export type Level = 1 | 2 | 3;
export type QType = 'detail' | 'vocabulary' | 'inference' | 'reasoning';
export type RawQuestion = { type: QType; question: string; choices: string[]; answer: number; explanation: string };
export type RawPassage = { id: string; title: string; text: string[]; glossary: { word: string; meaning: string }[]; questions: RawQuestion[] };
export type Question = {
  type: QType;
  question: string;
  choices: string[]; // đã xáo
  answer: number; // chỉ số đáp án đúng trong `choices` đã xáo
  order: number[]; // order[i] = chỉ số trong choices gốc của lựa chọn đang ở vị trí i
  explanation: string;
};
export type Session = { topic: Topic; level: Level; p: number; seed: number; passage: RawPassage; questions: Question[] };

const BANK = content as unknown as Record<Topic, Record<string, RawPassage[]>>;
export const isTopic = (t: unknown): t is Topic => typeof t === 'string' && (TOPICS as readonly string[]).includes(t);
export const passagesOf = (topic: Topic, level: Level): RawPassage[] => BANK[topic][String(level)] ?? [];
const ALL_IDS = new Set(TOPICS.flatMap((t) => ([1, 2, 3] as Level[]).flatMap((l) => passagesOf(t, l).map((p) => p.id))));
const MAX_MS = 3600000;
const MAX_READ = 200;

// RDG-07, RDG-08: ưu tiên đoạn chưa đọc; hết thì quay vòng trong cả danh sách. Thuần theo bốn tham số.
export function pickPassage(topic: Topic, level: Level, seed: number, readIds: unknown[]): { passage: RawPassage; p: number } {
  const list = passagesOf(topic, level);
  const read = new Set(readIds.filter((x): x is string => typeof x === 'string'));
  const unread = list.map((_, i) => i).filter((i) => !read.has(list[i].id));
  const pool = unread.length > 0 ? unread : list.map((_, i) => i);
  const r = rng(seed * 31 + TOPICS.indexOf(topic) * 7919 + level * 101);
  const p = pool[r.int(0, pool.length - 1)];
  return { passage: list[p], p };
}

// RDG-09: topic, level, p tra theo id của đoạn (id không trùng trong cả file).
export function buildSession(passage: RawPassage, seed: number): Session {
  for (const topic of TOPICS) {
    for (const level of [1, 2, 3] as Level[]) {
      const p = passagesOf(topic, level).findIndex((x) => x.id === passage.id);
      if (p < 0) continue;
      const r = rng(seed * 37 + p * 101 + TOPICS.indexOf(topic) * 7919 + level);
      const questions = passage.questions.map((q) => {
        const order = shuffle(r, q.choices.map((_, i) => i));
        return { type: q.type, question: q.question, choices: order.map((o) => q.choices[o]), answer: order.indexOf(q.answer), order, explanation: q.explanation };
      });
      return { topic, level, p, seed, passage, questions };
    }
  }
  throw new Error('Unknown passage');
}

// ---------- trạng thái một bài ----------
export type State = { session: Session; pos: number; picks: (number | null)[]; ms: number[] };

export const start = (session: Session): State => ({ session, pos: 0, picks: session.questions.map(() => null), ms: session.questions.map(() => 0) });
const last = (s: State) => s.session.questions.length - 1;
export const isDone = (s: State) => s.pos === last(s) && s.picks[s.pos] !== null;

export function current(s: State) {
  return { question: s.session.questions[s.pos], number: s.pos + 1, of: 4 as const };
}

export function feedback(s: State): { ok: boolean; pick: number; explanation: string } | null {
  const pick = s.picks[s.pos];
  if (pick === null) return null;
  const q = s.session.questions[s.pos];
  return { ok: pick === q.answer, pick, explanation: q.explanation };
}

export function answer(s: State, i: number, elapsedMs = 0): State {
  if (isDone(s) || s.picks[s.pos] !== null) return s;
  if (typeof i !== 'number' || !Number.isInteger(i) || i < 0 || i >= s.session.questions[s.pos].choices.length) return s;
  const ms = Math.max(0, Math.min(MAX_MS, Math.round(Number.isFinite(elapsedMs) ? elapsedMs : 0)));
  const picks = s.picks.slice();
  const times = s.ms.slice();
  picks[s.pos] = i;
  times[s.pos] = ms;
  return { ...s, picks, ms: times };
}

export function next(s: State): State {
  if (isDone(s) || s.picks[s.pos] === null) return s;
  return { ...s, pos: s.pos + 1 };
}

// RDG-11: 0–1 đúng 0 sao, 2 đúng 1 sao, 3 đúng 2 sao, 4 đúng 3 sao.
export function finish(s: State) {
  if (!isDone(s)) return null;
  const correct = s.picks.filter((pick, i) => pick === s.session.questions[i].answer).length;
  return { correct, total: 4 as const, stars: (correct <= 1 ? 0 : correct - 1) as 0 | 1 | 2 | 3 };
}
export type SessionResult = NonNullable<ReturnType<typeof finish>>;

// ---------- tiến độ trên máy (RDG-12..14) ----------
export type TopicProgress = { unlocked: Level; stars: [number, number, number] };
export type Progress = { topics: Record<Topic, TopicProgress>; read: string[] };
type Storage = { getItem(k: string): string | null; setItem(k: string, v: string): void };
const progressKey = (profileId: string) => `kl_reading_${profileId}`;
const fresh = (): TopicProgress => ({ unlocked: 1, stars: [0, 0, 0] });

function validTopic(v: unknown): TopicProgress | null {
  if (!v || typeof v !== 'object') return null;
  const { unlocked, stars } = v as { unlocked?: unknown; stars?: unknown };
  if (unlocked !== 1 && unlocked !== 2 && unlocked !== 3) return null;
  // Bản ghi cũ có 2 sao: đệm sao B3 là 0 (EXP-24).
  if (!Array.isArray(stars) || (stars.length !== 2 && stars.length !== 3)) return null;
  if (!stars.every((x) => Number.isInteger(x) && x >= 0 && x <= 3)) return null;
  return { unlocked, stars: [stars[0], stars[1], stars[2] ?? 0] };
}

export function loadProgress(storage: Storage, profileId: string): Progress {
  let raw: unknown = null;
  try {
    raw = JSON.parse(storage.getItem(progressKey(profileId)) ?? 'null');
  } catch {
    raw = null;
  }
  const obj = raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const t = obj.topics && typeof obj.topics === 'object' && !Array.isArray(obj.topics) ? (obj.topics as Record<string, unknown>) : {};
  const rd = obj.read;
  const read = Array.isArray(rd) && rd.every((x) => typeof x === 'string') ? (rd as string[]).filter((id) => ALL_IDS.has(id)) : [];
  return { topics: Object.fromEntries(TOPICS.map((k) => [k, validTopic(t[k]) ?? fresh()])) as Record<Topic, TopicProgress>, read };
}

export function saveProgress(storage: Storage, profileId: string, progress: Progress): void {
  try {
    storage.setItem(progressKey(profileId), JSON.stringify({ topics: progress.topics, read: progress.read }));
  } catch {
    // Bộ nhớ bị chặn hoặc đầy: bỏ qua, lần sau dùng mặc định.
  }
}

// Sao chỉ tăng; đoạn đúng ≥ 3 ở mức cao nhất đã mở thì mở mức kế (B1→B2, B2→B3); id đoạn xuống cuối `read`, giữ 200 id mới nhất.
export function afterSession(progress: Progress, session: Pick<Session, 'topic' | 'level'> & { passage: { id: string } }, result: { correct: number; stars: number }): Progress {
  const cur = progress.topics[session.topic];
  const stars = cur.stars.slice() as [number, number, number];
  stars[session.level - 1] = Math.max(stars[session.level - 1], result.stars);
  const unlocked = result.correct >= 3 && session.level === cur.unlocked && cur.unlocked < 3 ? ((cur.unlocked + 1) as Level) : cur.unlocked;
  const read = [...progress.read.filter((id) => id !== session.passage.id), session.passage.id].slice(-MAX_READ);
  return { topics: { ...progress.topics, [session.topic]: { unlocked, stars } }, read };
}

// ---------- kết quả gửi lên (RDG-15) ----------
export function toAttempts(s: State) {
  const { topic, level, p } = s.session;
  return s.session.questions.flatMap((q, i) => {
    const picked = s.picks[i];
    if (picked === null) return [];
    const pick = q.order[picked]; // theo thứ tự gốc của choices
    const ok = picked === q.answer;
    return [
      {
        game: 'reading' as const,
        skill: `reading.${topic}`,
        template: `reading.${q.type}`,
        tier: level,
        params: { p, q: i + 1, pick, ok: ok ? 1 : 0 },
        answer: String(pick),
        correct: ok,
        error_code: null,
        step: null,
        time_ms: s.ms[i],
        hint_used: false,
      },
    ];
  });
}
