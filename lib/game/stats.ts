// Thống kê tiến bộ theo ngày (STA-06..12): hàm thuần, dùng chung cho /api/stats và trang /admin.
// Không đọc dữ liệu từ ngoài: nhận các dòng kết quả đã lấy sẵn, gom theo ngày giờ Nhật trong cửa sổ 14 ngày.
import { addDays, tokyoToday } from './schedule.ts';

export const STAT_GAMES = ['math', 'memory', 'science', 'daily', 'logic', 'code', 'reading', 'battle'] as const;
export type StatGame = (typeof STAT_GAMES)[number];
export const WINDOW_DAYS = 14;
export const ROW_LIMIT = 5000;
const DAY_MAX = 10000; // như scoreOf (CMP-13): điểm một ngày tối đa 10000

export type StatDay = { date: string; questions: number; correct: number; accuracy: number | null; points: number; games: number };
export type Stats = {
  days: StatDay[];
  streak: number;
  totalPoints: number;
  totalQuestions: number;
  byGame: Record<StatGame, number>;
  truncated: boolean;
};

// 14 ngày kết thúc hôm nay (giờ Nhật), cũ → mới.
export const windowDates = (now: Date): string[] => {
  const today = tokyoToday(now);
  return Array.from({ length: WINDOW_DAYS }, (_, i) => addDays(today, i - (WINDOW_DAYS - 1)));
};

// Mốc đầu cửa sổ: 00:00 giờ Nhật của ngày đầu tiên, dạng ISO UTC.
export const windowStartIso = (now: Date): string => new Date(Date.parse(`${windowDates(now)[0]}T00:00:00+09:00`)).toISOString();

const isGame = (g: unknown): g is StatGame => typeof g === 'string' && (STAT_GAMES as readonly string[]).includes(g);

// `rows` là dữ liệu chưa tin cậy: dòng hỏng (game lạ, ngày hỏng, correct không phải boolean) bị bỏ qua (STA-14).
export function computeStats(rows: unknown[], now: Date): Stats {
  const dates = windowDates(now);
  const index = new Map(dates.map((d, i) => [d, i]));
  const acc = dates.map(() => ({ questions: 0, correct: 0, games: new Set<StatGame>() }));
  const byGame = Object.fromEntries(STAT_GAMES.map((g) => [g, 0])) as Record<StatGame, number>;

  for (const r of rows) {
    if (!r || typeof r !== 'object') continue;
    const { game, correct, created_at: at } = r as Record<string, unknown>;
    if (!isGame(game) || typeof correct !== 'boolean' || typeof at !== 'string') continue;
    const t = Date.parse(at);
    if (!Number.isFinite(t)) continue;
    const i = index.get(tokyoToday(new Date(t)));
    if (i === undefined) continue; // ngoài cửa sổ (quá cũ hoặc ở tương lai)
    const a = acc[i];
    a.questions++;
    if (correct) a.correct++;
    a.games.add(game);
    byGame[game]++;
  }

  const days: StatDay[] = dates.map((date, i) => {
    const { questions, correct, games } = acc[i];
    return {
      date,
      questions,
      correct,
      accuracy: questions ? Math.round((correct * 100) / questions) : null,
      points: Math.min(correct * 10, DAY_MAX),
      games: games.size,
    };
  });

  // Chuỗi: đếm lùi từ hôm nay, hoặc từ hôm qua nếu hôm nay chưa chơi.
  let k = days.length - 1;
  if (!days[k].questions) k--;
  let streak = 0;
  while (k >= 0 && days[k].questions) {
    streak++;
    k--;
  }

  return {
    days,
    streak,
    totalPoints: days.reduce((s, d) => s + d.points, 0),
    totalQuestions: days.reduce((s, d) => s + d.questions, 0),
    byGame,
    truncated: rows.length >= ROW_LIMIT,
  };
}
