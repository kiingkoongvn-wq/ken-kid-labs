// Kế hoạch một buổi học (MTH-08): ôn dạng đến hạn trước, rồi một dạng mới theo thứ tự bài học.
// Mỗi dạng mở đầu bằng 例題 (bài mẫu có lời giải), sau đó là 類題 (bài cùng dạng).
import { rng } from './rng.ts';
import { generate, isTemplate, tierRange, type Template, type Tier } from './templates.ts';
import { MATH_SKILLS, type Grade } from './elementary.ts';

// Thứ tự sách giáo khoa 中1: 正負の数 → 文字の式 → 一次方程式 → 比例と反比例 (MTH-17).
export const LESSON_ORDER: Template[] = [
  'neg.add',
  'neg.sub',
  'neg.mul',
  'neg.div',
  'neg.order',
  'neg.pow',
  'expr.simplify',
  'expr.distribute',
  'expr.subst',
  'eq.basic',
  'eq.both',
  'eq.paren',
  'prop.direct',
  'prop.inverse',
  // 平方根 (SQR-05): sau khi học hết 14 dạng 中1.
  'sqrt.basic',
  'sqrt.calc',
  'sqrt.mix',
  // 中2 (CHU-05): 式の値 (2つの文字), 一次関数.
  'expr.xy',
  'func.linear',
  // Mùa 2 (MHA-12): tổng hợp số âm, căn bậc hai, tầng 2–4.
  'neg.mix',
  'sqrt.simplify',
];
export const REVIEW_PROBLEMS = 3;
export const NEW_PROBLEMS = 5;
export const MAX_DUE = 3;

// Phần toán mới thêm vào: lên chơi trước các dạng cũ cho thú vị (MDO-03). Thêm dạng mới sau này vào đây.
export const PRIORITY_TEMPLATES: Template[] = ['sqrt.basic', 'sqrt.calc', 'sqrt.mix', 'expr.xy', 'func.linear', 'neg.mix', 'sqrt.simplify'];
const LESSON_QUEUE: Template[] = [...PRIORITY_TEMPLATES, ...LESSON_ORDER.filter((t) => !PRIORITY_TEMPLATES.includes(t))];

// Lớp của một dạng (LVL-06): 小1–小6 đọc từ mã; 平方根 là 中3, hai dạng 中2, còn lại 中1.
const CHU2: readonly Template[] = ['expr.xy', 'func.linear'];
export const gradeOf = (t: Template): number => (/^g[1-6]_/.test(t) ? Number(t[1]) : t.startsWith('sqrt.') ? 9 : CHU2.includes(t) ? 8 : 7);
// Thứ tự học của một level toán: lớp 1–6 chỉ dạng của lớp đó; lớp 7–9 dạng của lớp mình rồi tới lớp dưới trong 中学.
const lessonsOf = (grade: number): Template[] =>
  grade <= 6 ? MATH_SKILLS[grade as Grade] : [9, 8, 7].filter((g) => g <= grade).flatMap((g) => LESSON_ORDER.filter((t) => gradeOf(t) === g));

export type PlanItem = { type: 'example' | 'problem'; template: Template; tier: Tier; seed: number; retry?: boolean };

// Dạng tiểu học có ít số để đổi: không để một buổi hỏi lại y nguyên câu đã có, kể cả 例題 (LVL-06). Dạng 中学 giữ nguyên seed.
function unseen(items: PlanItem[], item: PlanItem): PlanItem {
  if (gradeOf(item.template) > 6) return item;
  const prompt = (x: PlanItem) => generate(x.template, x.tier, x.seed).prompt;
  const used = new Set(items.filter((x) => x.template === item.template).map(prompt));
  let out = item;
  for (let i = 0; i < 50 && used.has(prompt(out)); i++) out = { ...out, seed: (out.seed * 48271 + 11) % 2147483647 || 1 };
  return out;
}

// Dạng đến hạn mà level cho phép ôn (LVL-06): sảnh đếm và buổi học dùng chung quy tắc này.
export const dueFor = (due: string[], grade: number | null): string[] => (grade === null ? due : due.filter((t) => isTemplate(t) && gradeOf(t) <= grade));

type PlanInput = { due: string[]; learned: string[]; tiers: Partial<Record<string, Tier>>; seed: number; focus?: Template; grade?: number | null };

// Khởi động 百ます chỉ hiện lần đầu mỗi ngày (MDO-01): false chỉ khi lần cuối đúng bằng hôm nay.
export const warmupNeeded = (lastDay: unknown, today: string): boolean => !(typeof lastDay === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(lastDay) && lastDay === today);

// grade: level toán bố mẹ đặt hay lớp của bé tiểu học; bỏ trống thì là chương trình 中学 chung.
export function planSession({ due, learned, tiers, seed, focus, grade = null }: PlanInput): PlanItem[] {
  const r = rng(seed);
  const newSeed = () => r.int(1, 2 ** 31 - 1);
  const items: PlanItem[] = [];
  // Dạng ở tầng T ≥ 2: 例題 và hai bài đầu ở tầng T − 1 (dễ), rồi khó (tầng T) xen kẽ với dễ (MDO-05).
  const block = (template: Template, count: number) => {
    // Tầng lạ (dữ liệu máy bị sửa) hay ngoài khoảng của mẫu thì coi như tầng nhỏ nhất của mẫu.
    const [min, max] = tierRange(template);
    const raw = tiers[template];
    const t = (Number.isInteger(raw) && raw! >= min && raw! <= max ? raw : min) as Tier;
    const easy = Math.max(min, t - 1) as Tier;
    items.push(unseen(items, { type: 'example', template, tier: easy, seed: newSeed() }));
    for (let i = 0; i < count; i++) {
      const hard = t > min && i >= 2 && i % 2 === 0;
      items.push(unseen(items, { type: 'problem', template, tier: hard ? t : easy, seed: newSeed() }));
    }
  };
  if (focus) {
    block(focus, NEW_PROBLEMS);
    return items;
  }
  // Dạng mới xếp trước các dạng đến hạn ôn (MDO-04).
  const lessons = grade === null ? LESSON_QUEUE : lessonsOf(grade);
  const next = lessons.find((t) => !learned.includes(t));
  if (next) block(next, NEW_PROBLEMS);
  const dueList = [...new Set(dueFor(due, grade).filter(isTemplate))].filter((t) => t !== next).slice(0, MAX_DUE);
  for (const t of dueList) block(t, REVIEW_PROBLEMS);
  // Đã học hết và không có gì đến hạn: luyện lại một dạng ngẫu nhiên.
  const pool = grade === null ? LESSON_ORDER : lessons;
  if (items.length === 0) block(pool[Math.floor(r.next() * pool.length)], NEW_PROBLEMS);
  return items;
}

// Bài thứ i sai: chèn một 類題 cùng mẫu, seed khác, sau 2 bài nữa.
export function insertRetry(items: PlanItem[], i: number): PlanItem[] {
  const src = items[i];
  const out = items.slice();
  const seed = (src.seed * 48271 + 12345) % 2147483647 || 1;
  out.splice(Math.min(i + 3, out.length), 0, unseen(items, { type: 'problem', template: src.template, tier: src.tier, seed: seed === src.seed ? seed + 1 : seed, retry: true }));
  return out;
}

// Skip (SKP-04): thay bài `problem` ở index bằng bài cùng mẫu và tầng, seed khác; còn lại giữ nguyên.
export function skipItem(items: PlanItem[], index: number): PlanItem[] {
  const src = Number.isInteger(index) ? items[index] : undefined;
  if (!src || src.type !== 'problem') return items;
  const seed = (src.seed * 69621 + 7) % 2147483647 || 1;
  const out = items.slice();
  out[index] = unseen(items, { ...src, seed: seed === src.seed ? seed + 1 : seed });
  return out;
}
