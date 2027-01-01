// SKL-01, SKL-02: điểm mạnh yếu theo 8 kỹ năng trong 30 ngày (hàm thuần, dùng cho biểu đồ đa giác ở /admin).
// Nhận các dòng kết quả đã lấy sẵn (chưa tin cậy); dòng hỏng bị bỏ qua. Không gọi mạng, không đụng DOM.
import { addDays, tokyoToday } from './schedule.ts';

export const SKILL_GAMES = ['math', 'memory', 'science', 'logic', 'code', 'reading', 'english', 'vietnamese'] as const;
export type SkillGame = (typeof SKILL_GAMES)[number];
export const SKILL_LABELS: Record<SkillGame, string> = {
  math: 'Toán',
  memory: 'Trí nhớ',
  science: 'Khoa học',
  logic: 'Suy luận',
  code: 'Lập trình',
  reading: 'Đọc hiểu',
  english: 'Tiếng Anh',
  vietnamese: 'Tiếng Việt',
};
export const SKILL_WINDOW_DAYS = 30;
export const SKILL_ROW_LIMIT = 5000;
export const MIN_SKILL_QUESTIONS = 5;
const TOP_TIER_CORRECT = 3;

export type SkillAxis = { game: SkillGame; label: string; questions: number; correct: number; accuracy: number | null; topTier: number; enough: boolean };
export type Skills = { axes: SkillAxis[]; strongest: SkillGame | null; weakest: SkillGame | null; enough: number };

// Mốc đầu cửa sổ: 00:00 giờ Nhật của ngày đầu tiên trong 30 ngày, dạng ISO UTC.
export const skillWindowStart = (now: Date): string =>
  new Date(Date.parse(`${addDays(tokyoToday(now), 1 - SKILL_WINDOW_DAYS)}T00:00:00+09:00`)).toISOString();

const isSkill = (g: unknown): g is SkillGame => typeof g === 'string' && (SKILL_GAMES as readonly string[]).includes(g);

// SKL-11: môn của câu Brain Battle (cột template) ứng với kỹ năng nào.
const BATTLE_AXES: Record<string, SkillGame> = { 'battle.math': 'math', 'battle.science': 'science', 'battle.english': 'english', 'battle.vietnamese': 'vietnamese' };
// Hết giờ thì time_ms đúng bằng giới hạn của câu, mà mọi giới hạn đều từ 15 giây và tròn 5 giây (battle.ts, stageBattle.ts).
// Chưa trả lời ở một số khác là bị K.O. giữa chừng, không phải bé không làm được.
const timedOut = (ms: unknown) => typeof ms === 'number' && ms >= 15000 && ms % 5000 === 0;

// Kỹ năng mà một dòng kết quả được tính vào; null thì bỏ qua.
function axisOf({ game, template, pick, time_ms: ms }: Record<string, unknown>): SkillGame | null {
  if (game === 'spelling') return 'vietnamese';
  if (game !== 'battle') return isSkill(game) ? game : null;
  if (pick === '-1' && !timedOut(ms)) return null;
  return typeof template === 'string' && Object.hasOwn(BATTLE_AXES, template) ? BATTLE_AXES[template] : null;
}

export function computeSkills(rows: unknown[], now: Date): Skills {
  const today = tokyoToday(now);
  const first = addDays(today, 1 - SKILL_WINDOW_DAYS);
  const acc = Object.fromEntries(SKILL_GAMES.map((g) => [g, { questions: 0, correct: 0, tiers: [0, 0, 0, 0, 0, 0] }])) as Record<SkillGame, { questions: number; correct: number; tiers: number[] }>;

  for (const r of Array.isArray(rows) ? rows : []) {
    if (!r || typeof r !== 'object') continue;
    const row = r as Record<string, unknown>;
    const { game, tier, correct, created_at: at } = row;
    const axis = axisOf(row);
    if (!axis || typeof correct !== 'boolean' || typeof at !== 'string') continue;
    if (typeof tier !== 'number' || !Number.isInteger(tier) || tier < 1 || tier > 5) continue;
    const t = Date.parse(at);
    if (!Number.isFinite(t)) continue;
    const day = tokyoToday(new Date(t));
    if (day < first || day > today) continue; // ngoài cửa sổ (quá cũ hoặc ở tương lai); ngày dạng YYYY-MM-DD so được theo chữ
    const a = acc[axis];
    a.questions++;
    if (correct) {
      a.correct++;
      if (game !== 'battle' && game !== 'spelling') a.tiers[tier]++; // SKL-12
    }
  }

  const axes: SkillAxis[] = SKILL_GAMES.map((game) => {
    const { questions, correct, tiers } = acc[game];
    const enough = questions >= MIN_SKILL_QUESTIONS;
    let topTier = 0;
    for (let t = 5; t >= 1; t--) {
      if (tiers[t] >= TOP_TIER_CORRECT) {
        topTier = t;
        break;
      }
    }
    return { game, label: SKILL_LABELS[game], questions, correct, accuracy: enough ? Math.round((correct * 100) / questions) : null, topTier, enough };
  });

  // Hòa tỉ lệ: nhiều câu hơn đứng trước, vẫn hòa thì đứng trước theo thứ tự quy ước (sort ổn định).
  const ranked = axes.filter((a) => a.enough).sort((a, b) => (b.accuracy as number) - (a.accuracy as number) || b.questions - a.questions);
  const strongest = ranked[0] ?? null;
  const lowest = [...axes.filter((a) => a.enough)].sort((a, b) => (a.accuracy as number) - (b.accuracy as number) || b.questions - a.questions)[0] ?? null;
  const weakest = ranked.length >= 2 && lowest && strongest && (lowest.accuracy as number) < (strongest.accuracy as number) ? lowest : null;
  return { axes, strongest: strongest?.game ?? null, weakest: weakest?.game ?? null, enough: ranked.length };
}
