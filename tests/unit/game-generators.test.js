// MTH-01, MTH-02: sinh đề toán 中1 theo mẫu, tầng và seed.
import { describe, it, expect } from 'vitest';
import { TEMPLATES, generate } from '../../lib/game/templates.ts';

const SEEDS = Array.from({ length: 500 }, (_, i) => i * 7919 + 13);
const nums = (p) => Object.entries(p.params).filter(([k]) => k !== 'paren').map(([, v]) => v);

describe('mẫu đề', () => {
  it('MTH-01: có đúng 9 mẫu đề', () => {
    expect([...TEMPLATES].sort()).toEqual(
      ['eq.basic', 'eq.both', 'eq.paren', 'neg.add', 'neg.div', 'neg.mul', 'neg.order', 'neg.pow', 'neg.sub'].sort(),
    );
  });

  it('MTH-01: cùng mẫu, tầng, seed thì cùng đề; seed khác thì thường khác', () => {
    for (const t of TEMPLATES) {
      expect(generate(t, 2, 42)).toEqual(generate(t, 2, 42));
      const prompts = new Set(SEEDS.slice(0, 30).map((s) => generate(t, 2, s).prompt));
      expect(prompts.size, t).toBeGreaterThan(5);
    }
  });

  it('MTH-01: đáp số nguyên, chia hết, phương trình có nghiệm nguyên và hệ số x khác 0', () => {
    for (const t of TEMPLATES) {
      for (const tier of [1, 2, 3]) {
        for (const s of SEEDS) {
          const p = generate(t, tier, s);
          expect(p.template).toBe(t);
          expect(typeof p.prompt).toBe('string');
          expect(p.steps.length, `${t} thiếu lời giải mẫu`).toBeGreaterThan(0);
          if (p.kind === 'value') {
            expect(Number.isInteger(p.answer), `${t} ${s}`).toBe(true);
          } else {
            const { coef, constant, x } = p.solution;
            expect(coef, `${t} ${s}`).not.toBe(0);
            expect(Number.isInteger(x)).toBe(true);
            expect(coef * x).toBe(constant);
            if (t === 'eq.both') expect(p.params.a).not.toBe(p.params.c);
          }
          if (t === 'neg.div') expect(Math.abs(p.params.a % p.params.b)).toBe(0); // JS: −8 % 2 là −0
        }
      }
    }
  });

  it('MTH-01: đề có số âm ở các mẫu 正負の数', () => {
    for (const t of TEMPLATES.filter((x) => x.startsWith('neg.'))) {
      const anyNegative = SEEDS.slice(0, 50).some((s) => nums(generate(t, 1, s)).some((v) => v < 0));
      expect(anyNegative, t).toBe(true);
    }
  });

  it('MTH-02: giới hạn độ lớn theo tầng 基本 / 標準 / 応用', () => {
    const limit = { 1: 9, 2: 20, 3: 50 };
    const powLimit = { 1: 5, 2: 9, 3: 12 };
    for (const t of TEMPLATES) {
      for (const tier of [1, 2, 3]) {
        const max = Math.max(...SEEDS.map((s) => Math.max(...nums(generate(t, tier, s)).map(Math.abs))));
        const cap = t === 'neg.pow' ? powLimit[tier] : limit[tier];
        expect(max, `${t} tầng ${tier}`).toBeLessThanOrEqual(cap);
      }
    }
    // Tầng cao thật sự dùng số lớn hơn tầng thấp.
    const big = (tier) => Math.max(...SEEDS.map((s) => Math.max(...nums(generate('neg.add', tier, s)).map(Math.abs))));
    expect(big(3)).toBeGreaterThan(big(1));
  });
});
