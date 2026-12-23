// MTH-07..09: đổi tầng, kế hoạch buổi học, khởi động 百ます.
import { describe, it, expect } from 'vitest';
import { nextTier } from '../../lib/game/tier.ts';
import { planSession, insertRetry, LESSON_ORDER } from '../../lib/game/plan.ts';
import { makeGrid, cellAnswer, checkCell, gridScore, updateBest } from '../../lib/game/hyakumasu.ts';

const T = true, F = false;

describe('đổi tầng', () => {
  it('MTH-07: đúng 8/10 bài gần nhất thì lên tầng, tối đa 3', () => {
    expect(nextTier(1, [T, T, F, T, T, T, F, T, T, T])).toBe(2);
    expect(nextTier(3, [T, T, T, T, T, T, T, T, T, T])).toBe(3);
    expect(nextTier(1, [T, T, T, T, T, T, T])).toBe(1); // chưa đủ 10 bài
    expect(nextTier(1, [T, F, T, F, T, T, F, T, T, T])).toBe(1); // 7/10
  });

  // Sửa 12/2026 (MHA-01): luật "sai 2 bài liền" được thay bằng "dưới 5 trong 10 bài gần nhất".
  it('MTH-07: dưới 5/10 bài gần nhất thì xuống tầng, tối thiểu 1; sai 2 bài liền thì chưa xuống', () => {
    expect(nextTier(2, [T, F, F, T, F, F, T, F, T, F])).toBe(1);
    expect(nextTier(1, [F, F, F, F, F, F, F, F, F, F])).toBe(1);
    expect(nextTier(2, [T, T, F, F])).toBe(2);
    expect(nextTier(3, [T, F, T, F, T, F, T, F, T, F])).toBe(3);
  });
});

describe('kế hoạch buổi học', () => {
  it('MTH-08: có dạng đến hạn ôn và dạng mới theo thứ tự bài học, mỗi dạng mở đầu bằng 例題', () => {
    // Sửa 12/2026 (MDO-03, MDO-04, CHU-05): dạng mới nay xếp trước dạng ôn; các dạng ưu tiên (平方根, 中2) coi như đã học để kiểm thứ tự cũ.
    const learned = ['sqrt.basic', 'sqrt.calc', 'sqrt.mix', 'expr.xy', 'func.linear', 'neg.mix', 'sqrt.simplify', 'neg.add', 'neg.sub', 'eq.both'];
    const items = planSession({ due: ['eq.both'], learned, tiers: {}, seed: 1 });
    const firstNew = LESSON_ORDER.find((t) => !learned.includes(t));
    expect(items[0]).toMatchObject({ type: 'example', template: firstNew });
    const exampleOrder = items.filter((i) => i.type === 'example').map((i) => i.template);
    expect(exampleOrder).toEqual([firstNew, 'eq.both']);
    for (const tpl of exampleOrder) {
      const at = items.findIndex((i) => i.type === 'example' && i.template === tpl);
      expect(items[at + 1]).toMatchObject({ type: 'problem', template: tpl });
    }
  });

  it('MTH-08: bé mới bắt đầu học từ dạng đầu tiên', () => {
    // Sửa 12/2026 (MDO-03, CHU-05): bài mới ưu tiên (平方根, 中2) lên trước; khi đã học hết thì bắt đầu từ dạng đầu của LESSON_ORDER.
    const items = planSession({ due: [], learned: ['sqrt.basic', 'sqrt.calc', 'sqrt.mix', 'expr.xy', 'func.linear', 'neg.mix', 'sqrt.simplify'], tiers: {}, seed: 5 });
    expect(items[0]).toMatchObject({ type: 'example', template: LESSON_ORDER[0] });
    expect(items.filter((i) => i.type === 'problem').length).toBeGreaterThanOrEqual(5);
  });

  it('MTH-08: bài sai thì chèn 類題 cùng mẫu, seed khác, sau 2 bài', () => {
    const items = planSession({ due: [], learned: [], tiers: {}, seed: 5 });
    const i = items.findIndex((x) => x.type === 'problem');
    const out = insertRetry(items, i);
    expect(out.length).toBe(items.length + 1);
    expect(out[i + 3]).toMatchObject({ type: 'problem', template: items[i].template, retry: true });
    expect(out[i + 3].seed).not.toBe(items[i].seed);
  });
});

describe('百ます計算', () => {
  it('MTH-09: lưới 10×10, số từ −9 đến 9 khác 0, cùng seed thì cùng lưới', () => {
    const g = makeGrid(7);
    expect(g.rows).toHaveLength(10);
    expect(g.cols).toHaveLength(10);
    for (const v of [...g.rows, ...g.cols]) {
      expect(Number.isInteger(v)).toBe(true);
      expect(v).not.toBe(0);
      expect(Math.abs(v)).toBeLessThanOrEqual(9);
    }
    expect(makeGrid(7)).toEqual(g);
    expect([...g.rows, ...g.cols].some((v) => v < 0)).toBe(true);
  });

  it('MTH-09: chấm từng ô và đếm số ô đúng', () => {
    const g = makeGrid(3);
    expect(cellAnswer(g, 2, 5)).toBe(g.rows[2] + g.cols[5]);
    expect(checkCell(g, 2, 5, String(g.rows[2] + g.cols[5]))).toBe(true);
    expect(checkCell(g, 2, 5, String(g.rows[2] + g.cols[5] + 1))).toBe(false);
    const answers = Array.from({ length: 10 }, (_, r) => Array.from({ length: 10 }, (_, c) => String(cellAnswer(g, r, c))));
    answers[0][0] = 'x';
    expect(gridScore(g, answers)).toBe(99);
  });

  it('MTH-09: kỷ lục chỉ tính khi đúng ít nhất 90 ô, giữ thời gian nhanh nhất', () => {
    expect(updateBest(null, { timeMs: 120000, correct: 95 })).toBe(120000);
    expect(updateBest(120000, { timeMs: 100000, correct: 92 })).toBe(100000);
    expect(updateBest(100000, { timeMs: 90000, correct: 80 })).toBe(100000);
    expect(updateBest(100000, { timeMs: 110000, correct: 100 })).toBe(100000);
  });
});
