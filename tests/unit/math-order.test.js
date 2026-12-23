// MDO-01, MDO-03..06: khởi động một lần mỗi ngày, bài mới lên trước, dễ trước khó sau (specs/math-order.md).
import { describe, it, expect } from 'vitest';
import { planSession, insertRetry, LESSON_ORDER, PRIORITY_TEMPLATES, warmupNeeded, NEW_PROBLEMS, REVIEW_PROBLEMS } from '../../lib/game/plan.ts';
import { recordMark } from '../../lib/game/tier.ts';

// Sửa 12/2026 (CHU-05): thêm hai dạng 中2 sau ba dạng 平方根.
// Sửa tiếp (MHA-12): rồi hai dạng mùa 2.
const PRI = ['sqrt.basic', 'sqrt.calc', 'sqrt.mix', 'expr.xy', 'func.linear', 'neg.mix', 'sqrt.simplify'];
const OLD = LESSON_ORDER.filter((t) => !PRI.includes(t));

describe('MDO-01: khởi động một lần mỗi ngày', () => {
  it('MDO-01: chỉ false khi lastDay đúng bằng today', () => {
    expect(warmupNeeded('2026-12-13', '2026-12-13')).toBe(false);
    expect(warmupNeeded('2026-12-12', '2026-12-13')).toBe(true);
    expect(warmupNeeded('2026-12-14', '2026-12-13')).toBe(true); // đồng hồ lùi
    for (const bad of [null, undefined, '', 'hôm nay', '2026-12-13T00:00', 20261213, {}, [], true]) expect(warmupNeeded(bad, '2026-12-13'), String(bad)).toBe(true);
  });
});

describe('MDO-03: bài mới ưu tiên lên trước', () => {
  it('MDO-03: danh sách ưu tiên là ba dạng 平方根 rồi hai dạng 中2, theo thứ tự', () => {
    expect([...PRIORITY_TEMPLATES]).toEqual(PRI);
    expect(LESSON_ORDER).toEqual(expect.arrayContaining(PRI));
  });
  const first = (learned) => planSession({ due: [], learned, tiers: {}, seed: 5 }).find((i) => i.type === 'example').template;
  it('MDO-03: bé chưa học gì vẫn gặp 平方根 trước dạng cũ, theo thứ tự', () => {
    expect(first([])).toBe('sqrt.basic');
    expect(first(['sqrt.basic'])).toBe('sqrt.calc');
    expect(first(['sqrt.basic', 'sqrt.calc'])).toBe('sqrt.mix');
    expect(first(['neg.add', 'neg.sub'])).toBe('sqrt.basic');
    expect(first(OLD)).toBe('sqrt.basic'); // đã học hết 14 dạng cũ cũng vậy
  });
  it('MDO-03: học hết ưu tiên thì quay về thứ tự bài học cũ', () => {
    expect(first(PRI)).toBe(OLD[0]);
    expect(first([...PRI, OLD[0], OLD[1]])).toBe(OLD[2]);
  });
});

describe('MDO-04: khối dạng mới trước khối ôn', () => {
  it('MDO-04: dạng mới xếp trước các dạng đến hạn; số bài mỗi khối giữ nguyên', () => {
    const items = planSession({ due: ['eq.both', 'neg.add'], learned: ['eq.both', 'neg.add'], tiers: {}, seed: 1 });
    const examples = items.filter((i) => i.type === 'example').map((i) => i.template);
    expect(examples).toEqual(['sqrt.basic', 'eq.both', 'neg.add']);
    expect(items[0]).toMatchObject({ type: 'example', template: 'sqrt.basic' });
    const count = (t) => items.filter((i) => i.type === 'problem' && i.template === t).length;
    expect(count('sqrt.basic')).toBe(NEW_PROBLEMS);
    expect(count('eq.both')).toBe(REVIEW_PROBLEMS);
    expect(count('neg.add')).toBe(REVIEW_PROBLEMS);
    for (const t of examples) {
      const at = items.findIndex((i) => i.type === 'example' && i.template === t);
      expect(items[at + 1]).toMatchObject({ type: 'problem', template: t });
    }
  });
  it('MDO-04: dạng đến hạn trùng dạng mới chỉ xuất hiện một lần, tối đa 3 dạng ôn, bỏ qua dạng lạ', () => {
    const items = planSession({ due: ['sqrt.basic', 'neg.add', 'neg.sub', 'neg.mul', 'neg.div', 'bogus'], learned: [], tiers: {}, seed: 2 });
    const examples = items.filter((i) => i.type === 'example').map((i) => i.template);
    expect(new Set(examples).size).toBe(examples.length);
    expect(examples).not.toContain('bogus');
    expect(examples.filter((t) => t !== 'sqrt.basic')).toHaveLength(3);
  });
  it('MDO-04: focus chỉ có khối của dạng đó', () => {
    const items = planSession({ due: ['neg.add'], learned: [], tiers: {}, seed: 3, focus: 'eq.paren' });
    expect([...new Set(items.map((i) => i.template))]).toEqual(['eq.paren']);
    expect(items.filter((i) => i.type === 'problem')).toHaveLength(NEW_PROBLEMS);
  });
});

describe('MDO-05: dễ trước, khó xen kẽ', () => {
  const tiersOf = (items, t) => items.filter((i) => i.type === 'problem' && i.template === t).map((i) => i.tier);
  it('MDO-05: tầng 2 → dễ (1) 1, 1, khó (2), dễ, khó; tầng 3 → 2, 2, 3, 2, 3', () => {
    const t2 = planSession({ due: [], learned: [], tiers: { 'sqrt.basic': 2 }, seed: 7 });
    expect(tiersOf(t2, 'sqrt.basic')).toEqual([1, 1, 2, 1, 2]);
    expect(t2.find((i) => i.type === 'example').tier).toBe(1);
    const t3 = planSession({ due: [], learned: [], tiers: { 'sqrt.basic': 3 }, seed: 7 });
    expect(tiersOf(t3, 'sqrt.basic')).toEqual([2, 2, 3, 2, 3]);
    expect(t3.find((i) => i.type === 'example').tier).toBe(2);
  });
  it('MDO-05: khối ôn 3 bài → dễ, dễ, khó', () => {
    const items = planSession({ due: ['eq.both'], learned: ['eq.both'], tiers: { 'eq.both': 3 }, seed: 7 });
    expect(tiersOf(items, 'eq.both')).toEqual([2, 2, 3]);
  });
  it('MDO-05: dạng ở tầng 1 giữ nguyên toàn bộ tầng 1; dạng chưa có tầng coi như 1', () => {
    expect(tiersOf(planSession({ due: [], learned: [], tiers: { 'sqrt.basic': 1 }, seed: 7 }), 'sqrt.basic')).toEqual([1, 1, 1, 1, 1]);
    expect(tiersOf(planSession({ due: [], learned: [], tiers: {}, seed: 7 }), 'sqrt.basic')).toEqual([1, 1, 1, 1, 1]);
  });
  it('MDO-05: tầng lạ trong dữ liệu máy (99, 0, chữ, null) coi như tầng 1 và không ném lỗi', () => {
    for (const bad of [99, 0, -1, 1.5, 'x', null, {}, NaN]) {
      const items = planSession({ due: [], learned: [], tiers: { 'sqrt.basic': bad }, seed: 7 });
      expect(tiersOf(items, 'sqrt.basic'), String(bad)).toEqual([1, 1, 1, 1, 1]);
    }
  });
  it('MDO-05: xác định theo seed; seed các bài khác nhau; retry giữ tầng của bài sai', () => {
    const a = planSession({ due: [], learned: [], tiers: { 'sqrt.calc': 2 }, seed: 11, focus: 'sqrt.calc' });
    expect(planSession({ due: [], learned: [], tiers: { 'sqrt.calc': 2 }, seed: 11, focus: 'sqrt.calc' })).toEqual(a);
    expect(new Set(a.map((i) => i.seed)).size).toBe(a.length);
    const hardIdx = a.findIndex((i) => i.type === 'problem' && i.tier === 2);
    const out = insertRetry(a, hardIdx);
    expect(out.find((i) => i.retry).tier).toBe(2);
    const easyIdx = a.findIndex((i) => i.type === 'problem' && i.tier === 1);
    expect(insertRetry(a, easyIdx).find((i) => i.retry).tier).toBe(1);
  });
});

// Sửa 12/2026 (MHA-02): trước đây chỉ bài ở đúng tầng hiện tại được tính; nay mọi bài của dạng đều tính.
describe('MDO-06: mọi bài của dạng tính cho đổi tầng', () => {
  it('MDO-06: hai buổi 5 bài (có cả bài dễ) đúng 8/10 thì lên tầng', () => {
    let s = { tiers: { 'sqrt.basic': 2 }, history: {} };
    [true, true, true, false, true, true, true, false, true].forEach((ok) => { s = recordMark(s, 'sqrt.basic', ok, 1, 3); });
    expect(s.tiers['sqrt.basic']).toBe(2);
    s = recordMark(s, 'sqrt.basic', true, 1, 3);
    expect(s).toEqual({ tiers: { 'sqrt.basic': 3 }, history: { 'sqrt.basic': [] } });
  });
});
