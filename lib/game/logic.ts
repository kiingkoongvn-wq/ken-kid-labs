// Câu dãy số của Daily Challenge (DLY-06, DLY-07): 5 số đã biết, tìm số tiếp theo. Logic thuần, sinh theo seed.
import { rng } from './rng.ts';

// Vị trí trong KINDS là giá trị `kind` ghi vào kết quả (DLY-12): chỉ thêm loại mới vào cuối.
export const KINDS = ['arith', 'geo2', 'geo3', 'alt', 'square'] as const;
export type Kind = (typeof KINDS)[number];
export type Logic = { kind: Kind; params: Record<string, number>; seq: number[]; answer: number; explain: string };

export function generateLogic(seed: number): Logic {
  const r = rng(seed * 2654435 + 17);
  r.next(); // bỏ giá trị đầu cho seed nhỏ phân tán hơn
  const kind = KINDS[r.int(0, KINDS.length - 1)];
  // Dãy 6 số: 5 số đầu hiện ra, số thứ 6 là đáp án.
  let all: number[] = [];
  let params: Record<string, number> = {};
  let explain = '';
  if (kind === 'arith') {
    params = { start: r.int(1, 20), d: r.int(2, 9) };
    all = Array.from({ length: 6 }, (_, i) => params.start + params.d * i);
    explain = `Add ${params.d} each time.`;
  } else if (kind === 'geo2' || kind === 'geo3') {
    const m = kind === 'geo2' ? 2 : 3;
    params = { start: r.int(1, 5) };
    all = Array.from({ length: 6 }, (_, i) => params.start * m ** i);
    explain = `Multiply by ${m} each time.`;
  } else if (kind === 'alt') {
    const a = r.int(3, 9);
    params = { start: r.int(5, 20), a, b: r.int(1, a - 1) };
    all = [params.start];
    for (let i = 1; i < 6; i++) all.push(all[i - 1] + (i % 2 === 1 ? params.a : -params.b));
    explain = `Add ${params.a}, then subtract ${params.b}, again and again.`;
  } else {
    params = { n: r.int(1, 6) };
    all = Array.from({ length: 6 }, (_, i) => (params.n + i) ** 2);
    explain = 'These are square numbers: 1×1, 2×2, 3×3, …';
  }
  return { kind, params, seq: all.slice(0, 5), answer: all[5], explain };
}
