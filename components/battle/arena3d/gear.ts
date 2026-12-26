// Đồ và phần thân mọc thêm khi quái vật lên cấp (specs/ban-do.md, MAP-18): sừng, giáp vai và ngực, giáp tay, mắt và vân sáng, gai năng lượng.
// Vẽ một lần cho mỗi quái vật và mỗi cấp; số đo riêng của từng con ở FIT để giáp vừa người.
import { isBoss, type BossId, type MonsterId } from '../cast.ts';
import { Geo, ball, box, chain, lathe, move, rotX, rotY, rotZ, type Mesh, type Painter, type V3 } from './gl.ts';
import { ring, spike } from './models.ts';

type Fit = { chest: [y: number, z: number, w: number, h: number, d: number]; pad: [x: number, y: number, r: number]; horn: V3; head: [y: number, r: number]; fore: [r: number, y: number]; eye: [x: number, y: number, z: number] };
const FIT: Record<Exclude<MonsterId, BossId>, Fit> = {
  drago: { chest: [0.24, 0.36, 0.33, 0.3, 0.19], pad: [0.4, 0.5, 0.2], horn: [0.36, 0.46, -0.06], head: [0.3, 0.42], fore: [0.145, -0.12], eye: [0.21, 0.42, 0.4] },
  kongo: { chest: [0.34, 0.42, 0.42, 0.25, 0.19], pad: [0.56, 0.6, 0.29], horn: [0.3, 0.44, 0.02], head: [0.24, 0.37], fore: [0.23, -0.16], eye: [0.13, 0.3, 0.42] },
  raiju: { chest: [0.08, 0.26, 0.25, 0.24, 0.17], pad: [0.4, 0.48, 0.18], horn: [0.36, 0.42, 0], head: [0.3, 0.4], fore: [0.145, -0.1], eye: [0.2, 0.36, 0.37] },
  gale: { chest: [0.2, 0.32, 0.33, 0.28, 0.2], pad: [0.4, 0.56, 0.2], horn: [0.3, 0.46, 0], head: [0.26, 0.38], fore: [0.14, -0.1], eye: [0.165, 0.34, 0.37] },
  golmo: { chest: [0.42, 0.34, 0.4, 0.25, 0.15], pad: [0.58, 0.72, 0.27], horn: [0.3, 0.3, 0.04], head: [0.16, 0.36], fore: [0.24, -0.16], eye: [0.14, 0.175, 0.33] },
};
// Kim loại, viền và đá quý theo cấp.
const METAL: Record<number, [string, string, string]> = { 2: ['#efe2c0', '#c9b48a', '#ffffff'], 3: ['#aeb9cf', '#ffcf5a', '#4fd0ff'], 4: ['#3f4468', '#c9d4ff', '#7dffe0'], 5: ['#2b2036', '#ffc53d', '#ff5b3a'] };

export type GearPart = 'head' | 'torso' | 'fore' | 'eyes' | 'veins' | 'spikes';
export type Gear = Partial<Record<GearPart, Mesh>>;
export const GLOW_PARTS: Record<'eyes' | 'veins' | 'spikes', 'head' | 'torso'> = { eyes: 'head', veins: 'torso', spikes: 'torso' };

export function gearOf(p: Pick<Painter, 'mesh'>, who: MonsterId, rank: number): Gear {
  if (rank < 2 || isBoss(who)) return {};
  const f = FIT[who];
  const [metal, trim, gem] = METAL[rank];
  const out: Gear = {};

  const head = new Geo();
  const len = 0.34 + rank * 0.05;
  for (const s of [-1, 1]) {
    // Sừng cong: ba đốt nhỏ dần, đốt sau vểnh lên hơn đốt trước.
    const [x, y, z] = f.horn;
    head.add(lathe([[0.085, -0.04], [0.075, len * 0.4], [0.05, len * 0.55]], 9), METAL[2][0], chain(move(s * x, y, z), rotZ(s * -1.15), rotX(0.25)));
    head.add(lathe([[0.055, 0], [0.035, len * 0.5], [0, len * 0.8]], 9), rank > 3 ? trim : METAL[2][1], chain(move(s * (x + Math.sin(1.15) * len * 0.5), y + Math.cos(1.15) * len * 0.5, z + 0.05), rotZ(s * -0.25), rotX(0.35)));
  }
  if (rank >= 4) {
    // Vành mũ giáp quanh trán và mào giữa.
    const [y, r] = f.head;
    head.add(ring(r + 0.05, 0.07, 0.055), metal, chain(move(0, y + r * 0.62, -0.02), rotX(-0.16)));
    head.add(box(0.17, 0.17, 0.08, 0.03), trim, chain(move(0, y + r * 0.7, r + 0.02), rotZ(Math.PI / 4))).add(ball(0.055), gem, move(0, y + r * 0.7, r + 0.075), false);
    head.add(spike(0.07, rank === 5 ? 0.4 : 0.28, 5), trim, chain(move(0, y + r * 0.95, r * 0.55), rotX(-0.35)));
  }
  out.head = p.mesh(head);
  if (rank < 3) return out;

  const torso = new Geo();
  const [cy, cz, w, h, d] = f.chest;
  torso.add(ball(w + 0.035, h + 0.035, d - 0.02, 20), trim, move(0, cy, cz)).add(ball(w, h, d + 0.015, 20), metal, move(0, cy, cz));
  torso.add(box(0.13, 0.13, 0.05, 0.02), trim, chain(move(0, cy + 0.02, cz + d + 0.015), rotZ(Math.PI / 4))).add(ball(0.045), gem, move(0, cy + 0.02, cz + d + 0.045), false);
  for (const s of [-1, 1]) {
    const [x, y, r] = f.pad;
    const at = chain(move(s * x, y, 0), rotZ(s * -0.55));
    torso.add(lathe([[r * 1.12, -0.05], [r * 1.12, 0.02], [r, 0.03]], 16), trim, at).add(lathe([[r, 0], [r * 0.93, r * 0.45], [r * 0.55, r * 0.85], [0, r]], 16), metal, at);
    if (rank >= 4) for (const k of [-0.5, 0.5]) torso.add(spike(0.06, rank === 5 ? 0.3 : 0.2, 6), trim, chain(at, rotZ(k), move(0, r * 0.86, 0)));
  }
  out.torso = p.mesh(torso);
  if (rank < 4) return out;

  const [r, y] = f.fore;
  out.fore = p.mesh(new Geo().add(lathe([[r, -0.11], [r + 0.035, -0.09], [r + 0.02, 0.09], [r, 0.11]], 14), metal, move(0, y, 0)).add(ring(r + 0.05, 0.05, 0.02), trim, move(0, y - 0.09, 0)).add(ring(r + 0.04, 0.05, 0.02), trim, move(0, y + 0.09, 0)));
  // Phần sáng: vẽ kiểu cộng sáng nên màu ở đây là độ sáng.
  const eyes = new Geo();
  for (const s of [-1, 1]) eyes.add(ball(0.1, 0.075, 0.03, 12), '#ffffff', move(s * f.eye[0], f.eye[1], f.eye[2]), false);
  out.eyes = p.mesh(eyes);
  const veins = new Geo();
  for (const s of [-1, 1]) for (const k of [0, 1, 2]) veins.add(box(0.03, 0.2 - k * 0.03, 0.02, 0.008), '#ffffff', chain(move(0, cy, cz), rotY(s * (0.42 + k * 0.32)), move(0, 0.03 - k * 0.04, (d + w * 0.12 * k) + 0.03), rotZ(s * 0.55)), false);
  out.veins = p.mesh(veins);
  if (rank < 5) return out;

  // Gai năng lượng xòe sau lưng như cánh.
  const spikes = new Geo();
  for (const s of [-1, 1]) for (const k of [0, 1, 2, 3]) spikes.add(lathe([[0, 0], [0.1, 0.25], [0.07, 0.6], [0, 1.25 - k * 0.14]], 5), '#ffffff', chain(move(s * 0.16, 0.48 - k * 0.1, -0.34), rotX(-0.25), rotZ(s * (-0.35 - k * 0.42))), false);
  out.spikes = p.mesh(spikes);
  return out;
}
