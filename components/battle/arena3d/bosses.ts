// Mẫu 3D của năm boss (specs/ban-do.md, MAP-21): tự thiết kế, to và oai nhưng mặt tròn, không đáng sợ.
// Cùng khớp với quái vật thường (monsters.ts): quay mặt về +z, cao khoảng 2 rồi phóng to theo BOSS_SIZE.
import type { BossId } from '../cast.ts';
import { Geo, ball, box, chain, lathe, move, rod, rotX, rotY, rotZ, rough, size, strip } from './gl.ts';
import { ring, spike, type Bones } from './models.ts';
import { claws, limb, tailOf, type Parts } from './parts.ts';

const P = Math.PI;
export const BOSS_SIZE: Record<BossId, number> = { kaede: 1.5, tengu: 1.45, setsuga: 1.52, narukami: 1.46, ryuo: 1.64 };
export const BOSS_RIG: Record<BossId, Bones> = {
  kaede: { neck: [0, 0.7, 0.06], hip: 0.42, shoulder: [0.46, 0.5, 0.04], elbow: [0, -0.3, 0], wrist: [0, -0.3, 0], leg: [0.23, 0, 0], tail: [0, 0.5, -0.3], tailOn: 'torso', size: BOSS_SIZE.kaede, flat: 0.06 },
  tengu: { neck: [0, 0.62, 0.06], hip: 0.5, shoulder: [0.34, 0.46, 0.02], elbow: [0, -0.24, 0], wrist: [0, -0.24, 0], leg: [0.19, 0, 0], tail: [0, 0.02, -0.26], tailOn: 'torso', wing: [0.16, 0.42, -0.24], size: BOSS_SIZE.tengu, flat: 0.1 },
  setsuga: { neck: [0, 0.58, 0.2], hip: 0.44, shoulder: [0.52, 0.5, 0.04], elbow: [0, -0.32, 0], wrist: [0, -0.34, 0], leg: [0.26, 0, 0], tail: [0, 0.42, -0.36], tailOn: 'torso', size: BOSS_SIZE.setsuga, flat: 0.08 },
  narukami: { neck: [0, 0.62, 0.06], hip: 0.5, shoulder: [0.42, 0.48, 0.02], elbow: [0, -0.26, 0], wrist: [0, -0.26, 0], leg: [0.21, 0, 0], tail: [0, 0.5, -0.42], tailOn: 'torso', size: BOSS_SIZE.narukami, flat: 0.1 },
  ryuo: { neck: [0, 0.62, 0.1], hip: 0.46, shoulder: [0.36, 0.44, 0.08], elbow: [0, -0.2, 0], wrist: [0, -0.2, 0], leg: [0.25, 0.02, 0], tail: [0, 0, -0.32], tailOn: 'torso', wing: [0.14, 0.46, -0.26], size: BOSS_SIZE.ryuo, flat: 0.1 },
};

// Cây phong cổ thụ: thân gỗ, tán lá đỏ, dây thừng trắng quanh bụng.
function kaede(): Parts {
  const [bark, dark, red, orange, gold] = ['#8a5a3a', '#5b3826', '#d8432f', '#f08a2e', '#ffc14a'];
  const leaves = (g: Geo, list: [number, number, number, number, string][]) => {
    list.forEach(([x, y, z, r, c], i) => g.add(rough(ball(r, r * 0.86, r, 12), 0.05, i + 3), c, move(x, y, z)));
    return g;
  };
  const torso = new Geo().add(lathe([[0, -0.2], [0.44, -0.18], [0.36, 0.1], [0.38, 0.38], [0.46, 0.6], [0.3, 0.74], [0, 0.76]], 14), bark);
  for (const a of [-1.1, -0.6, 0.55, 1.05, 2.2, 3.1, 4]) torso.add(rod(0.05, 0.03, 0.72, 6), dark, chain(rotY(a), move(0, -0.12, 0.36), rotX(0.04)));
  torso.add(ring(0.44, 0.13, 0.075), '#fff1cf', move(0, 0.12, 0));
  for (const x of [-0.2, 0, 0.2]) torso.add(strip([[-0.05, 0], [-0.05, -0.1], [0.0, -0.1], [0, -0.22]], [[0.05, 0], [0.05, -0.07], [0.1, -0.07], [0.1, -0.22]], 0.02), '#ffffff', move(x, 0.07, 0.45 - Math.abs(x) * 0.35));
  leaves(torso, [[0.46, 0.68, 0, 0.21, orange], [-0.46, 0.68, 0, 0.21, red], [0.3, 0.74, -0.2, 0.2, red], [-0.3, 0.74, -0.2, 0.2, orange]]);
  const head = new Geo().add(lathe([[0, -0.06], [0.33, -0.04], [0.37, 0.2], [0.32, 0.46], [0, 0.52]], 14), bark);
  head.add(box(0.62, 0.11, 0.18, 0.05), dark, move(0, 0.4, 0.27)).add(lathe([[0.075, 0], [0.05, 0.16], [0, 0.24]], 7), dark, chain(move(0, 0.2, 0.33), rotX(P / 2)));
  head.add(ball(0.17, 0.06, 0.04, 12), '#4a1a16', move(0, 0.065, 0.335), false);
  leaves(head, [[0, 0.78, -0.02, 0.36, red], [0.36, 0.62, -0.02, 0.27, orange], [-0.36, 0.62, -0.02, 0.27, orange], [0, 0.6, -0.32, 0.3, red], [0.18, 0.68, 0.24, 0.2, gold], [-0.2, 0.66, 0.23, 0.18, red], [0.16, -0.06, 0.25, 0.12, orange], [-0.16, -0.06, 0.25, 0.12, orange], [0, -0.13, 0.27, 0.14, gold]]);
  for (const s of [-1, 1]) head.add(rod(0.06, 0.03, 0.5, 6), dark, chain(move(s * 0.4, 0.7, 0), rotZ(s * -0.75))).add(rod(0.035, 0.012, 0.26, 5), dark, chain(move(s * 0.6, 0.9, 0), rotZ(s * 0.25)));
  return {
    torso, head, cloth: leaves(new Geo(), [[0, 0.1, -0.04, 0.26, red], [0.2, -0.12, -0.05, 0.18, orange], [-0.2, -0.12, -0.05, 0.18, gold]]),
    upper: () => new Geo().add(limb(0.16, 0.13, 0.3, 9), bark),
    fore: () => leaves(claws(new Geo().add(limb(0.14, 0.21, 0.3, 9), dark).add(rough(ball(0.2, 0.18, 0.2, 10), 0.03, 5), bark, move(0, -0.36, 0)), dark, [0, -0.46, 0.05], 0.1, P - 0.35, 0.24), [[0, -0.02, -0.12, 0.13, orange]]),
    leg: () => {
      const g = new Geo().add(lathe([[0, -0.42], [0.27, -0.42], [0.17, -0.24], [0.17, 0.05], [0, 0.1]], 10), bark);
      for (const a of [-0.7, 0, 0.7]) g.add(spike(0.09, 0.3, 6), dark, chain(move(0, -0.36, 0), rotY(a), move(0, 0, 0.13), rotX(P / 2 + 0.1)));
      return g;
    },
    eye: [[0.15, 0.26, 0.31], 0.25, 0.95, '#ffcf3a', dark],
  };
}

// Đại thiên cẩu: mặt đỏ mũi dài, tóc râu trắng, cánh quạ, quạt lá.
function tengu(): Parts {
  const [robe, sash, red, white, black, teal] = ['#24505e', '#ffc53d', '#d43f33', '#f6f1e4', '#2a2740', '#35b5a0'];
  const torso = new Geo().add(lathe([[0, -0.24], [0.42, -0.22], [0.33, 0.05], [0.34, 0.34], [0.26, 0.56], [0, 0.66]], 18), robe);
  for (const s of [-1, 1]) {
    torso.add(box(0.12, 0.62, 0.05, 0.02), white, chain(move(s * 0.13, 0.3, 0.3), rotZ(s * 0.32), rotX(-0.1)));
    for (const y of [0.16, 0.4]) torso.add(ball(0.085, 0.085, 0.085, 10), '#ff9d3c', move(s * (0.1 + y * 0.2), y, 0.36));
  }
  torso.add(ring(0.38, 0.08, 0.07), sash, move(0, -0.02, 0)).add(box(0.14, 0.34, 0.05, 0.02), sash, move(0.08, -0.18, 0.39));
  const head = new Geo().add(ball(0.37, 0.36, 0.35, 22), red, move(0, 0.26, 0));
  head.add(lathe([[0.1, 0], [0.085, 0.3], [0.095, 0.46], [0, 0.54]], 12), '#e85a48', chain(move(0, 0.23, 0.3), rotX(P / 2 - 0.12)));
  head.add(ball(0.15, 0.035, 0.05, 12), '#5a1218', move(0, 0.06, 0.32), false);
  for (const s of [-1, 1]) {
    head.add(lathe([[0, 0], [0.075, 0.1], [0, 0.42]], 6), white, chain(move(s * 0.09, 0.45, 0.31), rotZ(s * -1.15), rotX(0.2)));
    head.add(ball(0.08, 0.1, 0.05, 10), red, chain(move(s * 0.37, 0.24, 0), rotY(s * 0.7)));
    for (const k of [0, 1, 2, 3]) head.add(spike(0.13, 0.46 - k * 0.04, 6), white, chain(move(s * (0.2 + k * 0.05), 0.5 - k * 0.14, -0.14), rotZ(s * (-0.6 - k * 0.45)), rotX(-0.7)));
  }
  for (const [x, l] of [[0, 0.42], [-0.13, 0.32], [0.13, 0.32]]) head.add(spike(0.1, l, 6), white, chain(move(x, 0, 0.24), rotX(P - 0.25), rotZ(x)));
  head.add(lathe([[0.13, 0], [0.13, 0.14], [0.07, 0.2], [0, 0.2]], 6), black, chain(move(0, 0.56, 0.12), rotX(0.25))).add(ring(0.375, 0.03, 0.02), black, chain(move(0, 0.46, 0), rotX(0.2)));
  const plume = (l: number, w: number) => strip([[-0.02, 0], [-w, l * 0.35], [-w * 0.8, l * 0.8], [0, l]], [[0.02, 0], [w, l * 0.35], [w * 0.8, l * 0.8], [0.01, l * 0.99]], 0.03);
  return {
    torso, head, cloth: new Geo().add(strip([[-0.16, 0], [-0.3, -0.36], [-0.2, -0.56]], [[0.16, 0], [0.3, -0.36], [0.2, -0.56]], 0.04), sash, rotX(0.25)),
    upper: () => new Geo().add(limb(0.15, 0.15, 0.24), robe),
    fore: (s) => {
      const g = new Geo().add(lathe([[0, -0.2], [0.18, -0.2], [0.12, 0.02], [0, 0.04]], 12), robe).add(ring(0.185, 0.04, 0.03), sash, move(0, -0.18, 0)).add(ball(0.105, 0.11, 0.105, 12), red, move(0, -0.29, 0.01));
      // Quạt lá ở tay phía người xem.
      if (s < 0) for (const k of [-2, -1, 0, 1, 2]) g.add(plume(0.62 - Math.abs(k) * 0.07, 0.11), k % 2 ? teal : '#1f8a76', chain(move(0, -0.34, 0.06), rotX(P / 2 + 0.55), rotY(P / 2), rotZ(k * 0.36)));
      return g;
    },
    leg: () => new Geo().add(lathe([[0, -0.36], [0.14, -0.36], [0.2, -0.1], [0.17, 0.1], [0, 0.12]], 12), white).add(box(0.24, 0.05, 0.42, 0.02), '#a8744a', move(0, -0.41, 0.06)).add(box(0.2, 0.09, 0.06, 0.015), '#7a4e30', move(0, -0.455, 0.06)),
    wing: (s) => {
      const g = new Geo().add(rod(0.06, 0.04, 0.75, 7), black, rotZ(-s * 0.75));
      for (let i = 0; i < 6; i++) g.add(plume(0.98 - i * 0.09, 0.12), i % 2 ? '#3d3a5e' : black, chain(move(s * (0.52 - i * 0.09), 0.55 - i * 0.1, -0.02 * i), rotZ(-s * (0.75 + i * 0.36))));
      return g.add(ball(0.09, 0.09, 0.09, 8), teal, move(s * 0.52, 0.56, 0.03));
    },
    eye: [[0.165, 0.35, 0.29], 0.4, 0.95, '#ffd83a', white],
  };
}

// Người tuyết khổng lồ: lông trắng, mặt xanh, sừng và gai băng.
function setsuga(): Parts {
  const [fur, shade, skin, ice, bright] = ['#eef6ff', '#b4cdea', '#5b8fd0', '#8fdcff', '#e6fbff'];
  const shard = (r: number, h: number) => lathe([[r * 0.8, 0], [r, h * 0.45], [0, h]], 5);
  const torso = new Geo().add(lathe([[0, -0.2], [0.38, -0.18], [0.46, 0.04], [0.56, 0.36], [0.42, 0.62], [0, 0.72]], 20), fur);
  for (const s of [-1, 1]) torso.add(ball(0.23, 0.17, 0.12, 14), skin, move(s * 0.18, 0.36, 0.45)).add(ball(0.29, 0.27, 0.28, 14), fur, move(s * 0.5, 0.52, 0));
  for (let j = 0; j < 2; j++) for (let i = 0; i < 9; i++) torso.add(spike(0.12, 0.26, 5), j ? shade : fur, chain(rotY((i / 9) * P * 2 + j * 0.35), move(0, 0.1 - j * 0.16, 0.42 - j * 0.02), rotX(2.5)));
  torso.add(ring(0.46, 0.1, 0.07), '#2f5fa8', move(0, -0.06, 0)).add(shard(0.12, 0.24), bright, chain(move(0, -0.06, 0.44), rotX(1.45)));
  const head = new Geo().add(ball(0.38, 0.36, 0.35, 20), fur, move(0, 0.24, 0));
  head.add(ball(0.29, 0.25, 0.18, 16), skin, move(0, 0.2, 0.22)).add(box(0.56, 0.11, 0.16, 0.05), fur, move(0, 0.4, 0.29)).add(ball(0.07, 0.05, 0.05, 10), '#2f5fa8', move(0, 0.2, 0.41));
  head.add(ball(0.19, 0.07, 0.05, 12), '#1c2f5c', move(0, 0.055, 0.375), false);
  for (const s of [-1, 1]) {
    head.add(spike(0.04, 0.14, 6), '#ffffff', move(s * 0.11, 0.0, 0.41));
    head.add(lathe([[0.12, 0], [0.11, 0.2], [0.08, 0.3]], 7), ice, chain(move(s * 0.28, 0.42, 0), rotZ(s * -1.1))).add(lathe([[0.085, 0], [0.06, 0.24], [0, 0.46]], 7), bright, chain(move(s * 0.52, 0.53, 0), rotZ(s * -0.1), rotX(0.25)));
    for (const k of [0, 1]) head.add(spike(0.13, 0.28, 5), shade, chain(move(s * 0.33, 0.16 - k * 0.12, 0), rotZ(s * (-1.9 - k * 0.3))));
  }
  for (const [x, z] of [[0, 0.1], [-0.13, 0], [0.13, 0], [0, -0.16]]) head.add(spike(0.14, 0.3, 6), fur, chain(move(x, 0.52, z), rotZ(-x * 3), rotX(-0.3)));
  const cloth = new Geo();
  for (const [x, a, h] of [[0, 0, 0.75], [-0.2, 0.45, 0.6], [0.2, -0.45, 0.6], [-0.34, 0.9, 0.42], [0.34, -0.9, 0.42]]) cloth.add(shard(0.13, h), x ? bright : ice, chain(move(x, 0, 0), rotX(-0.7), rotZ(a)));
  return {
    torso, head, cloth,
    upper: () => new Geo().add(limb(0.23, 0.18, 0.32), fur),
    fore: (s) => {
      const g = new Geo().add(limb(0.19, 0.23, 0.3), fur).add(ring(0.25, 0.07, 0.05), '#2f5fa8', move(0, -0.22, 0)).add(ball(0.21, 0.19, 0.22, 14), skin, move(0, -0.42, 0.02));
      for (const k of [-1, 0, 1]) g.add(shard(0.07, 0.2), ice, chain(move(k * 0.11, -0.44, 0.16), rotX(1.7)));
      return g.add(shard(0.08, 0.3), bright, chain(move(s * 0.16, -0.12, -0.04), rotZ(-s * 1.1)));
    },
    leg: () => claws(new Geo().add(ball(0.26, 0.25, 0.25, 14), fur, move(0, -0.12, 0)).add(box(0.34, 0.14, 0.46, 0.07), skin, move(0, -0.37, 0.09)), bright, [0, -0.38, 0.3], 0.1, P / 2, 0.12),
    eye: [[0.14, 0.29, 0.375], 0.2, 0.85, '#7df3ff', shade],
  };
}

// Tướng sấm: giáp tím viền vàng, mũ sừng tia chớp, vòng trống sau lưng.
function narukami(): Parts {
  const [plate, dark, gold, cord, skin] = ['#5a3bb0', '#2f1f6b', '#ffcf3d', '#ff6a5a', '#7fb4ff'];
  const bolt = strip([[0, 0], [0.13, 0.2], [0.05, 0.23], [0.24, 0.62]], [[0.14, 0], [0.26, 0.17], [0.18, 0.2], [0.25, 0.61]], 0.06);
  const torso = new Geo().add(lathe([[0, -0.2], [0.34, -0.18], [0.36, 0.06], [0.4, 0.34], [0.26, 0.58], [0, 0.66]], 16), dark);
  for (const [y, w, z] of [[0.4, 0.62, 0.3], [0.24, 0.66, 0.33], [0.08, 0.62, 0.32]]) torso.add(box(w, 0.13, 0.16, 0.04), plate, move(0, y, z)).add(box(w - 0.06, 0.025, 0.02, 0.005), cord, move(0, y - 0.05, z + 0.085), false);
  torso.add(ring(0.4, 0.09, 0.06), gold, move(0, -0.06, 0)).add(ball(0.09, 0.09, 0.05, 14), gold, move(0, 0.26, 0.43));
  for (const s of [-1, 1]) for (const k of [0, 1, 2]) torso.add(box(0.36 - k * 0.03, 0.11, 0.42, 0.04), k ? plate : gold, chain(move(s * (0.46 + k * 0.045), 0.6 - k * 0.1, 0), rotZ(s * (-0.45 - k * 0.16))));
  for (const a of [-1.2, -0.6, 0, 0.6, 1.2, 2.2, P, -2.2]) torso.add(box(0.24, 0.26, 0.05, 0.02), plate, chain(rotY(a), move(0, -0.24, 0.37), rotX(-0.2))).add(box(0.24, 0.03, 0.06, 0.01), gold, chain(rotY(a), move(0, -0.35, 0.395), rotX(-0.2)));
  const head = new Geo().add(ball(0.36, 0.34, 0.34, 20), skin, move(0, 0.24, 0));
  head.add(lathe([[0.42, 0], [0.4, 0.12], [0.26, 0.29], [0, 0.35]], 16), plate, move(0, 0.34, -0.02)).add(ring(0.44, 0.06, 0.035), gold, move(0, 0.35, -0.02)).add(ball(0.07), gold, move(0, 0.7, -0.02));
  for (const a of [1.2, 1.9, 2.6, -1.2, -1.9, -2.6, P]) head.add(box(0.3, 0.2, 0.05, 0.02), plate, chain(rotY(a), move(0, 0.2, 0.42), rotX(-0.35)));
  for (const s of [-1, 1]) head.add(bolt, gold, chain(move(s * 0.12, 0.5, 0.36), rotY(s > 0 ? 0 : P), rotZ(-0.35), size(1.05)));
  head.add(ball(0.09, 0.09, 0.05, 12), cord, move(0, 0.47, 0.41));
  head.add(box(0.46, 0.15, 0.12, 0.05), dark, move(0, 0.05, 0.28)).add(box(0.3, 0.035, 0.03, 0.01), '#fff6dc', move(0, 0.075, 0.345), false);
  for (const s of [-1, 1]) head.add(spike(0.035, 0.1, 6), '#ffffff', move(s * 0.15, 0.09, 0.345));
  const cloth = new Geo().add(ring(0.98, 0.05, 0.03), gold, chain(move(0, 0.22, 0), rotX(P / 2)));
  for (let i = 0; i < 7; i++) {
    const at = chain(move(0, 0.22, 0), rotZ(-1.95 + i * 0.65), move(0, 0.97, 0), rotX(P / 2));
    cloth.add(lathe([[0, -0.1], [0.17, -0.1], [0.2, 0], [0.17, 0.1], [0, 0.1]], 14), '#b8402f', at).add(lathe([[0, 0], [0.14, 0], [0.14, 0.012], [0, 0.012]], 14), '#fff1cf', chain(at, move(0, 0.1, 0)));
    cloth.add(ball(0.05, 0.02, 0.05, 8), dark, chain(at, move(0, 0.115, 0)), false);
  }
  return {
    torso, head, cloth,
    upper: () => new Geo().add(limb(0.14, 0.12, 0.26), dark),
    fore: () => {
      const g = new Geo().add(limb(0.12, 0.15, 0.24), plate).add(ring(0.17, 0.05, 0.03), gold, move(0, -0.06, 0)).add(ring(0.185, 0.05, 0.03), gold, move(0, -0.2, 0)).add(ball(0.15, 0.14, 0.15, 12), dark, move(0, -0.34, 0.01));
      for (const k of [-1, 0, 1]) g.add(ball(0.05, 0.06, 0.05, 8), gold, move(k * 0.08, -0.37, 0.11));
      return g;
    },
    leg: () => new Geo().add(limb(0.17, 0.14, 0.3), dark, move(0, 0, 0)).add(box(0.24, 0.24, 0.12, 0.04), plate, move(0, -0.24, 0.1)).add(box(0.26, 0.13, 0.4, 0.05), gold, move(0, -0.435, 0.07)),
    eye: [[0.15, 0.24, 0.305], 0.38, 0.9, '#fff25a', dark],
  };
}

// Vua rồng lửa: vảy đen, bụng vàng, bốn sừng, vương miện, cánh lửa hai lớp.
function ryuo(): Parts {
  const [scale, dark, gold, ember, horn] = ['#4a2038', '#2a1226', '#ffc53d', '#ff6a1f', '#ffe9b8'];
  const torso = new Geo().add(lathe([[0, -0.18], [0.34, -0.16], [0.47, 0.06], [0.43, 0.32], [0.28, 0.56], [0.2, 0.72], [0, 0.74]], 20), scale);
  torso.add(ball(0.34, 0.42, 0.2, 18), gold, move(0, 0.16, 0.3));
  for (const y of [0, 0.13, 0.26, 0.39]) torso.add(box(0.38 - Math.abs(y - 0.15) * 0.5, 0.026, 0.03, 0.01), ember, move(0, y, 0.505 - (y - 0.16) ** 2 * 1.6), false);
  torso.add(ring(0.27, 0.07, 0.06), gold, move(0, 0.6, 0.02)).add(box(0.18, 0.18, 0.07, 0.03), '#ff3b2f', chain(move(0, 0.5, 0.36), rotZ(P / 4)));
  for (let i = 0; i < 4; i++) torso.add(spike(0.11, 0.28, 5), ember, chain(move(0, 0.6 - i * 0.18, -0.26 - i * 0.055), rotX(-1.2)));
  for (const s of [-1, 1]) for (const k of [0, 1, 2]) torso.add(spike(0.1, 0.3 - k * 0.05, 5), k % 2 ? ember : gold, chain(move(s * (0.34 + k * 0.05), 0.56 - k * 0.09, -0.04 - k * 0.07), rotZ(s * (-0.7 - k * 0.3))));
  const head = new Geo().add(ball(0.42, 0.37, 0.4, 22), scale, move(0, 0.3, 0));
  head.add(ball(0.27, 0.18, 0.32, 18), scale, move(0, 0.22, 0.38)).add(ball(0.245, 0.1, 0.29, 16), gold, move(0, 0.07, 0.34)).add(ball(0.2, 0.05, 0.25, 14), '#8a1a14', move(0, 0.13, 0.43), false);
  for (const s of [-1, 1]) {
    head.add(ball(0.035, 0.028, 0.03, 8), ember, move(s * 0.1, 0.32, 0.655), false).add(ball(0.09, 0.07, 0.09, 10), scale, move(s * 0.12, 0.32, 0.57));
    for (const [x, z] of [[0.16, 0.57], [0.21, 0.42]]) head.add(spike(0.036, 0.1, 6), '#ffffff', chain(move(s * x, 0.155, z), rotX(P)));
    head.add(lathe([[0.11, 0], [0.095, 0.2], [0.055, 0.44], [0, 0.66]], 9), horn, chain(move(s * 0.2, 0.54, -0.1), rotZ(s * -0.35), rotX(-0.7)));
    head.add(lathe([[0.075, 0], [0.06, 0.16], [0, 0.42]], 8), horn, chain(move(s * 0.35, 0.36, -0.1), rotZ(s * -1.1), rotX(-0.5)));
    for (const k of [0, 1]) head.add(spike(0.09, 0.3 - k * 0.06, 5), ember, chain(move(s * 0.36, 0.18 - k * 0.12, -0.06), rotZ(s * (-1.7 - k * 0.3)), rotX(-0.4)));
    head.add(tailOf(new Geo(), gold, 7, 0.03, 0.014, (k) => [s * (0.16 + k * 0.42), 0.24 - Math.sin(k * 3) * 0.12, 0.6 - k * 0.12]).v.map((v) => ({ p: v.p, n: v.n })), gold);
  }
  // Vương miện năm chóp.
  head.add(ring(0.26, 0.05, 0.05), gold, move(0, 0.63, 0.04));
  for (let i = 0; i < 5; i++) head.add(spike(0.06, i ? 0.17 : 0.26, 5), gold, chain(move(0, 0.65, 0.04), rotY((i / 5) * P * 2), move(0, 0, 0.23)));
  head.add(ball(0.045), '#ff3b2f', move(0, 0.65, 0.3), false);
  const cloth = tailOf(new Geo(), scale, 11, 0.26, 0.07, (k) => [0, -0.12 + k * k * 0.8, -0.05 - k * 1.05]);
  for (let i = 0; i < 5; i++) cloth.add(spike(0.075, 0.2, 5), ember, chain(move(0, 0.09 + (i / 5) ** 2 * 0.8 - 0.06, -0.1 - (i / 5) * 1.05), rotX(-0.5)));
  cloth.add(lathe([[0, -0.05], [0.18, 0.12], [0.13, 0.32], [0, 0.6]], 8), ember, move(0, 0.7, -1.1)).add(lathe([[0, 0], [0.1, 0.12], [0, 0.36]], 7), '#ffe066', move(0, 0.72, -1));
  return {
    torso, head, cloth,
    upper: () => new Geo().add(limb(0.15, 0.12, 0.2), scale).add(ring(0.16, 0.04, 0.03), gold, move(0, -0.12, 0)),
    fore: () => claws(new Geo().add(limb(0.12, 0.14, 0.2), scale).add(ring(0.155, 0.05, 0.04), gold, move(0, -0.1, 0)), horn, [0, -0.28, 0.06], 0.08, P - 0.5, 0.18),
    leg: () => claws(new Geo().add(ball(0.23, 0.25, 0.25, 14), scale, move(0, -0.1, 0.02)).add(box(0.29, 0.15, 0.44, 0.07), dark, move(0, -0.385, 0.08)), horn, [0, -0.41, 0.27], 0.09, P / 2, 0.14),
    wing: (s) => {
      const q = (pts: [number, number][]) => pts.map(([x, y]) => [x * s, y] as [number, number]);
      const g = new Geo().add(strip(q([[0, 0.05], [0.42, 0.7], [0.86, 0.84], [1.42, 0.6]]), q([[0.02, -0.14], [0.42, -0.08], [0.78, -0.16], [1.18, -0.28]]), 0.04), ember);
      g.add(strip(q([[0.04, 0.02], [0.42, 0.44], [0.8, 0.5], [1.18, 0.36]]), q([[0.05, -0.06], [0.42, 0.06], [0.74, 0.0], [1.02, -0.06]]), 0.055), gold);
      for (const [x, y, x2, y2] of [[0, 0, 0.42, 0.76], [0.42, 0.76, 0.42, -0.12], [0.42, 0.76, 0.79, -0.2], [0.42, 0.76, 1.19, -0.32], [0.42, 0.76, 1.48, 0.6]]) g.add(rod(0.055, 0.028, Math.hypot(x2 - x, y2 - y), 6), dark, chain(move(x * s, y, 0), rotZ(Math.atan2(y2 - y, (x2 - x) * s) - P / 2)));
      return g.add(spike(0.06, 0.22, 6), horn, move(0.42 * s, 0.76, 0));
    },
    eye: [[0.21, 0.42, 0.33], 0.5, 1, '#ff4a2a', dark],
  };
}

export const BOSS_MAKE: Record<BossId, () => Parts> = { kaede, tengu, setsuga, narukami, ryuo };
