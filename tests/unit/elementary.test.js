// MAP-08, MAP-09 (specs/ban-do.md): Toán và Khoa học 小4–小6. Đáp án được tính lại từ chữ trên đề, không dùng code sinh đề.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { MATH_SKILLS, ELEMENTARY_NAMES, elementaryMath } from '../../lib/game/elementary.ts';
import { rng } from '../../lib/game/rng.ts';

const near = (a, b) => Math.abs(a - b) < 1e-9;
const num = (s) => Number(s.replace(/,/g, ''));
// Giá trị của một lựa chọn: "3/4", "1,400 yen", "96 cm²", "2 : 3".
const value = (c) => {
  const f = c.match(/^(\d+)\s*[/:]\s*(\d+)$/);
  if (f) return Number(f[1]) / Number(f[2]);
  const m = c.match(/^(\d[\d,]*(?:\.\d+)?)(?: ?[a-z°%][\w°²³/]*)?$/);
  if (!m) throw new Error(`lựa chọn lạ: ${c}`);
  return num(m[1]);
};
const calc = (s) => {
  const js = s.replace(/(\d+)\/(\d+)/g, '($1/$2)').replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-');
  expect(js).toMatch(/^[\d+\-*/(). ]+$/);
  return Function(`return (${js})`)();
};
const gcd = (a, b) => (b ? gcd(b, a % b) : a);
const lcm = (a, b) => (a * b) / gcd(a, b);
const fact = (n) => (n < 2 ? 1 : n * fact(n - 1));
const RULES = [
  // LVL-05: 小1–小3.
  [/^Mia has (\d+) apples\. She gets (\d+) more\. How many now\? \(文章題\)$/, (a, b) => a + b],
  [/^Mia has (\d+) apples\. She eats (\d+)\. How many are left\? \(文章題\)$/, (a, b) => a - b],
  [/^Mia has (\d+) apples\. Ben has (\d+)\. How many more does Mia have\? \(文章題\)$/, (a, b) => a - b],
  [/^(\d+) cm = \? mm \(長さ\)$/, (a) => a * 10],
  [/^(\d+) m = \? cm \(長さ\)$/, (a) => a * 100],
  [/^(\d+) m (\d+) cm = \? cm \(長さ\)$/, (a, b) => a * 100 + b],
  [/^(\d+) minutes = 1 hour \? minutes \(時間\)$/, (a) => a - 60],
  [/^(\d+) cm = \? m \(長さ\)$/, (a) => a / 100],
  [/^(\d+) km = \? m \(長さ\)$/, (a) => a * 1000],
  [/^(\d+) hours? (\d+) minutes = \? minutes \(時間\)$/, (a, b) => a * 60 + b],
  [/^How many minutes is it from (\d+):(\d+) to (\d+):(\d+)\? \(時間\)$/, (a, b, c, d) => c * 60 + d - a * 60 - b],
  [/^What number is (\d+) hundreds, (\d+) tens and (\d+) ones\? \(1000までの数\)$/, (a, b, c) => a * 100 + b * 10 + c],
  [/^How many tens make (\d+)\? \(1000までの数\)$/, (a) => a / 10],
  [/^What number is (\d+) less than (\d+)\? \(1000までの数\)$/, (a, b) => b - a],
  [/^(\d+) kg = \? g \(重さ\)$/, (a) => a * 1000],
  [/^(\d+) km (\d+) m = \? m \(長さ\)$/, (a, b) => a * 1000 + b],
  [/^(\d+) kg − (\d+) g = \? g \(重さ\)$/, (a, b) => a * 1000 - b],
  [/^□ \+ (\d+) = (\d+)\. What is □\? \(□を使った式\)$/, (a, b) => b - a],
  [/^□ − (\d+) = (\d+)\. What is □\? \(□を使った式\)$/, (a, b) => a + b],
  [/^□ × (\d+) = (\d+)\. What is □\? \(□を使った式\)$/, (a, b) => b / a],
  [/^(\d+) × \? = (\d+) \(九九\)$/, (a, b) => b / a],
  [/^Find the remainder \(あまり\): (\d+) ÷ (\d+)$/, (a, b) => a % b],
  [/^Round (\d+) to the nearest (ten|hundred|thousand)\. \(四捨五入\)$/, (n, p) => { const u = { ten: 10, hundred: 100, thousand: 1000 }[p]; return Math.floor((n + u / 2) / u) * u; }],
  [/^A rectangle is (\d+) cm by (\d+) cm\. What is its area \(面積\)\?$/, (a, b) => a * b],
  [/^A square has sides of (\d+) cm\. What is its area \(面積\)\?$/, (a) => a * a],
  [/^A rectangle has an area \(面積\) of (\d+) cm²\. One side is (\d+) cm\. How long is the other side\?$/, (a, b) => a / b],
  [/^Two angles \(角\) make a straight line\. One is (\d+)°\. What is the other\?$/, (a) => 180 - a],
  [/^Two angles \(角\) make a full turn\. One is (\d+)°\. What is the other\?$/, (a) => 360 - a],
  [/^Three angles \(角\) make a straight line\. Two of them are (\d+)° and (\d+)°\. What is the third\?$/, (a, b) => 180 - a - b],
  [/^What is (\d+)% of (\d+)\? \(割合\)$/, (p, n) => (p * n) / 100],
  [/^(\d+) is what percent of (\d+)\? \(割合\)$/, (a, b) => (a * 100) / b],
  [/^A (\d+) yen bag is (\d+)% off\. What is the new price\? \(割合\)$/, (n, p) => (n * (100 - p)) / 100],
  [/^A bike goes (\d+) km in (\d+) hours\. What is its speed\? \(速さ\)$/, (d, t) => d / t],
  [/^A car goes (\d+) km\/h for (\d+) hours\. How far does it go\? \(速さ\)$/, (v, t) => v * t],
  [/^A train goes (\d+) km\/h\. How long does (\d+) km take\? \(速さ\)$/, (v, d) => d / v],
  [/^A box is (\d+) cm by (\d+) cm by (\d+) cm\. What is its volume\? \(体積\)$/, (a, b, c) => a * b * c],
  [/^A cube has sides of (\d+) cm\. What is its volume\? \(体積\)$/, (a) => a ** 3],
  [/^A box has a volume of (\d+) cm³\. Its base is (\d+) cm by (\d+) cm\. How tall is it\? \(体積\)$/, (v, a, b) => v / a / b],
  [/^What is the least common multiple of (\d+) and (\d+)\? \(最小公倍数\)$/, lcm],
  [/^What is the greatest common factor of (\d+) and (\d+)\? \(最大公約数\)$/, gcd],
  [/^What is the least common multiple of (\d+), (\d+) and (\d+)\? \(最小公倍数\)$/, (a, b, c) => lcm(a, lcm(b, c))],
  [/^A parallelogram has a base of (\d+) cm and a height of (\d+) cm\. What is its area\? \(平行四辺形\)$/, (a, b) => a * b],
  [/^A triangle has a base of (\d+) cm and a height of (\d+) cm\. What is its area\? \(三角形\)$/, (a, b) => (a * b) / 2],
  [/^A triangle has an area of (\d+) cm² and a base of (\d+) cm\. What is its height\? \(三角形\)$/, (a, b) => (a * 2) / b],
  [/^Write (\d+) : (\d+) in its simplest form\. \(比\)$/, (a, b) => a / b],
  [/^(\d+) : (\d+) = \? : (\d+)\. What is the missing number\? \(比\)$/, (a, b, c) => (a * c) / b],
  [/^Share (\d+) cards in the ratio (\d+) : (\d+)\. How many cards are in the bigger share\? \(比\)$/, (n, a, b) => (n * Math.max(a, b)) / (a + b)],
  [/^A circle has a radius of (\d+) cm\. What is its area\? Use 3\.14\. \(円の面積\)$/, (r) => r * r * 3.14],
  [/^A circle has a diameter of (\d+) cm\. What is its area\? Use 3\.14\. \(円の面積\)$/, (d) => (d / 2) ** 2 * 3.14],
  [/^A half circle has a radius of (\d+) cm\. What is its area\? Use 3\.14\. \(円の面積\)$/, (r) => (r * r * 3.14) / 2],
  [/^y is proportional to x\. When x = (\d+), y = (\d+)\. What is y when x = (\d+)\? \(比例\)$/, (a, b, c) => (b / a) * c],
  [/^(\d+) pens cost (\d+) yen\. How much do (\d+) pens cost\? \(比例\)$/, (a, b, c) => (b / a) * c],
  [/^y is inversely proportional to x\. When x = (\d+), y = (\d+)\. What is y when x = (\d+)\? \(反比例\)$/, (a, b, c) => (a * b) / c],
  [/^x \+ (\d+) = (\d+)\. What is x\? \(文字と式\)$/, (a, b) => b - a],
  [/^x × (\d+) = (\d+)\. What is x\? \(文字と式\)$/, (a, b) => b / a],
  [/^x × (\d+) \+ (\d+) = (\d+)\. What is x\? \(文字と式\)$/, (a, b, c) => (c - b) / a],
  [/^How many ways can (\d+) (?:people|different (?:books|flags|cards)) be put in a line\? \(場合の数\)$/, fact],
  [/^How many ways can you pick 2 (?:people|colors|fruits|cards) from (\d+)\? \(場合の数\)$/, (n) => (n * (n - 1)) / 2],
];
function solve(prompt) {
  const expr = prompt.match(/^(.+) = \? \((?:わり算|小数|分数|計算の順序|たし算|ひき算|3つの数|九九|たし算の筆算|ひき算の筆算|かけ算の筆算)\)$/);
  if (expr) return calc(expr[1].replace(/,/g, ''));
  const row = prompt.match(/^What comes next\? ([\d, ]+), \? \(数のならび\)$/);
  if (row) { const n = row[1].split(', ').map(Number); expect(new Set(n.slice(1).map((x, i) => x - n[i])).size).toBe(1); return 2 * n.at(-1) - n.at(-2); }
  const mean = prompt.match(/^Find the mean of (.+)\. \(平均\)$/);
  if (mean) { const xs = mean[1].split(/, | and /).map(Number); return xs.reduce((a, b) => a + b) / xs.length; }
  const cards = prompt.match(/^How many 2-digit numbers can you make from the cards ([\d, ]+)\? \(場合の数\)$/);
  if (cards) { const n = cards[1].split(', '); expect(n).not.toContain('0'); expect(new Set(n).size).toBe(n.length); return n.length * (n.length - 1); }
  for (const [re, f] of RULES) {
    const m = prompt.replace(/(\d),(\d{3})(?!\d)/g, '$1$2').match(re);
    if (m) return f(...m.slice(1).map((x) => (/^\d+$/.test(x) ? Number(x) : x)));
  }
  throw new Error(`đề lạ: ${prompt}`);
}

const GRADES = [1, 2, 3, 4, 5, 6];
const codeOf = (skill) => (skill[1] > '3' ? 'MAP-08' : 'LVL-05');

describe('MAP-08, LVL-05: Toán 小1–小6', () => {
  it('MAP-08: mỗi lớp có đủ dạng, mỗi dạng có tên', () => {
    expect([4, 5, 6].map((g) => MATH_SKILLS[g].length)).toEqual([7, 8, 6]);
    for (const g of GRADES) expect(MATH_SKILLS[g].length).toBeGreaterThanOrEqual(5); // LVL-05
    for (const g of GRADES) for (const s of MATH_SKILLS[g]) { expect(s).toMatch(new RegExp(`^g${g}_[a-z]+$`)); expect(ELEMENTARY_NAMES[s]).toBeTruthy(); }
  });
  for (const skill of GRADES.flatMap((g) => MATH_SKILLS[g]))
    it(`${codeOf(skill)}: ${skill} đúng ở cả ba mức, lựa chọn khác giá trị, không số âm`, () => {
      const at = new Set();
      for (const level of [1, 2, 3]) {
        const prompts = new Set();
        for (let seed = 1; seed <= 300; seed++) {
          const q = elementaryMath(skill, level, rng(seed * 13 + level));
          prompts.add(q.prompt);
          const values = q.choices.map(value);
          expect(values).toHaveLength(4);
          expect(near(values[q.answer], solve(q.prompt)), `${q.prompt} → ${q.choices[q.answer]}`).toBe(true);
          values.forEach((v, i) => values.forEach((w, j) => i < j && expect(near(v, w), `${q.prompt} ${q.choices}`).toBe(false)));
          for (const v of values) expect(v).toBeGreaterThanOrEqual(0);
          expect(q.prompt).not.toMatch(/\d{5,}/);
          for (const c of q.choices) expect(c.length).toBeLessThanOrEqual(14);
          expect(q.why.length).toBeGreaterThan(0);
          expect(q.why.at(-1), q.prompt).toContain(q.choices[q.answer].replace(/ .*$/, ''));
          expect(q.skill).toBe(skill);
          at.add(q.answer);
        }
        expect(prompts.size, `mức ${level}`).toBeGreaterThanOrEqual(8);
      }
      expect(at).toEqual(new Set([0, 1, 2, 3]));
    });
  it('MAP-08, LVL-05: không đoán được đáp án chỉ vì là số lớn nhất hay nhỏ nhất', () => {
    const easy = [];
    for (const s of GRADES.flatMap((g) => MATH_SKILLS[g]))
      for (const level of [1, 2, 3]) {
        let [low, high] = [0, 0];
        for (let seed = 1; seed <= 400; seed++) {
          const q = elementaryMath(s, level, rng(seed * 7 + level));
          const values = q.choices.map(value);
          low += values[q.answer] === Math.min(...values);
          high += values[q.answer] === Math.max(...values);
        }
        if (Math.max(low, high) > 400 * 0.65) easy.push(`${s} mức ${level}: ${low} ${high}`);
      }
    expect(easy).toEqual([]);
  });
  it('MAP-08: phân số và tỉ số ở đáp án là dạng tối giản', () => {
    for (const s of ['g5_fraction', 'g6_fraction', 'g6_ratio'])
      for (let seed = 1; seed <= 200; seed++) {
        const q = elementaryMath(s, (seed % 3) + 1, rng(seed));
        const f = q.choices[q.answer].match(/^(\d+)\s*[/:]\s*(\d+)$/);
        if (f) expect(gcd(Number(f[1]), Number(f[2])), q.prompt).toBe(1);
      }
  });
});

describe('MAP-09: Khoa học 小4–小6', () => {
  const read = (f) => JSON.parse(readFileSync(new URL(`../../content/${f}`, import.meta.url), 'utf8'));
  const bank = read('science-elementary.json');
  const all = Object.entries(bank).flatMap(([g, ls]) => Object.entries(ls).flatMap(([l, qs]) => qs.map((q) => ({ g, l, ...q }))));
  it('MAP-09: đủ số câu, đúng dạng, có thuật ngữ Nhật, không trùng', () => {
    expect(Object.keys(bank)).toEqual(['e4', 'e5', 'e6']);
    for (const g of Object.keys(bank)) for (const l of ['1', '2', '3']) expect(bank[g][l].length, `${g}.${l}`).toBeGreaterThanOrEqual(10);
    for (const q of all) {
      expect(q.id, q.question).toMatch(new RegExp(`^${q.g}_${q.l}_\\d{2}$`));
      expect(['life', 'matter', 'earth_space', 'body', 'energy']).toContain(q.topic);
      expect(q.choices).toHaveLength(4);
      expect(new Set(q.choices.map((c) => c.toLowerCase())).size).toBe(4);
      expect([0, 1, 2, 3]).toContain(q.answer);
      expect(q.explanation, q.question).toMatch(/[\u3040-\u30ff\u4e00-\u9fff]/);
      expect(q.question.length).toBeLessThanOrEqual(120);
      for (const c of q.choices) expect(c.length, c).toBeLessThanOrEqual(48);
      expect(JSON.stringify(q)).not.toMatch(/http|www\.|<|>/);
    }
    const old = Object.values(read('science.json')).flatMap((t) => Object.values(t).flat());
    const key = (q) => q.question.toLowerCase().replace(/[^a-z]/g, '');
    const keys = [...all, ...old].map(key);
    expect(keys.filter((k, i) => keys.indexOf(k) !== i)).toEqual([]);
    expect(new Set(all.map((q) => q.id)).size).toBe(all.length);
  });
  it('MAP-09: nhìn độ dài hay vị trí không đoán được đáp án', () => {
    const longest = all.filter((q) => q.choices.every((c, i) => i === q.answer || c.length < q.choices[q.answer].length));
    expect(longest.length / all.length).toBeLessThanOrEqual(0.45);
    for (const g of Object.keys(bank)) for (const i of [0, 1, 2, 3]) expect(all.filter((q) => q.g === g && q.answer === i).length, `${g} vị trí ${i}`).toBeGreaterThanOrEqual(4);
  });
});
