// Mẫu đề toán 中1 (MTH-01, MTH-02, MTH-12, MTH-13): 正負の数, 文字の式, 一次方程式 và 比例と反比例; thêm 平方根 (SQR-01..04)
// và hai dạng 中2: 式の値 với x, y và 一次関数 (CHU-01..04).
// Đề sinh từ (mẫu, tầng, seed) nên tái tạo được; lời giải mẫu viết theo cách trình bày của sách giáo khoa Nhật.
import { rng, nonZero, type Rng } from './rng.ts';

// Mẫu mới thêm vào cuối: vị trí trong mảng là một phần của seed, đổi thứ tự sẽ đổi đề của mẫu cũ.
export const TEMPLATES = [
  'neg.add',
  'neg.sub',
  'neg.mul',
  'neg.div',
  'neg.order',
  'neg.pow',
  'eq.basic',
  'eq.both',
  'eq.paren',
  'expr.simplify',
  'expr.distribute',
  'expr.subst',
  'prop.direct',
  'prop.inverse',
  'sqrt.basic',
  'sqrt.calc',
  'sqrt.mix',
  // 中2 (CHU-01): 式の値 với hai chữ và 一次関数.
  'expr.xy',
  'func.linear',
] as const;
export type Template = (typeof TEMPLATES)[number];
export type Tier = 1 | 2 | 3;
export type Params = Record<string, number>;

export type ValueProblem = { template: Template; kind: 'value'; prompt: string; steps: string[]; answer: number; params: Params };
export type EquationProblem = {
  template: Template;
  kind: 'equation';
  prompt: string;
  steps: string[];
  // Dạng chuẩn sau khi chuyển vế: coef·x = constant, nghiệm x.
  solution: { coef: number; constant: number; x: number };
  params: Params;
};
// 文字の式 rút gọn: đáp số là biểu thức coef·x + constant, nhập vào khung hai ô □x + □ (MTH-14).
export type LinearProblem = { template: Template; kind: 'linear'; prompt: string; steps: string[]; solution: { coef: number; constant: number }; params: Params };
export type Problem = (ValueProblem | EquationProblem | LinearProblem) & { tier?: Tier; seed?: number };

// Tên dạng hiển thị: tiếng Anh kèm thuật ngữ Nhật.
export const TEMPLATE_INFO: Record<Template, { en: string; ja: string }> = {
  'neg.add': { en: 'Adding positive and negative numbers', ja: '正負の数の加法' },
  'neg.sub': { en: 'Subtracting positive and negative numbers', ja: '正負の数の減法' },
  'neg.mul': { en: 'Multiplying signed numbers', ja: '正負の数の乗法' },
  'neg.div': { en: 'Dividing signed numbers', ja: '正負の数の除法' },
  'neg.order': { en: 'Order of operations', ja: '四則の混じった計算' },
  'neg.pow': { en: 'Powers of negative numbers', ja: '累乗の計算' },
  'eq.basic': { en: 'Linear equations: ax + b = c', ja: '一次方程式（移項）' },
  'eq.both': { en: 'Linear equations: x on both sides', ja: '一次方程式（両辺に x）' },
  'eq.paren': { en: 'Linear equations with brackets', ja: 'かっこのある方程式' },
  'expr.simplify': { en: 'Simplify: collect like terms', ja: '文字の式（同類項をまとめる）' },
  'expr.distribute': { en: 'Expand the brackets', ja: '文字の式（分配法則）' },
  'expr.subst': { en: 'Substitute a number for x', ja: '式の値（代入）' },
  'prop.direct': { en: 'Direct proportion: y = ax', ja: '比例' },
  'prop.inverse': { en: 'Inverse proportion: y = a/x', ja: '反比例' },
  'sqrt.basic': { en: 'Square roots: what is √?', ja: '平方根の意味' },
  'sqrt.calc': { en: 'Multiplying and dividing square roots', ja: '平方根の乗法・除法' },
  'sqrt.mix': { en: 'Adding and subtracting square roots', ja: '平方根の加法・減法' },
  'expr.xy': { en: 'Value of an expression with x and y', ja: '式の値（2つの文字）' },
  'func.linear': { en: 'Linear functions: y = ax + b', ja: '一次関数' },
};

// 平方根 (SQR-03): số lớn nhất dưới dấu căn theo tầng; căn nhỏ nhất của sqrt.mix và hệ số c, d tối đa theo tầng.
export const RADICAND_LIMIT: Record<Tier, number> = { 1: 144, 2: 400, 3: 900 };
const ROOT_MAX: Record<Tier, number> = { 1: 12, 2: 20, 3: 30 };
const SQRT_COEF: Record<Tier, number> = { 1: 5, 2: 9, 3: 12 };
const SQRT_FACTOR: Record<Tier, number> = { 1: 3, 2: 5, 3: 8 };
const FREE_RADICAND: Record<Tier, number> = { 1: 30, 2: 100, 3: 500 };
// Số nhân chung m không phải số chính phương (không chứa bình phương): √(m·p²) không khai được.
const SQRT_M = [2, 3, 5, 6, 7, 10, 11, 13];

export const TIER_LIMIT: Record<Tier, number> = { 1: 9, 2: 20, 3: 50 };
export const POW_LIMIT: Record<Tier, number> = { 1: 5, 2: 9, 3: 12 };
export const TIER_NAME: Record<Tier, string> = { 1: '基本', 2: '標準', 3: '応用' };

// ---------- định dạng ----------
const M = '−'; // dấu trừ in ấn
export const fmt = (n: number) => (n < 0 ? `${M}${-n}` : `${n}`);
const sgn = (n: number) => (n < 0 ? `(${M}${-n})` : `(+${n})`);
const par = (n: number) => (n < 0 ? `(${M}${-n})` : `${n}`);
const lin = (a: number) => (a === 1 ? 'x' : a === -1 ? `${M}x` : `${fmt(a)}x`);
const absLin = (a: number) => (Math.abs(a) === 1 ? 'x' : `${Math.abs(a)}x`);
const plus = (n: number) => (n < 0 ? `${M} ${-n}` : `+ ${n}`);
const sup2 = '²';
// Hạng tử chứa x đứng sau một hạng tử khác: "+ 3x", "− x".
const xTerm = (k: number) => `${k < 0 ? M : '+'} ${absLin(k)}`;
// Biểu thức kx + c viết gọn (c = 0 thì bỏ hằng số).
export const linText = (k: number, c: number) => (c === 0 ? lin(k) : `${lin(k)} ${plus(c)}`);
// Hệ số đứng trước ngoặc: 1 thì bỏ, −1 thì chỉ còn dấu.
const lead = (a: number) => (a === 1 ? '' : a === -1 ? M : fmt(a));

// Giải thích phép cộng hai số có dấu theo cách 同符号 / 異符号.
function addSteps(a: number, b: number, lead: string): string[] {
  const sum = a + b;
  if (Math.sign(a) === Math.sign(b)) {
    const s = a < 0 ? M : '+';
    return [`${lead} = ${s}(${Math.abs(a)} + ${Math.abs(b)})`, `= ${fmt(sum)}`];
  }
  const big = Math.abs(a) >= Math.abs(b) ? a : b;
  const s = big < 0 ? M : '+';
  return [`${lead} = ${s}(${Math.max(Math.abs(a), Math.abs(b))} ${M} ${Math.min(Math.abs(a), Math.abs(b))})`, `= ${fmt(sum)}`];
}

// ---------- dựng đề từ tham số ----------
export function makeProblem(template: Template, params: Params): Problem {
  const { a = 0, b = 0, c = 0, d = 0 } = params;
  switch (template) {
    case 'neg.add': {
      const prompt = `${sgn(a)} + ${sgn(b)}`;
      return { template, kind: 'value', prompt, answer: a + b, steps: addSteps(a, b, prompt), params };
    }
    case 'neg.sub': {
      const prompt = `${sgn(a)} ${M} ${sgn(b)}`;
      const rewritten = `${sgn(a)} + ${sgn(-b)}`;
      return { template, kind: 'value', prompt, answer: a - b, steps: [`${prompt} = ${rewritten}`, ...addSteps(a, -b, '').map((s) => s.replace(/^ = /, '= '))], params };
    }
    case 'neg.mul': {
      const prompt = `${sgn(a)} × ${sgn(b)}`;
      const s = a * b < 0 ? M : '+';
      return { template, kind: 'value', prompt, answer: a * b, steps: [`${prompt} = ${s}(${Math.abs(a)} × ${Math.abs(b)})`, `= ${fmt(a * b)}`], params };
    }
    case 'neg.div': {
      const prompt = `${par(a)} ÷ ${sgn(b)}`;
      const s = a / b < 0 ? M : '+';
      return { template, kind: 'value', prompt, answer: a / b, steps: [`${prompt} = ${s}(${Math.abs(a)} ÷ ${Math.abs(b)})`, `= ${fmt(a / b)}`], params };
    }
    case 'neg.order': {
      const prompt = `${par(a)} + ${sgn(b)} × ${par(c)}`;
      const answer = a + b * c;
      return { template, kind: 'value', prompt, answer, steps: [`${prompt} = ${par(a)} + ${sgn(b * c)}`, `= ${fmt(answer)}`], params };
    }
    case 'neg.pow': {
      const m = params.m ?? 1;
      const base = params.paren ? `(${M}${a})${sup2}` : `${M}${a}${sup2}`;
      const power = params.paren ? a * a : -(a * a);
      const prompt = m === 1 ? base : `${base} × ${sgn(m)}`;
      const first = params.paren ? `${base} = (${M}${a}) × (${M}${a}) = ${fmt(power)}` : `${base} = ${M}(${a} × ${a}) = ${fmt(power)}`;
      const steps = m === 1 ? [first] : [first, `${prompt} = ${par(power)} × ${sgn(m)} = ${fmt(power * m)}`];
      return { template, kind: 'value', prompt, answer: power * m, steps, params };
    }
    case 'eq.basic': {
      const coef = a;
      const constant = d - b;
      const x = constant / coef;
      const prompt = `${lin(a)} ${plus(b)} = ${fmt(d)}`;
      const steps = [`${lin(a)} = ${fmt(d)} ${plus(-b)}`, `${lin(coef)} = ${fmt(constant)}`, `x = ${fmt(x)}`];
      return { template, kind: 'equation', prompt, steps, solution: { coef, constant, x }, params };
    }
    case 'eq.both': {
      const coef = a - c;
      const constant = d - b;
      const x = constant / coef;
      const prompt = `${lin(a)} ${plus(b)} = ${lin(c)} ${plus(d)}`;
      const steps = [
        `${lin(a)} ${c > 0 ? M : '+'} ${absLin(c)} = ${fmt(d)} ${plus(-b)}`,
        `${lin(coef)} = ${fmt(constant)}`,
        `x = ${fmt(x)}`,
      ];
      return { template, kind: 'equation', prompt, steps, solution: { coef, constant, x }, params };
    }
    case 'eq.paren': {
      const coef = a;
      const constant = c - a * b;
      const x = constant / coef;
      const prompt = `${a === -1 ? M : a === 1 ? '' : fmt(a)}(x ${plus(b)}) = ${fmt(c)}`;
      const steps = [
        `${lin(a)} ${plus(a * b)} = ${fmt(c)}`,
        `${lin(a)} = ${fmt(c)} ${plus(-a * b)}`,
        `${lin(coef)} = ${fmt(constant)}`,
        `x = ${fmt(x)}`,
      ];
      return { template, kind: 'equation', prompt, steps, solution: { coef, constant, x }, params };
    }
    case 'expr.simplify': {
      const prompt = `${lin(a)} ${plus(b)} ${xTerm(c)} ${plus(d)}`;
      const coef = a + c;
      const constant = b + d;
      // 同類項: gom các hạng tử chứa x, rồi gom hằng số.
      const steps = [`${prompt} = ${lin(a)} ${xTerm(c)} ${plus(b)} ${plus(d)}`, `= (${fmt(a)} ${plus(c)})x + (${fmt(b)} ${plus(d)})`, `= ${linText(coef, constant)}`];
      return { template, kind: 'linear', prompt, steps, solution: { coef, constant }, params };
    }
    case 'expr.distribute': {
      const prompt = `${lead(a)}(${lin(b)} ${plus(c)})`;
      const bx = b < 0 ? `(${lin(b)})` : lin(b);
      const steps = [`${prompt} = ${par(a)} × ${bx} + ${par(a)} × ${par(c)}`, `= ${linText(a * b, a * c)}`];
      return { template, kind: 'linear', prompt, steps, solution: { coef: a * b, constant: a * c }, params };
    }
    case 'expr.subst': {
      const n = params.n ?? 1;
      const form = params.form ?? 1;
      const expr = form === 2 ? `${lead(a)}x${sup2} ${plus(b)}` : form === 3 ? `${fmt(a)} ${xTerm(-b)}` : `${lin(a)} ${plus(b)}`;
      const prompt = `When x = ${fmt(n)}, find the value of ${expr}`;
      let answer: number;
      let steps: string[];
      // Số âm thay vào x luôn đặt trong ngoặc (負の数を代入するときはかっこをつける).
      if (form === 2) {
        answer = a * n * n + b;
        steps = [`${expr} = ${fmt(a)} × ${par(n)}${sup2} ${plus(b)}`, `= ${fmt(a)} × ${n * n} ${plus(b)}`, `= ${fmt(a * n * n)} ${plus(b)}`, `= ${fmt(answer)}`];
      } else if (form === 3) {
        answer = a - b * n;
        steps = [`${expr} = ${fmt(a)} ${M} ${par(b)} × ${par(n)}`, `= ${fmt(a)} ${plus(-b * n)}`, `= ${fmt(answer)}`];
      } else {
        answer = a * n + b;
        steps = [`${expr} = ${fmt(a)} × ${par(n)} ${plus(b)}`, `= ${fmt(a * n)} ${plus(b)}`, `= ${fmt(answer)}`];
      }
      return { template, kind: 'value', prompt, answer, steps, params };
    }
    case 'prop.direct': {
      const { p = 0, q = 1, r = 1 } = params;
      const k = p / q;
      const prompt = `y is proportional to x. When x = ${fmt(q)}, y = ${fmt(p)}. Find y when x = ${fmt(r)}.`;
      const steps = [`y = ax, so ${fmt(p)} = a × ${par(q)}`, `a = ${fmt(p)} ÷ ${par(q)} = ${fmt(k)}`, `y = ${fmt(k)} × ${par(r)} = ${fmt(k * r)}`];
      return { template, kind: 'value', prompt, answer: k * r, steps, params };
    }
    case 'sqrt.basic': {
      const n = params.n ?? 2;
      const form = params.form ?? 1;
      if (form === 3) {
        const prompt = `(√${n})${sup2}`;
        return { template, kind: 'value', prompt, answer: n, steps: [`${prompt} = √${n} × √${n} = √(${n} × ${n})`, `= √${n * n} = ${n}`], params };
      }
      const sq = n * n;
      if (form === 2) {
        const prompt = `${M}√${sq}`;
        return { template, kind: 'value', prompt, answer: -n, steps: [`√${sq} = ${n}`, `${prompt} = ${fmt(-n)}`], params };
      }
      const prompt = `√${sq}`;
      return { template, kind: 'value', prompt, answer: n, steps: [`${n} × ${n} = ${sq}`, `${prompt} = ${n}`], params };
    }
    case 'sqrt.calc': {
      const { m = 2, p = 2, q = 2 } = params;
      if (params.form === 2) {
        const A = m * p * p * q * q;
        const B = m * q * q;
        const prompt = `√${A} ÷ √${B}`;
        return { template, kind: 'value', prompt, answer: p, steps: [`${prompt} = √(${A} ÷ ${B}) = √${A / B}`, `√${A / B} = ${p}`], params };
      }
      const A = m * p * p;
      const B = m * q * q;
      const prompt = `√${A} × √${B}`;
      return { template, kind: 'value', prompt, answer: m * p * q, steps: [`${prompt} = √(${A} × ${B}) = √${A * B}`, `√${A * B} = ${m * p * q}`], params };
    }
    case 'sqrt.mix': {
      const { u = 2, v = 3, c = 0, d = 0 } = params;
      const A = u * u;
      const B = v * v;
      if (params.form === 3) {
        const answer = c * u - d * v;
        const prompt = `${c}√${A} ${M} ${d}√${B}`;
        return { template, kind: 'value', prompt, answer, steps: [`${prompt} = ${c} × ${u} ${M} ${d} × ${v}`, `= ${c * u} ${M} ${d * v}`, `= ${fmt(answer)}`], params };
      }
      if (params.form === 2) {
        const prompt = `√${A} ${M} √${B}`;
        return { template, kind: 'value', prompt, answer: u - v, steps: [`${prompt} = ${u} ${M} ${v}`, `= ${fmt(u - v)}`], params };
      }
      const prompt = `√${A} + √${B}`;
      return { template, kind: 'value', prompt, answer: u + v, steps: [`${prompt} = ${u} + ${v}`, `= ${u + v}`], params };
    }
    case 'expr.xy': {
      // 式の値 (CHU-04): số âm thay vào x, y luôn đặt trong ngoặc.
      const { x = 1, y = -1 } = params;
      const form = params.form ?? 1;
      const mono = (k: number, v: string) => (k === 1 ? v : k === -1 ? `${M}${v}` : `${fmt(k)}${v}`);
      let expr: string;
      let answer: number;
      let steps: string[];
      if (form === 3) {
        expr = mono(a, `x${sup2}y`);
        answer = a * x * x * y;
        steps = [`${expr} = ${fmt(a)} × ${par(x)}${sup2} × ${par(y)}`, `= ${fmt(a)} × ${x * x} × ${par(y)}`, `= ${fmt(answer)}`];
      } else if (form === 2) {
        expr = mono(a, 'xy');
        answer = a * x * y;
        steps = [`${expr} = ${fmt(a)} × ${par(x)} × ${par(y)}`, `= ${fmt(answer)}`];
      } else {
        expr = `${mono(a, 'x')} ${b < 0 ? M : '+'} ${mono(Math.abs(b), 'y')}`;
        answer = a * x + b * y;
        steps = [`${expr} = ${fmt(a)} × ${par(x)} ${b < 0 ? M : '+'} ${Math.abs(b)} × ${par(y)}`, `= ${fmt(a * x)} ${plus(b * y)}`, `= ${fmt(answer)}`];
      }
      return { template, kind: 'value', prompt: `When x = ${fmt(x)}, y = ${fmt(y)}, find the value of ${expr}`, answer, steps, params };
    }
    case 'func.linear': {
      // 一次関数 y = ax + b (CHU-04): giá trị tại x = n; 変化の割合 qua hai điểm; 切片 b qua hai điểm.
      const { n = 1, p = 1, q = 2 } = params;
      const form = params.form ?? 1;
      if (form === 1) {
        const answer = a * n + b;
        const prompt = `y = ${linText(a, b)}. Find y when x = ${fmt(n)}.`;
        return { template, kind: 'value', prompt, answer, steps: [`y = ${fmt(a)} × ${par(n)} ${plus(b)}`, `= ${fmt(a * n)} ${plus(b)}`, `= ${fmt(answer)}`], params };
      }
      const y1 = a * p + b;
      const y2 = a * q + b;
      const pts = `(${fmt(p)}, ${fmt(y1)}) and (${fmt(q)}, ${fmt(y2)})`;
      const rate = `(${fmt(y2)} ${M} ${par(y1)}) ÷ (${fmt(q)} ${M} ${par(p)})`;
      if (form === 2) {
        const prompt = `A linear function passes through ${pts}. Find the rate of change.`;
        const steps = [`rate of change = (increase in y) ÷ (increase in x)`, `= ${rate}`, `= ${fmt(y2 - y1)} ÷ ${q - p}`, `= ${fmt(a)}`];
        return { template, kind: 'value', prompt, answer: a, steps, params };
      }
      const prompt = `The line y = ax + b passes through ${pts}. Find b.`;
      const steps = [`a = ${rate} = ${fmt(a)}`, `${fmt(y1)} = ${fmt(a)} × ${par(p)} + b`, `b = ${fmt(y1)} ${plus(-a * p)}`, `b = ${fmt(b)}`];
      return { template, kind: 'value', prompt, answer: b, steps, params };
    }
    case 'prop.inverse': {
      const { p = 0, q = 1, r = 1 } = params;
      const k = p * q;
      const prompt = `y is inversely proportional to x. When x = ${fmt(q)}, y = ${fmt(p)}. Find y when x = ${fmt(r)}.`;
      const steps = [`y = a / x, so a = x × y`, `a = ${par(q)} × ${par(p)} = ${fmt(k)}`, `y = ${fmt(k)} ÷ ${par(r)} = ${fmt(k / r)}`];
      return { template, kind: 'value', prompt, answer: k / r, steps, params };
    }
  }
}

// ---------- sinh tham số theo tầng ----------
// Lấy mẫu lặp lại tới khi đạt điều kiện; nếu quá nhiều lần thì dùng đề dự phòng (luôn hợp lệ ở mọi tầng).
function sample(r: Rng, make: () => Params | null, fallback: Params): Params {
  for (let i = 0; i < 500; i++) {
    const p = make();
    if (p) return p;
  }
  return fallback;
}

const within = (L: number, ...xs: number[]) => xs.every((v) => Math.abs(v) <= L);

function paramsFor(template: Template, tier: Tier, r: Rng): Params {
  const L = TIER_LIMIT[tier];
  // Hệ số nhỏ hơn số hạng, giống sách giáo khoa: tầng 1 tối đa 5, tầng 2 tối đa 9, tầng 3 tối đa 12.
  const K = POW_LIMIT[tier];
  switch (template) {
    case 'neg.add':
    case 'neg.sub': {
      let a = nonZero(r, L);
      let b = nonZero(r, L);
      if (a > 0 && b > 0) b = -b; // luôn có số âm
      return { a, b };
    }
    case 'neg.mul': {
      const a = nonZero(r, Math.min(L, 12));
      let b = nonZero(r, Math.min(L, 12));
      if (a > 0 && b > 0) b = -b;
      return { a, b };
    }
    case 'neg.div':
      return sample(
        r,
        () => {
          const b = nonZero(r, Math.min(L, 12));
          const q = nonZero(r, Math.min(L, 12));
          const a = b * q;
          if (Math.abs(b) < 2 || !within(L, a) || (a > 0 && b > 0)) return null;
          return { a, b };
        },
        { a: 8, b: -2 },
      );
    case 'neg.order':
      return sample(
        r,
        () => {
          const a = nonZero(r, L);
          const b = -r.int(1, Math.min(L, 12));
          const c = nonZero(r, Math.min(L, 12));
          if (Math.abs(c) < 2) return null;
          return { a, b, c };
        },
        { a: 2, b: -3, c: 4 },
      );
    case 'neg.pow': {
      const a = r.int(2, K);
      const paren = r.next() < 0.5 ? 1 : 0;
      const m = r.next() < 0.4 ? 1 : nonZero(r, Math.min(K, 5));
      return { a, paren, m };
    }
    case 'eq.basic':
      return sample(
        r,
        () => {
          const a = tier === 3 ? nonZero(r, K) : r.int(2, K);
          const x = nonZero(r, Math.min(L, 12));
          const b = nonZero(r, L);
          const d = a * x + b;
          if (Math.abs(a) < 2 || d === 0 || !within(L, d)) return null;
          return { a, b, c: 0, d };
        },
        { a: 4, b: 3, c: 0, d: -9 },
      );
    case 'eq.both':
      return sample(
        r,
        () => {
          const a = tier === 3 ? nonZero(r, K) : r.int(1, K);
          const c = tier === 3 ? nonZero(r, K) : r.int(1, K);
          const x = nonZero(r, Math.min(L, 12));
          const b = nonZero(r, L);
          const d = (a - c) * x + b;
          if (a === c || d === 0 || !within(L, d)) return null;
          return { a, b, c, d };
        },
        { a: 3, b: -5, c: 1, d: 7 },
      );
    case 'eq.paren':
      return sample(
        r,
        () => {
          const a = tier === 3 ? nonZero(r, K) : r.int(2, K);
          const b = nonZero(r, Math.min(L, 12));
          const x = nonZero(r, Math.min(L, 12));
          const c = a * (x + b);
          if (Math.abs(a) < 2 || c === 0 || !within(L, b, c)) return null;
          return { a, b, c };
        },
        { a: 3, b: 2, c: 21 },
      );
    case 'expr.simplify':
      return sample(
        r,
        () => {
          const a = nonZero(r, K);
          const c = nonZero(r, K);
          if (a + c === 0) return null;
          return { a, b: nonZero(r, L), c, d: nonZero(r, L) };
        },
        { a: 3, b: 4, c: -5, d: 2 },
      );
    case 'expr.distribute':
      return sample(
        r,
        () => {
          const a = nonZero(r, K);
          if (a === 1) return null;
          return { a, b: nonZero(r, K), c: nonZero(r, L) };
        },
        { a: 3, b: 2, c: -4 },
      );
    case 'expr.subst': {
      // Tầng 1, 2: ax + b. Tầng 3: ax² + b (|n| ≤ 12) hoặc a − bx.
      const n = nonZero(r, Math.min(L, 12));
      if (tier < 3) return { a: nonZero(r, K), b: nonZero(r, L), n, form: 1 };
      if (r.next() < 0.5) return { a: nonZero(r, 5), b: nonZero(r, L), n: nonZero(r, 9), form: 2 };
      return { a: nonZero(r, L), b: r.int(2, K), n, form: 3 };
    }
    case 'prop.direct':
      return sample(
        r,
        () => {
          const a = nonZero(r, K);
          const q = nonZero(r, L);
          const p = a * q;
          const x = nonZero(r, L);
          if (Math.abs(a) < 2 || x === q || !within(L, p)) return null;
          return { p, q, r: x };
        },
        { p: 6, q: 2, r: 3 },
      );
    case 'sqrt.basic': {
      const form = r.int(1, 3);
      return form === 3 ? { n: r.int(2, FREE_RADICAND[tier]), form } : { n: r.int(2, ROOT_MAX[tier]), form };
    }
    case 'sqrt.calc': {
      const L = RADICAND_LIMIT[tier];
      const F = SQRT_FACTOR[tier];
      return sample(
        r,
        () => {
          const m = SQRT_M[r.int(0, SQRT_M.length - 1)];
          const form = r.next() < 0.5 ? 1 : 2;
          const q = r.int(1, F);
          const p = form === 1 ? r.int(1, F) : r.int(2, F);
          if (form === 1 && (p === q || m * p * p > L || m * q * q > L)) return null;
          if (form === 2 && m * p * p * q * q > L) return null;
          return { m, p, q, form };
        },
        { m: 2, p: 2, q: 3, form: 1 },
      );
    }
    case 'sqrt.mix': {
      const form = tier === 1 ? r.int(1, 2) : r.int(1, 3);
      return sample(
        r,
        () => {
          const u = r.int(2, ROOT_MAX[tier]);
          const v = r.int(2, ROOT_MAX[tier]);
          if (u === v) return null;
          if (form < 3) return { u, v, c: 0, d: 0, form };
          const c = r.int(2, SQRT_COEF[tier]);
          const d = r.int(2, SQRT_COEF[tier]);
          if (c * u === d * v) return null;
          return { u, v, c, d, form };
        },
        { u: 4, v: 3, c: 2, d: 3, form: 3 },
      );
    }
    case 'expr.xy': {
      // Tầng 1: ax + by; tầng 2 thêm axy; tầng 3 thêm ax²y (|x| ≤ 5). Luôn có ít nhất một số âm trong x, y.
      const form = tier === 1 ? 1 : r.int(1, tier);
      const a = nonZero(r, K);
      const x = nonZero(r, form === 3 ? 5 : Math.min(L, 12));
      let y = nonZero(r, Math.min(L, form === 3 ? 9 : 12));
      if (x > 0 && y > 0) y = -y;
      return form === 1 ? { a, b: nonZero(r, K), x, y, form } : { a, x, y, form };
    }
    case 'func.linear': {
      // Tầng 1: dạng 1, 2; tầng 2, 3 thêm dạng 3 (切片).
      const form = tier === 1 ? r.int(1, 2) : r.int(1, 3);
      if (form === 1) return { a: nonZero(r, K), b: nonZero(r, L), n: nonZero(r, Math.min(L, 12)), form };
      return sample(
        r,
        () => {
          const a = nonZero(r, K);
          const b = nonZero(r, L);
          const p = nonZero(r, Math.min(L, 12));
          const q = nonZero(r, Math.min(L, 12));
          if (p >= q || !within(L, a * p + b, a * q + b)) return null;
          return { a, b, p, q, form };
        },
        { a: 2, b: 1, p: 1, q: 3, form },
      );
    }
    case 'prop.inverse':
      return sample(
        r,
        () => {
          const q = nonZero(r, L);
          const p = nonZero(r, L);
          const x = nonZero(r, L);
          // a = p·q phải chia hết cho r để đáp số nguyên.
          if (x === q || (p * q) % x !== 0 || Math.abs(x) < 2) return null;
          return { p, q, r: x };
        },
        { p: 6, q: 2, r: 3 },
      );
  }
}

export function generate(template: Template, tier: Tier, seed: number): Problem {
  const r = rng(seed * 31 + TEMPLATES.indexOf(template) * 7919 + tier);
  return { ...makeProblem(template, paramsFor(template, tier, r)), tier, seed };
}

export const isTemplate = (t: unknown): t is Template => typeof t === 'string' && (TEMPLATES as readonly string[]).includes(t);
