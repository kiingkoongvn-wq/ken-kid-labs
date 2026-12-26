// Hiệu ứng luôn có quanh quái vật trên bản đồ, tăng theo cấp (specs/ban-do.md, MAP-20), và màu trời, đất của từng vùng.
import type { FoeLook } from '../looks.ts';
import { chain, move, rotY, rotZ, size, type V3 } from './gl.ts';
import { circle, clamp, glow, light, shine, zap, type Cast } from './magic.ts';
import type { Props } from './models.ts';

export type Mood = { sky: V3; tint: V3; petals: [V3, V3, V3] };
export const MOODS: Mood[] = [
  { sky: [0.42, 0.79, 0.79], tint: [1, 1, 1], petals: [[1, 0.6, 0.42], [1, 0.85, 0.6], [1, 0.93, 0.85]] },
  { sky: [0.98, 0.8, 0.55], tint: [1.16, 0.98, 0.78], petals: [[0.75, 1, 0.8], [1, 0.95, 0.7], [1, 1, 1]] },
  { sky: [0.66, 0.86, 1], tint: [0.88, 1.06, 1.32], petals: [[1, 1, 1], [0.85, 0.95, 1], [1, 1, 1]] },
  { sky: [0.36, 0.3, 0.62], tint: [0.74, 0.68, 1.06], petals: [[1, 0.92, 0.4], [0.75, 0.7, 1], [1, 1, 0.8]] },
  { sky: [0.62, 0.2, 0.14], tint: [1.02, 0.56, 0.5], petals: [[1, 0.5, 0.15], [1, 0.75, 0.25], [1, 0.35, 0.15]] },
];

// x: chỗ đứng của quái vật. scale: độ nét hiện tại của cảnh; máy chậm (dưới 0,6) thì chỉ còn vòng phép và vài tia lửa.
export function aura(paint: Cast['paint'], fx: Props, look: FoeLook, x: number, now: number, c: V3, scale = 1) {
  const { rank, rage } = look;
  if (!rank) return;
  const lean = scale < 0.6;
  const s: Cast = { paint, fx, now, t: 0, dir: -1, a: x, b: -x, y: 1.2, c, power: 1 };
  const n = lean ? 2 + (rank >> 1) : [0, 3, 6, 11, 14, 18][rank] + (rage ? 6 : 0);
  for (let i = 0; i < n; i++) {
    const h = (i / n + now * (0.45 + rank * 0.05)) % 1;
    const a = i * 2.4 + now * 0.3;
    const r = 0.75 + rank * 0.09;
    paint.draw(fx.spark, chain(move(x + Math.cos(a) * r, 0.1 + h * (0.9 + rank * 0.4), Math.sin(a) * r * 0.6 - 0.1), rotZ(now * 2 + i), size((0.35 + rank * 0.07) * (1 - h))), glow(i % 3 ? c : [1, 1, 1], 1 - h));
  }
  if (rank >= 2) circle(s, x, 1.12 + rank * 0.05, 0.3 + rank * 0.05);
  if (lean) return;
  if (rank >= 3) {
    const beat = 0.5 + 0.5 * Math.sin(now * 2.6);
    shine(s, x, 1.15, -0.7, 1.7 + rank * 0.12 + beat * 0.15, 0.3 + rank * 0.05 + (rage ? 0.2 : 0), c);
    paint.draw(fx.halo, chain(move(x, 1.35, -0.8), rotZ(now * 0.5), size(0.95 + rank * 0.05 + beat * 0.06)), light(c, 0.22 + (rage ? 0.25 : 0)));
  }
  if (rank >= 4 || rage) circle({ ...s, now: -now * 0.7 }, x, 1.72, 0.4, rage ? [1, 0.35, 0.2] : [1, 1, 1]);
  if (rank < 5 && !rage) return;
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + now * 0.5;
    const up = 0.42 + 0.16 * Math.sin(now * 7 + i * 2);
    paint.draw(fx.flame, chain(move(x + Math.cos(a) * 1.35, 0, Math.sin(a) * 0.8 - 0.25), rotY(a), size(0.55, up, 0.55)), light([1, 0.55, 0.2], 0.75));
  }
  // Hai tia sét ngắn, thay chỗ nhau; mờ dần chứ không lóe.
  for (const k of [0, 1]) {
    const t = (now * 0.55 + k * 0.5) % 1;
    const a = clamp(t / 0.12) * (1 - clamp((t - 0.35) / 0.25));
    const side = k ? 1 : -1;
    zap(s, [x + side * 1.25, 2.9], [x + side * 0.9, 0.1], -0.4, 11 + k, 0.035, a * 0.8, [0.75, 0.85, 1]);
  }
}
