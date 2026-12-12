// Điểm và kỷ lục cá nhân (CMP-13..17, CMP-29, CMP-30). Kỷ lục chỉ ở localStorage, khóa kl_best_<profileId>,
// một bản ghi JSON { <game>: <điểm nguyên 0–10000> }. Dữ liệu đọc ra là đầu vào không tin cậy.

export const GAMES = ['math', 'memory', 'science', 'daily', 'logic', 'code', 'reading'] as const;
export type Game = (typeof GAMES)[number];
export type Best = Record<Game, number>;
export type Result = { correct: number; total: number; stars: number };

const MAX = 10000;
const MAX_RAW = 2000; // bản ghi hợp lệ chỉ vài chục ký tự; dài hơn nhiều là bị sửa bậy
const keyOf = (profileId: string) => `kl_best_${profileId}`;
const validScore = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= MAX;
const empty = (): Best => ({ math: 0, memory: 0, science: 0, daily: 0, logic: 0, code: 0, reading: 0 });

export function scoreOf(result: unknown): number {
  if (!result || typeof result !== 'object') return 0;
  const { correct, total } = result as Record<string, unknown>;
  let c = typeof correct === 'number' && Number.isInteger(correct) && correct > 0 ? correct : 0;
  if (typeof total === 'number' && Number.isInteger(total) && total >= 0) c = Math.min(c, total);
  return Math.min(c * 10, MAX);
}

export function loadBest(profileId: string): Best {
  const best = empty();
  try {
    const raw = globalThis.localStorage.getItem(keyOf(profileId));
    if (typeof raw !== 'string' || raw.length > MAX_RAW) return best;
    const data: unknown = JSON.parse(raw);
    if (!data || typeof data !== 'object' || Array.isArray(data)) return best;
    for (const g of GAMES) {
      const v = Object.prototype.hasOwnProperty.call(data, g) ? (data as Record<string, unknown>)[g] : 0;
      if (validScore(v)) best[g] = v;
    }
  } catch {
    // localStorage lỗi hay JSON hỏng: coi như chưa có kỷ lục.
  }
  return best;
}

export function recordScore(profileId: string, game: unknown, score: unknown): { isBest: boolean; best: number } {
  if (typeof game !== 'string' || !(GAMES as readonly string[]).includes(game)) return { isBest: false, best: 0 };
  const g = game as Game;
  const all = loadBest(profileId);
  const old = all[g];
  if (typeof score !== 'number' || !Number.isFinite(score) || score <= 0) return { isBest: false, best: old };
  const s = Math.min(Math.floor(score), MAX);
  if (s <= old) return { isBest: false, best: old };
  all[g] = s;
  try {
    globalThis.localStorage.setItem(keyOf(profileId), JSON.stringify(all));
  } catch {
    // Đầy bộ nhớ hay chế độ riêng tư: vẫn báo kỷ lục cho lượt này.
  }
  return { isBest: true, best: s };
}
