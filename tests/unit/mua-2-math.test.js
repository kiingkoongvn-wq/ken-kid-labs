// MHA-12..17: số âm và căn bậc hai tầng 2–4 (specs/mua-2.md).
import { describe, it, expect } from 'vitest';
import { TEMPLATES, TEMPLATE_INFO, TIER_NAME, generate, makeProblem, tierRange, answerText } from '../../lib/game/templates.ts';
import { LESSON_ORDER, PRIORITY_TEMPLATES, planSession } from '../../lib/game/plan.ts';
import { checkValue, checkRoot, rootAnswer, parseAnswer, ERROR_CODES, ERROR_MESSAGES } from '../../lib/game/answer.ts';
import { applyKey } from '../../components/Keypad.tsx';

const NEW = ['neg.mix', 'sqrt.simplify'];
const TIERS = [2, 3, 4];
const SEEDS = Array.from({ length: 400 }, (_, i) => i * 7919 + 13);
const neg = (params) => makeProblem('neg.mix', params);
const root = (params) => makeProblem('sqrt.simplify', params);
const M = '−';

// Tính lại đáp số từ chữ của đề, độc lập với code sinh đề.
function evalPrompt(prompt) {
  const js = prompt
    .replace(/−/g, '-')
    .replace(/(\([^()]*\)|\d+)³/g, '(($1)*($1)*($1))')
    .replace(/(\([^()]*√[^()]*\)|\([^()]*\)|\d+)²/g, '(($1)*($1))')
    .replace(/√(\d+)/g, 'Math.sqrt($1)')
    .replace(/\)\(/g, ')*(')
    .replace(/×/g, '*')
    .replace(/÷/g, '/');
  if (!/^[\d\s.()+\-*/]*$/.test(js.replace(/Math\.sqrt/g, ''))) throw new Error(prompt);
  return Function(`return ${js}`)();
}
const numeric = (p) => (p.kind === 'root' ? p.solution.coef * Math.sqrt(p.solution.rad) + p.solution.constant : p.answer);

describe('danh sách mẫu và kế hoạch', () => {
  it('MHA-12: hai mẫu mới ở cuối ba danh sách, chỉ tầng 2–4; mẫu cũ 1–3; có tên và nhãn tầng 4', () => {
    expect(TEMPLATES.slice(19, 21)).toEqual(NEW); // Sửa 12/2026 (LVL-05): dạng tiểu học đứng sau
    expect(LESSON_ORDER.slice(-2)).toEqual(NEW);
    expect(PRIORITY_TEMPLATES.slice(-2)).toEqual(NEW);
    for (const t of TEMPLATES) expect(tierRange(t)).toEqual(NEW.includes(t) ? [2, 4] : [1, 3]);
    for (const t of NEW) {
      expect(TEMPLATE_INFO[t].en.length).toBeGreaterThan(5);
      expect(TEMPLATE_INFO[t].ja).toMatch(/正負の数|平方根/);
    }
    expect(TIER_NAME[4]).toBe('発展');
  });
  it('MHA-12: planSession kẹp tầng vào khoảng của mẫu', () => {
    const tiers = (t, tier) => planSession({ due: [], learned: [], tiers: { [t]: tier }, seed: 3, focus: t }).map((i) => i.tier);
    expect(tiers('neg.mix', undefined)).toEqual([2, 2, 2, 2, 2, 2]);
    expect(tiers('neg.mix', 1)).toEqual([2, 2, 2, 2, 2, 2]);
    expect(tiers('neg.mix', 4)).toEqual([3, 3, 3, 4, 3, 4]);
    expect(tiers('neg.add', 4)).toEqual([1, 1, 1, 1, 1, 1]);
    expect(tiers('neg.add', 3)).toEqual([2, 2, 2, 3, 2, 3]);
  });
});

describe('số âm', () => {
  it('MHA-13: các đề mẫu của bản duyệt', () => {
    const a = neg({ form: 1, a: -7, b: 12, c: -5, d: 9 });
    expect(a.prompt).toBe(`(${M}7) + 12 ${M} (${M}5) ${M} 9`);
    expect(a.answer).toBe(1);
    const b = neg({ form: 2, a: -35, b: 12, c: -8 });
    expect(b.prompt).toBe(`${M}3.5 + 1.2 ${M} (${M}0.8)`);
    expect(answerText(b)).toBe(`${M}1.5`);
    const c = neg({ form: 3, a: -2, b: 3, c: 3, d: 4 });
    expect(c.prompt).toBe(`(${M}2/3) + 3/4`);
    expect(answerText(c)).toBe('1/12');
    const d = neg({ form: 4, a: -18, b: 3, c: -2 });
    expect(d.prompt).toBe(`(${M}18) ÷ 3 × (${M}2)`);
    expect(d.answer).toBe(12);
    const e = neg({ form: 5, a: 3, b: 3 });
    expect(e.prompt).toBe(`${M}3² + (${M}3)²`);
    expect(e.answer).toBe(0);
    const f = neg({ form: 6, a: 2, b: 3 });
    expect(f.prompt).toBe(`(${M}2)³ ${M} (${M}3)²`);
    expect(f.answer).toBe(-17);
    const g = neg({ form: 7, a: -4, b: 9, c: 7, k: 0 });
    expect(g.prompt).toContain('Sapporo');
    expect(g.answer).toBe(-2);
    const h = neg({ form: 8, m: 70, a: 6, b: -3, c: 9, d: -8, e: 1 });
    expect(h.prompt).toContain('70');
    expect(h.answer).toBe(71);
  });
  it('MHA-16: thập phân và phân số chấm chính xác; mẫu khác không nhận dấu chấm', () => {
    const p = neg({ form: 2, a: -35, b: 12, c: -8 });
    for (const ok of ['-1.5', '−1.5', '-3/2', '-15/10', '-1.50']) expect(checkValue(p, ok).correct, ok).toBe(true);
    for (const no of ['1.5', '-1.4', '-15', '', '.', '1.', '-1.5.0', '1.5/2']) expect(checkValue(p, no).correct, no).toBe(false);
    const q = neg({ form: 3, a: -2, b: 3, c: 3, d: 4 });
    expect(checkValue(q, '1/12').correct).toBe(true);
    expect(checkValue(q, '2/24').correct).toBe(true);
    expect(checkValue(q, '0.0833').correct).toBe(false);
    expect(parseAnswer('1.5')).toBeNull();
    expect(checkValue(generate('neg.add', 1, 3), '1.0').correct).toBe(false);
    expect(applyKey('-3', '.')).toBe('-3.');
    expect(applyKey('-3.', '.')).toBe('-3.');
    expect(applyKey('', '.')).toBe('');
    expect(applyKey('3/4', '.')).toBe('3/4');
    expect(applyKey('3.4', '/')).toBe('3.4');
  });
  it('MHA-13: chẩn đoán lỗi dấu, thứ tự tính, lũy thừa', () => {
    expect(checkValue(neg({ form: 1, a: -7, b: 12, c: -5, d: 9 }), '-9').error).toBe('sign'); // −(−5) tính thành −5
    expect(checkValue(neg({ form: 4, a: -18, b: 3, c: -2 }), '3').error).toBe('order_of_ops');
    expect(checkValue(neg({ form: 5, a: 3, b: 3 }), '18').error).toBe('pow_sign');
  });
});

describe('căn bậc hai', () => {
  const sol = (p) => p.solution;
  it('MHA-14: các đề mẫu của bản duyệt', () => {
    const a = root({ form: 1, m: 3, p: 2, q: 3 });
    expect(a.prompt).toBe('√12 + √27');
    expect(sol(a)).toEqual({ coef: 5, rad: 3, constant: 0 });
    const b = root({ form: 2, m: 2, p: 5, q: 2 });
    expect(b.prompt).toBe(`√50 ${M} √8`);
    expect(sol(b)).toEqual({ coef: 3, rad: 2, constant: 0 });
    const c = root({ form: 3, m: 2, k: 3, s: -1 });
    expect(c.prompt).toBe(`√2 × (√6 ${M} √2)`);
    expect(sol(c)).toEqual({ coef: 2, rad: 3, constant: -2 });
    expect(answerText(c)).toBe(`2√3 ${M} 2`);
    const d = root({ form: 4, m: 3, c: 2 });
    expect(d.prompt).toBe('6 ÷ √3');
    expect(sol(d)).toEqual({ coef: 2, rad: 3, constant: 0 });
    const e = root({ form: 5, a: 5, b: 2 });
    expect(e.prompt).toBe(`(√5 + 2)(√5 ${M} 2)`);
    expect(e.answer).toBe(1);
    const f = root({ form: 6, a: 3, b: 1, s: 1 });
    expect(f.prompt).toBe('(√3 + 1)²');
    expect(sol(f)).toEqual({ coef: 2, rad: 3, constant: 4 });
    const g = root({ form: 7, a: 50 });
    expect(g.prompt).toContain('√50');
    expect(g.answer).toBe(7);
  });
  it('MHA-17: chấm khung □√□ + □; chưa rút gọn thì not_simplified', () => {
    const d = root({ form: 4, m: 3, c: 2 });
    expect(checkRoot(d, '2', '3', '').correct).toBe(true);
    expect(checkRoot(d, '1', '12', '')).toEqual({ correct: false, error: 'not_simplified' });
    expect(checkRoot(d, '3', '2', '').error).not.toBe('not_simplified');
    const a = root({ form: 1, m: 3, p: 2, q: 3 });
    expect(checkRoot(a, '1', '39', '').error).toBe('sqrt_mixup');
    const f = root({ form: 6, a: 3, b: 1, s: 1 });
    expect(checkRoot(f, '2', '3', '4').correct).toBe(true);
    expect(checkRoot(f, '1', '12', '4').error).toBe('not_simplified');
    expect(checkRoot(f, '2', '3', '-4').correct).toBe(false);
    for (const bad of ['', '1/2', 'x', '1.5']) expect(checkRoot(f, bad, '3', '4').correct).toBe(false);
    expect(checkRoot(d, '2', '-3', '').correct).toBe(false);
    expect(ERROR_CODES).toContain('not_simplified');
    expect(ERROR_MESSAGES.not_simplified.ja).toContain('√');
    expect(rootAnswer('2', '3', '-2')).toBe('2√3+-2');
    expect(rootAnswer('9'.repeat(30), '9'.repeat(30), '9'.repeat(30)).length).toBeLessThanOrEqual(40);
  });
});

describe('sinh đề', () => {
  it('MHA-15: mỗi (mẫu, tầng) ít nhất 30 đề khác nhau, đáp số khớp phép tính số thực, params hợp lệ, cùng seed cùng đề', () => {
    for (const t of NEW) {
      for (const tier of TIERS) {
        const prompts = new Set();
        for (const seed of SEEDS) {
          const p = generate(t, tier, seed);
          expect(generate(t, tier, seed)).toEqual(p);
          prompts.add(p.prompt);
          const keys = Object.entries(p.params);
          expect(keys.length).toBeLessThanOrEqual(8);
          for (const [k, v] of keys) {
            expect(k).toMatch(/^[a-z]{1,10}$/);
            expect(Number.isInteger(v) && Math.abs(v) <= 10000, `${k}=${v}`).toBe(true);
          }
          expect(p.prompt).not.toMatch(/\+ −|− −|undefined|NaN/);
          expect(p.steps.length).toBeGreaterThanOrEqual(2);
          expect(p.steps.at(-1).endsWith(answerText(p)), `${p.steps.at(-1)} | ${answerText(p)}`).toBe(true);
          if (!/[a-z]{3}/i.test(p.prompt)) expect(evalPrompt(p.prompt), p.prompt).toBeCloseTo(numeric(p), 8);
          if (p.kind === 'root') {
            const { coef, rad, constant } = p.solution;
            expect(rad).toBeGreaterThan(1);
            for (let k = 2; k * k <= rad; k++) expect(rad % (k * k), p.prompt).not.toBe(0);
            expect(checkRoot(p, String(coef), String(rad), String(constant)).correct).toBe(true);
          } else {
            expect(checkValue(p, answerText(p)).correct, p.prompt).toBe(true);
          }
        }
        expect(prompts.size, `${t} ${tier}`).toBeGreaterThanOrEqual(30);
      }
    }
  });
  it('MHA-15: bài toán lời và số nguyên gần căn đúng với cách tính riêng', () => {
    for (const seed of SEEDS) {
      const p = generate('neg.mix', 4, seed);
      const q = p.params;
      if (q.form === 7) expect(p.answer).toBe(q.a + q.b - q.c);
      else expect(p.answer * 5).toBe(5 * q.m + q.a + q.b + q.c + q.d + q.e);
      const r = generate('sqrt.simplify', 4, seed);
      if (r.params.form === 7) expect(r.answer ** 2 < r.params.a && (r.answer + 1) ** 2 >= r.params.a).toBe(true);
    }
  });
});
