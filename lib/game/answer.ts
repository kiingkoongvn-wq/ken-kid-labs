// Đọc câu trả lời, chấm từng bước và chẩn đoán lỗi (MTH-03..06, MTH-14..16).
import type { Problem } from './templates.ts';

export type Rational = { n: number; d: number };
export type Check = { correct: boolean; error: ErrorCode | null };

export const ERROR_CODES = ['sign', 'sign_rule', 'order_of_ops', 'pow_sign', 'transpose_sign', 'transpose_sign_x', 'distribute', 'divide_wrong', 'combine_like', 'subst_sign', 'prop_mixup', 'sqrt_mixup', 'rate_mixup', 'not_simplified', 'other'] as const;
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
  combine_like: { en: 'Only like terms can be combined: x-terms with x-terms, numbers with numbers.', ja: '同類項をまとめる' },
  subst_sign: { en: 'When you put a negative number in for x, use brackets: 3 × (−4).', ja: '負の数を代入するときはかっこをつける' },
  prop_mixup: { en: 'Direct proportion: y = ax (a = y ÷ x). Inverse proportion: y = a ÷ x (a = x × y).', ja: '比例と反比例を区別する' },
  sqrt_mixup: { en: 'The square root of a is the number that makes a when multiplied by itself: √49 = 7 because 7 × 7 = 49.', ja: '平方根の意味：2乗してaになる数' },
  rate_mixup: { en: 'Rate of change = (increase in y) ÷ (increase in x). Subtract in the same order for y and for x.', ja: '変化の割合 = yの増加量 ÷ xの増加量' },
  not_simplified: { en: 'Same value, but not finished: take square numbers out of the root. √12 = √(4 × 3) = 2√3.', ja: '√の中をできるだけ小さい自然数にする' },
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

// Số thập phân (MHA-16): chỉ dùng cho bài có đáp số không nguyên; các bài khác vẫn không nhận dấu chấm (MTH-03).
function parseDecimal(input: string): Rational | null {
  const s = input.trim().replace(/[−–]/g, '-').replace(/\s+/g, '');
  const m = /^(-?)(\d+)\.(\d+)$/.exec(s);
  if (!m || s.length > 12) return null;
  const d = 10 ** m[3].length;
  const n = Number(m[2]) * d + Number(m[3]);
  const g = gcd(n, d) || 1;
  return { n: n === 0 ? 0 : (m[1] ? -n : n) / g, d: d / g };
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
    case 'expr.subst': {
      const n = p.params.n ?? 0;
      if (n >= 0) return [];
      const m = -n; // quên dấu: tính như thể x = |n|
      const form = p.params.form ?? 1;
      if (form === 2) return [[-a * n * n + b, 'subst_sign']];
      if (form === 3) return [[a - b * m, 'subst_sign']];
      return [[a * m + b, 'subst_sign']];
    }
    case 'prop.direct':
    case 'prop.inverse': {
      // Dùng nhầm quan hệ kia: 比例 tính như 反比例 và ngược lại.
      const { p: P = 0, q = 1, r = 1 } = p.params;
      return [[p.template === 'prop.direct' ? (P * q) / r : (P * r) / q, 'prop_mixup']];
    }
    case 'sqrt.basic': {
      const n = p.params.n ?? 0;
      if (p.params.form === 3) return [];
      return p.params.form === 2 ? [[n * n, 'sqrt_mixup'], [-n * n, 'sqrt_mixup'], [n, 'sign']] : [[n * n, 'sqrt_mixup']];
    }
    case 'sqrt.calc': {
      const { m = 2, p: P = 2, q = 2 } = p.params;
      return p.params.form === 2 ? [[P * P, 'sqrt_mixup']] : [[m * P * P * m * q * q, 'sqrt_mixup']];
    }
    case 'sqrt.mix': {
      const { u = 2, v = 3 } = p.params;
      if (p.params.form === 3) return [];
      return [[p.params.form === 2 ? u * u - v * v : u * u + v * v, 'sqrt_mixup']];
    }
    case 'expr.xy': {
      // Quên ngoặc khi thay số âm: tính như thể x, y đều dương (CHU-06).
      const { x = 0, y = 0 } = p.params;
      const X = Math.abs(x);
      const Y = Math.abs(y);
      if (p.params.form === 3) return [[a * X * X * Y, 'subst_sign'], ...(x < 0 ? ([[-a * x * x * y, 'pow_sign']] as [number, ErrorCode][]) : [])];
      return [[p.params.form === 2 ? a * X * Y : a * X + b * Y, 'subst_sign']];
    }
    case 'func.linear': {
      const { n = 0, p: P = 0 } = p.params;
      if (p.params.form === 2) return [[-a, 'rate_mixup']];
      if (p.params.form === 3) return [[a * P + b + a * P, 'transpose_sign']]; // y₁ + a·p: quên đổi dấu khi chuyển vế
      return n < 0 ? [[a * -n + b, 'subst_sign']] : [];
    }
    case 'neg.mix': {
      const { form = 1, d = 0, m = 0 } = p.params;
      if (form === 1) return [[a + b + c - d, 'sign'], [-answer, 'sign']];
      if (form === 2) return [[(a + b + c) / 10, 'sign'], [-answer, 'sign']];
      if (form === 3) return [[-answer, 'sign']];
      if (form === 4) return [[a / (b * c), 'order_of_ops'], [-answer, 'sign_rule']];
      if (form === 5) return [[a * a + b * b, 'pow_sign'], [-(a * a) - b * b, 'pow_sign'], [-answer, 'pow_sign']];
      if (form === 6) return [[a ** 3 - b * b, 'pow_sign'], [-(a ** 3) + b * b, 'pow_sign'], [a ** 3 + b * b, 'pow_sign']];
      return form === 7 ? [[a + b + c, 'sign'], [-a + b - c, 'sign']] : [[m - (answer - m), 'sign']];
    }
    case 'sqrt.simplify':
      return p.params.form === 5 ? [[a + b * b, 'sign'], [a * a - b * b, 'sqrt_mixup']] : [];
    default:
      return [];
  }
}

// 一次関数 dạng 2: lấy (tăng của x) ÷ (tăng của y), nhập số nguyên hay phân số (CHU-06).
function rateFlipped(p: Problem, r: Rational): boolean {
  if (p.template !== 'func.linear' || p.params.form !== 2) return false;
  const { a = 0, p: P = 0, q = 0 } = p.params;
  const dx = q - P;
  const dy = a * dx;
  return dy !== 0 && r.n * dy === dx * r.d;
}

export function checkValue(p: Problem, input: string): Check {
  if (p.kind !== 'value') return wrong('other');
  const r = parseAnswer(input) ?? (p.exact ? parseDecimal(input) : null);
  if (!r) return wrong('other');
  if (p.exact ? r.n === p.exact.n && r.d === p.exact.d : eq(r, p.answer)) return ok;
  // Lỗi thường gặp của bài thập phân, phân số là số thực nên so xấp xỉ.
  const hit = valueMistakes(p, p.answer).find(([v]) => (p.exact ? Math.abs(r.n / r.d - v) < 1e-9 : eq(r, v)));
  if (!hit && rateFlipped(p, r)) return wrong('rate_mixup');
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

// Ô của khung linear: chỉ số nguyên có dấu (- hoặc −), tối đa 12 ký tự; phân số không nhận (MTH-14).
function parseInteger(input: unknown): number | null {
  if (typeof input !== 'string') return null;
  const s = input.trim().replace(/[−–]/g, '-').replace(/\s+/g, '');
  if (!s || s.length > 12 || !/^-?\d+$/.test(s)) return null;
  const v = Number(s);
  return Number.isSafeInteger(v) ? v + 0 : null;
}

// Khung □x + □: đúng khi cả hệ số và hằng số bằng đáp số; sai một ô là sai cả bài.
export function checkLinear(p: Problem, coefInput: string, constInput: string): Check {
  if (p.kind !== 'linear') return wrong('other');
  const k = parseInteger(coefInput);
  const c = parseInteger(constInput);
  if (k === null || c === null) return wrong('other');
  const { coef: K, constant: C } = p.solution;
  if (k === K && c === C) return ok;
  const { a = 0, b = 0, c: pc = 0, d = 0 } = p.params;
  const candidates: [number, number, ErrorCode][] = [];
  if (p.template === 'expr.simplify') {
    // Gộp hằng số với hạng tử chứa x.
    candidates.push([a + pc + b, d, 'combine_like'], [a + pc + d, b, 'combine_like'], [a + pc + b + d, 0, 'combine_like'], [a, b + pc + d, 'combine_like'], [pc, a + b + d, 'combine_like']);
  } else if (p.template === 'expr.distribute') {
    // Chỉ nhân hạng tử đầu trong ngoặc.
    candidates.push([a * b, pc, 'distribute']);
  }
  const hit = candidates.find(([K2, C2]) => k === K2 && c === C2);
  return wrong(hit ? hit[2] : 'other');
}

// Khung □√□ + □ (MHA-17); constInput bỏ trống khi bài không có số hạng tự do.
export function checkRoot(p: Problem, coefInput: string, radInput: string, constInput: string): Check {
  if (p.kind !== 'root') return wrong('other');
  const { coef: K, rad: R, constant: C } = p.solution;
  const k = parseInteger(coefInput);
  const r = parseInteger(radInput);
  const c = C === 0 && constInput === '' ? 0 : parseInteger(constInput);
  if (k === null || r === null || c === null || r < 0) return wrong('other');
  if (k === K && r === R && c === C) return ok;
  // Cùng giá trị nhưng trong căn còn thừa số chính phương: √12 thay vì 2√3.
  if (c === C && Math.sign(k) === Math.sign(K) && k * k * r === K * K * R) return wrong('not_simplified');
  const { m = 0, p: P = 0, q = 0, form = 1 } = p.params;
  if (form <= 2 && k * k * r === m * (form === 1 ? P * P + q * q : P * P - q * q)) return wrong('sqrt_mixup'); // √a + √b = √(a + b)
  if (k * k * r === K * K * R && Math.abs(c) === Math.abs(C)) return wrong('sign');
  return wrong('other');
}

// Chuỗi ghi vào `answer` của kết quả dạng căn: "<ô 1>√<ô 2>+<ô 3>", tối đa 38 ký tự.
export function rootAnswer(coefInput: string, radInput: string, constInput: string): string {
  const clean = (v: string) => String(v).trim().replace(/[−–]/g, '-').replace(/\s+/g, '').slice(0, 12);
  return `${clean(coefInput)}√${clean(radInput)}${constInput === '' ? '' : `+${clean(constInput)}`}`;
}

// Chuỗi ghi vào `answer` của kết quả linear: "<ô 1>x+<ô 2>" (tối đa 12 + 2 + 12 ký tự).
export function linearAnswer(coefInput: string, constInput: string): string {
  const clean = (v: string) => String(v).trim().replace(/[−–]/g, '-').replace(/\s+/g, '').slice(0, 12);
  return `${clean(coefInput)}x+${clean(constInput)}`;
}
