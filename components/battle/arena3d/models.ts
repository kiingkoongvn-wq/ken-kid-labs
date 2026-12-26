// Mẫu 3D tự dựng từ khối cơ bản: bốn chiến binh (quay mặt về +z, cao khoảng 2) và cảnh đền mùa thu.
import type { FighterId } from '../cast.ts';
import { Geo, ball, box, chain, lathe, move, patch, quad, rod, rotX, rotY, rotZ, rough, size, strip, type M4, type Mesh, type Painter, type Soup, type V3 } from './gl.ts';

const P = Math.PI;
export type Joint = 'torso' | 'head' | 'cloth' | 'armR' | 'foreR' | 'armL' | 'foreL' | 'legR' | 'legL' | 'weapon' | 'wingR' | 'wingL';
export type Model = Record<Exclude<Joint, 'weapon' | 'wingR' | 'wingL'>, Mesh> & { eyes: Mesh; shut: Mesh; glad: Mesh; weapon?: Mesh; wingR?: Mesh; wingL?: Mesh };
// Chỗ gắn khớp so với khớp cha. Quái vật có bộ số riêng (monsters.ts).
export type Bones = { neck: V3; hip: number; shoulder: V3; elbow: V3; wrist: V3; leg: V3; tail: V3; tailOn: 'head' | 'torso'; wing?: V3; size: number; flat: number }; // flat: hạ người bao nhiêu khi nằm
const HUMAN: Omit<Bones, 'tail' | 'tailOn'> = { neck: [0, 0.5, 0], hip: 0.5, shoulder: [0.27, 0.4, 0.02], elbow: [0, -0.2, 0], wrist: [0, -0.24, 0], leg: [0.14, 0.02, 0], size: 1, flat: 0.32 };
export const BONES: Record<FighterId, Bones> = {
  ren: { ...HUMAN, tail: [0, 0.72, -0.46], tailOn: 'head' },
  sora: { ...HUMAN, tail: [0, 0.47, -0.24], tailOn: 'torso' },
  yuki: { ...HUMAN, tail: [0, 0.62, -0.42], tailOn: 'head' },
  tora: { ...HUMAN, tail: [0, 0.03, -0.24], tailOn: 'torso' },
};

const LOOK = {
  ren: { skin: '#f6c9a0', sleeve: '#d8392f', glove: '#3a2b3f', leg: '#3a2b3f', foot: '#e8dcc4' },
  sora: { skin: '#f3c39a', sleeve: '#4a3f86', glove: '#c9d3e6', leg: '#3a3170', foot: '#2a2350' },
  yuki: { skin: '#fbdcc6', sleeve: '#cfeeff', glove: '#2b5f8c', leg: '#2b5f8c', foot: '#f4f7ff' },
  tora: { skin: '#e9a06c', sleeve: '#e9a06c', glove: '#8e2f8f', leg: '#4a3324', foot: '#2d2018' },
};
export const ring = (r: number, thick: number, h: number) => lathe([[r - thick, -h], [r, -h * 0.6], [r, h * 0.6], [r - thick, h]], 22);
export const spike = (r: number, h: number, seg = 7) => lathe([[r, 0], [r * 0.62, h * 0.5], [0, h]], seg);
export const SIDE = rotY(-P / 2); // mặt phẳng XY của strip nằm dọc theo hướng nhìn

function torso(who: FighterId): Geo {
  const g = new Geo();
  if (who === 'ren') {
    g.add(lathe([[0, -0.1], [0.36, -0.1], [0.27, 0.12], [0.3, 0.36], [0.17, 0.5], [0, 0.5]], 16), '#c22f28');
    g.add(ring(0.335, 0.05, 0.02), '#ffcf5a', move(0, -0.02, 0)).add(ring(0.31, 0.05, 0.018), '#ffcf5a', move(0, 0.24, 0));
    g.add(ring(0.325, 0.08, 0.055), '#2c2238', move(0, 0.1, 0));
    for (const s of [-1, 1]) g.add(box(0.25, 0.26, 0.3, 0.06), '#e8483a', chain(move(s * 0.31, 0.37, 0), rotZ(s * -0.35)));
    g.add(ball(0.06), '#ffcf5a', move(0, 0.1, 0.32));
  } else if (who === 'sora') {
    g.add(lathe([[0, -0.08], [0.31, -0.08], [0.25, 0.12], [0.29, 0.36], [0.17, 0.5], [0, 0.5]], 16), '#4a3f86');
    g.add(ring(0.3, 0.07, 0.05), '#35d6a0', move(0, 0.08, 0));
    g.add(ring(0.31, 0.14, 0.09), '#35d6a0', move(0, 0.47, 0));
    for (const s of [-1, 1]) g.add(box(0.07, 0.42, 0.04, 0.02), '#2a2350', chain(move(s * 0.1, 0.27, 0.24), rotZ(s * 0.5)));
    g.add(rod(0.05, 0.05, 0.95, 8), '#2a2350', chain(move(0.28, -0.12, -0.31), rotZ(0.6)));
    g.add(rod(0.045, 0.045, 0.24, 8), '#c98b4a', chain(move(-0.27, 0.69, -0.31), rotZ(0.6)));
  } else if (who === 'yuki') {
    g.add(lathe([[0, -0.28], [0.43, -0.28], [0.27, 0.1], [0.3, 0.36], [0.17, 0.5], [0, 0.5]], 18), '#8fd4f5');
    g.add(ring(0.44, 0.06, 0.03), '#ffffff', move(0, -0.25, 0)).add(ring(0.32, 0.08, 0.07), '#2b5f8c', move(0, 0.1, 0));
    for (let i = 0; i < 9; i++) g.add(ball(0.09, 0.09, 0.09, 8), '#ffffff', move(Math.sin((i / 9) * P * 2) * 0.24, 0.46, Math.cos((i / 9) * P * 2) * 0.22));
    g.add(box(0.3, 0.2, 0.1, 0.04), '#2b5f8c', move(0, 0.12, -0.32));
  } else {
    g.add(lathe([[0.24, 0], [0.31, 0.32], [0.17, 0.5], [0, 0.5]], 16), '#e9a06c');
    g.add(lathe([[0, -0.2], [0.37, -0.2], [0.28, 0.1], [0, 0.1]], 16), '#ffc53d');
    for (let i = 0; i < 7; i++) g.add(box(0.05, 0.16, 0.03, 0.012), '#2d2018', chain(rotY((i / 7) * P * 2), move(0, -0.08, 0.335), rotX(-0.28), rotZ(0.4)));
    g.add(ring(0.31, 0.07, 0.05), '#8e2f8f', move(0, 0.1, 0));
    g.add(box(0.12, 0.62, 0.05, 0.02), '#ffc53d', chain(move(0.02, 0.27, 0.27), rotZ(0.75)));
  }
  return g;
}

function head(who: FighterId): Geo {
  const g = new Geo();
  const { skin } = LOOK[who];
  const c = move(0, 0.44, 0); // tâm đầu so với cổ
  const H = (m: M4) => chain(c, m);
  g.add(ball(0.55, 0.5, 0.52, 24), skin, c);
  if (who !== 'sora') for (const s of [-1, 1]) g.add(ball(0.07, 0.04, 0.02, 8), '#ff9c8a', H(move(s * 0.31, -0.15, 0.4)), false);
  if (who === 'ren') {
    g.add(ball(0.59, 0.54, 0.56, 24), '#3b2230', H(move(0, 0.1, -0.1)));
    for (const [x, r] of [[-0.34, 0.5], [-0.15, 0.2], [0.05, -0.1], [0.25, -0.35], [0.4, -0.6]]) g.add(spike(0.13, 0.3), '#3b2230', H(chain(move(x, 0.36, 0.38 - Math.abs(x) * 0.35), rotZ(r), rotX(P * 0.88))));
    g.add(ring(0.605, 0.07, 0.055), '#ff5a3c', H(chain(move(0, 0.17, -0.04), rotX(0.1))));
    g.add(ball(0.1, 0.1, 0.08, 10), '#ff5a3c', H(move(0.2, 0.12, -0.62)));
    g.add(ball(0.12), '#ffcf5a', H(move(0, 0.34, -0.55)));
  } else if (who === 'sora') {
    g.add(ball(0.61, 0.58, 0.58, 26), '#4a3f86', H(move(0, 0.03, -0.04)));
    g.add(ball(0.45, 0.17, 0.16, 22), skin, H(move(0, -0.03, 0.42)));
    g.add(box(0.46, 0.15, 0.09, 0.03), '#c9d3e6', H(chain(move(0, 0.25, 0.49), rotX(-0.38))));
    g.add(ring(0.6, 0.06, 0.04), '#2a2350', H(chain(move(0, 0.22, -0.03), rotX(0.05))));
    g.add(spike(0.12, 0.26, 8), '#4a3f86', H(chain(move(0, 0.52, -0.2), rotX(-0.8))));
  } else if (who === 'yuki') {
    g.add(ball(0.6, 0.55, 0.57, 24), '#f2f5ff', H(move(0, 0.1, -0.1)));
    g.add(ball(0.3, 0.2, 0.13, 16), '#f2f5ff', H(chain(move(-0.2, 0.33, 0.37), rotZ(0.45), rotX(-0.5))));
    g.add(ball(0.3, 0.17, 0.12, 16), '#f2f5ff', H(chain(move(0.24, 0.34, 0.36), rotZ(-0.6), rotX(-0.5))));
    for (const s of [-1, 1]) g.add(lathe([[0, -0.6], [0.09, -0.42], [0.12, 0], [0, 0.16]], 10), '#f2f5ff', H(move(s * 0.52, -0.02, 0.12)));
    for (let i = 0; i < 6; i++) g.add(spike(0.06, 0.18, 5), '#6fd0ff', H(chain(move(0.54, 0.3, 0.12), rotY(P / 2), rotZ((i / 6) * P * 2))));
    g.add(ball(0.06), '#ffcf5a', H(move(0.58, 0.3, 0.12)));
  } else {
    g.add(ball(0.59, 0.53, 0.55, 22), '#f0622d', H(move(0, 0.11, -0.12)));
    const locks: [number, number, number, number, number][] = [[0, 0.55, 0.1, 0.25, 0], [-0.3, 0.45, 0.12, 0.3, 0.6], [0.3, 0.45, 0.12, 0.3, -0.6], [0, 0.45, -0.38, -0.7, 0], [-0.35, 0.3, -0.35, -0.7, 0.8], [0.35, 0.3, -0.35, -0.7, -0.8], [-0.52, 0.1, -0.05, 0, 1.5], [0.52, 0.1, -0.05, 0, -1.5], [0, 0.05, -0.58, -1.6, 0], [-0.4, -0.15, -0.3, -1.6, 1], [0.4, -0.15, -0.3, -1.6, -1]];
    for (const [x, y, z, a, b] of locks) g.add(spike(0.2, 0.42), '#f0622d', H(chain(move(x, y, z), rotZ(b), rotX(a))));
    for (const x of [-0.3, -0.08, 0.14, 0.34]) g.add(spike(0.12, 0.26), '#f0622d', H(chain(move(x, 0.35, 0.4 - Math.abs(x) * 0.3), rotZ(-x), rotX(P * 0.86))));
    for (const s of [-1, 1]) g.add(lathe([[0.1, 0], [0.075, 0.16], [0, 0.4]], 10), '#fff1c9', H(chain(move(s * 0.26, 0.5, 0.24), rotZ(s * -0.35), rotX(0.25))));
    g.add(spike(0.035, 0.09, 6), '#ffffff', H(chain(move(0.1, -0.2, 0.47), rotX(0.2))));
  }
  return g;
}

function eyes(who: FighterId, kind: 'open' | 'shut' | 'glad'): Geo {
  const g = new Geo();
  const z = who === 'sora' ? 0.565 : 0.49;
  for (const s of [-1, 1]) {
    const spot = (y: number, m: M4) => chain(move(s * 0.19, 0.44 + y, z), rotY(s * 0.36), m);
    if (kind === 'open') {
      g.add(ball(0.052, 0.092, 0.03, 12), '#1d1626', spot(-0.03, size(1)), false);
      g.add(ball(0.018, 0.026, 0.02, 6), '#ffffff', spot(0.01, move(0.015, 0, 0.024)), false);
      g.add(box(0.17, 0.038, 0.04, 0.015), '#1d1626', spot(0.12, rotZ(s * 0.32)), false);
    } else for (const k of [-1, 1]) {
      const m = kind === 'shut' ? chain(move(0, k * 0.032, 0.02), rotZ(s * k * 0.5)) : chain(move(k * 0.036, 0, 0.02), rotZ(k * -0.75));
      g.add(box(0.12, 0.035, 0.03, 0.012), '#1d1626', spot(-0.03, m), false);
    }
  }
  if (who !== 'sora') {
    if (kind === 'glad') g.add(ball(0.09, 0.07, 0.03, 12), '#8e2433', move(0, 0.2, 0.465), false);
    else g.add(box(kind === 'shut' ? 0.14 : 0.1, 0.028, 0.03, 0.01), '#1d1626', move(0, 0.23, 0.48), false);
  }
  return g;
}

function cloth(who: FighterId): Geo {
  const g = new Geo();
  if (who === 'ren') g.add(lathe([[0, -0.72], [0.09, -0.5], [0.16, -0.24], [0.08, 0], [0, 0.04]], 10), '#3b2230');
  if (who === 'sora')
    for (const [x, a, l] of [[-0.1, 0.2, 0.9], [0.1, -0.15, 0.72]]) g.add(strip([[0, 0.08], [l * 0.4, 0.12], [l * 0.75, 0.06], [l, 0.12]], [[0, -0.08], [l * 0.4, -0.06], [l * 0.75, -0.14], [l, -0.1]], 0.035), '#35d6a0', chain(rotX(P * 0.35), move(x, 0, 0), rotY(P / 2), rotX(a)));
  if (who === 'yuki') g.add(lathe([[0, -1.02], [0.14, -0.9], [0.27, -0.5], [0.24, -0.1], [0, 0.1]], 12), '#e4eaf8', size(1.15, 1, 0.55));
  if (who === 'tora') g.add(strip([[0, 0.09], [0.35, 0.12], [0.6, 0.02]], [[0, -0.09], [0.35, -0.1], [0.6, -0.12]], 0.035), '#8e2f8f', chain(rotX(P * 0.3), rotY(P / 2)));
  return g;
}

function weapon(who: FighterId): Geo {
  const g = new Geo();
  const fwd = rotX(P / 2); // trục y của khối quay về phía trước
  if (who === 'ren') {
    g.add(rod(0.045, 0.045, 0.36, 8), '#2f6f8f', chain(move(0, 0, -0.2), fwd));
    g.add(rod(0.12, 0.12, 0.04, 12), '#ffcf5a', chain(move(0, 0, 0.16), fwd));
    g.add(strip([[0.2, 0.05], [0.6, 0.08], [1, 0.17], [1.3, 0.32]], [[0.2, -0.05], [0.6, -0.03], [1, 0.05], [1.3, 0.31]], 0.035), '#f1f6fc', SIDE);
  } else if (who === 'sora') {
    g.add(rod(0.04, 0.04, 0.24, 8), '#35d6a0', chain(move(0, 0, -0.12), fwd));
    g.add(ring(0.07, 0.03, 0.02), '#dfe8f5', chain(move(0, 0, -0.19), rotZ(P / 2)));
    g.add(strip([[0.12, 0.02], [0.24, 0.13], [0.66, 0]], [[0.12, -0.02], [0.24, -0.13], [0.66, -0.01]], 0.05), '#e8eff9', SIDE);
  } else if (who === 'yuki') {
    g.add(rod(0.04, 0.04, 1.7, 8), '#7a4fae', chain(move(0, 0, -0.8), fwd));
    g.add(rod(0.075, 0.075, 0.1, 10), '#6fd0ff', chain(move(0, 0, 0.85), fwd));
    g.add(strip([[0.94, 0.05], [1.15, 0.12], [1.36, 0.26], [1.48, 0.48]], [[0.94, -0.06], [1.2, -0.05], [1.44, 0.12], [1.49, 0.46]], 0.04), '#eef9ff', SIDE);
  } else {
    g.add(rod(0.055, 0.055, 0.4, 8), '#c98b4a', chain(move(0, 0, -0.24), fwd));
    g.add(lathe([[0, 0], [0.1, 0], [0.19, 0.6], [0.17, 0.9], [0, 0.95]], 8), '#5d6684', chain(move(0, 0, 0.14), fwd));
    for (let i = 0; i < 12; i++) g.add(ball(0.045, 0.045, 0.045, 6), '#ffe26b', chain(rotZ((i % 4) * (P / 2) + (i > 3 && i < 8 ? P / 4 : 0)), move(0.14 + Math.floor(i / 4) * 0.025, 0, 0.4 + Math.floor(i / 4) * 0.22)));
  }
  return g;
}

export function human(p: Painter, who: FighterId): Model {
  const k = LOOK[who];
  const wide = who === 'yuki' ? 0.15 : 0.1;
  const upper = () => new Geo().add(lathe([[0, -0.22], [0.085, -0.2], [0.095, 0], [0, 0.08]], 10), k.sleeve);
  const fore = () =>
    new Geo().add(lathe([[0, -0.2], [wide, -0.2], [0.085, 0.02], [0, 0.05]], 10), who === 'tora' ? k.skin : k.sleeve).add(ring(wide + 0.015, 0.05, 0.035), k.glove, move(0, -0.17, 0)).add(ball(0.095, 0.09, 0.095, 10), who === 'sora' ? '#2a2350' : k.skin, move(0, -0.25, 0));
  const leg = () => new Geo().add(lathe([[0, -0.44], [0.1, -0.44], [0.135, -0.1], [0, 0.04]], 10), k.leg).add(box(0.21, 0.13, 0.33, 0.06), k.foot, move(0, -0.445, 0.05));
  return Object.fromEntries(
    Object.entries({
      torso: torso(who), head: head(who), cloth: cloth(who), weapon: weapon(who),
      armR: upper(), armL: upper(), foreR: fore(), foreL: fore(), legR: leg(), legL: leg(),
      eyes: eyes(who, 'open'), shut: eyes(who, 'shut'), glad: eyes(who, 'glad'),
    }).map(([n, g]) => [n, p.mesh(g)]),
  ) as unknown as Model;
}

// ---------- cảnh ----------
export function dice(seed: number) {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}
const TONES = {
  red: ['#7d1a28', '#b92f2c', '#dd4c38', '#f0714e'],
  gold: ['#a5491d', '#d66a2a', '#ef9240', '#ffb75c'],
  green: ['#1f5648', '#2f7a5c', '#4a9a6d', '#76bd83'],
};
// Tán lá: lõi tối, quanh đó là hàng trăm lá nhỏ hướng ra ngoài.
function clump(g: Geo, x: number, y: number, z: number, r: number, tone: keyof typeof TONES, rnd: () => number) {
  const t = TONES[tone];
  g.add(ball(r * 0.86, r * 0.7, r * 0.86, 10), t[0], move(x, y, z), false);
  const leaf = quad([-0.5, 0, 0], [0, -0.32, 0], [0.5, 0, 0], [0, 0.32, 0], [0, 0, 1]);
  for (let i = 0; i < 150; i++) {
    const a = rnd() * P * 2;
    const b = Math.asin(rnd() * 2 - 1);
    const m = chain(move(x, y, z), rotY(a), rotX(-b), move(0, 0, r * (0.82 + rnd() * 0.24)), rotZ(rnd() * P), rotX((rnd() - 0.5) * 0.9), size(r * (0.3 + rnd() * 0.16)));
    const level = Math.sin(b) * 1.5 + 1.6 + rnd() * 0.9;
    g.add(leaf, t[Math.max(0, Math.min(3, Math.floor(level)))], m, false);
  }
}
function tree(g: Geo, x: number, z: number, s: number, tone: keyof typeof TONES, rnd: () => number) {
  g.add(lathe([[0.26 * s, 0], [0.15 * s, 0.7 * s], [0.12 * s, 2.7 * s]], 8), '#5a4350', move(x, 0, z));
  g.add(rod(0.09 * s, 0.05 * s, 1.3 * s, 6), '#5a4350', chain(move(x, 1.6 * s, z), rotZ(-0.8)));
  g.add(rod(0.08 * s, 0.05 * s, 1.2 * s, 6), '#5a4350', chain(move(x, 1.9 * s, z), rotZ(0.85)));
  clump(g, x, 3.5 * s, z, 1.25 * s, tone, rnd);
  clump(g, x + 0.95 * s, 2.85 * s, z + 0.2, 0.8 * s, tone, rnd);
  clump(g, x - 0.95 * s, 3 * s, z + 0.1, 0.85 * s, tone, rnd);
  g.add(patch(blob(x + 0.9, z - 0.5, 1.7 * s, 0.8 * s, 9), 0.012), '#2f8055', undefined, false);
}
const blob = (x: number, z: number, rx: number, rz: number, n: number): [number, number][] => Array.from({ length: n }, (_, i) => [x + Math.cos((i / n) * P * 2) * rx * (1 + 0.18 * Math.sin(i * 2.3)), z + Math.sin((i / n) * P * 2) * rz * (1 + 0.18 * Math.cos(i * 3.1))]);

// Mái cong kiểu Nhật: bốn mặt, hai đầu hồi hếch lên.
function roof(g: Geo, w: number, d: number, h: number, color: string, m: M4) {
  const rows = 6;
  const cols = 10;
  const at = (i: number, j: number, front: number): V3 => {
    const v = j / rows;
    const u = (i / cols) * 2 - 1;
    const half = w / 2 - v * w * 0.22;
    return [u * half, h * v ** 1.6 + 0.16 * w * 0.3 * Math.abs(u) ** 3 * (1 - v), front * (d / 2) * (1 - v)];
  };
  const s: Soup = [];
  for (const f of [1, -1]) for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) s.push(...quad(at(i, j, f), at(i + 1, j, f), at(i + 1, j + 1, f), at(i, j + 1, f), [0, 0.75, f * 0.66]));
  g.add(s, color, m);
  for (const f of [1, -1]) g.add(box(w * 0.98, 0.09, 0.1, 0.03), '#2d3445', chain(m, move(0, 0.02, f * d * 0.49)));
  g.add(box(w * 0.6, 0.14, 0.2, 0.05), '#2d3445', chain(m, move(0, h + 0.04, 0)));
}

// Dựng cảnh mất vài trăm mili giây trên máy yếu nên chỉ dựng một lần; các trận sau chỉ nạp lại vào GPU.
let land: { solid: Float32Array; ground: Float32Array } | null = null;
export function scenery(p: Painter): { solid: Mesh; ground: Mesh } {
  land ??= build();
  return { solid: p.mesh(land.solid), ground: p.mesh(land.ground) };
}
function build() {
  const rnd = dice(77);
  const flat = new Geo();
  flat.add(patch([[-60, 14], [60, 14], [60, -40], [-60, -40]], 0), '#45a468', undefined, false);
  // Suối và hai bờ cát.
  const band = (z: number, w: number, y: number, c: string, wave: number) => {
    const xs = Array.from({ length: 41 }, (_, i) => -30 + i * 1.5);
    for (let i = 0; i < 40; i++) {
      const c0 = z + Math.sin(xs[i] * wave) * 0.35;
      const c1 = z + Math.sin(xs[i + 1] * wave) * 0.35;
      flat.add(patch([[xs[i], c0 - w], [xs[i + 1], c1 - w], [xs[i + 1], c1 + w], [xs[i], c0 + w]], y), c, undefined, false);
    }
  };
  band(-5.2, 1.15, 0.006, '#dccf9f', 0.4);
  band(-5.2, 0.75, 0.012, '#2f86a6', 0.4);
  band(-5.35, 0.09, 0.018, '#9fe3ea', 0.4);
  band(-5, 0.05, 0.018, '#6fc3d6', 0.4);
  flat.add(patch([[-4.3, 0.2], [-3.1, -1.2], [-1.2, -1], [-0.8, -9], [0.8, -9], [1.2, -1.1], [3.4, -1.3], [4.5, -0.1], [3.4, 0.6], [4.6, 1.7], [2, 1.5], [0.8, 2.5], [-1.4, 1.6], [-3.9, 1.9], [-3, 0.9]], 0.02), '#dccf9f', undefined, false);
  for (const [x, z, rx, rz] of [[-7, 1.6, 3, 0.7], [7.5, 1.2, 3.2, 0.7], [-5.5, 4.2, 2.6, 0.6], [6, 4.4, 2.8, 0.7], [-9, -2.6, 2.6, 0.6], [9.5, -2.4, 2.6, 0.6]]) flat.add(patch(blob(x, z, rx, rz, 9), 0.01), '#378f5b', undefined, false);

  const g = new Geo();
  // Núi xa.
  for (const [x, z, r, h, c] of [[-17, -27, 11, 7, '#3b9b98'], [-4, -31, 13, 8.5, '#4aaaa4'], [11, -28, 12, 7.5, '#3b9b98'], [24, -29, 11, 8, '#4aaaa4'], [-28, -27, 10, 6.5, '#4aaaa4']] as [number, number, number, number, string][]) g.add(ball(r, h, 4, 18), c, move(x, -0.8, z), false);
  // Rừng.
  const wood: [number, number, number, keyof typeof TONES][] = [
    [-3.9, -7.6, 1.05, 'gold'], [-6.2, -6.9, 1.2, 'red'], [-8.6, -7.8, 1.25, 'green'], [-11.4, -7, 1.3, 'red'], [-14.5, -8, 1.3, 'green'], [-5, -10.5, 1.3, 'green'], [-10, -11, 1.4, 'gold'],
    [4, -7.8, 1.05, 'green'], [6.3, -6.9, 1.2, 'gold'], [8.8, -7.7, 1.25, 'red'], [11.6, -7, 1.3, 'green'], [14.6, -8, 1.3, 'gold'], [5.2, -10.6, 1.3, 'red'], [10.2, -11, 1.4, 'green'],
    [-9.4, -2.6, 1.15, 'gold'], [9.8, -2.8, 1.15, 'red'],
  ];
  for (const [x, z, s, t] of wood) tree(g, x, z, s, t, rnd);
  for (let i = 0; i < 12; i++) clump(g, (i % 2 ? 1 : -1) * (3.1 + i * 0.75), 0.35, -6.5 - (i % 3) * 0.5, 0.55 + rnd() * 0.25, i % 4 ? 'green' : 'red', rnd);
  // Cổng torii.
  for (const s of [-1, 1]) {
    g.add(lathe([[0, 0], [0.34, 0], [0.32, 0.5], [0.24, 0.5], [0.2, 4.3], [0, 4.3]], 14), '#d8462f', chain(move(s * 1.95, 0, -3.6), rotZ(s * 0.04)));
    g.add(rod(0.36, 0.35, 0.45, 14), '#37303f', move(s * 1.96, 0, -3.6));
  }
  g.add(box(4.9, 0.3, 0.26, 0.04), '#d8462f', move(0, 3.35, -3.6));
  const bend = (y: number, t: number, w: number): [[number, number][], [number, number][]] => {
    const xs = Array.from({ length: 11 }, (_, i) => (i / 10) * 2 - 1);
    return [xs.map((u) => [u * w, y + t + 0.4 * u * u * Math.abs(u)]), xs.map((u) => [u * w * 0.97, y + 0.4 * u * u * Math.abs(u)])];
  };
  g.add(strip(...bend(4.1, 0.34, 2.95), 0.36), '#d8462f', move(0, 0, -3.6));
  g.add(strip(...bend(4.44, 0.22, 3.15), 0.56), '#37303f', move(0, 0, -3.6));
  g.add(box(0.52, 0.72, 0.16, 0.04), '#ffcf5a', move(0, 3.78, -3.42));
  // Chính điện.
  const shrine = move(0, 0, -9.6);
  const S = (m: M4) => chain(shrine, m);
  g.add(box(6, 0.4, 3.6, 0.05), '#97939f', S(move(0, 0.2, 0))).add(box(5.2, 0.35, 3, 0.05), '#aaa6b1', S(move(0, 0.55, 0)));
  g.add(box(2, 0.22, 1, 0.04), '#aaa6b1', S(move(0, 0.12, 2.1)));
  g.add(box(4.2, 2, 2.2, 0.04), '#6b4a42', S(move(0, 1.7, 0)));
  for (const x of [-1.45, 1.45]) {
    g.add(box(1.05, 1.35, 0.06, 0.02), '#f3e5c2', S(move(x, 1.6, 1.13)));
    for (const k of [-0.26, 0, 0.26]) g.add(box(0.05, 1.35, 0.05, 0.01), '#6b4a42', S(move(x + k, 1.6, 1.18)), false);
    for (const k of [-0.35, 0, 0.35]) g.add(box(1.05, 0.05, 0.05, 0.01), '#6b4a42', S(move(x, 1.6 + k, 1.18)), false);
  }
  g.add(box(1.3, 1.6, 0.06, 0.02), '#2c1f28', S(move(0, 1.55, 1.13)));
  for (const x of [-2.1, -0.75, 0.75, 2.1]) g.add(rod(0.11, 0.11, 2, 8), '#c2412d', S(move(x, 0.72, 1.35)));
  roof(g, 6.6, 4.8, 1.7, '#46536b', S(move(0, 2.7, 0)));
  // Dây shimenawa và giấy trắng.
  g.add(strip([[-1, 0.1], [0, -0.05], [1, 0.1]], [[-1, -0.06], [0, -0.24], [1, -0.06]], 0.16), '#e9d7a0', S(move(0, 2.45, 1.45)));
  for (const x of [-0.6, 0, 0.6]) g.add(box(0.16, 0.36, 0.03, 0.01), '#ffffff', S(move(x, 2.12, 1.5)));
  // Tháp nhỏ bên trái.
  for (let i = 0; i < 3; i++) {
    g.add(box(1.5 - i * 0.25, 0.8, 1.2, 0.04), '#8d8996', move(-6.7, 0.6 + i * 1.25, -8.9));
    roof(g, 2.5 - i * 0.35, 2 - i * 0.2, 0.5, '#5b5f74', move(-6.7, 1 + i * 1.25, -8.9));
  }
  // Đèn đá.
  for (const s of [-1, 1])
    for (const [z, k] of [[-2.9, 1], [-6.9, 0.9]] as const) {
      const L = (y: number) => chain(move(s * (z > -5 ? 3.3 : 2.4), y * k, z), size(k));
      g.add(box(0.6, 0.18, 0.6, 0.04), '#97939f', L(0.09)).add(rod(0.14, 0.12, 0.75, 8), '#a9a5b0', L(0.18));
      g.add(box(0.5, 0.1, 0.5, 0.03), '#97939f', L(0.98)).add(box(0.34, 0.34, 0.34, 0.03), '#ffe08a', L(1.2)).add(lathe([[0.44, 0], [0.12, 0.26], [0, 0.4]], 4, P / 4), '#8d8996', L(1.38));
    }
  // Đá và cỏ.
  for (const [x, z, s, k] of [[-5.2, -1.4, 0.75, 1], [5.6, -1.9, 0.9, 2], [-6.6, 2.6, 1, 3], [6.8, 2.2, 1.1, 4], [-2.9, -3.2, 0.35, 5], [3.9, 3.4, 0.5, 6], [-3.6, 4, 0.4, 7], [10.5, 0, 0.9, 8], [-10.4, 0.2, 0.8, 9]]) g.add(rough(ball(s, s * 0.62, s * 0.75, 7), s * 0.07, k), '#9a96a3', chain(move(x, s * 0.25, z), rotY(k)));
  for (let i = 0; i < 90; i++) {
    const x = (rnd() - 0.5) * 24;
    const z = rnd() * 9 - 4;
    if (Math.abs(x) < 4.8 && Math.abs(z - 0.4) < 2.4) continue;
    for (const k of [-1, 0, 1]) g.add(lathe([[0.035, 0], [0, 0.26 + rnd() * 0.12]], 3), k ? '#58b574' : '#8fd98c', chain(move(x + k * 0.07, 0, z), rotZ(k * -0.45)), false);
  }
  return { solid: g.pack(), ground: flat.pack() };
}

// ---------- hiệu ứng ----------
export type Props = Record<'arc' | 'star' | 'ring' | 'puff' | 'shuriken' | 'flame' | 'core' | 'ice' | 'petal' | 'moon' | 'spark' | 'light' | 'pool' | 'halo' | 'crack' | 'wall' | 'beam' | 'rune' | 'runeIn' | 'bar' | 'gust' | 'spike' | 'rock' | 'dart' | 'card' | 'feather' | 'hex' | 'hexFill', Mesh>;
export function props(p: Painter): Props {
  const crescent = (r: number, w: number, from: number, to: number) => {
    const a: [number, number][] = [];
    const b: [number, number][] = [];
    for (let i = 0; i <= 20; i++) {
      const t = i / 20;
      const k = from + (to - from) * t;
      const d = w * Math.sin(t * P) ** 0.7;
      a.push([Math.cos(k) * r, Math.sin(k) * r]);
      b.push([Math.cos(k) * (r - d), Math.sin(k) * (r - d)]);
    }
    return strip(a, b, 0.02);
  };
  const spokes = (n: number, r: number, q: number, t: number) => {
    const s: Soup = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * P * 2;
      const e = P / n;
      s.push(...strip([[Math.cos(a - e) * q, Math.sin(a - e) * q], [Math.cos(a) * r, Math.sin(a) * r]], [[0, 0], [Math.cos(a + e) * q, Math.sin(a + e) * q]], t));
    }
    return s;
  };
  const w = '#ffffff';
  const one = (s: Soup, c = w, ink = true) => p.mesh(new Geo().add(s, c, undefined, ink));
  const crystal = new Geo().add(lathe([[0.16, 0], [0.2, 0.7], [0, 1.15]], 5), '#c8f0ff').add(lathe([[0.1, 0], [0.12, 0.4], [0, 0.7]], 5), '#8fd8ff', chain(move(0.2, 0, 0.05), rotZ(-0.4))).add(lathe([[0.1, 0], [0.11, 0.35], [0, 0.6]], 5), '#e8fbff', chain(move(-0.2, 0, 0.08), rotZ(0.45)));
  const star4 = new Geo().add(spokes(4, 0.36, 0.13, 0.05), '#e3ebf6').add(rod(0.06, 0.06, 0.06, 8), '#1d1626', chain(move(0, 0, -0.03), rotX(P / 2)));
  // Đĩa sáng: trắng ở giữa, đen ở mép; vẽ kiểu cộng sáng nên mép tan vào nền.
  const disc = (flatOnGround: boolean) => {
    const g = new Geo();
    const n = 28;
    for (let k = 0; k < 6; k++)
      for (let i = 0; i < n; i++) {
        const at = (r: number, j: number): V3 => {
          const a = (j / n) * P * 2;
          return flatOnGround ? [Math.cos(a) * r, 0, Math.sin(a) * r] : [Math.cos(a) * r, Math.sin(a) * r, 0];
        };
        g.add(quad(at(k / 6, i), at((k + 1) / 6, i), at((k + 1) / 6, i + 1), at(k / 6, i + 1), flatOnGround ? [0, 1, 0] : [0, 0, 1]), w, undefined, false);
      }
    return p.mesh(g.shade((v) => Math.max(0, 1 - Math.hypot(...v)) ** 2));
  };
  // Vết nứt: bảy nhánh gấp khúc tỏa ra từ chỗ ngã.
  const crack = new Geo();
  const rnd = dice(31);
  for (let i = 0; i < 8; i++) {
    let a = (i / 8) * P * 2 + rnd() * 0.5;
    let [x, z] = [0, 0];
    for (let k = 0; k < 4; k++) {
      const l = 0.22 + rnd() * 0.18;
      const [nx, nz] = [x + Math.cos(a) * l, z + Math.sin(a) * l * 0.8];
      const [t0, t1] = [0.075 * (1 - k / 4), 0.075 * (1 - (k + 1) / 4)];
      crack.add(quad([x - Math.sin(a) * t0, 0, z + Math.cos(a) * t0], [x + Math.sin(a) * t0, 0, z - Math.cos(a) * t0], [nx + Math.sin(a) * t1, 0, nz - Math.cos(a) * t1], [nx - Math.sin(a) * t1, 0, nz + Math.cos(a) * t1], [0, 1, 0]), '#4a3a2c', undefined, false);
      [x, z] = [nx, nz];
      a += (rnd() - 0.5) * 1.5;
    }
  }
  const halo = new Geo();
  for (let i = 0; i < 24; i++) halo.add(strip([[0.92, 0.035], [i % 2 ? 1.25 : 1.5, 0]], [[0.92, -0.035], [i % 2 ? 1.25 : 1.5, -0.001]], 0.01), w, rotZ((i / 24) * P * 2), false);
  halo.add(crescent(0.9, 0.09, 0, P), w, undefined, false).add(crescent(0.9, 0.09, P, P * 2), w, undefined, false);
  // Vòng phép: hai vành, chữ vạch quanh vành, sao sáu cánh và chấm tròn; phần trong quay ngược chiều phần ngoài.
  const band = (r: number, w: number): Soup => {
    const out: Soup = [];
    for (let i = 0; i < 48; i++) {
      const [a0, a1] = [(i / 48) * P * 2, ((i + 1) / 48) * P * 2];
      const at = (a: number, q: number): V3 => [Math.cos(a) * q, Math.sin(a) * q, 0];
      out.push(...quad(at(a0, r - w), at(a0, r), at(a1, r), at(a1, r - w), [0, 0, 1]));
    }
    return out;
  };
  const stroke = (x0: number, y0: number, x1: number, y1: number, w: number): Soup => {
    const l = Math.hypot(x1 - x0, y1 - y0) || 1;
    const [nx, ny] = [(-(y1 - y0) / l) * w, ((x1 - x0) / l) * w];
    return quad([x0 - nx, y0 - ny, 0], [x0 + nx, y0 + ny, 0], [x1 + nx, y1 + ny, 0], [x1 - nx, y1 - ny, 0], [0, 0, 1]);
  };
  const rune = new Geo().add(band(1, 0.035), w, undefined, false).add(band(0.76, 0.02), w, undefined, false);
  for (let i = 0; i < 16; i++) {
    const m = chain(rotZ((i / 16) * P * 2), move(0.87, 0, 0));
    rune.add(stroke(-0.06, -0.04, 0.06, -0.04, 0.012), w, m, false).add(stroke(-0.05 + (i % 3) * 0.03, -0.05, 0.05, 0.06, 0.012), w, m, false);
    if (i % 2) rune.add(stroke(-0.06, 0.05, 0.04, 0.05, 0.012), w, m, false);
  }
  const runeIn = new Geo().add(band(0.3, 0.02), w, undefined, false).add(band(0.09, 0.05), w, undefined, false);
  for (let i = 0; i < 6; i++) {
    const [a, b] = [(i / 6) * P * 2, ((i + 2) / 6) * P * 2];
    runeIn.add(stroke(Math.cos(a) * 0.73, Math.sin(a) * 0.73, Math.cos(b) * 0.73, Math.sin(b) * 0.73, 0.014), w, undefined, false);
    runeIn.add(band(0.085, 0.02), w, move(Math.cos(a) * 0.52, Math.sin(a) * 0.52, 0), false);
  }
  // Bùa giấy: viền đỏ, mặt trời và tia chớp (hình vẽ, không phải chữ).
  const card = new Geo().add(box(0.3, 0.6, 0.02, 0.01), '#fff6dc', undefined, false);
  for (const [x0, y0, x1, y1, q] of [[-0.12, 0.27, 0.12, 0.27, 0.012], [-0.12, -0.27, 0.12, -0.27, 0.012], [-0.12, -0.27, -0.12, 0.27, 0.012], [0.12, -0.27, 0.12, 0.27, 0.012], [0, 0.23, 0, 0.17, 0.014], [0, 0.03, 0, -0.03, 0.014], [-0.08, 0.1, -0.05, 0.1, 0.014], [0.05, 0.1, 0.08, 0.1, 0.014], [0.05, -0.05, -0.04, -0.11, 0.017], [-0.04, -0.11, 0.05, -0.14, 0.017], [0.05, -0.14, -0.05, -0.23, 0.017]]) for (const z of [0.013, -0.013]) card.add(stroke(x0, y0, x1, y1, q), '#d2202f', move(0, 0, z), false);
  for (const z of [0.013, -0.013]) card.add(band(0.05, 0.026), '#d2202f', move(0, 0.1, z), false);
  // Khiên: lưới lục giác ép lên nửa mặt cầu phía người xem.
  const hex = new Geo();
  const hexFill = new Geo();
  const cell = 0.21;
  const onBall = (u: number, v: number): V3 => {
    const d = Math.hypot(u, v);
    const q = d < 1e-6 ? 0 : Math.sin(Math.min(d, 1.75)) / d;
    return [u * q, v * q, Math.cos(Math.min(d, 1.75))];
  };
  for (let i = -6; i <= 6; i++)
    for (let j = -7; j <= 7; j++) {
      const [cx, cy] = [cell * 1.5 * i, cell * Math.sqrt(3) * (j + (i % 2 ? 0.5 : 0))];
      if (Math.hypot(cx, cy) > 1.62) continue;
      const corner = (k: number, r: number) => onBall(cx + Math.cos((k / 6) * P * 2) * r, cy + Math.sin((k / 6) * P * 2) * r);
      for (let k = 0; k < 6; k++) {
        hex.add(quad(corner(k, cell * 0.98), corner(k + 1, cell * 0.98), corner(k + 1, cell * 0.84), corner(k, cell * 0.84), [0, 0, 1]), w, undefined, false);
        hexFill.add(quad(corner(k, cell * 0.8), corner(k + 1, cell * 0.8), onBall(cx, cy), onBall(cx, cy), [0, 0, 1]), (i + j) % 3 ? '#8a8a8a' : w, undefined, false);
      }
    }
  const gust: Soup = [];
  for (let i = 0; i < 16; i++) {
    const at = (k: number, r: number, y: number): V3 => [Math.cos((k / 16) * 3.6) * r, y, Math.sin((k / 16) * 3.6) * r];
    const h = (k: number) => 0.1 * Math.sin((k / 16) * P) ** 0.6;
    gust.push(...quad(at(i, 1, -h(i)), at(i, 1.04, h(i)), at(i + 1, 1.04, h(i + 1)), at(i + 1, 1, -h(i + 1)), [0, 1, 0]));
  }
  return {
    rune: p.mesh(rune),
    runeIn: p.mesh(runeIn),
    card: p.mesh(card),
    hex: p.mesh(hex),
    hexFill: p.mesh(hexFill),
    gust: one(gust, w, false),
    bar: one(quad([0, -0.5, 0], [0, 0.5, 0], [1, 0.5, 0], [1, -0.5, 0], [0, 0, 1]), w, false),
    spike: one(rough(lathe([[0.34, 0], [0.24, 0.55], [0, 1.25]], 6), 0.04, 3), '#a8805a'),
    rock: one(rough(ball(1, 0.85, 0.9, 8), 0.1, 4), '#9a8f88'),
    dart: one(lathe([[0, -0.32], [0.09, 0], [0, 0.42]], 5), '#c8f0ff'),
    feather: one(strip([[-0.02, -0.34], [-0.1, -0.1], [-0.09, 0.15], [0, 0.4]], [[0.02, -0.34], [0.1, -0.1], [0.09, 0.15], [0.005, 0.39]], 0.02)),
    light: disc(false),
    pool: disc(true),
    halo: p.mesh(halo),
    crack: p.mesh(crack),
    wall: one(quad([-60, -60, 0], [60, -60, 0], [60, 60, 0], [-60, 60, 0], [0, 0, 1]), w, false),
    beam: one(rod(0.14, 0.14, 9, 10), w, false),
    arc: one(crescent(1.5, 0.36, -1.1, 1.7), w, false),
    star: one(spokes(9, 1, 0.42, 0.02), w, false),
    ring: one(lathe([[0.86, 0.05], [1, 0.05]], 32).map((v) => ({ ...v, n: [0, 1, 0] as V3 })), w, false),
    puff: one(ball(0.3, 0.3, 0.3, 14)),
    spark: one(spokes(4, 0.16, 0.05, 0.02), w, false),
    shuriken: p.mesh(star4),
    flame: one(lathe([[0, 0], [0.2, 0.1], [0.26, 0.32], [0.14, 0.75], [0, 1.2]], 9), '#ff5a2c'),
    core: one(lathe([[0, 0], [0.12, 0.08], [0.15, 0.2], [0, 0.62]], 8), '#ffd95a', false),
    ice: p.mesh(crystal),
    moon: one(crescent(1.35, 0.5, 0.7, 4.6), '#fff6c9', false),
    petal: one(strip([[-0.07, 0], [0, 0.05], [0.08, 0]], [[-0.07, 0], [0, -0.05], [0.08, 0]], 0.01), w, false),
  };
}
