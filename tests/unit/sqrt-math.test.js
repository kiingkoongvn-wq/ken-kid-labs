// SQR-01..06: bài tập căn bậc hai 平方根 của Math Dojo (specs/sqrt.md).
import { describe, it, expect } from 'vitest';
import { TEMPLATES, TEMPLATE_INFO, generate, makeProblem, fmt } from '../../lib/game/templates.ts';
import { LESSON_ORDER, planSession } from '../../lib/game/plan.ts';
import { checkValue, ERROR_CODES, ERROR_MESSAGES } from '../../lib/game/answer.ts';

const OLD = ['neg.add', 'neg.sub', 'neg.mul', 'neg.div', 'neg.order', 'neg.pow', 'eq.basic', 'eq.both', 'eq.paren', 'expr.simplify', 'expr.distribute', 'expr.subst', 'prop.direct', 'prop.inverse'];
const NEW = ['sqrt.basic', 'sqrt.calc', 'sqrt.mix'];
const C2 = ['expr.xy', 'func.linear']; // CHU-01, CHU-05
const SEEDS = Array.from({ length: 500 }, (_, i) => i * 7919 + 13);
const LIMIT = { 1: 144, 2: 400, 3: 900 };
const COEF = { 1: 5, 2: 9, 3: 12 };
const isSquare = (n) => Number.isInteger(Math.sqrt(n));
const nums = (s) => (s.match(/\d+/g) ?? []).map(Number);

const S2 = ['neg.mix', 'sqrt.simplify']; // Sửa 12/2026 (MHA-12): hai mẫu mùa 2 ở cuối

describe('SQR-01: danh sách mẫu', () => {
  it('SQR-01: 3 mẫu mới nằm cuối, 14 mẫu cũ giữ nguyên vị trí', () => {
    // Sửa 12/2026 (CHU-01): sau ba mẫu 平方根 còn hai mẫu 中2.
    expect([...TEMPLATES].slice(0, 21)).toEqual([...OLD, ...NEW, ...C2, ...S2]); // Sửa 12/2026 (LVL-05): dạng tiểu học đứng sau
  });
  it('SQR-01: TEMPLATE_INFO có tên tiếng Anh và thuật ngữ Nhật chứa 平方根', () => {
    for (const t of NEW) {
      expect(TEMPLATE_INFO[t].en.length).toBeGreaterThan(5);
      expect(TEMPLATE_INFO[t].ja).toContain('平方根');
    }
  });
  it('SQR-01: đề của mẫu cũ không đổi (seed ổn định)', () => {
    expect(generate('neg.add', 1, 42).prompt).toBe(generate('neg.add', 1, 42).prompt);
    expect(generate('prop.inverse', 2, 7).answer).toBe(generate('prop.inverse', 2, 7).answer);
  });
});

// Đọc dạng của đề từ chữ đề (không dùng lại hàm sinh).
function parse(p) {
  const t = p.prompt;
  let m;
  if ((m = /^√(\d+)$/.exec(t))) return { tpl: 'basic', form: 1, n: Math.sqrt(+m[1]), exp: Math.sqrt(+m[1]) };
  if ((m = /^−√(\d+)$/.exec(t))) return { tpl: 'basic', form: 2, n: Math.sqrt(+m[1]), exp: -Math.sqrt(+m[1]) };
  if ((m = /^\(√(\d+)\)²$/.exec(t))) return { tpl: 'basic', form: 3, exp: +m[1], radicands: [+m[1]] };
  if ((m = /^√(\d+) × √(\d+)$/.exec(t))) return { tpl: 'calc', form: 1, a: +m[1], b: +m[2], exp: Math.sqrt(+m[1] * +m[2]) };
  if ((m = /^√(\d+) ÷ √(\d+)$/.exec(t))) return { tpl: 'calc', form: 2, a: +m[1], b: +m[2], exp: Math.sqrt(+m[1] / +m[2]) };
  if ((m = /^√(\d+) \+ √(\d+)$/.exec(t))) return { tpl: 'mix', form: 1, A: +m[1], B: +m[2], exp: Math.sqrt(+m[1]) + Math.sqrt(+m[2]) };
  if ((m = /^√(\d+) − √(\d+)$/.exec(t))) return { tpl: 'mix', form: 2, A: +m[1], B: +m[2], exp: Math.sqrt(+m[1]) - Math.sqrt(+m[2]) };
  if ((m = /^(\d+)√(\d+) − (\d+)√(\d+)$/.exec(t))) return { tpl: 'mix', form: 3, c: +m[1], A: +m[2], d: +m[3], B: +m[4], exp: +m[1] * Math.sqrt(+m[2]) - +m[3] * Math.sqrt(+m[4]) };
  return null;
}

describe('SQR-02: sinh đề', () => {
  it('SQR-02: xác định theo (mẫu, tầng, seed); đáp số nguyên; kind value; đề đúng dạng', () => {
    for (const t of NEW) {
      for (const tier of [1, 2, 3]) {
        expect(generate(t, tier, 99)).toEqual(generate(t, tier, 99));
        for (const s of SEEDS) {
          const p = generate(t, tier, s);
          expect(p.kind).toBe('value');
          expect(Number.isInteger(p.answer), `${t} ${tier} ${s}`).toBe(true);
          expect(p.prompt).toContain('√');
          expect(p.prompt).not.toMatch(/\+ −|− −|\b1√/);
          const parsed = parse(p);
          expect(parsed, p.prompt).not.toBeNull();
          expect(parsed.tpl).toBe(t.slice(5));
          expect(parsed.exp).toBe(p.answer);
        }
      }
    }
  });
  it('SQR-02: mọi dạng xuất hiện đúng tầng; có đủ đề khác nhau', () => {
    const forms = (t, tier) => new Set(SEEDS.map((s) => parse(generate(t, tier, s)).form));
    for (const tier of [1, 2, 3]) {
      expect([...forms('sqrt.basic', tier)].sort()).toEqual([1, 2, 3]);
      expect([...forms('sqrt.calc', tier)].sort()).toEqual([1, 2]);
      expect(new Set(SEEDS.slice(0, 60).map((s) => generate('sqrt.calc', tier, s).prompt)).size).toBeGreaterThan(8);
    }
    expect([...forms('sqrt.mix', 1)].sort()).toEqual([1, 2]);
    expect([...forms('sqrt.mix', 2)].sort()).toEqual([1, 2, 3]);
    expect([...forms('sqrt.mix', 3)].sort()).toEqual([1, 2, 3]);
  });
});

describe('SQR-03: giới hạn theo tầng', () => {
  it('SQR-03: số trong đề ≤ 144 / 400 / 900, hệ số trong giới hạn, căn của sqrt.mix là số chính phương khác nhau từ 2', () => {
    for (const t of NEW) {
      for (const tier of [1, 2, 3]) {
        for (const s of SEEDS) {
          const p = generate(t, tier, s);
          const d = parse(p);
          for (const n of nums(p.prompt)) expect(n, p.prompt).toBeLessThanOrEqual(LIMIT[tier]);
          if (d.tpl === 'mix') {
            expect(isSquare(d.A) && isSquare(d.B), p.prompt).toBe(true);
            expect(Math.sqrt(d.A)).toBeGreaterThanOrEqual(2);
            expect(Math.sqrt(d.B)).toBeGreaterThanOrEqual(2);
            expect(d.A).not.toBe(d.B);
            if (d.form === 3) {
              for (const c of [d.c, d.d]) {
                expect(c).toBeGreaterThanOrEqual(2);
                expect(c).toBeLessThanOrEqual(COEF[tier]);
              }
            }
          }
          if (d.tpl === 'basic' && d.form !== 3) expect(isSquare(Math.abs(d.n ** 2)) && d.n >= 2).toBe(true);
        }
      }
    }
  });
  it('SQR-03: sqrt.calc có hai số không phải số chính phương và tính lại khớp', () => {
    for (const tier of [1, 2, 3]) {
      for (const s of SEEDS) {
        const p = generate('sqrt.calc', tier, s);
        const d = parse(p);
        expect(isSquare(d.a), p.prompt).toBe(false);
        expect(isSquare(d.b), p.prompt).toBe(false);
        expect(d.exp).toBe(p.answer);
        if (d.form === 2) expect(p.answer).toBeGreaterThanOrEqual(2);
      }
    }
  });
  it('SQR-03: sqrt.mix tầng 3 có đáp số âm ở dạng 2 và 3', () => {
    const neg = (form) => SEEDS.some((s) => {
      const p = generate('sqrt.mix', 3, s);
      return parse(p).form === form && p.answer < 0;
    });
    expect(neg(2)).toBe(true);
    expect(neg(3)).toBe(true);
  });
});

describe('SQR-04: 例題', () => {
  it('SQR-04: ít nhất 2 bước, dòng cuối kết thúc bằng = <đáp số>', () => {
    for (const t of NEW) {
      for (const tier of [1, 2, 3]) {
        for (const s of SEEDS.slice(0, 80)) {
          const p = generate(t, tier, s);
          expect(p.steps.length, p.prompt).toBeGreaterThanOrEqual(2);
          expect(p.steps.at(-1), p.prompt).toMatch(new RegExp(`= ${fmt(p.answer)}$`));
        }
      }
    }
  });
  it('SQR-04: sqrt.basic dạng 1 có bước n × n; sqrt.calc nhắc √(ab) hay √(a ÷ b)', () => {
    const b = makeProblem('sqrt.basic', { n: 7, form: 1 });
    expect(b.prompt).toBe('√49');
    expect(b.steps[0]).toContain('7 × 7 = 49');
    expect(b.answer).toBe(7);
    const c1 = makeProblem('sqrt.calc', { m: 2, p: 2, q: 3, form: 1 });
    expect(c1.prompt).toBe('√8 × √18');
    expect(c1.answer).toBe(12);
    expect(c1.steps.join(' ')).toContain('√(8 × 18)');
    const c2 = makeProblem('sqrt.calc', { m: 2, p: 3, q: 2, form: 2 });
    expect(c2.prompt).toBe('√72 ÷ √8');
    expect(c2.answer).toBe(3);
    expect(c2.steps.join(' ')).toContain('√(72 ÷ 8)');
    const m3 = makeProblem('sqrt.mix', { u: 4, v: 3, c: 3, d: 2, form: 3 });
    expect(m3.prompt).toBe('3√16 − 2√9');
    expect(m3.answer).toBe(6);
    expect(makeProblem('sqrt.mix', { u: 3, v: 5, c: 0, d: 0, form: 2 }).answer).toBe(-2);
  });
});

describe('SQR-05: thứ tự bài học', () => {
  it('SQR-05: LESSON_ORDER có 17 dạng: 14 dạng 中1 rồi 3 dạng căn bậc hai', () => {
    const mth17 = ['neg.add', 'neg.sub', 'neg.mul', 'neg.div', 'neg.order', 'neg.pow', 'expr.simplify', 'expr.distribute', 'expr.subst', 'eq.basic', 'eq.both', 'eq.paren', 'prop.direct', 'prop.inverse'];
    // Sửa 12/2026 (CHU-05): 17 dạng đầu như cũ, rồi hai dạng 中2.
    expect(LESSON_ORDER).toEqual([...mth17, ...NEW, ...C2, ...S2]);
  });
  it('SQR-05: sqrt.basic, rồi sqrt.calc, rồi sqrt.mix; học hết ba dạng thì tới các dạng 中1 theo thứ tự cũ', () => {
    // Sửa 12/2026 (MDO-03): 平方根 nay ưu tiên lên trước cả khi bé chưa học hết 14 dạng 中1.
    const first = (learned) => planSession({ due: [], learned, tiers: {}, seed: 5 })[0].template;
    expect(first(OLD)).toBe('sqrt.basic');
    expect(first([...OLD, 'sqrt.basic'])).toBe('sqrt.calc');
    expect(first([...OLD, 'sqrt.basic', 'sqrt.calc'])).toBe('sqrt.mix');
    // Sửa 12/2026 (CHU-05): học hết 平方根 thì tới hai dạng 中2, rồi mới tới các dạng 中1.
    expect(first([...OLD, ...NEW])).toBe('expr.xy');
    expect(first([...NEW, ...C2, ...S2, ...OLD.filter((t) => t !== 'prop.inverse')])).toBe('prop.inverse');
    for (let i = 0; i < 14; i++) expect(first([...NEW, ...C2, ...S2, ...LESSON_ORDER.slice(0, i)])).toBe(LESSON_ORDER[i]);
  });
});

describe('SQR-06: mã lỗi sqrt_mixup', () => {
  it('SQR-06: mã mới có lời giải thích tiếng Anh kèm 平方根', () => {
    expect(ERROR_CODES).toContain('sqrt_mixup');
    expect(ERROR_MESSAGES.sqrt_mixup.en.length).toBeGreaterThan(10);
    expect(ERROR_MESSAGES.sqrt_mixup.ja).toContain('平方根');
  });
  it('SQR-06: sqrt.basic', () => {
    const f1 = makeProblem('sqrt.basic', { n: 7, form: 1 });
    expect(checkValue(f1, '7')).toEqual({ correct: true, error: null });
    expect(checkValue(f1, '49').error).toBe('sqrt_mixup');
    expect(checkValue(f1, '-7').error).toBe('other');
    const f2 = makeProblem('sqrt.basic', { n: 7, form: 2 });
    expect(checkValue(f2, '−7').correct).toBe(true);
    expect(checkValue(f2, '49').error).toBe('sqrt_mixup');
    expect(checkValue(f2, '-49').error).toBe('sqrt_mixup');
    expect(checkValue(f2, '7').error).toBe('sign');
  });
  it('SQR-06: sqrt.calc và sqrt.mix', () => {
    expect(checkValue(makeProblem('sqrt.calc', { m: 2, p: 2, q: 3, form: 1 }), '144').error).toBe('sqrt_mixup');
    expect(checkValue(makeProblem('sqrt.calc', { m: 2, p: 3, q: 2, form: 2 }), '9').error).toBe('sqrt_mixup');
    expect(checkValue(makeProblem('sqrt.mix', { u: 4, v: 3, c: 0, d: 0, form: 1 }), '25').error).toBe('sqrt_mixup');
    expect(checkValue(makeProblem('sqrt.mix', { u: 4, v: 3, c: 0, d: 0, form: 2 }), '7').error).toBe('sqrt_mixup');
    expect(checkValue(makeProblem('sqrt.mix', { u: 4, v: 3, c: 0, d: 0, form: 2 }), '5').error).toBe('other');
  });
  it('SQR-06: đáp án đúng không bao giờ bị gán mã lỗi, với mọi đề sinh ra', () => {
    for (const t of NEW) {
      for (const tier of [1, 2, 3]) {
        for (const s of SEEDS.slice(0, 120)) {
          const p = generate(t, tier, s);
          expect(checkValue(p, String(p.answer))).toEqual({ correct: true, error: null });
          expect(checkValue(p, fmt(p.answer))).toEqual({ correct: true, error: null });
        }
      }
    }
  });
});

describe('SQR-08: /api/attempts chấp nhận kết quả sqrt.*', () => {
  it('SQR-08: mọi đề sqrt.* (mọi tầng) và đáp án sai sqrt_mixup đều được handleAttempts nhận', async () => {
    const { handleAttempts } = await import('../../lib/server/progress.ts');
    const { signKid } = await import('../../lib/server/profiles.ts');
    const { FAKE_ENV, KID_ID, mockFetch, jsonRes, req } = await import('../helpers/fake.js');
    mockFetch(() => jsonRes([], 201));
    const cookie = `kl_kid=${await signKid(FAKE_ENV, KID_ID)}`;
    for (const t of NEW) {
      for (const tier of [1, 2, 3]) {
        const attempts = SEEDS.slice(0, 40).map((s) => {
          const p = generate(t, tier, s);
          const wrong = checkValue(p, String(p.params.n ? p.params.n ** 2 : 0));
          return { game: 'math', skill: t, template: t, tier, params: p.params, step: null, answer: String(p.answer), correct: true, error_code: null, time_ms: 5000, hint_used: false, ...(wrong.error === 'sqrt_mixup' ? { error_code: 'sqrt_mixup', correct: false } : {}) };
        });
        for (let i = 0; i < attempts.length; i += 20) {
          const res = await handleAttempts(req('/api/attempts', { method: 'POST', body: { attempts: attempts.slice(i, i + 20) }, cookie }), FAKE_ENV);
          expect(res.status, `${t} tier ${tier}`).toBe(200);
        }
      }
    }
    expect(ERROR_CODES).toContain('sqrt_mixup');
  });
});
