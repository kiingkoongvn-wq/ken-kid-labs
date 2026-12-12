// Đọc câu trả lời, chấm từng bước và chẩn đoán lỗi (MTH-03..06).
import type { Problem } from './templates.ts';

export type Rational = { n: number; d: number };
export type Check = { correct: boolean; error: ErrorCode | null };

export const ERROR_CODES = ['sign', 'sign_rule', 'order_of_ops', 'pow_sign', 'transpose_sign', 'transpose_sign_x', 'distribute', 'divide_wrong', 'other'] as const;
export type ErrorCode = (typeof ERROR_CODES)[number];

export const ERROR_MESSAGES: Record<ErrorCode, { en: string; ja: string }> = {
  sign: { en: 'Check the sign: with different signs, subtract the sizes and keep the sign of the bigger one.', ja: '符号に注意（異符号の和）' },
  sign_rule: { en: 'Negative × negative is positive; negative × positive is negative.', ja: '乗法・除法の符号のきまり' },
  order_of_ops: { en: 'Do × and ÷ before + and −.', ja: '乗除を先に計算する（計算の順序）' },
  pow_sign: { en: '(−a)² is positive, but −a² means −(a × a).', ja: '累乗の符号：(−a)² と −a² のちがい' },
  transpose_sign: { en: 'When a number moves across =, its sign changes.', ja: '移項すると符号が変わる' },
  transpose_sign_x: { en: 'When an x-term moves across =, its sign changes too.', ja: 'x の項も移項すると符号が変わる' },
  distribute: { en: 'Multiply every term inside the brackets.', ja: '分配法則：かっこの中のすべての項にかける' },
  divide_wrong: { en: 'Last step: divide both sides by the number in front of x.', ja: '両辺を x の係数でわる' },
  other: { en: 'Not quite. Look at the worked example and try again.', ja: '例題を見なおそう' },
};

const gcd = (a: number, b: number): number => (b === 0 ? Math.abs(a) : gcd(b, a % b));

// Số nguyên có dấu (- hoặc −) hoặc phân số a/b; tối đa 12 ký tự. Trả phân số rút gọn, mẫu dương.
export function parseAnswer(input: unknown): Rational | null {
  if (typeof input !== 'string') return null;
  const s = input.trim().replace(/[−–]/g, '-').replace(/\s+/g, '');
  if (!s || s.length > 12) return null;
  const m = /^(-?\d+)(?:\/(-?\d+))?$/.exec(s);
  if (!m) return null;
  let n = Number(m[1]);
  let d = m[2] === undefined ? 1 : Number(m[2]);
  if (!Number.isSafeInteger(n) || !Number.isSafeInteger(d) || d === 0) return null;
  if (d < 0) {
    n = -n;
    d = -d;
  }
  const g = gcd(n, d) || 1;
  n /= g;
  d /= g;
  return { n: n === 0 ? 0 : n, d };
}

const eq = (r: Rational, v: number) => r.n === v * r.d;
const ok: Check = { correct: true, error: null };
const wrong = (error: ErrorCode): Check => ({ correct: false, error });

// Các đáp số sai thường gặp của từng mẫu và mã lỗi tương ứng.
function valueMistakes(p: Problem, answer: number): [number, ErrorCode][] {
  const { a = 0, b = 0, c = 0 } = p.params;
  switch (p.template) {
    case 'neg.add':
      return [[-answer, 'sign'], [a - b, 'sign'], [b - a, 'sign']];
    case 'neg.sub':
      return [[-answer, 'sign'], [a + b, 'sign'], [-(a + b), 'sign']];
    case 'neg.mul':
    case 'neg.div':
      return [[-answer, 'sign_rule']];
    case 'neg.order':
      return [[(a + b) * c, 'order_of_ops'], [-answer, 'sign']];
    case 'neg.pow':
      return [[-answer, 'pow_sign']];
    default:
      return [];
  }
}

export function checkValue(p: Problem, input: string): Check {
  if (p.kind !== 'value') return wrong('other');
  const r = parseAnswer(input);
  if (!r) return wrong('other');
  if (eq(r, p.answer)) return ok;
  const hit = valueMistakes(p, p.answer).find(([v]) => eq(r, v));
  return wrong(hit ? hit[1] : 'other');
}

// (k, c) tỉ lệ với (K, C): k·x = c cùng nghiệm với K·x = C. Hệ số 0 không tính.
function proportional(k: Rational, c: Rational, K: number, C: number) {
  if (k.n === 0 || K === 0) return false;
  return k.n * c.d * C === c.n * k.d * K;
}

// Bước 1: khung □x = □ sau khi chuyển vế.
export function checkStep1(p: Problem, coefInput: string, constInput: string): Check {
  if (p.kind !== 'equation') return wrong('other');
  const k = parseAnswer(coefInput);
  const c = parseAnswer(constInput);
  if (!k || !c) return wrong('other');
  const { coef: K, constant: C } = p.solution;
  if (proportional(k, c, K, C)) return ok;
  const { a = 0, b = 0, c: pc = 0, d = 0 } = p.params;
  const candidates: [number, number, ErrorCode][] = [];
  if (p.template === 'eq.paren') {
    candidates.push([a, pc - b, 'distribute'], [a, pc + a * b, 'transpose_sign']);
  } else {
    if (p.template === 'eq.both') candidates.push([a + pc, C, 'transpose_sign_x'], [a + pc, d + b, 'transpose_sign']);
    candidates.push([K, d + b, 'transpose_sign']);
  }
  const hit = candidates.find(([K2, C2]) => proportional(k, c, K2, C2));
  return wrong(hit ? hit[2] : 'other');
}

// Bước 2: khung x = □.
export function checkStep2(p: Problem, input: string): Check {
  if (p.kind !== 'equation') return wrong('other');
  const r = parseAnswer(input);
  if (!r) return wrong('other');
  const { coef: K, constant: C, x } = p.solution;
  if (eq(r, x)) return ok;
  if (eq(r, C * K) || (C !== 0 && r.n * C === K * r.d)) return wrong('divide_wrong');
  if (x !== 0 && eq(r, -x)) return wrong('sign');
  return wrong('other');
}
