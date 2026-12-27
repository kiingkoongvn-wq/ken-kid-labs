// Mẫu đề toán 中1 (MTH-01, MTH-02, MTH-12, MTH-13): 正負の数, 文字の式, 一次方程式 và 比例と反比例; thêm 平方根 (SQR-01..04)
// và hai dạng 中2: 式の値 với x, y và 一次関数 (CHU-01..04).
// Đề sinh từ (mẫu, tầng, seed) nên tái tạo được; lời giải mẫu viết theo cách trình bày của sách giáo khoa Nhật.
import { rng, nonZero, type Rng } from './rng.ts';
import { ELEMENTARY_NAMES, MATH_SKILLS, elementaryMath, type ElementarySkill } from './elementary.ts';

// Mẫu mới thêm vào cuối: vị trí trong mảng là một phần của seed, đổi thứ tự sẽ đổi đề của mẫu cũ.
const JUNIOR = [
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
  // Mùa 2 (MHA-12): chỉ có tầng 2–4.
  'neg.mix',
  'sqrt.simplify',
] as const;
type Junior = (typeof JUNIOR)[number];
// Dạng tiểu học 小1–小6 (LVL-05) đứng sau các dạng 中学.
export const ELEMENTARY: readonly ElementarySkill[] = Object.values(MATH_SKILLS).flat();
export type Template = Junior | ElementarySkill;
export const TEMPLATES: readonly Template[] = [...JUNIOR, ...ELEMENTARY];
const isElementary = (t: Template): t is ElementarySkill => (ELEMENTARY as readonly string[]).includes(t);
export type Tier = 1 | 2 | 3 | 4;
// Mẫu của mùa 1 chỉ có ba tầng.
type BaseTier = 1 | 2 | 3;
export type Params = Record<string, number>;

// Đáp số không nguyên (MHA-16): phân số tối giản để chấm chính xác; `text` là cách viết đáp số trong lời giải.
export type Exact = { n: number; d: number };
export type ValueProblem = { template: Template; kind: 'value'; prompt: string; steps: string[]; answer: number; params: Params; exact?: Exact; text?: string };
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
// 平方根 dạng coef√rad + constant, nhập vào khung □√□ + □ (MHA-17).
export type RootProblem = { template: Template; kind: 'root'; prompt: string; steps: string[]; solution: { coef: number; rad: number; constant: number }; params: Params };
// Bài tiểu học (LVL-07): chọn một trong bốn; answer là vị trí của lựa chọn đúng.
export type ChoiceProblem = { template: ElementarySkill; kind: 'choice'; prompt: string; steps: string[]; choices: string[]; answer: number; params: Params };
export type Problem = (ValueProblem | EquationProblem | LinearProblem | RootProblem | ChoiceProblem) & { tier?: Tier; seed?: number };

// Tên dạng hiển thị: tiếng Anh kèm thuật ngữ Nhật.
const JUNIOR_INFO: Record<Junior, { en: string; ja: string }> = {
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
  'neg.mix': { en: 'Signed numbers challenge', ja: '正負の数の総合問題' },
  'sqrt.simplify': { en: 'Square roots challenge', ja: '平方根の計算（√を簡単にする）' },
};
// "Rounding がい数" → tên tiếng Anh và thuật ngữ Nhật.
const split = (name: string) => {
  const at = name.search(/[^\x20-\x7e]|3つ|1000ま/);
  return { en: name.slice(0, at).trim(), ja: name.slice(at) };
};
export const TEMPLATE_INFO = { ...JUNIOR_INFO, ...Object.fromEntries(ELEMENTARY.map((t) => [t, split(ELEMENTARY_NAMES[t])])) } as Record<Template, { en: string; ja: string }>;

// Khoảng tầng của từng mẫu (MHA-12).
const SEASON2: readonly Template[] = ['neg.mix', 'sqrt.simplify'];
export const tierRange = (t: Template): [Tier, Tier] => (SEASON2.includes(t) ? [2, 4] : [1, 3]);

// 平方根 (SQR-03): số lớn nhất dưới dấu căn theo tầng; căn nhỏ nhất của sqrt.mix và hệ số c, d tối đa theo tầng.
export const RADICAND_LIMIT: Record<BaseTier, number> = { 1: 144, 2: 400, 3: 900 };
const ROOT_MAX: Record<BaseTier, number> = { 1: 12, 2: 20, 3: 30 };
const SQRT_COEF: Record<BaseTier, number> = { 1: 5, 2: 9, 3: 12 };
const SQRT_FACTOR: Record<BaseTier, number> = { 1: 3, 2: 5, 3: 8 };
const FREE_RADICAND: Record<BaseTier, number> = { 1: 30, 2: 100, 3: 500 };
// Số nhân chung m không phải số chính phương (không chứa bình phương): √(m·p²) không khai được.
const SQRT_M = [2, 3, 5, 6, 7, 10, 11, 13];

export const TIER_LIMIT: Record<BaseTier, number> = { 1: 9, 2: 20, 3: 50 };
export const POW_LIMIT: Record<BaseTier, number> = { 1: 5, 2: 9, 3: 12 };
export const TIER_NAME: Record<Tier, string> = { 1: '基本', 2: '標準', 3: '応用', 4: '発展' };

// ---------- định dạng ----------
const M = '−'; // dấu trừ in ấn
export const fmt = (n: number) => (n < 0 ? `${M}${-n}` : `${n}`);
const sgn = (n: number) => (n < 0 ? `(${M}${-n})` : `(+${n})`);
const par = (n: number) => (n < 0 ? `(${M}${-n})` : `${n}`);
const lin = (a: number) => (a === 1 ? 'x' : a === -1 ? `${M}x` : `${fmt(a)}x`);
const absLin = (a: number) => (Math.abs(a) === 1 ? 'x' : `${Math.abs(a)}x`);
const plus = (n: number) => (n < 0 ? `${M} ${-n}` : `+ ${n}`);
const sup2 = '²';
const sup3 = '³';
// Hạng tử chứa x đứng sau một hạng tử khác: "+ 3x", "− x".
const xTerm = (k: number) => `${k < 0 ? M : '+'} ${absLin(k)}`;
// Biểu thức kx + c viết gọn (c = 0 thì bỏ hằng số).
export const linText = (k: number, c: number) => (c === 0 ? lin(k) : `${lin(k)} ${plus(c)}`);
// Hệ số đứng trước ngoặc: 1 thì bỏ, −1 thì chỉ còn dấu.
const lead = (a: number) => (a === 1 ? '' : a === -1 ? M : fmt(a));

const gcd = (a: number, b: number): number => (b === 0 ? Math.abs(a) : gcd(b, a % b));
const reduce = (n: number, d: number): Exact => {
  const g = gcd(n, d) || 1;
  return { n: n / g, d: d / g };
};
const fracText = ({ n, d }: Exact) => (d === 1 ? fmt(n) : `${n < 0 ? M : ''}${Math.abs(n)}/${d}`);
// Số thập phân một chữ số, lưu bằng phần mười để params luôn nguyên.
const tenths = (n: number) => `${n < 0 ? M : ''}${Math.floor(Math.abs(n) / 10)}${n % 10 === 0 ? '' : `.${Math.abs(n) % 10}`}`;
const parText = (s: string) => (s.startsWith(M) ? `(${s})` : s);
const rootTerm = (coef: number, rad: number) => `${coef === 1 ? '' : coef === -1 ? M : fmt(coef)}√${rad}`;
// Số nguyên đứng trước khi có số hạng dương: 4 + 2√3; ngược lại căn đứng trước: 2√3 − 2.
const rootText = ({ coef, rad, constant }: { coef: number; rad: number; constant: number }) =>
  constant === 0 ? rootTerm(coef, rad) : constant > 0 ? `${constant} ${coef < 0 ? M : '+'} ${rootTerm(Math.abs(coef), rad)}` : `${rootTerm(coef, rad)} ${plus(constant)}`;

// Đáp số viết như trong sách, dùng cho lời giải và khi bé trả lời sai.
export function answerText(p: Problem): string {
  if (p.kind === 'value') return p.text ?? fmt(p.answer);
  if (p.kind === 'root') return rootText(p.solution);
  if (p.kind === 'choice') return p.choices[p.answer];
  return p.kind === 'linear' ? linText(p.solution.coef, p.solution.constant) : `x = ${fmt(p.solution.x)}`;
}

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
export function makeProblem(template: Junior, params: Params): Problem {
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
    case 'neg.mix':
      return negMix(params);
    case 'sqrt.simplify':
      return sqrtSimplify(params);
    case 'prop.inverse': {
      const { p = 0, q = 1, r = 1 } = params;
      const k = p * q;
      const prompt = `y is inversely proportional to x. When x = ${fmt(q)}, y = ${fmt(p)}. Find y when x = ${fmt(r)}.`;
      const steps = [`y = a / x, so a = x × y`, `a = ${par(q)} × ${par(p)} = ${fmt(k)}`, `y = ${fmt(k)} ÷ ${par(r)} = ${fmt(k / r)}`];
      return { template, kind: 'value', prompt, answer: k / r, steps, params };
    }
  }
}

// ---------- mùa 2: 正負の数の総合問題 (MHA-13) ----------
const CITIES = ['Sapporo', 'Asahikawa', 'Aomori', 'Nagano'];

function negMix(params: Params): Problem {
  const template = 'neg.mix' as const;
  const { form = 1, a = 0, b = 0, c = 0, d = 0, e = 0, m = 0, k = 0 } = params;
  const value = (prompt: string, answer: number, steps: string[]): Problem => ({ template, kind: 'value', prompt, answer, steps, params });
  const exact = (prompt: string, x: Exact, text: string, steps: string[]): Problem => ({ template, kind: 'value', prompt, answer: x.n / x.d, exact: x, text, steps, params });
  switch (form) {
    case 2: {
      const prompt = `${tenths(a)} + ${parText(tenths(b))} ${M} ${parText(tenths(c))}`;
      const sum = a + b - c;
      const t = tenths(sum);
      const second = c < 0 ? `+ ${tenths(-c)}` : `${M} ${tenths(c)}`;
      return exact(prompt, reduce(sum, 10), t, [`${prompt} = ${tenths(a)} ${b < 0 ? M : '+'} ${tenths(Math.abs(b))} ${second}`, `= ${tenths(a + b)} ${second}`, `= ${t}`]);
    }
    case 3: {
      const frac = (n: number, q: number) => (n < 0 ? `(${M}${-n}/${q})` : `${n}/${q}`);
      const prompt = `${frac(a, b)} + ${frac(c, d)}`;
      const lcm = (b * d) / gcd(b, d);
      const x = (a * lcm) / b;
      const y = (c * lcm) / d;
      const r = reduce(x + y, lcm);
      const raw = `${x + y < 0 ? M : ''}${Math.abs(x + y)}/${lcm}`;
      const steps = [`${prompt} = ${frac(x, lcm)} + ${frac(y, lcm)}`, `= ${raw}`];
      if (raw !== fracText(r)) steps.push(`= ${fracText(r)}`);
      return exact(prompt, r, fracText(r), steps);
    }
    case 4: {
      const prompt = `${par(a)} ÷ ${par(b)} × ${par(c)}`;
      return value(prompt, (a / b) * c, [`${prompt} = ${par(a / b)} × ${par(c)}`, `= ${fmt((a / b) * c)}`]);
    }
    case 5: {
      const prompt = `${M}${a}${sup2} + (${M}${b})${sup2}`;
      return value(prompt, b * b - a * a, [`${prompt} = ${M}${a * a} + ${b * b}`, `= ${fmt(b * b - a * a)}`]);
    }
    case 6: {
      const prompt = `(${M}${a})${sup3} ${M} (${M}${b})${sup2}`;
      const r = -(a ** 3) - b * b;
      return value(prompt, r, [`${prompt} = ${M}${a ** 3} ${M} ${b * b}`, `= ${fmt(r)}`]);
    }
    case 7: {
      const prompt = `In ${CITIES[k] ?? CITIES[0]} it is ${fmt(a)} °C at 6 a.m. By noon it goes up ${b} °C, then by 9 p.m. it goes down ${c} °C. What is the temperature (°C) at 9 p.m.?`;
      return value(prompt, a + b - c, [`${par(a)} + ${b} ${M} ${c}`, `= ${fmt(a + b)} ${M} ${c}`, `= ${fmt(a + b - c)}`]);
    }
    case 8: {
      const diffs = [a, b, c, d, e];
      const sum = diffs.reduce((x, y) => x + y, 0);
      const list = diffs.map((x) => (x > 0 ? `+${x}` : fmt(x))).join(', ');
      const prompt = `Five test scores are written as the difference from ${m} points: ${list}. What is the average score?`;
      return value(prompt, m + sum / 5, [`Average difference: (${list}) → total ${fmt(sum)}, and ${par(sum)} ÷ 5 = ${fmt(sum / 5)}`, `Average score: ${m} ${plus(sum / 5)}`, `= ${m + sum / 5}`]);
    }
    default: {
      const prompt = `${par(a)} + ${par(b)} ${M} ${par(c)} ${M} ${par(d)}`;
      const r = a + b - c - d;
      return value(prompt, r, [`${prompt} = ${fmt(a)} ${plus(b)} ${plus(-c)} ${plus(-d)}`, `= ${fmt(a + b)} ${plus(-c - d)}`, `= ${fmt(r)}`]);
    }
  }
}

// ---------- mùa 2: 平方根の計算 (MHA-14) ----------
function sqrtSimplify(params: Params): Problem {
  const template = 'sqrt.simplify' as const;
  const { form = 1, m = 2, p = 1, q = 1, k = 3, s = 1, a = 2, b = 1, c = 1 } = params;
  const root = (prompt: string, coef: number, rad: number, constant: number, steps: string[]): Problem => ({ template, kind: 'root', prompt, solution: { coef, rad, constant }, steps, params });
  const value = (prompt: string, answer: number, steps: string[]): Problem => ({ template, kind: 'value', prompt, answer, steps, params });
  const op = s < 0 ? M : '+';
  switch (form) {
    case 3: {
      const prompt = `√${m} × (√${m * k} ${op} √${m})`;
      const end = { coef: m, rad: k, constant: s * m };
      return root(prompt, m, k, s * m, [`${prompt} = √${m * m * k} ${op} √${m * m}`, `√${m * m * k} = ${m}√${k} and √${m * m} = ${m}`, `= ${rootText(end)}`]);
    }
    case 4: {
      const prompt = `${m * c} ÷ √${m}`;
      return root(prompt, c, m, 0, [`${prompt} = (${m * c} × √${m}) ÷ (√${m} × √${m})`, `= ${m * c}√${m} ÷ ${m}`, `= ${rootTerm(c, m)}`]);
    }
    case 5: {
      const prompt = `(√${a} + ${b})(√${a} ${M} ${b})`;
      return value(prompt, a - b * b, [`(x + y)(x ${M} y) = x${sup2} ${M} y${sup2}`, `${prompt} = (√${a})${sup2} ${M} ${b}${sup2} = ${a} ${M} ${b * b}`, `= ${fmt(a - b * b)}`]);
    }
    case 6: {
      const prompt = `(√${a} ${op} ${b})${sup2}`;
      const end = { coef: s * 2 * b, rad: a, constant: a + b * b };
      return root(prompt, end.coef, a, end.constant, [`(x ${op} y)${sup2} = x${sup2} ${op} 2xy + y${sup2}`, `${prompt} = ${a} ${op} 2 × ${b} × √${a} + ${b * b}`, `= ${rootText(end)}`]);
    }
    case 7: {
      let n = Math.floor(Math.sqrt(a));
      if (n * n === a) n -= 1;
      const prompt = `What is the largest whole number n with n < √${a}?`;
      return value(prompt, n, [`${n}${sup2} = ${n * n} and ${n + 1}${sup2} = ${(n + 1) * (n + 1)}`, (n + 1) ** 2 === a ? `${a} is not less than ${a}, so n = ${n}` : `${n * n} < ${a} < ${(n + 1) * (n + 1)}, so n = ${n}`]);
    }
    default: {
      const minus = form === 2;
      const prompt = `√${m * p * p} ${minus ? M : '+'} √${m * q * q}`;
      const coef = minus ? p - q : p + q;
      return root(prompt, coef, m, 0, [`√${m * p * p} = ${rootTerm(p, m)} and √${m * q * q} = ${rootTerm(q, m)}`, `= (${p} ${minus ? M : '+'} ${q})√${m}`, `= ${rootTerm(coef, m)}`]);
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

// Tham số của neg.mix và sqrt.simplify (MHA-13, MHA-14): tầng 2, 3, 4 có các dạng bài khác nhau.
const pick = <T,>(r: Rng, xs: readonly T[]): T => xs[r.int(0, xs.length - 1)];

function negMixParams(tier: Tier, r: Rng): Params {
  if (tier <= 2) {
    if (r.next() < 0.5) return { form: 1, a: -r.int(2, 15), b: nonZero(r, 15), c: -r.int(2, 12), d: r.int(2, 15) };
    const dec = () => {
      const v = nonZero(r, 69);
      return v % 10 === 0 ? v + 3 : v;
    };
    return { form: 2, a: dec(), b: dec(), c: -Math.abs(dec()) };
  }
  if (tier === 3) {
    const form = r.int(3, 6);
    if (form === 3)
      return sample(
        r,
        () => {
          const [b, d] = [pick(r, [2, 3, 4, 5, 6, 8]), pick(r, [2, 3, 4, 5, 6, 8])];
          const [a, c] = [nonZero(r, b - 1), nonZero(r, d - 1)];
          if (b === d || (a > 0 && c > 0) || gcd(a, b) !== 1 || gcd(c, d) !== 1 || a * d + c * b === 0) return null;
          return { form, a, b, c, d };
        },
        { form, a: -2, b: 3, c: 3, d: 4 },
      );
    if (form === 4) {
      const b = nonZero(r, 9);
      const div = Math.abs(b) < 2 ? 3 : b;
      const c = nonZero(r, 9);
      return { form, a: -Math.abs(div) * r.int(2, 9), b: div, c: Math.abs(c) < 2 ? -2 : c };
    }
    return form === 5 ? { form, a: r.int(2, 9), b: r.int(2, 9) } : { form, a: r.int(2, 5), b: r.int(2, 9) };
  }
  if (r.next() < 0.5) return { form: 7, a: -r.int(1, 12), b: r.int(3, 14), c: r.int(2, 15), k: r.int(0, CITIES.length - 1) };
  return sample(
    r,
    () => {
      const [a, b, c, d] = [nonZero(r, 12), nonZero(r, 12), nonZero(r, 12), nonZero(r, 12)];
      const e = nonZero(r, 12);
      const sum = a + b + c + d + e;
      if (sum % 5 !== 0 || sum === 0) return null;
      return { form: 8, m: pick(r, [60, 65, 70, 75, 80]), a, b, c, d, e };
    },
    { form: 8, m: 70, a: 6, b: -3, c: 9, d: -8, e: 1 },
  );
}

const SQUARE_FREE = [2, 3, 5, 6, 7];

function sqrtSimplifyParams(tier: Tier, r: Rng): Params {
  if (tier <= 2) {
    const form = r.int(1, 2);
    const m = pick(r, SQUARE_FREE);
    const p = r.int(2, 7);
    const q = r.int(2, 7);
    if (form === 1) return { form, m, p, q };
    return p === q ? { form, m, p: p + 1, q } : { form, m, p: Math.max(p, q), q: Math.min(p, q) };
  }
  if (tier === 3) {
    if (r.next() < 0.5) return { form: 4, m: pick(r, SQUARE_FREE), c: r.int(2, 9) };
    // m và k nguyên tố cùng nhau để √(mk) không khai được trước khi nhân.
    return sample(
      r,
      () => {
        const [m, k] = [pick(r, SQUARE_FREE), pick(r, SQUARE_FREE)];
        return gcd(m, k) === 1 ? { form: 3, m, k, s: r.next() < 0.5 ? 1 : -1 } : null;
      },
      { form: 3, m: 2, k: 3, s: -1 },
    );
  }
  const form = r.int(5, 7);
  if (form === 7) return { form, a: r.int(5, 399) };
  const a = pick(r, [2, 3, 5, 6, 7, 10, 11, 13]);
  const b = r.int(1, 6);
  return form === 5 ? { form, a, b } : { form, a, b, s: r.next() < 0.5 ? 1 : -1 };
}

function paramsFor(template: Junior, level: Tier, r: Rng): Params {
  if (template === 'neg.mix') return negMixParams(level, r);
  if (template === 'sqrt.simplify') return sqrtSimplifyParams(level, r);
  const tier = Math.min(level, 3) as BaseTier;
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
  if (isElementary(template)) {
    const { prompt, choices, answer, why } = elementaryMath(template, Math.min(tier, 3) as BaseTier, r);
    return { template, kind: 'choice', prompt, choices, answer, steps: why, params: {}, tier, seed };
  }
  return { ...makeProblem(template, paramsFor(template, tier, r)), tier, seed };
}

export const isTemplate = (t: unknown): t is Template => (TEMPLATES as readonly unknown[]).includes(t);
