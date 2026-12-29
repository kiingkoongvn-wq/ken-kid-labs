// CHU-01..07: hai dạng 中2 của Math Dojo, 式の値 (hai chữ) và 一次関数 (specs/math-chu2.md).
import { describe, it, expect } from 'vitest';
import { TEMPLATES, TEMPLATE_INFO, generate, makeProblem, fmt } from '../../lib/game/templates.ts';
import { LESSON_ORDER, PRIORITY_TEMPLATES, planSession } from '../../lib/game/plan.ts';
import { checkValue, ERROR_CODES, ERROR_MESSAGES } from '../../lib/game/answer.ts';

const OLD17 = ['neg.add', 'neg.sub', 'neg.mul', 'neg.div', 'neg.order', 'neg.pow', 'eq.basic', 'eq.both', 'eq.paren', 'expr.simplify', 'expr.distribute', 'expr.subst', 'prop.direct', 'prop.inverse', 'sqrt.basic', 'sqrt.calc', 'sqrt.mix'];
const NEW = ['expr.xy', 'func.linear'];
const S2 = ['neg.mix', 'sqrt.simplify']; // Sửa 12/2026 (MHA-12): hai mẫu mùa 2 đứng sau
const SQRT = ['sqrt.basic', 'sqrt.calc', 'sqrt.mix'];
const SEEDS = Array.from({ length: 500 }, (_, i) => i * 7919 + 13);
const LIMIT = { 1: 9, 2: 20, 3: 50 };
const COEF = { 1: 5, 2: 9, 3: 12 };
const TIERS = [1, 2, 3];
const FORMS = { 'expr.xy': { 1: [1], 2: [1, 2], 3: [1, 2, 3] }, 'func.linear': { 1: [1, 2], 2: [1, 2, 3], 3: [1, 2, 3] } };
const nums = (s) => (s.match(/\d+/g) ?? []).map(Number);
// Số trong đề, bỏ số mũ ² (không phải chữ số ASCII nên \d+ đã không bắt).
const lastLine = (p) => p.steps[p.steps.length - 1];

describe('CHU-01: danh sách mẫu', () => {
  it('CHU-01: expr.xy rồi func.linear nằm cuối, 17 mẫu cũ giữ nguyên vị trí', () => {
    expect([...TEMPLATES].slice(0, 21)).toEqual([...OLD17, ...NEW, ...S2]); // Sửa 12/2026 (LVL-05): dạng tiểu học đứng sau
  });
  it('CHU-01: TEMPLATE_INFO có tên tiếng Anh và thuật ngữ Nhật', () => {
    expect(TEMPLATE_INFO['expr.xy'].en.length).toBeGreaterThan(5);
    expect(TEMPLATE_INFO['expr.xy'].ja).toContain('式の値');
    expect(TEMPLATE_INFO['func.linear'].en.length).toBeGreaterThan(5);
    expect(TEMPLATE_INFO['func.linear'].ja).toContain('一次関数');
  });
});

describe('CHU-02: sinh đề', () => {
  it('CHU-02: cùng mẫu, tầng, seed thì cùng đề; kind value, đáp số nguyên, không có + −, − −, 1x', () => {
    for (const t of NEW) {
      for (const tier of TIERS) {
        for (const s of SEEDS) {
          const p = generate(t, tier, s);
          expect(generate(t, tier, s)).toEqual(p);
          expect(p.kind).toBe('value');
          expect(Number.isInteger(p.answer), `${t} ${tier} ${s}`).toBe(true);
          expect(p.prompt).not.toMatch(/\+ −|− −|(^|[^0-9])1x/);
        }
      }
    }
  });
  it('CHU-02: đúng các dạng theo tầng', () => {
    for (const t of NEW) {
      for (const tier of TIERS) {
        const seen = new Set(SEEDS.map((s) => generate(t, tier, s).params.form));
        expect([...seen].sort(), `${t} tầng ${tier}`).toEqual(FORMS[t][tier]);
      }
    }
  });
  it('CHU-02: đề đủ đa dạng', () => {
    for (const t of NEW) for (const tier of TIERS) expect(new Set(SEEDS.slice(0, 60).map((s) => generate(t, tier, s).prompt)).size).toBeGreaterThan(20);
  });
});

describe('CHU-03: giới hạn số và tính lại đáp số', () => {
  it('CHU-03: expr.xy: số trong đề ≤ 9 / 20 / 50, hệ số ≤ 5 / 9 / 12, có số âm, tính lại khớp', () => {
    for (const tier of TIERS) {
      for (const s of SEEDS) {
        const p = generate('expr.xy', tier, s);
        const { a, b, x, y, form } = p.params;
        for (const n of nums(p.prompt)) expect(n, p.prompt).toBeLessThanOrEqual(LIMIT[tier]);
        expect(a !== 0 && x !== 0 && y !== 0).toBe(true);
        expect(Math.abs(a)).toBeLessThanOrEqual(COEF[tier]);
        expect(x < 0 || y < 0, p.prompt).toBe(true);
        if (form === 1) {
          expect(b).not.toBe(0);
          expect(Math.abs(b)).toBeLessThanOrEqual(COEF[tier]);
          expect(p.answer).toBe(a * x + b * y);
        }
        if (form === 2) expect(p.answer).toBe(a * x * y);
        if (form === 3) {
          expect(Math.abs(x)).toBeLessThanOrEqual(5);
          expect(p.answer).toBe(a * x * x * y);
        }
        expect(p.prompt).toContain(`x = ${fmt(x)}, y = ${fmt(y)}`);
      }
    }
  });
  it('CHU-03: func.linear: số trong đề ≤ 9 / 20 / 50, độ dốc ≤ 5 / 9 / 12, hai điểm nằm trên đường, tính lại khớp', () => {
    for (const tier of TIERS) {
      for (const s of SEEDS) {
        const p = generate('func.linear', tier, s);
        const { a, b, n, p: x1, q: x2, form } = p.params;
        for (const v of nums(p.prompt)) expect(v, p.prompt).toBeLessThanOrEqual(LIMIT[tier]);
        expect(a !== 0 && b !== 0).toBe(true);
        expect(Math.abs(a)).toBeLessThanOrEqual(COEF[tier]);
        if (form === 1) {
          expect(n).not.toBe(0);
          expect(p.prompt).toContain('y = ');
          expect(p.answer).toBe(a * n + b);
        } else {
          expect(x1).toBeLessThan(x2);
          expect(p.prompt).toContain(`(${fmt(x1)}, ${fmt(a * x1 + b)})`);
          expect(p.prompt).toContain(`(${fmt(x2)}, ${fmt(a * x2 + b)})`);
          expect(p.answer).toBe(form === 2 ? a : b);
        }
      }
    }
  });
  it('CHU-03: func.linear có cả độ dốc âm và dương, có cả x âm ở dạng 1', () => {
    const ps = SEEDS.map((s) => generate('func.linear', 2, s));
    expect(ps.some((p) => p.params.a < 0)).toBe(true);
    expect(ps.some((p) => p.params.a > 0)).toBe(true);
    expect(ps.some((p) => p.params.form === 1 && p.params.n < 0)).toBe(true);
  });
});

describe('CHU-04: 例題', () => {
  it('CHU-04: mọi đề có ít nhất 2 bước, dòng cuối là = <đáp số>', () => {
    for (const t of NEW) {
      for (const tier of TIERS) {
        for (const s of SEEDS.slice(0, 200)) {
          const p = generate(t, tier, s);
          expect(p.steps.length).toBeGreaterThanOrEqual(2);
          expect(lastLine(p).endsWith(`= ${fmt(p.answer)}`), lastLine(p)).toBe(true);
        }
      }
    }
  });
  it('CHU-04: expr.xy thay số âm có ngoặc', () => {
    const f1 = makeProblem('expr.xy', { a: 4, b: -5, x: 3, y: -2, form: 1 });
    expect(f1.prompt).toBe('When x = 3, y = −2, find the value of 4x − 5y');
    expect(f1.steps[0]).toContain('× (−2)');
    expect(f1.answer).toBe(22);
    const f2 = makeProblem('expr.xy', { a: 2, b: 0, x: -3, y: 4, form: 2 });
    expect(f2.prompt).toContain('2xy');
    expect(f2.steps[0]).toContain('(−3)');
    expect(f2.answer).toBe(-24);
    const f3 = makeProblem('expr.xy', { a: -1, b: 0, x: -2, y: 3, form: 3 });
    expect(f3.prompt).toContain('−x²y');
    expect(f3.steps[0]).toContain('(−2)²');
    expect(f3.answer).toBe(-12);
  });
  it('CHU-04: func.linear dạng 2 chia hai hiệu, dạng 3 tìm a rồi b', () => {
    const f1 = makeProblem('func.linear', { a: 2, b: -3, n: -4, form: 1 });
    expect(f1.prompt).toBe('y = 2x − 3. Find y when x = −4.');
    expect(f1.steps[0]).toContain('(−4)');
    expect(f1.answer).toBe(-11);
    const f2 = makeProblem('func.linear', { a: 3, b: 2, p: 1, q: 3, form: 2 });
    expect(f2.prompt).toContain('(1, 5) and (3, 11)');
    expect(f2.steps.some((l) => /\(11 − 5\) ÷ \(3 − 1\)/.test(l))).toBe(true);
    expect(f2.answer).toBe(3);
    const f3 = makeProblem('func.linear', { a: 3, b: 2, p: 1, q: 3, form: 3 });
    expect(f3.steps[0]).toContain('a =');
    expect(f3.steps.findIndex((l) => l.includes('a ='))).toBeLessThan(f3.steps.findIndex((l) => l.startsWith('b =')));
    expect(f3.answer).toBe(2);
  });
});

describe('CHU-05: thứ tự học', () => {
  it('CHU-05: LESSON_ORDER có 21 dạng, PRIORITY_TEMPLATES thêm hai dạng 中2 sau 平方根', () => {
    expect(LESSON_ORDER).toHaveLength(21);
    expect(LESSON_ORDER.slice(17)).toEqual([...NEW, ...S2]);
    expect([...PRIORITY_TEMPLATES]).toEqual([...SQRT, ...NEW, ...S2]);
  });
  it('CHU-05: học xong 平方根 thì tới expr.xy, rồi func.linear, rồi dạng 中1 đầu tiên', () => {
    const first = (learned) => planSession({ due: [], learned, tiers: {}, seed: 4 })[0].template;
    expect(first(SQRT)).toBe('expr.xy');
    expect(first([...SQRT, 'expr.xy'])).toBe('func.linear');
    expect(first([...SQRT, ...NEW])).toBe('neg.mix');
    expect(first([...SQRT, ...NEW, ...S2])).toBe('neg.add');
    expect(first([])).toBe('sqrt.basic');
  });
  it('CHU-05: focus mở thẳng từng dạng', () => {
    for (const t of NEW) {
      const items = planSession({ due: [], learned: [], tiers: {}, seed: 4, focus: t });
      expect(items.every((i) => i.template === t)).toBe(true);
    }
  });
});

describe('CHU-06: mã lỗi', () => {
  it('CHU-06: rate_mixup thuộc ERROR_CODES, có lời giải thích kèm 変化の割合', () => {
    expect(ERROR_CODES).toContain('rate_mixup');
    expect(ERROR_MESSAGES.rate_mixup.en.length).toBeGreaterThan(10);
    expect(ERROR_MESSAGES.rate_mixup.ja).toContain('変化の割合');
  });
  it('CHU-06: expr.xy quên ngoặc → subst_sign; dạng 3 nhầm bình phương → pow_sign', () => {
    const f1 = makeProblem('expr.xy', { a: 4, b: -5, x: 3, y: -2, form: 1 });
    expect(checkValue(f1, '22')).toEqual({ correct: true, error: null });
    expect(checkValue(f1, '2').error).toBe('subst_sign'); // 4·3 − 5·2
    expect(checkValue(f1, '99').error).toBe('other');
    const f2 = makeProblem('expr.xy', { a: 2, b: 0, x: -3, y: 4, form: 2 });
    expect(checkValue(f2, '24').error).toBe('subst_sign');
    const f3 = makeProblem('expr.xy', { a: 2, b: 0, x: -2, y: 3, form: 3 });
    expect(checkValue(f3, '24')).toEqual({ correct: true, error: null });
    expect(checkValue(f3, '-24').error).toBe('pow_sign');
  });
  it('CHU-06: func.linear: dạng 1 quên ngoặc, dạng 2 nhầm phép chia hay dấu, dạng 3 quên đổi dấu', () => {
    const f1 = makeProblem('func.linear', { a: 2, b: -3, n: -4, form: 1 });
    expect(checkValue(f1, '5').error).toBe('subst_sign');
    const f2 = makeProblem('func.linear', { a: 3, b: 2, p: 1, q: 4, form: 2 }); // (1, 5), (4, 14): Δx = 3, Δy = 9
    expect(checkValue(f2, '3')).toEqual({ correct: true, error: null });
    expect(checkValue(f2, '-3').error).toBe('rate_mixup');
    expect(checkValue(f2, '1/3').error).toBe('rate_mixup');
    const f3 = makeProblem('func.linear', { a: 3, b: 2, p: 1, q: 3, form: 3 });
    expect(checkValue(f3, '8').error).toBe('transpose_sign'); // 5 + 3·1
    expect(checkValue(f3, '7').error).toBe('other');
  });
  it('CHU-06: đáp án đúng không bao giờ bị gán mã lỗi', () => {
    for (const t of NEW) {
      for (const tier of TIERS) {
        for (const s of SEEDS.slice(0, 150)) {
          const p = generate(t, tier, s);
          expect(checkValue(p, String(p.answer))).toEqual({ correct: true, error: null });
          expect(checkValue(p, fmt(p.answer))).toEqual({ correct: true, error: null });
        }
      }
    }
  });
});

describe('CHU-07: /api/attempts chấp nhận kết quả hai dạng mới', () => {
  it('CHU-07: mọi đề (mọi tầng) và đáp án sai có mã lỗi đều được handleAttempts nhận', async () => {
    const { handleAttempts } = await import('../../lib/server/progress.ts');
    const { signKid } = await import('../../lib/server/profiles.ts');
    const { FAKE_ENV, KID_ID, mockFetch, jsonRes, req } = await import('../helpers/fake.js');
    mockFetch(() => jsonRes([], 201));
    const cookie = `kl_kid=${await signKid(FAKE_ENV, KID_ID)}`;
    for (const t of NEW) {
      for (const tier of TIERS) {
        const attempts = SEEDS.slice(0, 40).map((s, i) => {
          const p = generate(t, tier, s);
          const wrongAnswer = String(i % 2 ? -p.answer : p.answer + 1);
          const res = checkValue(p, wrongAnswer);
          return { game: 'math', skill: t, template: t, tier, params: p.params, step: null, answer: wrongAnswer, correct: res.correct, error_code: res.error, time_ms: 5000, hint_used: false };
        });
        for (let i = 0; i < attempts.length; i += 20) {
          const res = await handleAttempts(req('/api/attempts', { method: 'POST', body: { attempts: attempts.slice(i, i + 20) }, cookie }), FAKE_ENV);
          expect(res.status, `${t} tier ${tier}`).toBe(200);
        }
      }
    }
  });
});
