// Bộ sinh số ngẫu nhiên có seed (mulberry32): cùng seed thì cùng dãy số, để đề toán tái tạo được.
export type Rng = { next: () => number; int: (min: number, max: number) => number; pick: <T>(xs: readonly T[]) => T };

export function rng(seed: number): Rng {
  let s = seed >>> 0;
  const next = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const int = (min: number, max: number) => min + Math.floor(next() * (max - min + 1));
  const pick = <T,>(xs: readonly T[]) => xs[Math.floor(next() * xs.length)];
  return { next, int, pick };
}

// Số nguyên khác 0 trong [-max, max]; neg = false thì chỉ số dương.
export function nonZero(r: Rng, max: number, neg = true): number {
  const v = r.int(1, Math.max(1, max));
  return neg && r.next() < 0.5 ? -v : v;
}

// Xáo Fisher–Yates theo r. Để ở đây chứ không ở science.ts: Math Dojo cần xáo mà không cần tải kho câu khoa học.
export function shuffle<T>(r: Rng, xs: readonly T[]): T[] {
  const a = xs.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(r.next() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
