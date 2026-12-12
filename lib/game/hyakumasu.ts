// Khởi động 百ます計算 (MTH-09): lưới 10×10, phép cộng số có dấu.
import { rng } from './rng.ts';
import { parseAnswer } from './answer.ts';

export type Grid = { rows: number[]; cols: number[] };
export const RECORD_MIN_CORRECT = 90;

export function makeGrid(seed: number): Grid {
  const r = rng(seed * 7 + 101);
  const line = () => {
    const xs = Array.from({ length: 10 }, () => r.int(1, 9) * (r.next() < 0.5 ? -1 : 1));
    if (!xs.some((v) => v < 0)) xs[r.int(0, 9)] *= -1;
    return xs;
  };
  return { rows: line(), cols: line() };
}

export const cellAnswer = (g: Grid, r: number, c: number) => g.rows[r] + g.cols[c];

export function checkCell(g: Grid, r: number, c: number, input: string) {
  const a = parseAnswer(input);
  return !!a && a.d === 1 && a.n === cellAnswer(g, r, c);
}

export function gridScore(g: Grid, answers: string[][]) {
  let n = 0;
  for (let r = 0; r < 10; r++) for (let c = 0; c < 10; c++) if (checkCell(g, r, c, answers[r]?.[c] ?? '')) n++;
  return n;
}

// Kỷ lục: thời gian nhanh nhất trong các lần đúng ít nhất 90 ô.
export function updateBest(prev: number | null, run: { timeMs: number; correct: number }): number | null {
  if (run.correct < RECORD_MIN_CORRECT) return prev;
  return prev === null ? run.timeMs : Math.min(prev, run.timeMs);
}
