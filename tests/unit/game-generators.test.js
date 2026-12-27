// MTH-01, MTH-02: sinh đề toán 中1 theo mẫu, tầng và seed (9 mẫu giai đoạn 1; mẫu giai đoạn 2 ở game-math-stage2.test.js).
import { describe, it, expect } from 'vitest';
import { TEMPLATES, generate } from '../../lib/game/templates.ts';

// MTH-01 và MTH-02 nói về 9 mẫu giai đoạn 1; 5 mẫu mới do MTH-12, MTH-13 kiểm.
const PHASE1 = ['neg.add', 'neg.sub', 'neg.mul', 'neg.div', 'neg.order', 'neg.pow', 'eq.basic', 'eq.both', 'eq.paren'];
const SEEDS = Array.from({ length: 500 }, (_, i) => i * 7919 + 13);
const nums = (p) => Object.entries(p.params).filter(([k]) => k !== 'paren').map(([, v]) => v);

describe('mẫu đề', () => {
  it('MTH-01: vẫn đủ 9 mẫu giai đoạn 1, tổng cộng 14 mẫu (5 mẫu mới của MTH-12)', () => {
    // Sửa 12/2026 (SQR-01): thêm 3 mẫu 平方根 ở cuối; 14 mẫu cũ giữ nguyên. Sửa tiếp (CHU-01): thêm 2 mẫu 中2 sau đó.
    expect([...TEMPLATES].slice(0, 14).sort()).toEqual(
      [...PHASE1, 'expr.simplify', 'expr.distribute', 'expr.subst', 'prop.direct', 'prop.inverse'].sort(),
    );
    expect([...TEMPLATES].slice(14, 21)).toEqual(['sqrt.basic', 'sqrt.calc', 'sqrt.mix', 'expr.xy', 'func.linear', 'neg.mix', 'sqrt.simplify']); // Sửa 12/2026 (MHA-12): hai mẫu mùa 2 ở cuối
  });

  it('MTH-01: cùng mẫu, tầng, seed thì cùng đề; seed khác thì thường khác', () => {
    for (const t of PHASE1) {
      expect(generate(t, 2, 42)).toEqual(generate(t, 2, 42));
      const prompts = new Set(SEEDS.slice(0, 30).map((s) => generate(t, 2, s).prompt));
      expect(prompts.size, t).toBeGreaterThan(5);
    }
  });

  it('MTH-01: đáp số nguyên, chia hết, phương trình có nghiệm nguyên và hệ số x khác 0', () => {
    for (const t of PHASE1) {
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
    for (const t of PHASE1.filter((x) => x.startsWith('neg.'))) {
      const anyNegative = SEEDS.slice(0, 50).some((s) => nums(generate(t, 1, s)).some((v) => v < 0));
      expect(anyNegative, t).toBe(true);
    }
  });

  it('MTH-02: giới hạn độ lớn theo tầng 基本 / 標準 / 応用', () => {
    const limit = { 1: 9, 2: 20, 3: 50 };
    const powLimit = { 1: 5, 2: 9, 3: 12 };
    for (const t of PHASE1) {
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
