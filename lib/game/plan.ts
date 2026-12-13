// Kế hoạch một buổi học (MTH-08): ôn dạng đến hạn trước, rồi một dạng mới theo thứ tự bài học.
// Mỗi dạng mở đầu bằng 例題 (bài mẫu có lời giải), sau đó là 類題 (bài cùng dạng).
import { rng } from './rng.ts';
import { isTemplate, type Template, type Tier } from './templates.ts';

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
];
export const REVIEW_PROBLEMS = 3;
export const NEW_PROBLEMS = 5;
export const MAX_DUE = 3;

export type PlanItem = { type: 'example' | 'problem'; template: Template; tier: Tier; seed: number; retry?: boolean };

type PlanInput = { due: string[]; learned: string[]; tiers: Partial<Record<string, Tier>>; seed: number; focus?: Template };

export function planSession({ due, learned, tiers, seed, focus }: PlanInput): PlanItem[] {
  const r = rng(seed);
  const newSeed = () => r.int(1, 2 ** 31 - 1);
  const items: PlanItem[] = [];
  const block = (template: Template, count: number) => {
    const tier = (tiers[template] ?? 1) as Tier;
    items.push({ type: 'example', template, tier, seed: newSeed() });
    for (let i = 0; i < count; i++) items.push({ type: 'problem', template, tier, seed: newSeed() });
  };
  if (focus) {
    block(focus, NEW_PROBLEMS);
    return items;
  }
  const dueList = [...new Set(due.filter(isTemplate))].slice(0, MAX_DUE);
  for (const t of dueList) block(t, REVIEW_PROBLEMS);
  const next = LESSON_ORDER.find((t) => !learned.includes(t) && !dueList.includes(t));
  if (next) block(next, NEW_PROBLEMS);
  // Đã học hết và không có gì đến hạn: luyện lại dạng đầu tiên chưa thuộc.
  if (items.length === 0) block(LESSON_ORDER[Math.floor(r.next() * LESSON_ORDER.length)], NEW_PROBLEMS);
  return items;
}

// Bài thứ i sai: chèn một 類題 cùng mẫu, seed khác, sau 2 bài nữa.
export function insertRetry(items: PlanItem[], i: number): PlanItem[] {
  const src = items[i];
  const out = items.slice();
  const seed = (src.seed * 48271 + 12345) % 2147483647 || 1;
  out.splice(Math.min(i + 3, out.length), 0, { type: 'problem', template: src.template, tier: src.tier, seed: seed === src.seed ? seed + 1 : seed, retry: true });
  return out;
}
