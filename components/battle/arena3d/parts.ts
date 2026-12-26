// Mảnh dùng chung khi dựng quái vật và boss 3D (BTL-24, MAP-21).
import { Geo, ball, chain, lathe, move, rotX, rotZ, type Soup, type V3 } from './gl.ts';
import { spike } from './models.ts';

// Đuôi: chuỗi cầu nhỏ dần theo đường cong.
export const tailOf = (g: Geo, color: string, n: number, r0: number, r1: number, at: (k: number) => V3) => {
  for (let i = 0; i < n; i++) g.add(ball(r0 + (r1 - r0) * (i / (n - 1)), undefined, undefined, 12), color, move(...at(i / (n - 1))));
  return g;
};
export const claws = (g: Geo, color: string, at: V3, r: number, tilt: number, long = 0.14) => {
  for (const k of [-1, 0, 1]) g.add(spike(0.042, long, 6), color, chain(move(at[0] + k * r, at[1], at[2] - Math.abs(k) * 0.02), rotX(tilt), rotZ(k * -0.2)));
  return g;
};
export const limb = (r0: number, r1: number, len: number, seg = 12): Soup => lathe([[0, -len - r1 * 0.5], [r1 * 0.8, -len - r1 * 0.2], [r1, -len * 0.75], [r0, -len * 0.1], [r0 * 0.7, r0 * 0.6], [0, r0 * 0.8]], seg);

export type Parts = { torso: Geo; head: Geo; cloth: Geo; upper: (s: number) => Geo; fore: (s: number) => Geo; leg: () => Geo; wing?: (s: number) => Geo; eye: [V3, number, number, string, string] };
