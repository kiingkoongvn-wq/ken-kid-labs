// Hiệu ứng chiêu thức 3D của Brain Battle (BTL-23, BTL-25): mỗi phép là một hàm vẽ theo thời gian t của đòn, đòn trúng lúc HIT.
import type { Spell } from '../cast.ts';
import { chain, move, rotX, rotY, rotZ, size, type Look, type M4, type Mesh, type V3 } from './gl.ts';
import type { Props } from './models.ts';

const P = Math.PI;
export const HIT = 0.38;
// a: chỗ người ra đòn, b: chỗ người trúng đòn, y: độ cao tay ra chiêu, c: màu của nhân vật, power: độ lớn.
export type Cast = { paint: { draw(m: Mesh, at4: M4, k?: Look): void }; fx: Props; t: number; now: number; dir: 1 | -1; a: number; b: number; y: number; c: V3; power: number };

export const clamp = (x: number) => Math.min(1, Math.max(0, x));
// 0 → 1 → 0 trong khoảng [a, b].
export const hump = (t: number, a: number, b: number) => (t <= a || t >= b ? 0 : Math.sin(((t - a) / (b - a)) * P));
const fade = (t: number, from: number, to: number) => 1 - clamp((t - from) / (to - from));
const noise = (n: number) => {
  const s = Math.sin(n * 127.1) * 43758.5453;
  return s - Math.floor(s);
};
const WHITE: V3 = [1, 1, 1];
const GOLD: V3 = [1, 0.8, 0.35];
const ROCK: V3 = [0.93, 0.87, 0.72];
export const glow = (tint: V3 = WHITE, alpha = 1): Look => ({ tint, alpha: Math.min(0.99, Math.max(0, alpha)), flat: true, bothSides: true });
export const light = (tint: V3, alpha: number): Look => ({ tint, alpha: clamp(alpha), flat: true, add: true, bothSides: true });
export const solid = (tint?: V3): Look => ({ tint, ink: 0.02 });

export function shine({ paint, fx }: Cast, x: number, y: number, z: number, r: number, a: number, tint: V3) {
  if (a <= 0) return;
  paint.draw(fx.light, chain(move(x, y, z), size(r)), light(tint, a));
  paint.draw(fx.pool, chain(move(x, 0.045, 0), size(r * 1.5, 1, r)), light(tint, a * 0.7));
}
// Vòng phép: đứng trước mặt hay nằm dưới đất.
function rune({ paint, fx, now }: Cast, at4: M4, r: number, alpha: number, tint: V3) {
  if (alpha <= 0) return;
  paint.draw(fx.rune, chain(at4, rotZ(now * 1.6), size(r)), light(tint, alpha));
  paint.draw(fx.runeIn, chain(at4, rotZ(-now * 2.4), size(r)), light(tint, alpha));
}
export const ground = (x: number, z = 0) => chain(move(x, 0.06, z), rotX(-P / 2));
export function circle(s: Cast, x: number, r: number, alpha: number, tint = s.c) {
  rune(s, ground(x), r, alpha, tint);
  if (alpha > 0) shine(s, x, 0.4, 0, r, alpha * 0.45, tint);
}
// Tia sét gấp khúc giữa hai điểm, đổi hình 8 lần mỗi giây để không nhấp nháy gắt.
export function zap({ paint, fx, now }: Cast, p: [number, number], q: [number, number], z: number, seed: number, wide: number, alpha: number, tint: V3) {
  if (alpha <= 0) return;
  const n = 7;
  const beat = Math.floor(now * 8) + seed * 31;
  const [dx, dy] = [q[0] - p[0], q[1] - p[1]];
  const len = Math.hypot(dx, dy) || 1;
  let [x0, y0] = p;
  for (let i = 1; i <= n; i++) {
    const off = i === n ? 0 : (noise(beat + i * 3.7) - 0.5) * len * 0.22;
    const [x1, y1] = [p[0] + (dx * i) / n - (dy / len) * off, p[1] + (dy * i) / n + (dx / len) * off];
    const at4 = chain(move(x0, y0, z), rotZ(Math.atan2(y1 - y0, x1 - x0)), size(Math.hypot(x1 - x0, y1 - y0) + 0.03, 1, 1));
    paint.draw(fx.bar, chain(at4, size(1, wide * 3.2, 1)), light(tint, alpha * 0.45));
    paint.draw(fx.bar, chain(at4, move(0, 0, 0.02), size(1, wide, 1)), glow(WHITE, alpha));
    [x0, y0] = [x1, y1];
  }
}
// Cụm lửa: ngoài đỏ cam, trong vàng.
function blaze({ paint, fx }: Cast, x: number, y: number, z: number, r: number, heat: number, alpha = 0.95) {
  if (r <= 0 || alpha <= 0) return;
  paint.draw(fx.puff, chain(move(x, y, z), size(r)), glow(heat > 0.82 ? [1, 0.88, 0.42] : heat > 0.55 ? [1, 0.66, 0.16] : heat > 0.28 ? [1, 0.42, 0.1] : [0.84, 0.18, 0.08], alpha));
}
function dust({ paint, fx }: Cast, x: number, t: number, from: number, big: number, tint = ROCK) {
  for (let i = 0; i < 6; i++) {
    const g = hump(t, from + (i % 3) * 0.04, from + 0.62);
    if (g > 0) paint.draw(fx.puff, chain(move(x + Math.cos(i * 1.05) * (0.3 + (t - from) * 1.5) * big, 0.14 + (t - from) * 0.5, Math.sin(i * 1.05) * 0.5 * big), size(g * 0.6 * big)), solid(tint));
  }
}

const slash = (s: Cast, turn: number, from: number, big: number, tint = s.c, y = 1.05) => {
  const k = (s.t - from) / 0.36;
  if (k <= 0 || k >= 1) return;
  const at4 = (grow: number, z: number) => chain(move(s.b - s.dir * 0.55, y, z), size(s.dir, 1, 1), rotY(-0.25), rotZ(turn + 1.5 - 2.3 * clamp(k * 2.4)), size(big * grow));
  const a = fade(k, 0.45, 1);
  s.paint.draw(s.fx.arc, at4(1.06, 0.62), glow(tint, a * 0.9));
  s.paint.draw(s.fx.arc, at4(0.97, 0.7), glow(WHITE, a));
};
const blades = (s: Cast) => {
  // Ba lưỡi gió hình trăng khuyết bay sang.
  for (let i = 0; i < 3; i++) {
    const k = (s.t - 0.1 - i * 0.1) / 0.34;
    if (k <= 0 || k >= 1.35) continue;
    const at4 = chain(move(s.a + s.dir * 0.6 + (s.b - s.a - s.dir * 0.6) * k, 0.75 + (i % 2) * 0.55, 0.6 - i * 0.12), size(s.dir, 1, 1), rotZ((i - 1) * 0.35 - 0.3), size((0.55 + k * 0.3) * s.power));
    const a = fade(k, 0.95, 1.35);
    s.paint.draw(s.fx.arc, chain(at4, size(1.12)), light([0.45, 1, 0.8], a * 0.8));
    s.paint.draw(s.fx.arc, chain(at4, move(0, 0, 0.04)), glow([0.92, 1, 0.97], a));
  }
};
const tornado = (s: Cast) => {
  const { paint, fx, t, now, b } = s;
  const g = clamp((t - 0.16) / 0.2) * fade(t, 0.92, 1.22);
  if (g <= 0) return;
  const x = s.a + (b - s.a) * clamp((t - 0.1) / 0.28);
  const fire = s.c[0] > 0.95 && s.c[2] < 0.35;
  const tint: V3 = fire ? [1, 0.5, 0.15] : [0.62, 1, 0.9];
  for (let i = 0; i < 9; i++) {
    const h = i / 8;
    const r = (0.28 + h * h * 1.05) * g * s.power;
    const at4 = chain(move(x + Math.sin(now * 5 + h * 4) * 0.12, 0.12 + h * 2.7 * g, 0.15), rotX(0.18), rotY(now * (13 - h * 5) + i * 1.9), size(r, 1 + h, r));
    paint.draw(fx.gust, at4, glow(i % 2 ? WHITE : tint, 0.6 * g));
    paint.draw(fx.gust, chain(at4, rotY(P), size(0.86, 0.8, 0.86)), light(tint, 0.5 * g));
  }
  for (let i = 0; i < 12; i++) {
    const a = now * 9 + i * 2.1;
    const h = (i / 12 + now * 0.9) % 1;
    const r = 0.4 + h * 1.1;
    const at4 = move(x + Math.cos(a) * r, 0.2 + h * 2.7, 0.2 + Math.sin(a) * r * 0.6);
    if (fire) blaze(s, at4[12], at4[13], at4[14], 0.55 * g, 1 - h);
    else paint.draw(fx.petal, chain(at4, rotZ(a), rotX(a * 1.3), size(1.7 * g)), glow(i % 3 ? [0.45, 0.85, 0.45] : [0.85, 1, 0.6]));
  }
  shine(s, x, 0.9, 0.3, 1.8, 0.5 * g, tint);
  dust(s, b, t, 0.4, 1);
};
const bolt = (s: Cast) => {
  for (let i = 0; i < 4; i++) {
    const from = HIT - 0.06 + i * 0.09;
    if (s.t < from || s.t > from + 0.24) continue;
    const x = s.b + (i - 1.5) * 0.42 * (i % 2 ? 1 : -1);
    zap(s, [x + 0.7, 5.6], [x, 0.05], 0.35 + i * 0.1, i, 0.07 * s.power, fade(s.t, from + 0.12, from + 0.24), [0.55, 0.7, 1]);
    shine(s, x, 0.2, 0.4, 1.5, fade(s.t, from, from + 0.24), [0.6, 0.75, 1]);
  }
  sparks(s, 0.98, [0.65, 0.8, 1]);
};
// Tia điện bò quanh người vừa trúng.
const sparks = (s: Cast, until: number, tint: V3) => {
  if (s.t < HIT || s.t > until) return;
  const beat = Math.floor(s.now * 8);
  for (let i = 0; i < 4; i++) {
    const [u, v] = [noise(beat + i * 7), noise(beat * 1.7 + i * 3)];
    const p: [number, number] = [s.b + (u - 0.5) * 1.3, 0.3 + v * 1.4];
    zap(s, p, [p[0] + (v - 0.5) * 0.9, p[1] + (u - 0.5) * 0.9], 0.75, i + 9, 0.025, 0.95, tint);
  }
};

export const SPELLS: Record<Spell, (s: Cast) => void> = {
  slash: (s) => slash(s, 0, 0.35, 0.9 * s.power),
  claws: (s) => {
    for (const i of [-1, 0, 1]) slash(s, i * 0.12, 0.33 + (i + 1) * 0.03, (0.95 + i * 0.24) * s.power, s.c, 1.05 + i * 0.05);
    dust(s, s.b, s.t, HIT, 1);
  },
  circle: (s) => {
    // Vòng phép dưới chân và trước mặt người ra chiêu, vòng nữa mở ra dưới chân đối phương.
    const g = clamp(s.t / 0.14) * fade(s.t, 0.75, 1.05);
    circle(s, s.a, 1.25 * s.power * (0.5 + 0.5 * clamp(s.t / 0.14)), g);
    rune(s, chain(move(s.a + s.dir * 0.95, s.y, 0.35), rotY(s.dir * 0.95)), 0.72 * s.power * clamp(s.t / 0.18), g * 0.95, s.c);
    circle(s, s.b, 1.35 * s.power * clamp((s.t - 0.14) / 0.2), clamp((s.t - 0.14) / 0.1) * fade(s.t, 0.8, 1.1));
  },
  fireball: (s) => {
    for (let i = 0; i < 3; i++) {
      const k = (s.t - 0.06 - i * 0.08) / 0.3;
      if (k <= 0 || k >= 1) continue;
      const at = (q: number): [number, number] => [s.a + s.dir * 0.8 + (s.b - s.a - s.dir * 0.8) * q, s.y + (1 - s.y) * q + Math.sin(q * P) * (0.35 + i * 0.3)];
      for (let j = 5; j >= 0; j--) {
        const [x, y] = at(Math.max(0, k - j * 0.055));
        blaze(s, x, y, 0.55 + i * 0.1 + j * 0.01, (1 - j * 0.13) * 0.95 * s.power, 0.62 - j * 0.12);
      }
      const [x, y] = at(k);
      blaze(s, x, y, 0.85 + i * 0.1, 0.5 * s.power, 1);
      shine(s, x, y, 0.8, 1.2, 0.6, [1, 0.55, 0.2]);
    }
    burst(s, HIT, 1.1 * s.power);
  },
  pillar: (s) => {
    const g = clamp((s.t - 0.3) / 0.1) * fade(s.t, 0.86, 1.15);
    if (g <= 0) return;
    for (let i = 0; i < 26; i++) {
      const h = (i / 26 + s.now * 1.7) % 1;
      const a = i * 2.4 + s.now * 5;
      const r = (0.55 - h * 0.3) * s.power;
      blaze(s, s.b + Math.cos(a) * r, h * 3.3 * g, 0.2 + Math.sin(a) * r * 0.7, (1.35 - h) * 0.95 * g * s.power, 1 - h * 1.1 + (i % 3) * 0.12);
    }
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * P * 2;
      const at4 = chain(move(s.b + Math.cos(a) * 0.95, 0, 0.15 + Math.sin(a) * 0.6), rotZ(Math.sin(s.now * 20 + i) * 0.14), size(g * 1.05, g * (1 + (i % 3) * 0.35), g));
      s.paint.draw(s.fx.flame, at4, { ink: 0.02, flat: true });
      s.paint.draw(s.fx.core, chain(at4, move(0, 0.03, 0.17)), { flat: true });
    }
    s.paint.draw(s.fx.beam, chain(move(s.b, 0, 0.1), size(4.4 * g, 1, 3)), light([1, 0.45, 0.12], 0.35 * g));
    shine(s, s.b, 1, 0.8, 2.8, 0.75 * g, [1, 0.5, 0.18]);
  },
  breath: (s) => {
    // Luồng lửa phun từ miệng, loe dần và quét tới chỗ đối phương.
    const g = clamp((s.t - 0.2) / 0.12) * fade(s.t, 0.82, 1);
    if (g > 0) {
      const x0 = s.a + s.dir * 0.95;
      const y0 = s.y + 0.55;
      for (let i = 0; i < 46; i++) {
        const k = (i / 46 + s.now * 2.6) % 1;
        if (k > clamp((s.t - 0.2) / 0.18) * 1.05) continue;
        const spread = 0.08 + k * 0.62;
        blaze(s, x0 + (s.b + s.dir * 0.35 - x0) * k, y0 + (0.75 - y0) * k + (noise(i * 3.1) - 0.5) * spread * 1.5, 0.55 + (noise(i * 5.7) - 0.5) * spread, (0.32 + k * (0.6 + noise(i * 2.3) * 0.5)) * g, 1.05 - k * 0.6 - noise(i) * 0.45, 0.92);
      }
      shine(s, x0, y0, 0.9, 1.1, 0.9 * g, [1, 0.8, 0.35]);
      shine(s, s.b, 0.8, 0.9, 2.4, 0.7 * g, [1, 0.45, 0.15]);
    }
    burst(s, HIT, 0.9);
  },
  blades,
  tornado,
  spikes: (s) => {
    // Gai đá mọc nối nhau từ người ra chiêu tới đối phương.
    for (let i = 0; i < 12; i++) {
      const k = Math.min(1, i / 7);
      const from = 0.16 + k * 0.2;
      const g = clamp((s.t - from) / 0.07) * fade(s.t, 0.92 + (i % 4) * 0.05, 1.16);
      if (g <= 0) continue;
      const near = i > 6;
      const ang = i * 1.3;
      const x = near ? s.b + Math.cos(ang) * 0.75 : s.a + s.dir * 1.1 + (s.b - s.a - s.dir * 1.5) * k;
      const z = near ? Math.sin(ang) * 0.55 : ((i % 2) - 0.5) * 0.5;
      s.paint.draw(s.fx.spike, chain(move(x, -0.05, z), rotZ(-s.dir * 0.28 - (near ? Math.cos(ang) * 0.35 : 0)), rotY(i), size(g * (near ? 1.05 : 0.5 + k * 0.4) * s.power, g * (near ? 1.25 + (i % 3) * 0.25 : 0.6 + k * 0.5) * s.power, g * 0.9)), solid());
    }
    for (let i = 0; i < 9; i++) {
      const h = s.t - HIT;
      if (h > 0 && h < 0.75) s.paint.draw(s.fx.rock, chain(move(s.b + (noise(i) - 0.5) * (1 + h * 5), 0.4 + h * (3 + noise(i * 3) * 2.4) - h * h * 7, 0.4), rotZ(h * 9 + i), size((0.18 + noise(i * 9) * 0.16) * fade(h, 0.5, 0.75))), solid());
    }
    dust(s, s.b, s.t, HIT - 0.04, 1.3 * s.power);
  },
  boulder: (s) => {
    const k = (s.t - 0.04) / 0.34;
    if (k > 0 && k < 1) {
      const lift = clamp(s.t / 0.12);
      s.paint.draw(s.fx.rock, chain(move(s.a + s.dir * 0.5 + (s.b - s.a - s.dir * 0.5) * k, s.y + 0.5 + Math.sin(k * P) * 1.1 - k * 0.9, 0.35), rotZ(-s.dir * k * 6), size(0.72 * lift * s.power)), solid());
      s.paint.draw(s.fx.pool, chain(move(s.b, 0.045, 0), size(1.2 * k, 1, 0.8 * k)), glow([0.03, 0.05, 0.07], 0.35 * k));
    }
    const h = s.t - HIT;
    if (h > 0 && h < 0.72)
      for (let i = 0; i < 10; i++) s.paint.draw(s.fx.rock, chain(move(s.b + (noise(i * 2) - 0.5) * (0.8 + h * 6), 0.8 + h * (2 + noise(i * 5) * 2.6) - h * h * 7.5, 0.5), rotZ(h * 11 + i), rotX(i), size((0.2 + noise(i * 7) * 0.22) * fade(h, 0.45, 0.72) * s.power)), solid());
    dust(s, s.b, s.t, HIT, 1.4);
  },
  roar: (s) => {
    // Sóng âm: các vòng tròn loe dần.
    for (let i = 0; i < 5; i++) {
      const k = (s.t - 0.14 - i * 0.09) / 0.4;
      if (k <= 0 || k >= 1) continue;
      const at4 = chain(move(s.a + s.dir * 0.9 + (s.b - s.a) * k, s.y + 0.5 - k * 0.5, 0.4), rotY(s.dir * 1.05), rotX(P / 2), size(0.25 + k * 1.15, 1, 0.25 + k * 1.15));
      s.paint.draw(s.fx.ring, at4, glow(i % 2 ? WHITE : s.c, fade(k, 0.5, 1)));
      s.paint.draw(s.fx.ring, chain(at4, size(1.12, 1, 1.12)), light(s.c, fade(k, 0.5, 1) * 0.6));
    }
    dust(s, s.b, s.t, HIT, 1.2);
  },
  bolt,
  chain: (s) => {
    const g = clamp((s.t - 0.2) / 0.08) * fade(s.t, 0.66, 0.84);
    if (g > 0) {
      for (let i = 0; i < 4; i++) zap(s, [s.a + s.dir * 0.85, s.y + 0.15 + i * 0.12], [s.b, 0.45 + i * 0.32], 0.6 + i * 0.06, i, 0.05 * s.power, g * (i ? 0.8 : 1), [0.5, 0.65, 1]);
      shine(s, s.a + s.dir * 0.9, s.y + 0.3, 0.8, 1, g, [0.6, 0.75, 1]);
      shine(s, s.b, 0.95, 0.8, 1.7, g * 0.9, [0.55, 0.7, 1]);
    }
    sparks(s, 1.05, [0.65, 0.8, 1]);
  },
  shards: (s) => {
    for (let i = 0; i < 9; i++) {
      const k = (s.t - 0.08 - i * 0.03) / 0.24;
      if (k <= 0 || k > 2.6) continue;
      const f = Math.min(1, k);
      const [y0, y1] = [s.y + 0.6 - (i % 3) * 0.45, 0.45 + ((i * 7) % 9) * 0.13];
      const x0 = s.a + s.dir * (0.5 + (i % 3) * 0.2);
      const x1 = s.b + s.dir * (((i * 5) % 7) * 0.09 - 0.3);
      s.paint.draw(s.fx.dart, chain(move(x0 + (x1 - x0) * f, y0 + (y1 - y0) * f, 0.5 + ((i * 3) % 5) * 0.08), rotZ(Math.atan2(y1 - y0, x1 - x0) - P / 2), size((0.75 + (i % 3) * 0.2) * s.power * fade(k, 1.8, 2.6))), solid());
    }
    shine(s, s.b, 0.9, 0.7, 1.8, hump(s.t, 0.3, 0.95) * 0.7, [0.55, 0.85, 1]);
  },
  crystals: (s) => {
    for (let i = 0; i < 13; i++) {
      const big = i > 8;
      const a = (i / (big ? 4 : 9)) * P * 2;
      const g = clamp((s.t - 0.26 - (i % 4) * 0.035) / 0.09) * fade(s.t, 0.96, 1.16) * s.power;
      if (g <= 0) continue;
      const r = big ? 0.5 : 1.05;
      s.paint.draw(s.fx.ice, chain(move(s.b + Math.cos(a) * r, 0, Math.sin(a) * r * 0.7), rotZ(-Math.cos(a) * 0.42), size(g * (big ? 1.45 : 0.85 + (i % 3) * 0.25))), solid());
    }
    for (let i = 0; i < 10; i++) {
      const h = s.t - HIT;
      if (h > 0 && h < 0.7) s.paint.draw(s.fx.spark, chain(move(s.b + Math.cos(i * 1.9) * (0.4 + h * 2.2), 0.6 + noise(i) * 1.6 + h, 0.8), rotZ(i + h * 4), size(1.4 * fade(h, 0.3, 0.7))), glow([0.85, 0.97, 1]));
    }
    shine(s, s.b, 0.7, 0.6, 2.4, hump(s.t, 0.26, 1.16) * 0.7, [0.5, 0.82, 1]);
  },
  seals: (s) => {
    // Bùa giấy xòe quạt trước mặt rồi bay sang dán quanh đối phương và nổ.
    for (let i = 0; i < 9; i++) {
      const out = clamp(s.t / 0.14);
      const k = clamp((s.t - 0.14 - i * 0.012) / 0.22);
      const e = k * k * (3 - 2 * k);
      const gone = fade(s.t, 0.72 + i * 0.02, 0.86 + i * 0.02);
      if (out <= 0 || gone <= 0) continue;
      const a = P / 2 + (i - 4) * 0.36 * out;
      const [x0, y0] = [s.a + s.dir * 0.75 + Math.cos(a) * 0.95, s.y + Math.sin(a) * 0.95 - 0.1];
      const b = (i / 9) * P * 2 + s.now * 2.6;
      const [x1, y1, z1] = [s.b + Math.cos(b) * 1.05, 0.55 + (i % 3) * 0.5, 0.35 + Math.sin(b) * 0.7];
      const at4 = chain(move(x0 + (x1 - x0) * e, y0 + (y1 - y0) * e + Math.sin(e * P) * 0.4, 0.6 + (z1 - 0.6) * e), rotZ((a - P / 2) * (1 - e) + Math.sin(e * P) * 5), rotY(e * 0.5 * Math.cos(b)), size(s.power * gone));
      s.paint.draw(s.fx.card, at4, { flat: true, bothSides: true });
      if (i % 3 === 0) shine(s, at4[12], at4[13], at4[14] + 0.1, 0.55, 0.55 * gone, [0.8, 0.45, 1]);
    }
    burst(s, 0.7, 1, [0.78, 0.5, 1]);
    shine(s, s.b, 1, 0.7, 2, hump(s.t, 0.34, 1.1) * 0.6, [0.7, 0.4, 1]);
  },
  feathers: (s) => {
    for (let i = 0; i < 14; i++) {
      const k = (s.t - 0.06 - i * 0.022) / 0.28;
      if (k <= 0 || k > 2) continue;
      const f = Math.min(1, k);
      const x0 = s.a + s.dir * 0.4 + (noise(i) - 0.5);
      const y0 = s.y + 1.2 + noise(i * 3) * 0.9;
      const x1 = s.b + (noise(i * 7) - 0.5) * 1.3;
      const y1 = 0.25 + noise(i * 5) * 1.2;
      s.paint.draw(s.fx.feather, chain(move(x0 + (x1 - x0) * f, y0 + (y1 - y0) * f, 0.4 + noise(i * 9) * 0.5), rotZ(Math.atan2(y1 - y0, x1 - x0) - P / 2), size(1.05 * fade(k, 1.4, 2))), solid(i % 2 ? [0.55, 0.95, 0.88] : WHITE));
    }
    blades(s);
  },
  // ---------- tuyệt chiêu đầu tiên của từng chiến binh, dài 1,85 giây ----------
  crimson: (s) => {
    for (let i = 0; i < 11; i++) {
      const g = Math.max(hump(s.t, 0.4 + (i % 4) * 0.04, 0.96), hump(s.t, 0.92 + (i % 4) * 0.04, 1.7 + (i % 3) * 0.05) * 1.25);
      if (g <= 0) continue;
      const a = (i / 11) * P * 2;
      const at4 = chain(move(s.b + Math.cos(a) * 1.05, 0, Math.sin(a) * 0.7), rotZ(Math.sin(s.t * 22 + i) * 0.12), size(1.2, g * (1.5 + (i % 3) * 0.4), 1.15));
      s.paint.draw(s.fx.flame, at4, { ink: 0.02, flat: true });
      s.paint.draw(s.fx.core, chain(at4, move(0, 0.03, 0.17)), { flat: true });
    }
    circle(s, s.b, 1.7, clamp((s.t - 0.2) / 0.15) * fade(s.t, 1.5, 1.8), [1, 0.4, 0.15]);
  },
  storm: (s) => {
    for (let i = 0; i < 12; i++) {
      const k = (s.t - 0.27 - i * 0.03) / 0.16;
      if (k <= 0 || k > 4) continue;
      const f = Math.min(1, k);
      const [y0, y1] = [2.5, 0.35 + ((i * 7) % 10) * 0.13];
      const x0 = s.a * 0.55;
      const stuck = k > 1;
      s.paint.draw(s.fx.shuriken, chain(move(x0 + (s.b + s.dir * (((i * 3) % 5) * 0.12 - 0.2) - x0) * f, y0 + (y1 - y0) * f - (stuck ? (k - 1) * 0.35 : 0), ((i * 5) % 7) * 0.12 + 0.15), rotY(s.dir * 0.4), rotZ(stuck ? i : k * 14 + i), size(1.2)), solid());
    }
    circle(s, s.a, 1.5, clamp(s.t / 0.15) * fade(s.t, 0.8, 1), s.c);
  },
  moon: (s) => {
    for (let i = 0; i < 9; i++) {
      const g = clamp((s.t - 0.4 - (i % 4) * 0.03) / 0.1) * fade(s.t, 1.62, 1.78) * (s.t > 0.96 ? 1.25 : 0.8);
      if (g <= 0) continue;
      const a = (i / 9) * P * 2;
      s.paint.draw(s.fx.ice, chain(move(s.b + Math.cos(a) * 1.05, 0, Math.sin(a) * 0.65), rotZ(-Math.cos(a) * 0.4), size(g * (1.1 + (i % 3) * 0.3))), solid());
    }
    const g = hump(s.t, 0.18, 1.75);
    if (g > 0) s.paint.draw(s.fx.moon, chain(move(s.b, 2, -1.6), rotZ(0.4), size(g * 1.25)), glow());
    circle(s, s.b, 1.7, clamp((s.t - 0.2) / 0.15) * fade(s.t, 1.5, 1.8), [0.45, 0.8, 1]);
  },
  drum: (s) => {
    for (const from of [0.34, 0.9])
      for (let i = 0; i < 4; i++) {
        const at = from + i * 0.05;
        if (s.t < at || s.t > at + 0.26) continue;
        const x = s.b + (i - 1.5) * 0.55;
        zap(s, [x + 0.8, 6], [x, 0.05], 0.3 + i * 0.12, i, from > 0.5 ? 0.13 : 0.08, fade(s.t, at + 0.14, at + 0.26), [1, 0.8, 0.3]);
        shine(s, x, 0.2, 0.4, 1.8, fade(s.t, at, at + 0.26), GOLD);
      }
    if (s.t < 1.6) sparks(s, 1.6, [1, 0.9, 0.5]);
    circle(s, s.b, 1.7, clamp((s.t - 0.2) / 0.15) * fade(s.t, 1.5, 1.8), GOLD);
  },
};

// Quả nổ: các cụm lửa tung ra.
function burst(s: Cast, from: number, big: number, tint?: V3) {
  const h = s.t - from;
  if (h <= 0 || h > 0.55) return;
  for (let i = 0; i < 14; i++) {
    const a = i * 2.4;
    const r = (0.15 + Math.sqrt(h) * 1.1) * big * (0.6 + noise(i) * 0.5);
    const [x, y, z, q] = [s.b + Math.cos(a) * r, 0.9 + Math.sin(a) * r * 0.9 + h * 0.6, 0.5 + noise(i * 3) * 0.3, (0.75 * big + (i % 3) * 0.22) * fade(h, 0.12, 0.55)];
    if (tint) {
      if (q > 0) s.paint.draw(s.fx.puff, chain(move(x, y, z), size(q * 0.8)), glow(i % 3 ? tint : WHITE, 0.9));
    } else blaze(s, x, y, z, q, 0.95 - h * 1.5 - (i % 4) * 0.2);
  }
  shine(s, s.b, 0.9, 0.9, 2.3 * big, fade(h, 0.1, 0.55), tint ?? [1, 0.55, 0.2]);
}

// Khiên cầu lục giác trước người đỡ đòn (đứng ở b); đòn của đối phương nổ trên mặt khiên.
export function shield(s: Cast) {
  const g = clamp(s.t / 0.07) * fade(s.t, 0.36, 0.52);
  if (g <= 0) return;
  const hit = hump(s.t, 0.02, 0.34);
  const r = 1.28 * (0.75 + 0.25 * clamp(s.t / 0.07)) + clamp((s.t - 0.36) / 0.16) * 0.5;
  const at4 = chain(move(s.b, 1.02, 0), rotY(-s.dir * 0.5), size(r));
  s.paint.draw(s.fx.hexFill, at4, light([0.2, 0.55, 1], (0.22 + hit * 0.35) * g));
  s.paint.draw(s.fx.hex, at4, light([0.55, 0.88, 1], g));
  // Sóng lan từ chỗ trúng và tia lửa màu của kẻ tấn công.
  const x = s.b - s.dir * 1.15;
  for (const k of [0, 1]) {
    const w = clamp((s.t - 0.03 - k * 0.08) / 0.3);
    if (w > 0 && w < 1) s.paint.draw(s.fx.ring, chain(move(x, 1.1, 0.35), rotY(-s.dir * 1.1), rotX(P / 2), size(0.2 + w * 0.95, 1, 0.2 + w * 0.95)), glow(k ? WHITE : s.c, 1 - w));
  }
  for (let i = 0; i < 12; i++) {
    const a = noise(i) * P * 2;
    const q = fade(s.t, 0.12, 0.42);
    if (q > 0) s.paint.draw(s.fx.spark, chain(move(x + Math.cos(a) * s.t * 4, 1.1 + Math.sin(a) * s.t * 4, 0.8), rotZ(i), size(1.5 * q)), glow(i % 2 ? s.c : WHITE));
  }
  shine(s, x, 1.1, 0.6, 1.5, hit, s.c);
  shine(s, s.b, 1, 0.2, 1.9, g * 0.35, [0.35, 0.7, 1]);
  circle(s, s.b, 1.45, g * 0.8, [0.45, 0.8, 1]);
}
