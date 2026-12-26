// Mẫu 3D của năm quái vật do máy điều khiển (BTL-24): tự thiết kế, tròn trịa, mặt dữ mà không đáng sợ.
// Quay mặt về +z như chiến binh, cao khoảng 2 rồi mới phóng to theo SIZE.
import { isMonster, type ActorId, type MonsterId } from '../cast.ts';
import { Geo, ball, box, chain, lathe, move, rod, rotX, rotY, rotZ, rough, size, strip, type M4, type Painter, type Soup, type V3 } from './gl.ts';
import { BONES, SIDE, human, ring, spike, type Bones, type Model } from './models.ts';

const P = Math.PI;
export const SIZE: Record<MonsterId, number> = { drago: 1.32, kongo: 1.38, raiju: 1.28, gale: 1.3, golmo: 1.42 };
const RIG: Record<MonsterId, Bones> = {
  drago: { neck: [0, 0.62, 0.1], hip: 0.46, shoulder: [0.34, 0.44, 0.08], elbow: [0, -0.2, 0], wrist: [0, -0.2, 0], leg: [0.24, 0.02, 0], tail: [0, 0, -0.32], tailOn: 'torso', wing: [0.14, 0.46, -0.26], size: SIZE.drago, flat: 0.1 },
  kongo: { neck: [0, 0.56, 0.22], hip: 0.44, shoulder: [0.5, 0.5, 0.05], elbow: [0, -0.32, 0], wrist: [0, -0.34, 0], leg: [0.26, 0, 0], tail: [0, 0, -0.3], tailOn: 'torso', size: SIZE.kongo, flat: 0.08 },
  raiju: { neck: [0, 0.54, 0.1], hip: 0.48, shoulder: [0.32, 0.42, 0.04], elbow: [0, -0.22, 0], wrist: [0, -0.22, 0], leg: [0.2, 0.02, 0], tail: [0, 0.02, -0.26], tailOn: 'torso', size: SIZE.raiju, flat: 0.16 },
  gale: { neck: [0, 0.6, 0.06], hip: 0.44, shoulder: [0.36, 0.5, -0.02], elbow: [0, -0.34, 0], wrist: [0, -0.3, 0], leg: [0.17, 0, 0.04], tail: [0, 0, -0.32], tailOn: 'torso', size: SIZE.gale, flat: 0.06 },
  golmo: { neck: [0, 0.68, 0.12], hip: 0.42, shoulder: [0.56, 0.52, 0], elbow: [0, -0.28, 0], wrist: [0, -0.3, 0], leg: [0.26, 0, 0], tail: [0, 0.5, -0.3], tailOn: 'torso', size: SIZE.golmo, flat: 0.04 },
};
export const bones = (who: ActorId): Bones => (isMonster(who) ? RIG[who] : BONES[who]);

// Mắt to có tròng màu, mày xếch; nhắm và cười dùng nét gập.
function gaze(kind: 'open' | 'shut' | 'glad', at: V3, turn: number, big: number, iris: string, brow: string): Geo {
  const g = new Geo();
  for (const s of [-1, 1]) {
    const spot = (m: M4) => chain(move(s * at[0], at[1], at[2]), rotY(s * turn), size(big), m);
    if (kind === 'open') {
      g.add(ball(0.095, 0.1, 0.04, 14), '#fffbe8', spot(size(1)));
      g.add(ball(0.058, 0.076, 0.03, 12), iris, spot(move(s * -0.016, -0.01, 0.026)), false);
      g.add(ball(0.03, 0.056, 0.02, 10), '#1d1626', spot(move(s * -0.018, -0.01, 0.044)), false);
      g.add(ball(0.016, 0.02, 0.012, 6), '#ffffff', spot(move(s * -0.018 + 0.02, 0.026, 0.06)), false);
      g.add(box(0.26, 0.07, 0.09, 0.03), brow, spot(chain(move(0, 0.1, 0.02), rotZ(s * 0.38))));
    } else for (const k of [-1, 1]) {
      const m = kind === 'shut' ? chain(move(0, k * 0.045, 0.03), rotZ(s * k * 0.5)) : chain(move(k * 0.05, 0, 0.03), rotZ(k * -0.75));
      g.add(box(0.17, 0.045, 0.04, 0.015), '#1d1626', spot(m), false);
    }
  }
  return g;
}
// Đuôi: chuỗi cầu nhỏ dần theo đường cong.
const tailOf = (g: Geo, color: string, n: number, r0: number, r1: number, at: (k: number) => V3) => {
  for (let i = 0; i < n; i++) g.add(ball(r0 + (r1 - r0) * (i / (n - 1)), undefined, undefined, 12), color, move(...at(i / (n - 1))));
  return g;
};
const claws = (g: Geo, color: string, at: V3, r: number, tilt: number, long = 0.14) => {
  for (const k of [-1, 0, 1]) g.add(spike(0.042, long, 6), color, chain(move(at[0] + k * r, at[1], at[2] - Math.abs(k) * 0.02), rotX(tilt), rotZ(k * -0.2)));
  return g;
};
const limb = (r0: number, r1: number, len: number, seg = 12): Soup => lathe([[0, -len - r1 * 0.5], [r1 * 0.8, -len - r1 * 0.2], [r1, -len * 0.75], [r0, -len * 0.1], [r0 * 0.7, r0 * 0.6], [0, r0 * 0.8]], seg);

type Parts = { torso: Geo; head: Geo; cloth: Geo; upper: (s: number) => Geo; fore: (s: number) => Geo; leg: () => Geo; wing?: (s: number) => Geo; eye: [V3, number, number, string, string] };

function drago(): Parts {
  const [red, dark, cream, horn] = ['#d8402c', '#9c2432', '#ffdf9e', '#fff3d6'];
  const torso = new Geo().add(lathe([[0, -0.18], [0.3, -0.16], [0.44, 0.06], [0.4, 0.3], [0.26, 0.54], [0.2, 0.72], [0, 0.74]], 20), red);
  torso.add(ball(0.33, 0.4, 0.2, 18), cream, move(0, 0.16, 0.28));
  for (const y of [0, 0.13, 0.26, 0.39]) torso.add(box(0.36 - Math.abs(y - 0.15) * 0.5, 0.022, 0.03, 0.01), '#e8b56a', move(0, y, 0.485 - (y - 0.16) ** 2 * 1.6), false);
  for (let i = 0; i < 4; i++) torso.add(spike(0.09, 0.2, 5), '#ffb43a', chain(move(0, 0.6 - i * 0.18, -0.24 - i * 0.055), rotX(-1.2)));
  const head = new Geo().add(ball(0.42, 0.38, 0.4, 22), red, move(0, 0.3, 0));
  head.add(ball(0.27, 0.19, 0.3, 18), red, move(0, 0.22, 0.38)).add(ball(0.245, 0.1, 0.27, 16), cream, move(0, 0.075, 0.33));
  head.add(ball(0.2, 0.05, 0.24, 14), '#6d1420', move(0, 0.135, 0.42), false);
  for (const s of [-1, 1]) {
    head.add(ball(0.035, 0.028, 0.03, 8), '#6d1420', move(s * 0.1, 0.33, 0.635), false).add(ball(0.09, 0.07, 0.09, 10), red, move(s * 0.12, 0.33, 0.55));
    head.add(spike(0.036, 0.1, 6), '#ffffff', chain(move(s * 0.16, 0.16, 0.56), rotX(P)));
    head.add(lathe([[0.1, 0], [0.085, 0.16], [0.05, 0.34], [0, 0.5]], 9), horn, chain(move(s * 0.2, 0.56, -0.08), rotZ(s * -0.3), rotX(-0.75)));
    for (const k of [0, 1, 2]) head.add(spike(0.075, 0.24 - k * 0.04, 5), dark, chain(move(s * 0.37, 0.26 - k * 0.12, -0.08), rotZ(s * (-1.5 - k * 0.3)), rotX(-0.5)));
  }
  for (let i = 0; i < 3; i++) head.add(spike(0.08, 0.2, 5), '#ffb43a', chain(move(0, 0.62 - i * 0.14, 0.02 - i * 0.18), rotX(-0.5 - i * 0.4)));
  const cloth = tailOf(new Geo(), red, 11, 0.24, 0.06, (k) => [0, -0.12 + k * k * 0.75, -0.05 - k * 1.05]);
  for (let i = 0; i < 5; i++) cloth.add(spike(0.06, 0.15, 5), '#ffb43a', chain(move(0, 0.07 + (i / 5) ** 2 * 0.75 - 0.06, -0.1 - (i / 5) * 1.05), rotX(-0.5)));
  cloth.add(lathe([[0, -0.05], [0.14, 0.1], [0.1, 0.26], [0, 0.46]], 8), '#ff8a1f', move(0, 0.66, -1.1)).add(lathe([[0, 0], [0.075, 0.1], [0, 0.28]], 7), '#ffe066', move(0, 0.68, -1.0));
  return {
    torso, head, cloth,
    upper: () => new Geo().add(limb(0.13, 0.1, 0.2), red),
    fore: () => claws(new Geo().add(limb(0.1, 0.12, 0.2), red), horn, [0, -0.26, 0.06], 0.07, P - 0.5),
    leg: () => claws(new Geo().add(ball(0.21, 0.24, 0.24, 14), red, move(0, -0.1, 0.02)).add(box(0.27, 0.15, 0.42, 0.07), dark, move(0, -0.385, 0.08)), horn, [0, -0.41, 0.26], 0.08, P / 2, 0.12),
    wing: (s) => {
      const q = (pts: [number, number][]) => pts.map(([x, y]) => [x * s, y] as [number, number]);
      const g = new Geo().add(strip(q([[0, 0.05], [0.4, 0.62], [0.8, 0.72], [1.3, 0.5]]), q([[0.02, -0.1], [0.42, -0.02], [0.74, -0.08], [1.12, -0.2]]), 0.04), '#ff9a3a');
      for (const [x, y, x2, y2] of [[0, 0, 0.42, 0.68], [0.42, 0.68, 0.42, -0.05], [0.42, 0.68, 0.75, -0.12], [0.42, 0.68, 1.12, -0.24], [0.42, 0.68, 1.36, 0.5]]) g.add(rod(0.05, 0.026, Math.hypot(x2 - x, y2 - y), 6), dark, chain(move(x * s, y, 0), rotZ(Math.atan2(y2 - y, (x2 - x) * s) - P / 2)));
      return g.add(spike(0.05, 0.16, 6), horn, move(0.42 * s, 0.68, 0));
    },
    eye: [[0.21, 0.42, 0.33], 0.5, 1, '#ffb21a', dark],
  };
}

function kongo(): Parts {
  const [fur, dark, skin] = ['#6b4632', '#4a2e24', '#d9a57c'];
  const torso = new Geo().add(lathe([[0, -0.2], [0.34, -0.18], [0.42, 0.04], [0.55, 0.36], [0.42, 0.6], [0, 0.7]], 20), fur);
  for (const s of [-1, 1]) torso.add(ball(0.24, 0.19, 0.14, 14), skin, move(s * 0.19, 0.36, 0.42)).add(ball(0.27, 0.25, 0.27, 14), dark, move(s * 0.48, 0.52, -0.02));
  for (const [x, y] of [[-0.11, 0.12], [0.11, 0.12], [-0.1, -0.02], [0.1, -0.02]]) torso.add(ball(0.12, 0.08, 0.08, 10), skin, move(x, y, 0.4));
  torso.add(ring(0.44, 0.12, 0.09), '#c8452f', move(0, -0.1, 0)).add(box(0.2, 0.2, 0.07, 0.04), '#ffcf5a', move(0, -0.1, 0.45));
  torso.add(box(0.24, 0.34, 0.05, 0.02), '#c8452f', move(0, -0.28, 0.4));
  for (let i = 0; i < 6; i++) torso.add(spike(0.13, 0.26, 5), dark, chain(move(((i % 3) - 1) * 0.24, 0.52 - Math.floor(i / 3) * 0.24, -0.4), rotX(-2.2)));
  const head = new Geo().add(ball(0.36, 0.34, 0.34, 20), fur, move(0, 0.24, 0));
  head.add(ball(0.29, 0.2, 0.18, 16), skin, move(0, 0.26, 0.22)).add(ball(0.26, 0.19, 0.24, 16), skin, move(0, 0.06, 0.26));
  head.add(box(0.56, 0.12, 0.16, 0.05), dark, move(0, 0.4, 0.29));
  head.add(box(0.32, 0.075, 0.05, 0.02), '#5a1a1e', move(0, 0.03, 0.485), false);
  for (const s of [-1, 1]) {
    head.add(ball(0.03, 0.022, 0.02, 8), '#5a3324', move(s * 0.05, 0.16, 0.475), false).add(spike(0.036, 0.11, 6), '#ffffff', move(s * 0.12, 0, 0.5));
    head.add(ball(0.1, 0.12, 0.05, 12), skin, chain(move(s * 0.37, 0.24, 0.02), rotY(s * 0.7)));
  }
  for (const [x, z, a] of [[0, 0.06, 0.1], [-0.14, 0, -0.1], [0.14, 0, -0.1], [0, -0.14, -0.7], [-0.16, -0.2, -0.9], [0.16, -0.2, -0.9]]) head.add(spike(0.15, 0.3, 6), dark, chain(move(x, 0.5 - Math.abs(z) * 0.3, z), rotZ(-x * 2), rotX(a)));
  return {
    torso, head, cloth: new Geo().add(ball(0.12), dark),
    upper: () => new Geo().add(limb(0.22, 0.17, 0.32), fur),
    fore: () => {
      const g = new Geo().add(limb(0.18, 0.21, 0.3), dark).add(ring(0.235, 0.08, 0.05), '#ffcf5a', move(0, -0.2, 0)).add(ball(0.21, 0.19, 0.22, 14), skin, move(0, -0.42, 0.02));
      for (const k of [-1.5, -0.5, 0.5, 1.5]) g.add(ball(0.062, 0.09, 0.075, 8), skin, move(k * 0.095, -0.48, 0.16));
      return g;
    },
    leg: () => new Geo().add(ball(0.24, 0.24, 0.24, 14), fur, move(0, -0.12, 0)).add(box(0.32, 0.14, 0.44, 0.07), skin, move(0, -0.37, 0.09)),
    eye: [[0.13, 0.3, 0.385], 0.16, 0.8, '#ff8a2a', dark],
  };
}

function raiju(): Parts {
  const [fur, dark, gold, pale] = ['#4a4fc4', '#2e2a86', '#ffd83a', '#dfe6ff'];
  const torso = new Geo().add(lathe([[0, -0.14], [0.25, -0.12], [0.31, 0.06], [0.35, 0.34], [0.2, 0.56], [0, 0.6]], 18), fur);
  torso.add(ball(0.22, 0.3, 0.16, 14), pale, move(0, 0.12, 0.2));
  for (let j = 0; j < 2; j++) for (let i = 0; i < 11; i++) torso.add(spike(0.12, 0.34 - j * 0.06, 5), j ? '#fff0a0' : gold, chain(move(0, 0.44 + j * 0.08, 0), rotY((i / 11) * P * 2 + j * 0.28), move(0, 0, 0.17), rotX(1.9 - j * 0.35)));
  for (const s of [-1, 1]) for (const y of [0.02, 0.18]) torso.add(strip([[0, 0.05], [0.12, 0.08], [0.2, 0]], [[0, -0.02], [0.1, 0.02], [0.2, -0.01]], 0.03), gold, chain(rotY(s * 1.35), move(-0.1, y, 0.31)));
  const head = new Geo().add(ball(0.4, 0.35, 0.36, 22), fur, move(0, 0.3, 0));
  head.add(ball(0.2, 0.15, 0.26, 16), pale, move(0, 0.2, 0.34)).add(ball(0.07, 0.05, 0.05, 10), '#1d1626', move(0, 0.28, 0.585)).add(ball(0.13, 0.04, 0.16, 12), '#6d1430', move(0, 0.1, 0.4), false);
  for (const s of [-1, 1]) {
    head.add(spike(0.03, 0.09, 6), '#ffffff', chain(move(s * 0.09, 0.13, 0.52), rotX(P)));
    head.add(lathe([[0.15, 0], [0.13, 0.2], [0, 0.52]], 4), fur, chain(move(s * 0.25, 0.52, -0.02), rotZ(s * -0.45), size(1, 1, 0.6))).add(lathe([[0.09, 0], [0.08, 0.16], [0, 0.38]], 4), gold, chain(move(s * 0.255, 0.54, 0.05), rotZ(s * -0.45), size(1, 1, 0.5)));
    for (const k of [0, 1, 2]) head.add(spike(0.1, 0.3, 5), k % 2 ? gold : dark, chain(move(s * 0.33, 0.28 - k * 0.12, 0), rotZ(s * (-1.7 - k * 0.25)), rotX(-0.35)));
  }
  head.add(strip([[0, 0], [0.12, 0.2], [0.05, 0.22], [0.17, 0.5]], [[0.14, 0], [0.24, 0.16], [0.17, 0.2], [0.18, 0.49]], 0.07), gold, chain(move(0, 0.56, 0.2), SIDE, move(-0.1, 0, 0)));
  const bolt = strip([[0, 0.1], [0.42, 0.42], [0.36, 0.56], [0.86, 0.92], [0.76, 1.06], [1.24, 1.42]], [[0.06, -0.08], [0.62, 0.3], [0.56, 0.44], [1.06, 0.78], [0.96, 0.92], [1.25, 1.41]], 0.12);
  const cloth = new Geo().add(bolt, gold, chain(rotY(P / 2), rotZ(-0.25), size(0.88)));
  return {
    torso, head, cloth,
    upper: () => new Geo().add(limb(0.125, 0.1, 0.22), fur),
    fore: () => claws(new Geo().add(limb(0.1, 0.13, 0.2), dark).add(ring(0.145, 0.05, 0.03), gold, move(0, -0.08, 0)).add(ball(0.13, 0.11, 0.13, 12), pale, move(0, -0.24, 0.02)), gold, [0, -0.3, 0.05], 0.075, P - 0.45, 0.17),
    leg: () => claws(new Geo().add(ball(0.17, 0.22, 0.19, 12), fur, move(0, -0.1, 0)).add(limb(0.11, 0.09, 0.3), dark, move(0, -0.08, -0.03)).add(box(0.22, 0.13, 0.34, 0.06), pale, move(0, -0.42, 0.06)), gold, [0, -0.44, 0.2], 0.07, P / 2, 0.12),
    eye: [[0.2, 0.36, 0.3], 0.5, 1, '#36c8ff', dark],
  };
}

function gale(): Parts {
  const [teal, dark, pale, gold] = ['#1fa79a', '#0f5f6a', '#eafff6', '#ffb52e'];
  const torso = new Geo().add(lathe([[0, -0.2], [0.26, -0.16], [0.42, 0.08], [0.42, 0.3], [0.3, 0.56], [0, 0.72]], 20), teal);
  torso.add(ball(0.34, 0.38, 0.2, 18), pale, move(0, 0.16, 0.26));
  for (let j = 0; j < 3; j++) for (let i = 0; i < 4 - (j % 2); i++) torso.add(ball(0.055, 0.075, 0.025, 8), '#9fe6d4', move((i - (3 - (j % 2)) / 2) * 0.15, 0.3 - j * 0.13, 0.455 - Math.abs(j - 1) * 0.02), false);
  const head = new Geo().add(ball(0.38, 0.36, 0.37, 22), teal, move(0, 0.26, 0)).add(ball(0.32, 0.26, 0.16, 16), pale, move(0, 0.2, 0.24));
  head.add(lathe([[0.17, 0], [0.13, 0.17], [0.05, 0.33], [0, 0.38]], 10), gold, chain(move(0, 0.2, 0.32), rotX(P / 2 + 0.22), size(0.9, 1, 1))).add(lathe([[0.12, 0], [0.08, 0.13], [0, 0.22]], 9), '#e8861c', chain(move(0, 0.07, 0.3), rotX(P / 2 + 0.3), size(1, 1, 0.6)));
  for (const [x, a, l, c] of [[0, -0.55, 0.62, gold], [-0.11, -0.8, 0.52, dark], [0.11, -0.8, 0.52, dark], [-0.2, -1.05, 0.42, teal], [0.2, -1.05, 0.42, teal]] as [number, number, number, string][]) head.add(lathe([[0, -0.05], [0.075, 0.12], [0.06, l * 0.7], [0, l]], 6), c, chain(move(x, 0.52, -0.06), rotZ(-x * 1.6), rotX(a), size(1, 1, 0.55)));
  for (const s of [-1, 1]) head.add(ring(0.2, 0.04, 0.03), dark, chain(move(s * 0.16, 0.34, 0.27), rotY(s * 0.4), rotX(P / 2), size(0.8)));
  const quill = (l: number, w: number): Soup => strip([[-0.02, 0.02], [-w, -l * 0.3], [-w * 0.8, -l * 0.75], [0, -l]], [[0.02, 0.02], [w, -l * 0.3], [w * 0.8, -l * 0.75], [0.01, -l * 0.99]], 0.035);
  const cloth = new Geo();
  for (const k of [-2, -1, 0, 1, 2]) cloth.add(quill(0.8 - Math.abs(k) * 0.1, 0.1), k % 2 ? dark : teal, chain(rotZ(k * 0.3), rotX(1.15)));
  // Cánh là tay: lông dài xòe ra phía sau cánh tay.
  const plume = (g: Geo, n: number, y0: number, step: number, l: number, colors: string[]) => {
    for (let i = 0; i < n; i++) g.add(quill(l + i * 0.07, 0.085), colors[i % colors.length], chain(move(0, y0 - i * step, -0.03), rotX(0.95 - i * 0.13), rotY(P / 2)));
    return g;
  };
  return {
    torso, head, cloth,
    upper: () => plume(new Geo().add(limb(0.14, 0.12, 0.34), teal), 4, -0.06, 0.085, 0.42, [pale, '#59cfc0']),
    fore: () => plume(new Geo().add(limb(0.12, 0.09, 0.3), teal), 6, -0.02, 0.062, 0.52, [dark, teal, '#59cfc0']),
    leg: () => claws(new Geo().add(ball(0.17, 0.17, 0.18, 12), teal, move(0, -0.06, 0)).add(rod(0.05, 0.055, 0.28, 8), gold, move(0, -0.42, 0)).add(box(0.2, 0.08, 0.2, 0.035), gold, move(0, -0.4, 0.04)), '#e8861c', [0, -0.405, 0.12], 0.08, P / 2, 0.2),
    eye: [[0.165, 0.34, 0.315], 0.35, 1, '#ff8a1f', dark],
  };
}

function golmo(): Parts {
  const [stone, dark, ice, bright] = ['#6f93bd', '#48678f', '#a8e6ff', '#e6fbff'];
  const slab = (w: number, h: number, d: number, seed: number) => rough(box(w, h, d, 0.12, 8), 0.028, seed);
  const shard = (r: number, h: number) => lathe([[r * 0.8, 0], [r, h * 0.45], [0, h]], 5);
  const torso = new Geo().add(slab(0.96, 0.62, 0.72, 1), stone, move(0, 0.42, 0)).add(slab(0.7, 0.42, 0.56, 2), dark, move(0, 0, 0));
  torso.add(shard(0.15, 0.34), ice, chain(move(0, 0.36, 0.32), rotX(1.35))).add(shard(0.09, 0.22), bright, chain(move(-0.17, 0.28, 0.33), rotX(1.4), rotZ(0.3))).add(shard(0.09, 0.22), bright, chain(move(0.17, 0.46, 0.33), rotX(1.4), rotZ(-0.3)));
  for (const s of [-1, 1]) for (const [x, y, z, a, h] of [[0.4, 0.66, 0.02, 0.45, 0.6], [0.54, 0.58, -0.1, 0.85, 0.46], [0.3, 0.68, -0.18, 0.2, 0.5], [0.5, 0.6, 0.18, 0.75, 0.36]]) torso.add(shard(0.13, h), h > 0.48 ? ice : bright, chain(move(s * x, y, z), rotZ(-s * a), rotX(z * -1.5)));
  const head = new Geo().add(slab(0.58, 0.44, 0.5, 3), stone, move(0, 0.16, 0.02)).add(slab(0.52, 0.17, 0.42, 4), dark, move(0, -0.05, 0.08)).add(slab(0.62, 0.14, 0.22, 5), dark, move(0, 0.3, 0.2));
  head.add(box(0.34, 0.05, 0.04, 0.015), '#1c3357', move(0, 0.045, 0.285), false);
  for (const k of [-1.5, -0.5, 0.5, 1.5]) head.add(box(0.055, 0.05, 0.03, 0.01), bright, move(k * 0.08, 0.04, 0.305), false);
  for (const [x, z, a, h] of [[0, 0, 0, 0.44], [-0.18, -0.02, 0.35, 0.32], [0.18, -0.02, -0.35, 0.32], [0, -0.18, 0, 0.3]]) head.add(shard(0.1, h), x ? bright : ice, chain(move(x, 0.35, z), rotZ(a), rotX(z)));
  return {
    torso, head, cloth: new Geo().add(shard(0.14, 0.4), ice, rotX(-0.9)),
    upper: () => new Geo().add(slab(0.3, 0.38, 0.32, 6), dark, move(0, -0.12, 0)),
    fore: (s) => new Geo().add(slab(0.38, 0.4, 0.4, 7), stone, move(0, -0.18, 0)).add(slab(0.44, 0.3, 0.44, 8), ice, move(0, -0.43, 0.02)).add(shard(0.09, 0.28), bright, chain(move(s * 0.18, -0.14, -0.02), rotZ(-s * 1.1))),
    leg: () => new Geo().add(slab(0.34, 0.32, 0.36, 9), dark, move(0, -0.14, 0)).add(slab(0.42, 0.18, 0.48, 10), stone, move(0, -0.33, 0.05)),
    eye: [[0.14, 0.175, 0.275], 0.05, 0.85, '#25b8ff', dark],
  };
}

const MAKE: Record<MonsterId, () => Parts> = { drago, kongo, raiju, gale, golmo };
function beast(p: Painter, who: MonsterId): Model {
  const m = MAKE[who]();
  const look = (kind: 'open' | 'shut' | 'glad') => p.mesh(gaze(kind, ...m.eye));
  return {
    torso: p.mesh(m.torso), head: p.mesh(m.head), cloth: p.mesh(m.cloth),
    armR: p.mesh(m.upper(-1)), armL: p.mesh(m.upper(1)), foreR: p.mesh(m.fore(-1)), foreL: p.mesh(m.fore(1)), legR: p.mesh(m.leg()), legL: p.mesh(m.leg()),
    eyes: look('open'), shut: look('shut'), glad: look('glad'),
    wingR: m.wing && p.mesh(m.wing(-1)), wingL: m.wing && p.mesh(m.wing(1)),
  };
}

const cache = new WeakMap<Painter, Map<ActorId, Model>>();
export function model(p: Painter, who: ActorId): Model {
  const mine = cache.get(p) ?? new Map<ActorId, Model>();
  cache.set(p, mine);
  const m = mine.get(who) ?? (isMonster(who) ? beast(p, who) : human(p, who));
  mine.set(who, m);
  return m;
}
