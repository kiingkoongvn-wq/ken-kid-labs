// SET-01..04: bộ đề mới cho Science và Reading (specs/more-sets.md).
import { describe, it, expect } from 'vitest';
import science from '../../content/science.json';
import reading from '../../content/reading.json';

const dist = (xs) => [0, 1, 2, 3].map((k) => xs.filter((x) => x === k).length);

describe('SET-01, SET-02: Science', () => {
  it('SET-01: mỗi (chủ đề, tầng) đủ số câu: tầng 1–3 ≥ 15, tầng 4 ≥ 18, tổng ≥ 315', () => {
    let total = 0;
    for (const [topic, tiers] of Object.entries(science)) {
      for (const [tier, list] of Object.entries(tiers)) {
        total += list.length;
        expect(list.length, `${topic} ${tier}`).toBeGreaterThanOrEqual(tier === '4' ? 18 : 15);
        expect(list.length - 10, `${topic} ${tier} spare`).toBeGreaterThanOrEqual(5);
      }
    }
    expect(total).toBeGreaterThanOrEqual(315);
  });
  it('SET-02: câu không lặp trong chủ đề và đáp án đúng trải đều', () => {
    for (const [topic, tiers] of Object.entries(science)) {
      const seen = new Set();
      for (const [tier, list] of Object.entries(tiers)) {
        for (const q of list) {
          const k = q.question.trim().toLowerCase();
          expect(seen.has(k), `${topic} ${tier}: ${q.question}`).toBe(false);
          seen.add(k);
        }
        const d = dist(list.map((q) => q.answer));
        expect(Math.max(...d) / list.length, `${topic} ${tier} ${d}`).toBeLessThanOrEqual(0.6);
      }
    }
  });
});

describe('SET-03: Reading', () => {
  it('SET-03: mức 1 và 2 mỗi chủ đề ≥ 5 đoạn, tổng ≥ 50; đáp án đúng trải đều', () => {
    let total = 0;
    for (const [topic, levels] of Object.entries(reading)) {
      for (const level of ['1', '2']) {
        const list = levels[level];
        total += list.length;
        expect(list.length, `${topic} ${level}`).toBeGreaterThanOrEqual(5);
        const d = dist(list.flatMap((p) => p.questions.map((q) => q.answer)));
        expect(Math.max(...d) / (list.length * 4), `${topic} ${level} ${d}`).toBeLessThanOrEqual(0.6);
      }
    }
    expect(total).toBeGreaterThanOrEqual(50);
  });
});

describe('SET-04: dùng được với code hiện có', () => {
  it('SET-04: Science dựng được trạm 10 câu không trùng id ở mọi chủ đề, tầng, vài seed', async () => {
    const { TOPICS, buildStation } = await import('@/lib/game/science.ts');
    for (const t of TOPICS) for (const tier of [1, 2, 3, 4]) for (const seed of [1, 2, 99, 12345]) {
      const ids = buildStation(t, tier, seed).questions.map((q) => q.id);
      expect(new Set(ids).size).toBe(10);
    }
  });
  it('SET-04: Reading ưu tiên đoạn chưa đọc trên danh sách mới', async () => {
    const { TOPICS, passagesOf, pickPassage, buildSession } = await import('@/lib/game/reading.ts');
    for (const t of TOPICS) for (const level of [1, 2]) {
      const list = passagesOf(t, level);
      const read = list.slice(0, list.length - 1).map((p) => p.id);
      const { passage } = pickPassage(t, level, 3, read);
      expect(passage.id).toBe(list[list.length - 1].id);
      expect(buildSession(passage, 3).questions).toHaveLength(4);
    }
  });
});
