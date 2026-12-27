// Lớp và level riêng từng trò do bố mẹ chọn (specs/level.md). Dùng chung cho form ở máy chủ và các trò trên trình duyệt.
// Trò không có level là "Tự động". Dữ liệu vào luôn chưa tin cậy: chỉ nhận trò và số có trong LEVEL_GAMES.
export const GRADES = [1, 2, 3, 4, 5, 6, 7, 8, 9] as const;
export const GRADE_JP: Record<string, string> = { '1': '小1', '2': '小2', '3': '小3', '4': '小4', '5': '小5', '6': '小6', '7': '中1', '8': '中2', '9': '中3' };

export type LevelGame = 'math' | 'battle' | 'science' | 'reading' | 'logic' | 'code' | 'memory';
export type KidLevels = Partial<Record<LevelGame, number>>;
type Option = readonly [number, string];
const byGrade = (from: number, to: number): Option[] => GRADES.filter((g) => g >= from && g <= to).map((g) => [g, `Lớp ${g} (${GRADE_JP[g]})`]);
const named = (...names: string[]): Option[] => names.map((n, i) => [i + 1, n]);

// name: nhãn trong form của bố mẹ. Mỗi môn một cách gọi level; tên tầng trùng với chữ bé thấy trong trò.
export const LEVEL_GAMES: readonly { id: LevelGame; name: string; short: string; options: Option[] }[] = [
  { id: 'math', name: 'Toán (Math Dojo)', short: 'Toán', options: byGrade(1, 9) },
  { id: 'battle', name: 'Bản đồ Brain Battle', short: 'Brain Battle', options: byGrade(4, 8) },
  { id: 'science', name: 'Khoa học (Science Quiz)', short: 'Science Quiz', options: named('Easy', 'Medium', 'Hard', 'Expert') },
  { id: 'reading', name: 'Đọc hiểu (STEM Reading)', short: 'STEM Reading', options: named('B1', 'B2', 'B3') },
  { id: 'logic', name: 'Suy luận (Logic Lab)', short: 'Logic Lab', options: named('Tier 1', 'Tier 2', 'Tier 3', 'Tier 4 (Expert)') },
  { id: 'code', name: 'Lập trình (Code Quest)', short: 'Code Quest', options: named('Tier 1 (Basic)', 'Tier 2 (Loop)', 'Tier 3 (Condition)', 'Tier 4 (Expert)') },
  { id: 'memory', name: 'Trí nhớ (Memory Match)', short: 'Memory Match', options: named('Tier 1', 'Tier 2', 'Tier 3') },
];

export function cleanKidLevels(raw: unknown): KidLevels {
  const out: KidLevels = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const { id, options } of LEVEL_GAMES) {
    const v = Object.hasOwn(raw, id) ? (raw as Record<string, unknown>)[id] : undefined;
    if (options.some(([n]) => n === v)) out[id] = v as number;
  }
  return out;
}

export type KidGrade = { grade: number; levels?: KidLevels };
// Level toán của bé; null là chương trình 中学 như trước (bé lớp 7–9 chưa đặt level).
export const mathGrade = ({ grade, levels }: KidGrade): number | null => levels?.math ?? (grade <= 6 ? grade : null);
// Lớp dùng để mở vùng trên bản đồ Brain Battle; bản đồ bắt đầu từ 小4.
export const mapGrade = ({ grade, levels }: KidGrade): number => levels?.battle ?? Math.max(4, grade);
