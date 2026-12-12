// Mẫu đề toán 中1 (MTH-01, MTH-02): 正負の数 và 一次方程式.
// Đề sinh từ (mẫu, tầng, seed) nên tái tạo được; lời giải mẫu viết theo cách trình bày của sách giáo khoa Nhật.
import { rng, nonZero, type Rng } from './rng.ts';

export const TEMPLATES = ['neg.add', 'neg.sub', 'neg.mul', 'neg.div', 'neg.order', 'neg.pow', 'eq.basic', 'eq.both', 'eq.paren'] as const;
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
export type Problem = (ValueProblem | EquationProblem) & { tier?: Tier; seed?: number };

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
};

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
  }
}

export function generate(template: Template, tier: Tier, seed: number): Problem {
  const r = rng(seed * 31 + TEMPLATES.indexOf(template) * 7919 + tier);
  return { ...makeProblem(template, paramsFor(template, tier, r)), tier, seed };
}

export const isTemplate = (t: unknown): t is Template => typeof t === 'string' && (TEMPLATES as readonly string[]).includes(t);
