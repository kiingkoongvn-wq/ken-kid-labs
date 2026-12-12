// DLY-06, DLY-07: câu dãy số của Daily Challenge (lib/game/logic.ts). Logic thuần.
//
// API mà test này yêu cầu (hợp đồng cho implementer):
//
//   KINDS: readonly ['arith', 'geo2', 'geo3', 'alt', 'square']      Kind = (typeof KINDS)[number]
//     Vị trí trong KINDS là giá trị `kind` ghi vào kết quả (DLY-12), nên chỉ thêm loại mới vào cuối.
//   generateLogic(seed: number) => {
//     kind: Kind
//     params: Record<string, number>   // tham số của luật, tên khóa cố định theo loại:
//                                      //   arith  { start, d }        start 1–20, d 2–9
//                                      //   geo2   { start }           start 1–5
//                                      //   geo3   { start }           start 1–5
//                                      //   alt    { start, a, b }     start 5–20, a 3–9, b 1..a-1
//                                      //   square { n }               n 1–6
//     seq: number[]                    // đúng 5 số nguyên đã biết (số hạng 0..4)
//     answer: number                   // số hạng thứ 5 (chỉ số 5), nguyên
//     explain: string                  // 1–80 ký tự, tiếng Anh ngắn, nói luật của dãy
//   }
//   Luật (số hạng thứ i, i từ 0): arith start + d·i; geo2 start·2^i; geo3 start·3^i; square (n + i)²;
//   alt: bắt đầu từ start, bước chẵn cộng a, bước lẻ trừ b (start, +a, −b, +a, −b, rồi số tiếp theo là +a).
import { describe, it, expect } from 'vitest';
import { KINDS, generateLogic } from '../../lib/game/logic.ts';

const SEEDS = Array.from({ length: 200 }, (_, i) => i + 1);
const inRange = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;

// Tính lại dãy 6 số từ kind và params, độc lập với hàm sinh.
function expected(kind, p) {
  const out = [];
  if (kind === 'arith') for (let i = 0; i < 6; i++) out.push(p.start + p.d * i);
  if (kind === 'geo2') for (let i = 0; i < 6; i++) out.push(p.start * 2 ** i);
  if (kind === 'geo3') for (let i = 0; i < 6; i++) out.push(p.start * 3 ** i);
  if (kind === 'square') for (let i = 0; i < 6; i++) out.push((p.n + i) ** 2);
  if (kind === 'alt') {
    let v = p.start;
    out.push(v);
    for (let i = 1; i < 6; i++) {
      v += i % 2 === 1 ? p.a : -p.b;
      out.push(v);
    }
  }
  return out;
}

describe('dãy số', () => {
  it('DLY-06: KINDS gồm đúng 5 loại theo thứ tự arith, geo2, geo3, alt, square', () => {
    expect([...KINDS]).toEqual(['arith', 'geo2', 'geo3', 'alt', 'square']);
  });

  it('DLY-06: 5 số nguyên đã biết và số tiếp theo nguyên; mọi số có giá trị tuyệt đối tối đa 10000', () => {
    for (const seed of SEEDS) {
      const g = generateLogic(seed);
      expect(g.seq, `seed ${seed}`).toHaveLength(5);
      for (const v of [...g.seq, g.answer]) {
        expect(Number.isInteger(v), `seed ${seed}: ${v}`).toBe(true);
        expect(Math.abs(v), `seed ${seed}`).toBeLessThanOrEqual(10000);
      }
    }
  });

  it('DLY-06: cùng seed cho cùng kết quả; seed 1–200 có đủ cả 5 loại; mỗi dãy có câu giải thích 1–80 ký tự', () => {
    const kinds = new Set();
    for (const seed of SEEDS) {
      const g = generateLogic(seed);
      expect(generateLogic(seed)).toEqual(g);
      kinds.add(g.kind);
      expect(KINDS).toContain(g.kind);
      expect(typeof g.explain).toBe('string');
      const n = [...g.explain].length;
      expect(n, `seed ${seed}`).toBeGreaterThanOrEqual(1);
      expect(n, `seed ${seed}`).toBeLessThanOrEqual(80);
    }
    expect([...kinds].sort()).toEqual([...KINDS].sort());
    // Không phải mọi seed đều ra cùng một dãy.
    expect(new Set(SEEDS.map((s) => JSON.stringify(generateLogic(s).seq))).size).toBeGreaterThan(20);
  });

  it('DLY-07: mỗi loại đúng luật, tính lại từ kind và params (không dùng hàm sinh)', () => {
    const counts = {};
    for (const seed of SEEDS) {
      const g = generateLogic(seed);
      counts[g.kind] = (counts[g.kind] ?? 0) + 1;
      const all = expected(g.kind, g.params);
      expect(g.seq, `seed ${seed} ${g.kind} ${JSON.stringify(g.params)}`).toEqual(all.slice(0, 5));
      expect(g.answer, `seed ${seed} ${g.kind}`).toBe(all[5]);
    }
    for (const k of KINDS) expect(counts[k], k).toBeGreaterThan(0);
  });

  it('DLY-07: khóa và khoảng giá trị của tham số theo từng loại', () => {
    for (const seed of SEEDS) {
      const { kind, params: p } = generateLogic(seed);
      const where = `seed ${seed} ${kind}`;
      if (kind === 'arith') {
        expect(Object.keys(p).sort(), where).toEqual(['d', 'start']);
        expect(inRange(p.d, 2, 9) && inRange(p.start, 1, 20), where).toBe(true);
      } else if (kind === 'geo2' || kind === 'geo3') {
        expect(Object.keys(p), where).toEqual(['start']);
        expect(inRange(p.start, 1, 5), where).toBe(true);
      } else if (kind === 'alt') {
        expect(Object.keys(p).sort(), where).toEqual(['a', 'b', 'start']);
        expect(inRange(p.a, 3, 9), where).toBe(true);
        expect(inRange(p.b, 1, p.a - 1), where).toBe(true);
        expect(inRange(p.start, 5, 20), where).toBe(true);
      } else {
        expect(Object.keys(p), where).toEqual(['n']);
        expect(inRange(p.n, 1, 6), where).toBe(true);
      }
    }
  });
});
