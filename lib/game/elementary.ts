// Toán 小4–小6 cho bản đồ Brain Battle (specs/ban-do.md, MAP-08): tự sinh số, 4 lựa chọn, đề tiếng Anh kèm thuật ngữ Nhật.
// Số thập phân luôn tính bằng số nguyên (phần mười, phần trăm) rồi mới đổi ra chữ, để không có sai số.
import type { Rng } from './rng.ts';
import { shuffle } from './science.ts';

export type Grade = 4 | 5 | 6;
type Level = 1 | 2 | 3;
export type MathQuestion = { subject: 'math'; skill: string; prompt: string; choices: string[]; answer: number; why: string[] };

const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
const lcm = (a: number, b: number) => (a * b) / gcd(a, b);
const comma = (n: number) => String(n).replace(/\B(?=(\d{3})+$)/g, ',');
// n là số nguyên theo đơn vị nhỏ nhất: dec(135, 100) → "1.35", dec(120, 100) → "1.2".
const dec = (n: number, unit: number) => {
  const digits = String(unit).length - 1;
  const s = String(n).padStart(digits + 1, '0');
  const tail = digits ? s.slice(-digits).replace(/0+$/, '') : '';
  return `${comma(Number(digits ? s.slice(0, -digits) : s))}${tail ? `.${tail}` : ''}`;
};

// Bốn lựa chọn khác giá trị: đáp án và ba số sai thường gặp; thiếu thì thêm số gần đáp án. step: bước nhảy khi thêm.
function numbers(r: Rng, right: number, wrong: number[], show: (n: number) => string, step = 1) {
  const all = [right];
  const near = shuffle(r, [1, -1, 2, -2, 3, -3, 4, 5]).map((k) => right + k * step);
  for (const n of [...shuffle(r, wrong), ...near]) if (all.length < 4 && Number.isInteger(n) && n > 0 && !all.includes(n)) all.push(n);
  const mixed = shuffle(r, all);
  return { choices: mixed.map(show), answer: mixed.indexOf(right) };
}
const plain = (n: number) => comma(n);
const unit = (u: string) => (n: number) => `${comma(n)} ${u}`;

type Fraction = [number, number];
const simple = ([a, b]: Fraction): Fraction => [a / gcd(a, b), b / gcd(a, b)];
const frac = ([a, b]: Fraction) => (b === 1 ? String(a) : `${a}/${b}`);
// Dòng cuối của lời giải: đã tối giản sẵn thì không viết "1/12 = 1/12".
const reduced = (top: Fraction, right: Fraction) => (top[1] === right[1] ? frac(right) : `${top[0]}/${top[1]} = ${frac(right)}`);
const equal = (a: Fraction, b: Fraction) => a[0] * b[1] === b[0] * a[1];
function fractions(r: Rng, right: Fraction, wrong: Fraction[]) {
  const all = [right];
  const [a, b] = right;
  const near = ([[a + 1, b], [a, b + 1], [a + 2, b], [a, b + 2], [a + 3, b]] as Fraction[]);
  for (const f of [...shuffle(r, wrong), ...near]) if (all.length < 4 && f[0] > 0 && f[1] > 0 && !all.some((x) => equal(x, f))) all.push(f);
  const mixed = shuffle(r, all);
  return { choices: mixed.map(frac), answer: mixed.indexOf(right) };
}

type Made = { prompt: string; choices: string[]; answer: number; why: string[] };
type Make = (level: Level, r: Rng) => Made;

const PLACES = [['ten', 10], ['hundred', 100], ['thousand', 1000]] as const;
const properNumerator = (r: Rng, b: number): number => {
  let a: number;
  do a = r.int(1, b - 1);
  while (gcd(a, b) > 1);
  return a;
};

const G4: Record<string, Make> = {
  g4_division: (level, r) => {
    if (level < 3) {
      const b = r.int(level === 1 ? 2 : 3, 9);
      const q = level === 1 ? r.int(11, 24) : r.int(31, 98);
      return { prompt: `${b * q} ÷ ${b} = ? (わり算)`, ...numbers(r, q, [q + 10, q - 10, q + 1, q - 1], plain), why: [`${b} × ${q} = ${b * q}`, `${b * q} ÷ ${b} = ${q}`] };
    }
    const b = r.int(12, 29);
    const q = r.int(3, 9);
    const rest = r.int(1, b - 1);
    return { prompt: `Find the remainder (あまり): ${b * q + rest} ÷ ${b}`, ...numbers(r, rest, [b - rest, q, rest + 10, rest - 10], plain), why: [`${b} × ${q} = ${b * q}`, `${b * q + rest} − ${b * q} = ${rest}`] };
  },
  g4_round: (level, r) => {
    const [name, place] = PLACES[level - 1];
    const n = [r.int(12, 98) * 10, r.int(12, 98) * 100, r.int(12, 98) * 1000][level - 1] + r.int(1, place - 1);
    const down = Math.floor(n / place) * place;
    const right = Math.floor((n + place / 2) / place) * place;
    const digit = Math.floor((n % place) / (place / 10));
    return {
      prompt: `Round ${comma(n)} to the nearest ${name}. (四捨五入)`,
      ...numbers(r, right, [right === down ? down + place : down, down - place, down + 2 * place], plain, place),
      why: [`The next digit is ${digit}. 0 to 4: round down. 5 to 9: round up.`, `${comma(n)} → ${comma(right)}`],
    };
  },
  g4_decimal: (level, r) => {
    if (level === 3) {
      const b = r.int(2, 9);
      const q = r.int(11, 49);
      const right = q % 10 ? q : q + 1;
      return { prompt: `${dec(b * right, 10)} ÷ ${b} = ? (小数)`, ...numbers(r, right, [right * 10, right + 10, right - 10], (n) => dec(n, 10)), why: [`${b * right} ÷ ${b} = ${right}`, `Put the decimal point back: ${dec(right, 10)}`] };
    }
    const u = level === 1 ? 10 : 100;
    const a = level === 1 ? r.int(2, 9) : r.int(11, 29) * 5;
    const b = r.int(level === 1 ? 3 : 2, 9);
    return { prompt: `${dec(a, u)} × ${b} = ? (小数)`, ...numbers(r, a * b, [a * b * 10, a * b + b, a * b + u, a * b - b], (n) => dec(n, u)), why: [`${a} × ${b} = ${a * b}`, `Put the decimal point back: ${dec(a * b, u)}`] };
  },
  g4_fraction: (level, r) => {
    const d = r.pick([5, 7, 9, 11]);
    const show = (n: number) => `${n}/${d}`;
    if (level === 1) {
      const a = r.int(1, d - 3);
      const b = r.int(1, d - 1 - a);
      return { prompt: `${a}/${d} + ${b}/${d} = ? (分数)`, ...fractionsOver(r, a + b, d, [[a + b, 2 * d], [Math.abs(a - b) || a + b + 1, d]]), why: ['The bottom number (分母) is the same, so add the top numbers (分子).', `${a} + ${b} = ${a + b}, so the answer is ${show(a + b)}`] };
    }
    const a = r.int(3, d - 1);
    const b = level === 2 ? r.int(1, a - 2) : r.int(d - a + 1, d - 1);
    if (level === 2) return { prompt: `${a}/${d} − ${b}/${d} = ? (分数)`, ...fractionsOver(r, a - b, d, [[a + b, d], [a, d + b]]), why: ['The bottom number (分母) is the same, so subtract the top numbers (分子).', `${a} − ${b} = ${a - b}, so the answer is ${show(a - b)}`] };
    let c = r.int(1, a + b - 2);
    if ((a + b - c) % d === 0) c = c > 1 ? c - 1 : c + 1;
    const n = a + b - c;
    return { prompt: `${a}/${d} + ${b}/${d} − ${c}/${d} = ? (分数)`, ...fractionsOver(r, n, d, [[a + b + c, d], [n, 3 * d]]), why: ['The bottom number (分母) stays the same.', `${a} + ${b} − ${c} = ${n}, so the answer is ${show(n)}`] };
  },
  g4_area: (level, r) => {
    const a = r.int(4, 15);
    let b = r.int(3, 12);
    if (a === b) b++;
    const cm2 = unit('cm²');
    if (level === 1) return { prompt: `A rectangle is ${a} cm by ${b} cm. What is its area (面積)?`, ...numbers(r, a * b, [2 * (a + b), a * b + a, a * b - b], cm2), why: ['Area = length × width (たて × 横)', `${a} × ${b} = ${comma(a * b)} cm²`] };
    if (level === 2) return { prompt: `A square has sides of ${a + 2} cm. What is its area (面積)?`, ...numbers(r, (a + 2) ** 2, [4 * (a + 2), (a + 1) * (a + 2), (a + 3) ** 2], cm2), why: ['Area of a square = side × side (1辺 × 1辺)', `${a + 2} × ${a + 2} = ${comma((a + 2) ** 2)} cm²`] };
    return { prompt: `A rectangle has an area (面積) of ${a * b} cm². One side is ${b} cm. How long is the other side?`, ...numbers(r, a, [a + 2, a - 2, a + 10, a * 2], unit('cm')), why: ['Other side = area ÷ side', `${a * b} ÷ ${b} = ${a} cm`] };
  },
  g4_angle: (level, r) => {
    const deg = (n: number) => `${n}°`;
    if (level === 3) {
      const a = r.int(5, 16) * 5;
      const b = r.int(5, 16) * 5;
      const c = 180 - a - b;
      return { prompt: `Three angles (角) make a straight line. Two of them are ${a}° and ${b}°. What is the third?`, ...numbers(r, c, [a + b, 360 - a - b, c + 10, c - 10], deg, 5), why: ['A straight line is 180°.', `180° − ${a}° − ${b}° = ${c}°`] };
    }
    const full = level === 1 ? 180 : 360;
    const a = level === 1 ? r.int(5, 33) * 5 : r.int(10, 66) * 5;
    const c = full - a;
    return {
      prompt: `Two angles (角) make a ${level === 1 ? 'straight line' : 'full turn'}. One is ${a}°. What is the other?`,
      ...numbers(r, c, [Math.abs(180 + 360 - full - a), c + 10, c - 10], deg, 5),
      why: [level === 1 ? 'A straight line is 180°.' : 'A full turn is 360°.', `${full}° − ${a}° = ${c}°`],
    };
  },
  g4_order: (level, r) => {
    const [a, b, c] = [r.int(3, 20), r.int(2, 9), r.int(2, 9)];
    if (level === 1) return { prompt: `${a} + ${b} × ${c} = ? (計算の順序)`, ...numbers(r, a + b * c, [(a + b) * c, a + b + c, a * b + c], plain), why: ['Do × and ÷ before + and −.', `${a} + ${b * c} = ${a + b * c}`] };
    if (level === 2) {
      const d = r.int(1, 9);
      const right = (a + b) * c - d;
      return { prompt: `(${a} + ${b}) × ${c} − ${d} = ? (計算の順序)`, ...numbers(r, right, [a + b * c - d, (a + b) * c + d, (a + b) * (c - d)], plain), why: ['Do the part in ( ) first, then ×, then −.', `${a + b} × ${c} − ${d} = ${comma((a + b) * c)} − ${d} = ${comma(right)}`] };
    }
    const top = b * c * r.int(4, 9);
    const right = top - (b * c * 2) / b;
    return { prompt: `${top} − ${b * c * 2} ÷ ${b} = ? (計算の順序)`, ...numbers(r, right, [(top - b * c * 2) / b, right + c, right - c], plain), why: ['Do ÷ before −.', `${top} − ${2 * c} = ${right}`] };
  },
};
// Phân số cùng mẫu của 小4: không rút gọn, vì 約分 học ở 小5.
function fractionsOver(r: Rng, n: number, d: number, wrong: Fraction[]) {
  return fractions(r, [n, d], [...wrong, [n + 1, d], [n > 1 ? n - 1 : n + 2, d]]);
}

const G5: Record<string, Make> = {
  g5_decimal: (level, r) => {
    if (level === 1) {
      const [a, b] = [r.int(2, 9), r.int(2, 9)];
      return { prompt: `${dec(a, 10)} × ${dec(b, 10)} = ? (小数)`, ...numbers(r, a * b, [a * b * 10, a * b + 10, a * b + b, a * b - a, a * b - b], (n) => dec(n, 100)), why: [`${a} × ${b} = ${a * b}`, `Two decimal places in total: ${dec(a * b, 100)}`] };
    }
    const b = r.int(2, 9);
    if (level === 2) {
      const q = r.int(3, 15);
      return { prompt: `${dec(b * q, 10)} ÷ ${dec(b, 10)} = ? (小数)`, ...numbers(r, q * 100, [q * 10, q, q * 1000], (n) => dec(n, 100), 100), why: ['Multiply both numbers by 10. The answer does not change.', `${b * q} ÷ ${b} = ${q}`] };
    }
    const a = r.int(11, 48);
    const c = r.int(12, 35);
    return { prompt: `${dec(a, 10)} × ${dec(c, 10)} = ? (小数)`, ...numbers(r, a * c, [a * c * 10, a * c + 10, a * c + a, a * c - 10], (n) => dec(n, 100)), why: [`${a} × ${c} = ${a * c}`, `Two decimal places in total: ${dec(a * c, 100)}`] };
  },
  g5_fraction: (level, r) => {
    const [b, d] = r.pick(([[[2, 3], [2, 5], [3, 4], [2, 7], [3, 5]], [[4, 6], [6, 8], [3, 7], [4, 5], [6, 9]], [[6, 10], [8, 12], [9, 12], [10, 15], [7, 8]]] as Fraction[][])[level - 1]);
    let a = properNumerator(r, b);
    let c = properNumerator(r, d);
    const m = lcm(b, d);
    const minus = level > 1 && r.next() < 0.5 && a * d !== c * b;
    let [p, q] = [b, d];
    if (minus && a * d < c * b) [a, p, c, q] = [c, d, a, b];
    const top = minus ? (a * m) / p - (c * m) / q : (a * m) / p + (c * m) / q;
    const right = simple([top, m]);
    const sign = minus ? '−' : '+';
    return {
      prompt: `${a}/${p} ${sign} ${c}/${q} = ? (分数)`,
      ...fractions(r, right, [simple([minus ? Math.abs(a - c) || 1 : a + c, p + q]), simple([minus ? Math.abs(a - c) || 1 : a + c, m]), simple([top + 1, m])]),
      why: [`Make the bottom numbers the same (通分): ${(a * m) / p}/${m} ${sign} ${(c * m) / q}/${m} = ${top}/${m}`, `Answer: ${frac(right)}`],
    };
  },
  g5_percent: (level, r) => {
    if (level === 1) {
      const p = r.int(1, 9) * 10;
      const n = r.int(3, 40) * 10;
      const right = (p * n) / 100;
      return { prompt: `What is ${p}% of ${n}? (割合)`, ...numbers(r, right, [right * 10, n - right, right + 10, n - p], plain), why: [`${p}% = ${dec(p, 100)}`, `${n} × ${dec(p, 100)} = ${right}`] };
    }
    if (level === 2) {
      const n = r.pick([20, 40, 60, 80, 200]);
      const p = r.int(1, 19) * 5;
      const k = (p * n) / 100;
      return { prompt: `${k} is what percent of ${n}? (割合)`, ...numbers(r, p, [100 - p, p + 10, p - 10, k], (x) => `${x}%`, 5), why: [`${k} ÷ ${n} = ${dec(p, 100)}`, `${dec(p, 100)} = ${p}%`] };
    }
    const n = r.int(4, 40) * 100;
    const p = r.int(1, 6) * 10;
    const right = (n * (100 - p)) / 100;
    return { prompt: `A ${comma(n)} yen bag is ${p}% off. What is the new price? (割合)`, ...numbers(r, right, [n - right, n - p, right + 100], unit('yen'), 100), why: [`${p}% off means you pay ${100 - p}%.`, `${comma(n)} × ${dec(100 - p, 100)} = ${comma(right)} yen`] };
  },
  g5_speed: (level, r) => {
    const t = r.int(2, 6);
    if (level === 1) {
      const v = r.int(8, 25);
      return { prompt: `A bike goes ${v * t} km in ${t} hours. What is its speed? (速さ)`, ...numbers(r, v, [v * t - t, v + 5, v - 2], unit('km/h')), why: ['Speed = distance ÷ time (道のり ÷ 時間)', `${v * t} ÷ ${t} = ${v} km/h`] };
    }
    const v = r.int(level === 2 ? 6 : 12, level === 2 ? 16 : 40) * 5;
    if (level === 2) return { prompt: `A car goes ${v} km/h for ${t} hours. How far does it go? (速さ)`, ...numbers(r, v * t, [v + t, v * (t - 1), v * t + 10], unit('km'), 5), why: ['Distance = speed × time (速さ × 時間)', `${v} × ${t} = ${v * t} km`] };
    const time = r.int(3, 9);
    return { prompt: `A train goes ${v} km/h. How long does ${v * time} km take? (速さ)`, ...numbers(r, time, [time + 1, time - 1, time + 2], unit('hours')), why: ['Time = distance ÷ speed (道のり ÷ 速さ)', `${v * time} ÷ ${v} = ${time} hours`] };
  },
  g5_mean: (level, r) => {
    const k = level + 2;
    const mean = r.int(6, 12) + level * 5;
    const xs = Array.from({ length: k - 1 }, () => mean + r.int(-5, 5));
    const last = mean * k - xs.reduce((a, b) => a + b, 0);
    if (last < 1) return G5.g5_mean(level, r);
    xs.push(last);
    const sum = mean * k;
    return { prompt: `Find the mean of ${xs.slice(0, -1).join(', ')} and ${last}. (平均)`, ...numbers(r, mean, [mean + 1, mean - 1, mean + 3, sum], plain), why: ['Mean = total ÷ how many numbers', `${sum} ÷ ${k} = ${mean}`] };
  },
  g5_volume: (level, r) => {
    const cm3 = unit('cm³');
    const [a, b, c] = [r.int(3, 9), r.int(2, 8), r.int(3, 10)];
    if (level === 1) return { prompt: `A box is ${a} cm by ${b} cm by ${c} cm. What is its volume? (体積)`, ...numbers(r, a * b * c, [a + b + c, a * b + c, a * b * (c + 1), 2 * (a * b + b * c + a * c)], cm3), why: ['Volume = length × width × height', `${a} × ${b} × ${c} = ${a * b * c} cm³`] };
    if (level === 2) {
      const s = r.int(2, 11);
      return { prompt: `A cube has sides of ${s} cm. What is its volume? (体積)`, ...numbers(r, s ** 3, [s * s, s * 3, 6 * s * s, s ** 3 + s], cm3), why: ['Volume of a cube = side × side × side', `${s} × ${s} × ${s} = ${comma(s ** 3)} cm³`] };
    }
    return { prompt: `A box has a volume of ${a * b * c} cm³. Its base is ${a} cm by ${b} cm. How tall is it? (体積)`, ...numbers(r, c, [c + 1, c - 1, c + 2, b * c, a * c], unit('cm')), why: ['Height = volume ÷ base area', `${a * b * c} ÷ ${a * b} = ${c} cm`] };
  },
  g5_multiples: (level, r) => {
    if (level === 2) {
      const g = r.int(2, 9);
      const [p, q] = r.pick([[2, 3], [3, 4], [2, 5], [3, 5], [4, 5], [1, 3], [1, 4]] as const);
      return { prompt: `What is the greatest common factor of ${g * p} and ${g * q}? (最大公約数)`, ...numbers(r, g, [g * p * q, 1, g * p, 2, g * 2], plain), why: [`${g * p} = ${g} × ${p}, ${g * q} = ${g} × ${q}`, `The biggest number that divides both is ${g}`] };
    }
    const pool = [2, 3, 4, 5, 6, 8, 9, 10, 12];
    const [a, b, c] = shuffle(r, pool).slice(0, 3).sort((x, y) => x - y);
    const two = lcm(a, b);
    if (level === 1) return { prompt: `What is the least common multiple of ${a} and ${b}? (最小公倍数)`, ...numbers(r, two, [a * b, a + b, two * 2, gcd(a, b), two + a], plain), why: [`Multiples of ${b}: ${Array.from({ length: Math.min(5, two / b) }, (_, i) => b * (i + 1)).join(', ')}…`, `The first one that ${a} also divides is ${two}`] };
    const all = lcm(two, c);
    return { prompt: `What is the least common multiple of ${a}, ${b} and ${c}? (最小公倍数)`, ...numbers(r, all, [a * b * c, two, all * 2, lcm(b, c)], plain, a), why: [`For ${a} and ${b} it is ${two}.`, `For ${two} and ${c} it is ${all}`] };
  },
  g5_triangle: (level, r) => {
    const b = r.int(2, 9) * 2;
    const h = r.int(3, 12);
    const cm2 = unit('cm²');
    if (level === 1) return { prompt: `A parallelogram has a base of ${b} cm and a height of ${h} cm. What is its area? (平行四辺形)`, ...numbers(r, b * h, [(b * h) / 2, 2 * (b + h), b * h + b, b * h + h], cm2), why: ['Area = base × height (底辺 × 高さ)', `${b} × ${h} = ${b * h} cm²`] };
    if (level === 2) return { prompt: `A triangle has a base of ${b} cm and a height of ${h} cm. What is its area? (三角形)`, ...numbers(r, (b * h) / 2, [b * h, b + h, (b * h) / 2 + b], cm2), why: ['Area = base × height ÷ 2 (底辺 × 高さ ÷ 2)', `${b} × ${h} ÷ 2 = ${(b * h) / 2} cm²`] };
    return { prompt: `A triangle has an area of ${(b * h) / 2} cm² and a base of ${b} cm. What is its height? (三角形)`, ...numbers(r, h, [h / 2, h * 2, h + 1, h - 1], unit('cm')), why: ['Height = area × 2 ÷ base', `${(b * h) / 2} × 2 ÷ ${b} = ${h} cm`] };
  },
};

const RATIOS = [[2, 3], [3, 4], [2, 5], [3, 5], [4, 5], [5, 6], [1, 4], [5, 2], [7, 3], [4, 3]] as const;
const LINES = ['people', 'different books', 'different flags', 'different cards'] as const;
const PAIRS = ['people', 'colors', 'fruits', 'cards'] as const;
const G6: Record<string, Make> = {
  g6_fraction: (level, r) => {
    const f = (): Fraction => {
      const b = r.int(2, level === 1 ? 7 : 9);
      return [properNumerator(r, b), b];
    };
    const [a, b, c] = [f(), f(), f()];
    if (level === 1) {
      const top: Fraction = [a[0] * b[0], a[1] * b[1]];
      const right = simple(top);
      return { prompt: `${frac(a)} × ${frac(b)} = ? (分数)`, ...fractions(r, right, [simple([a[0] * b[1], a[1] * b[0]]), simple([a[0] + b[0], a[1] + b[1]]), simple([a[0] * b[0], a[1] + b[1]]), simple([top[0], top[1] + 1]), simple([top[0], top[1] + 2])]), why: ['Multiply the tops, then multiply the bottoms.', reduced(top, right)] };
    }
    const flip: Fraction = [b[1], b[0]];
    if (level === 2) {
      const top: Fraction = [a[0] * flip[0], a[1] * flip[1]];
      const right = simple(top);
      return { prompt: `${frac(a)} ÷ ${frac(b)} = ? (分数)`, ...fractions(r, right, [simple([a[0] * b[0], a[1] * b[1]]), simple([top[1], top[0]]), simple([top[0] + 1, top[1]])]), why: [`Turn the second fraction upside down (逆数) and multiply: ${frac(a)} × ${flip[0]}/${flip[1]}`, reduced(top, right)] };
    }
    const top: Fraction = [a[0] * b[0] * c[1], a[1] * b[1] * c[0]];
    const right = simple(top);
    return { prompt: `${frac(a)} × ${frac(b)} ÷ ${frac(c)} = ? (分数)`, ...fractions(r, right, [simple([a[0] * b[0] * c[0], a[1] * b[1] * c[1]]), simple([top[1], top[0]]), simple([top[0] + 1, top[1]])]), why: [`Turn the last fraction upside down (逆数): ${frac(a)} × ${frac(b)} × ${c[1]}/${c[0]}`, reduced(top, right)] };
  },
  g6_ratio: (level, r) => {
    const [a, b] = r.pick(RATIOS);
    const k = r.int(2, 9);
    if (level === 1) {
      const all: Fraction[] = [[a, b]];
      for (const f of shuffle(r, [[b, a], [a + 1, b], [a, b + 1], [a + 1, b + 1], [a, b + 2]] as Fraction[])) if (all.length < 4 && !all.some((x) => equal(x, f))) all.push(simple(f));
      const mixed = shuffle(r, all);
      return { prompt: `Write ${a * k} : ${b * k} in its simplest form. (比)`, choices: mixed.map(([x, y]) => `${x} : ${y}`), answer: mixed.indexOf(all[0]), why: [`Divide both numbers by ${k}.`, `${a * k} : ${b * k} = ${a} : ${b}`] };
    }
    if (level === 2) return { prompt: `${a} : ${b} = ? : ${b * k}. What is the missing number? (比)`, ...numbers(r, a * k, [a + b * (k - 1), b * k - 1, a * (k + 1), a * k + a], plain), why: [`${b} × ${k} = ${b * k}, so multiply ${a} by ${k} too.`, `${a} × ${k} = ${a * k}`] };
    const n = (a + b) * k * 2;
    const big = Math.max(a, b) * k * 2;
    return { prompt: `Share ${n} cards in the ratio ${a} : ${b}. How many cards are in the bigger share? (比)`, ...numbers(r, big, [n - big, n / 2, big + 2 * k, n / Math.max(a, b)], plain), why: [`${a} + ${b} = ${a + b} parts. One part is ${n} ÷ ${a + b} = ${2 * k}.`, `${2 * k} × ${Math.max(a, b)} = ${big}`] };
  },
  g6_circle: (level, r) => {
    // half: nửa hình tròn; số đo tính theo phần trăm cm².
    const half = level === 3;
    const R = half ? r.int(1, 10) : r.int(2, 12);
    const full = R * R * 314;
    const right = half ? full / 2 : full;
    const given = level === 1 ? `A circle has a radius of ${R} cm.` : level === 2 ? `A circle has a diameter of ${R * 2} cm.` : `A half circle has a radius of ${R} cm.`;
    return {
      prompt: `${given} What is its area? Use 3.14. (円の面積)`,
      ...numbers(r, right, [half ? full : R * 2 * 314, half ? R * 314 : full * 4, full + 314, full / 4], (n) => `${dec(n, 100)} cm²`, 157),
      why: [`Area = radius × radius × 3.14${half ? ' ÷ 2' : ''}${level === 2 ? `. The radius is ${R * 2} ÷ 2 = ${R} cm.` : ''}`, `${R} × ${R} × 3.14${half ? ' ÷ 2' : ''} = ${dec(right, 100)} cm²`],
    };
  },
  g6_proportion: (level, r) => {
    const a = r.int(2, 6);
    let c = r.int(3, 12);
    if (c === a) c++;
    if (level === 1) {
      const k = r.int(2, 9);
      return { prompt: `y is proportional to x. When x = ${a}, y = ${a * k}. What is y when x = ${c}? (比例)`, ...numbers(r, c * k, [a * k + Math.abs(c - a), c + k, c * a * k, c * k + k], plain), why: [`y ÷ x = ${a * k} ÷ ${a} = ${k}, so y = ${k} × x`, `${k} × ${c} = ${c * k}`] };
    }
    if (level === 2) {
      const k = r.int(5, 18) * 10;
      return { prompt: `${a} pens cost ${comma(a * k)} yen. How much do ${c} pens cost? (比例)`, ...numbers(r, c * k, [a * k + Math.abs(c - a) * 10, (c + 1) * k, (c - 1) * k], unit('yen'), 10), why: [`One pen costs ${comma(a * k)} ÷ ${a} = ${k} yen.`, `${k} × ${c} = ${comma(c * k)} yen`] };
    }
    const [x1, x2] = r.pick([[2, 4], [3, 6], [4, 6], [6, 9], [4, 8], [6, 4], [8, 6], [9, 6], [12, 8], [10, 4]] as const);
    const right = (lcm(x1, x2) / x2) * r.int(1, 5);
    const y1 = (right * x2) / x1;
    return { prompt: `y is inversely proportional to x. When x = ${x1}, y = ${y1}. What is y when x = ${x2}? (反比例)`, ...numbers(r, right, [(y1 * x2) / x1, y1 + Math.abs(x2 - x1), y1, right * 2], plain), why: [`x × y is always ${x1} × ${y1} = ${x1 * y1}`, `${x1 * y1} ÷ ${x2} = ${right}`] };
  },
  g6_letters: (level, r) => {
    const x = r.int(3, 15);
    const a = r.int(2, 9);
    const b = r.int(5, 40);
    if (level === 1) return { prompt: `x + ${b} = ${x + b}. What is x? (文字と式)`, ...numbers(r, x, [x + 2 * b, x + 10, x + 1, x - 1], plain), why: [`x = ${x + b} − ${b}`, `x = ${x}`] };
    if (level === 2) return { prompt: `x × ${a} = ${x * a}. What is x? (文字と式)`, ...numbers(r, x, [x * a - a, x + a, x + 1, x - 1], plain), why: [`x = ${x * a} ÷ ${a}`, `x = ${x}`] };
    return { prompt: `x × ${a} + ${b} = ${x * a + b}. What is x? (文字と式)`, ...numbers(r, x, [x + b, x * a, x + 1, x + 2, x - 1], plain), why: [`x × ${a} = ${x * a + b} − ${b} = ${x * a}`, `x = ${x * a} ÷ ${a} = ${x}`] };
  },
  g6_ways: (level, r) => {
    if (level === 1) {
      const n = r.int(3, 5);
      const right = [6, 24, 120][n - 3];
      return { prompt: `How many ways can ${n} ${r.pick(LINES)} be put in a line? (場合の数)`, ...numbers(r, right, [n * n, n * (n - 1), n * 2, right * 2], plain, 2), why: ['Count the choices for each place, then multiply.', `${Array.from({ length: n }, (_, i) => n - i).join(' × ')} = ${right}`] };
    }
    if (level === 2) {
      const n = r.int(4, 8);
      const right = (n * (n - 1)) / 2;
      return { prompt: `How many ways can you pick 2 ${r.pick(PAIRS)} from ${n}? (場合の数)`, ...numbers(r, right, [n * (n - 1), n * 2, n * n, right + n], plain), why: ['A then B is the same pair as B then A, so divide by 2.', `${n} × ${n - 1} ÷ 2 = ${right}`] };
    }
    const n = r.int(3, 5);
    const cards = shuffle(r, [1, 2, 3, 4, 5, 6, 7, 8, 9]).slice(0, n).sort((a, b) => a - b);
    const right = n * (n - 1);
    return { prompt: `How many 2-digit numbers can you make from the cards ${cards.join(', ')}? (場合の数)`, ...numbers(r, right, [n * n, right / 2, n * 2, right + n], plain), why: ['You have one of each card, so you cannot use a card twice.', `${n} choices, then ${n - 1} choices: ${n} × ${n - 1} = ${right}`] };
  },
};

const MAKE: Record<string, Make> = { ...G4, ...G5, ...G6 };
export const MATH_SKILLS: Record<Grade, string[]> = { 4: Object.keys(G4), 5: Object.keys(G5), 6: Object.keys(G6) };

// Tên hiện cho bố mẹ và ở bảng chặng.
export const ELEMENTARY_NAMES: Record<string, string> = {
  g4_division: 'Division わり算', g4_round: 'Rounding がい数', g4_decimal: 'Decimals 小数 (小4)', g4_fraction: 'Fractions 分数 (小4)', g4_area: 'Area 面積', g4_angle: 'Angles 角', g4_order: 'Order of operations 計算の順序',
  g5_decimal: 'Decimals 小数 (小5)', g5_fraction: 'Fractions 分数 (小5)', g5_percent: 'Percent 割合', g5_speed: 'Speed 速さ', g5_mean: 'Mean 平均', g5_volume: 'Volume 体積', g5_multiples: 'Multiples and factors 倍数・約数', g5_triangle: 'Triangles and parallelograms 三角形・平行四辺形',
  g6_fraction: 'Fractions 分数 (小6)', g6_ratio: 'Ratio 比', g6_circle: 'Circle area 円の面積', g6_proportion: 'Proportion 比例', g6_letters: 'Letters in math 文字と式', g6_ways: 'Counting ways 場合の数',
};

export function elementaryMath(skill: string, level: Level, r: Rng): MathQuestion {
  return { subject: 'math', skill, ...MAKE[skill](level, r) };
}
