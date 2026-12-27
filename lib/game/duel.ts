// Luật đấu 2 người (specs/duel.md): logic thuần. Trạng thái trận tính lại từ các câu trả lời đã lưu, nên máy chủ không cần đồng hồ.
import { BLOCK_DAMAGE, MAX_HP, ROUNDS, SPECIAL_EVERY, limitFor, newBattle, type BattleQuestion, type Level, type Subject } from './battle.ts';

export const COUNTDOWN_MS = 3500;
export const REVEAL_MS = 5000;
// Câu trả lời đi trên mạng tới trễ một chút vẫn tính (ACCEPT_MS). Câu còn thiếu trả lời thì đóng muộn hơn nữa (CLOSE_MS),
// để lượt ghi đang đi không bị lượt hỏi của máy kia đóng mất.
export const ACCEPT_MS = 700;
export const CLOSE_MS = 2000;
export const RANKED_ROUNDS = 3; // DAU-09
export const ABSENT_MS = 30000; // DAU-07
export const SIDES = ['host', 'guest'] as const;
export type Side = (typeof SIDES)[number];
export const otherSide = (s: Side): Side => (s === 'host' ? 'guest' : 'host');

export type DuelAnswer = { round: number; side: Side; pick: number; at: number }; // at: mili giây từ lúc trận bắt đầu
export type Book = Record<Side, { level: Level; questions: BattleQuestion[] }>;
export type Blow = { picked: number | null; correct: boolean; taken: number; special: boolean; blocked: boolean };
export type DuelState = {
  phase: 'countdown' | 'ask' | 'reveal' | 'over';
  round: number; // câu đang hỏi, hoặc câu vừa xong khi reveal / over
  left: number; // mili giây còn lại của phase
  hp: Record<Side, number>;
  answered: Record<Side, boolean>;
  last: Record<Side, Blow> | null; // kết quả câu vừa xong
  late: number; // mili giây đã quá giờ của câu đang hỏi (âm hay 0 là còn giờ)
  winner: Side | 'draw' | null;
};

export const bookOf = (subject: Subject, seed: number, host: Level, guest: Level): Book => ({
  host: { level: host, questions: newBattle({ subject, level: host, seed }).questions },
  guest: { level: guest, questions: newBattle({ subject, level: guest, seed }).questions },
});
// Hai bé chung một đồng hồ, lấy câu dài hơn: khác mức thì giờ của câu khoa học khác nhau.
const limit = (book: Book, round: number) => Math.max(...SIDES.map((s) => limitFor(book[s].questions[round], book[s].level)));

export function replay(book: Book, answers: DuelAnswer[], now: number): DuelState {
  const hp = { host: MAX_HP, guest: MAX_HP };
  const streak = { host: 0, guest: 0 };
  const none = { host: false, guest: false };
  let start = 0;
  let last: DuelState['last'] = null;
  for (let round = 0; ; round++) {
    const mine = (side: Side) => answers.find((a) => a.side === side && a.round === round && a.at >= start && a.at <= start + limit(book, round) + ACCEPT_MS);
    const got = { host: mine('host'), guest: mine('guest') };
    const end = Math.max(...SIDES.map((s) => got[s]?.at ?? start + limit(book, round) + CLOSE_MS));
    if (now < start) return { phase: last ? 'reveal' : 'countdown', round: last ? round - 1 : 0, left: start - now, hp: { ...hp }, answered: none, last, late: 0, winner: null };
    if (now < end) return { phase: 'ask', round, late: now - start - limit(book, round), left: Math.max(0, start + limit(book, round) - now), hp: { ...hp }, answered: { host: Boolean(got.host), guest: Boolean(got.guest) }, last: null, winner: null };

    const used = (s: Side) => Math.min(1, ((got[s] as DuelAnswer).at - start) / limit(book, round));
    const right = { host: false, guest: false };
    for (const s of SIDES) {
      right[s] = got[s] !== undefined && got[s].pick === book[s].questions[round].answer;
      streak[s] = right[s] ? streak[s] + 1 : 0;
    }
    const blow = { host: { picked: got.host?.pick ?? null, correct: right.host, taken: 0, special: false, blocked: false }, guest: { picked: got.guest?.pick ?? null, correct: right.guest, taken: 0, special: false, blocked: false } };
    const strike = (by: Side) => {
      const to = otherSide(by);
      const special = streak[by] % SPECIAL_EVERY === 0;
      const power = 8 + Math.round(8 * (1 - used(by)));
      blow[to].taken = Math.min(hp[to], right[to] ? BLOCK_DAMAGE : special ? Math.round(power * 1.5) : power);
      blow[to].blocked = right[to];
      blow[by].special = special;
    };
    if (right.host && right.guest) {
      const [h, g] = [used('host'), used('guest')];
      // Bằng nhau thì cả hai đỡ được nhau.
      if (h <= g) strike('host');
      if (g <= h) strike('guest');
    } else if (right.host) strike('host');
    else if (right.guest) strike('guest');
    for (const s of SIDES) hp[s] -= blow[s].taken;
    last = blow;

    if (hp.host <= 0 || hp.guest <= 0 || round === ROUNDS - 1) {
      const winner = hp.host > hp.guest ? 'host' : hp.guest > hp.host ? 'guest' : 'draw';
      return { phase: 'over', round, left: 0, hp: { ...hp }, answered: none, last, late: 0, winner };
    }
    start = end + REVEAL_MS;
  }
}

// DAU-09: chỉ trận mà cả hai bé đều trả lời ít nhất vài câu mới tính vào bảng xếp hạng.
export const isRanked = (answers: DuelAnswer[]) => SIDES.every((s) => answers.filter((a) => a.side === s).length >= RANKED_ROUNDS);

// ---------- tên hiện cho nhà khác (DAU-10) ----------
const ADJ = ['Swift', 'Brave', 'Lucky', 'Clever', 'Mighty', 'Bright', 'Silent', 'Happy', 'Wild', 'Calm'];
const BEAST = ['Tiger', 'Falcon', 'Panda', 'Fox', 'Dolphin', 'Wolf', 'Owl', 'Otter', 'Dragon', 'Koala'];
// Bỏ vài số dễ bị hiểu theo nghĩa không hay.
const NUMBERS = Array.from({ length: 90 }, (_, i) => i + 10).filter((n) => n !== 69 && n !== 88);
export function aliasOf(id: string) {
  let h = 2166136261;
  for (const c of id) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
  return `${ADJ[h % 10]} ${BEAST[Math.floor(h / 10) % 10]} ${NUMBERS[Math.floor(h / 100) % NUMBERS.length]}`;
}

// ---------- bảng xếp hạng (DAU-09) ----------
export const SAME_FOE_PER_DAY = 3;
export type Ended = { profile_id: string; guest_id: string; winner: Side | 'draw'; ended_at: string };
export function winCounts(rows: Ended[]): Map<string, number> {
  const wins = new Map<string, number>();
  const pairs = new Map<string, number>();
  for (const r of rows) {
    if (r.winner !== 'host' && r.winner !== 'guest') continue;
    const [me, foe] = r.winner === 'host' ? [r.profile_id, r.guest_id] : [r.guest_id, r.profile_id];
    const key = `${me}:${foe}:${r.ended_at.slice(0, 10)}`;
    const n = (pairs.get(key) ?? 0) + 1;
    pairs.set(key, n);
    if (n <= SAME_FOE_PER_DAY) wins.set(me, (wins.get(me) ?? 0) + 1);
  }
  return wins;
}
