// Trang bị trên chiến binh bản 3D (specs/ban-do.md, MAP-30): vũ khí cầm tay phải, khiên ở tay trái, áo và bùa ở thân, mũ ở đầu.
// Vũ khí nằm trong khớp cổ tay, mũi chĩa về +z; bốn chiến binh cùng khổ người nên dùng chung số đo.
import type { FighterId } from '../cast.ts';
import type { ItemId, Worn } from '@/lib/game/gear.ts';
import { Geo, ball, box, chain, lathe, move, rod, rotX, rotY, rotZ, size, strip, type M4, type Mesh, type Painter } from './gl.ts';
import { SIDE, ring, spike } from './models.ts';

const P = Math.PI;
const FWD = rotX(P / 2); // trục y của khối quay về phía trước
const HEAD: M4 = move(0, 0.44, 0); // tâm đầu so với cổ
const on = (m: M4) => chain(HEAD, m);
export type Kit = Partial<Record<'weapon' | 'shield' | 'torso' | 'head', Mesh>>;
type Draw = (g: Geo) => unknown;

const grip = (g: Geo, color: string, len = 0.34) => g.add(rod(0.045, 0.045, len, 8), color, chain(move(0, 0, 0.16 - len), FWD));
// Lá phong năm thùy, vẽ trong mặt phẳng xy.
function leaf(g: Geo, r: number, color: string, m: M4) {
  for (const [a, l] of [[0, 1], [0.95, 0.85], [-0.95, 0.85], [1.9, 0.6], [-1.9, 0.6]]) g.add(strip([[0, 0.02], [r * 0.45 * l, r * 0.24], [r * l, 0.004]], [[0, -0.02], [r * 0.45 * l, -r * 0.24], [r * l, -0.004]], 0.03), color, chain(m, rotZ(P / 2 + a)));
}
const zigzag: [number, number][][] = [[[-0.5, 0.16], [0.08, 0.2], [0, 0.06], [0.6, 0]], [[-0.5, 0.06], [-0.05, 0.02], [-0.12, -0.12], [0.6, -0.01]]];

const DRAW: Record<ItemId, Draw> = {
  'maple-sword': (g) => {
    grip(g, '#7a3b1e');
    leaf(g, 0.2, '#ff6a2c', chain(move(0, 0, 0.18), rotZ(0)));
    g.add(strip([[0.2, 0.07], [0.55, 0.12], [0.95, 0.1], [1.32, 0.01]], [[0.2, -0.07], [0.55, -0.09], [0.95, -0.08], [1.32, 0]], 0.045), '#ffb65c', SIDE);
    g.add(strip([[0.24, 0.02], [0.7, 0.035], [1.16, 0.01]], [[0.24, -0.02], [0.7, -0.015], [1.16, 0]], 0.065), '#e0441f', SIDE);
  },
  'wind-bow': (hand) => {
    const g = new Geo();
    // Thân cung cong về trước, dây thẳng đứng, mũi tên đặt sẵn.
    const n = 12;
    const at = (i: number, r: number): [number, number] => {
      const a = ((i / n) * 2 - 1) * 1.15;
      return [Math.cos(a) * r - 0.55, Math.sin(a) * r];
    };
    const side = (r: number) => Array.from({ length: n + 1 }, (_, i) => at(i, r + 0.035 * Math.sin((i / n) * P)));
    g.add(strip(side(0.8), side(0.7), 0.07), '#2fbf9a', SIDE);
    for (const s of [-1, 1]) {
      g.add(strip([[0, 0.02], [0.13, 0.08], [0.32, 0.02]], [[0, -0.02], [0.13, -0.05], [0.32, 0.01]], 0.05), '#eafff7', chain(move(0, s * 0.66, -0.22), SIDE, rotZ(s * 2.2)));
      g.add(ball(0.05), '#ffcf5a', move(0, s * 0.69, -0.24));
    }
    g.add(rod(0.012, 0.012, 1.38, 6), '#ffffff', move(0, -0.69, -0.25), false);
    g.add(ring(0.09, 0.05, 0.06), '#ffcf5a', move(0, 0, 0.2));
    g.add(rod(0.018, 0.018, 0.95, 6), '#c98b4a', chain(move(0, 0, -0.24), FWD)).add(spike(0.06, 0.2, 5), '#7dffd0', chain(move(0, 0, 0.7), FWD));
    // Cầm nghiêng cho khỏi che mặt.
    hand.join(g, chain(rotZ(-1.05), size(0.85)));
  },
  'ice-spear': (g) => {
    g.add(rod(0.04, 0.04, 1.75, 8), '#2b5f8c', chain(move(0, 0, -0.8), FWD));
    for (const z of [-0.78, 0.6, 0.86]) g.add(ring(0.085, 0.05, 0.035), '#dff6ff', chain(move(0, 0, z), FWD));
    g.add(lathe([[0, 0], [0.13, 0.14], [0.09, 0.4], [0, 0.78]], 5), '#9fe6ff', chain(move(0, 0, 0.9), FWD));
    for (let i = 0; i < 4; i++) g.add(lathe([[0.05, 0], [0.055, 0.14], [0, 0.34]], 5), i % 2 ? '#d8f6ff' : '#6fc8f0', chain(move(0, 0, 0.92), rotZ((i / 4) * P * 2 + 0.4), rotX(0.95)));
  },
  'thunder-hammer': (g) => {
    g.add(rod(0.05, 0.05, 0.95, 8), '#5a3a86', chain(move(0, 0, -0.24), FWD));
    g.add(box(0.28, 0.54, 0.32, 0.05), '#6d78a8', move(0, 0, 0.82));
    for (const s of [-1, 1]) g.add(box(0.34, 0.1, 0.38, 0.03), '#ffcf3d', move(0, s * 0.25, 0.82));
    for (const s of [-1, 1]) g.add(strip(zigzag[0].map(([x, y]) => [x * 0.4, y * 0.6]), zigzag[1].map(([x, y]) => [x * 0.4, y * 0.6]), 0.02), '#fff27a', chain(move(s * 0.15, 0, 0.82), rotY(P / 2), rotZ(P / 2)), false);
    g.add(spike(0.08, 0.26, 6), '#ffcf3d', chain(move(0, 0, 0.98), FWD)).add(ball(0.07), '#ffcf3d', move(0, 0, -0.26));
  },
  'dragon-sword': (g) => {
    grip(g, '#3a1420', 0.4);
    g.add(ball(0.065), '#ffcf3d', move(0, 0, -0.27));
    for (const s of [-1, 1]) g.add(lathe([[0.07, 0], [0.06, 0.14], [0, 0.36]], 7), '#ffcf3d', chain(move(0, s * 0.05, 0.18), rotX(s > 0 ? 0.35 : P - 0.35)));
    g.add(ball(0.09), '#7dffe0', move(0, 0, 0.18), false);
    // Lưỡi rộng, sống răng cưa như vảy rồng, rãnh lửa ở giữa.
    g.add(strip([[0.24, 0.1], [0.44, 0.22], [0.52, 0.13], [0.72, 0.25], [0.8, 0.15], [1, 0.26], [1.08, 0.15], [1.5, 0.1]], [[0.24, -0.1], [0.44, -0.12], [0.52, -0.13], [0.72, -0.14], [0.8, -0.14], [1, -0.13], [1.08, -0.12], [1.5, 0.09]], 0.055), '#d62a1e', SIDE);
    g.add(strip([[0.26, 0.05], [0.8, 0.06], [1.32, 0.06]], [[0.26, -0.06], [0.8, -0.07], [1.32, 0.04]], 0.08), '#ffc23d', SIDE);
  },
  // Khiên: tâm ở cẳng tay trái, mặt ngoài quay về +z của chính nó.
  'wood-shield': (g) => {
    const M = SHIELD;
    g.add(lathe([[0, -0.03], [0.34, -0.03], [0.36, 0.02], [0.3, 0.05], [0, 0.07]], 20), '#a9713d', chain(M, FWD));
    g.add(ring(0.37, 0.06, 0.045), '#5f3b22', chain(M, move(0, 0, 0.02), FWD));
    for (const x of [-0.15, 0, 0.15]) g.add(box(0.022, 0.56 - Math.abs(x) * 0.6, 0.03, 0.008), '#5f3b22', chain(M, move(x, 0, 0.06)), false);
    leaf(g, 0.2, '#4fbf6a', chain(M, move(0, -0.03, 0.1)));
  },
  'crystal-shield': (g) => {
    const M = SHIELD;
    g.add(lathe([[0, -0.03], [0.38, -0.03], [0.41, 0.02], [0.24, 0.1], [0, 0.12]], 6), '#8fdcff', chain(M, FWD));
    g.add(lathe([[0.2, 0.1], [0.16, 0.15], [0, 0.17]], 6), '#f2fcff', chain(M, FWD));
    for (let i = 0; i < 6; i++) g.add(spike(0.07, 0.2, 5), i % 2 ? '#dff7ff' : '#4fb4ea', chain(M, rotZ((i / 6) * P * 2), move(0, 0.34, 0)));
  },
  'dragon-shield': (g) => {
    const M = SHIELD;
    const kite = (k: number): [[number, number][], [number, number][]] => [[[-0.34 * k, 0.26 * k], [-0.17 * k, 0.33 * k], [0, 0.42 * k], [0.17 * k, 0.33 * k], [0.34 * k, 0.26 * k]], [[-0.33 * k, -0.02 * k], [-0.2 * k, -0.3 * k], [0, -0.5 * k], [0.2 * k, -0.3 * k], [0.33 * k, -0.02 * k]]];
    g.add(strip(...kite(1), 0.07), '#ffc53d', M).add(strip(...kite(0.84), 0.07), '#b81f24', chain(M, move(0, 0, 0.03)));
    // Mặt rồng: hai sừng, hai mắt và viên ngọc.
    for (const s of [-1, 1]) g.add(lathe([[0.05, 0], [0.04, 0.12], [0, 0.28]], 7), '#fff1c9', chain(M, move(s * 0.13, 0.12, 0.09), rotZ(s * -0.6), rotX(0.35))).add(ball(0.05, 0.03, 0.03, 8), '#ffe95c', chain(M, move(s * 0.1, 0.03, 0.1), rotZ(s * 0.4)), false);
    g.add(ball(0.13, 0.17, 0.08, 14), '#ff7a2c', chain(M, move(0, -0.1, 0.07))).add(ball(0.05), '#7dffe0', chain(M, move(0, 0.17, 0.11)), false);
  },
  'travel-coat': (g) => {
    g.add(lathe([[0, -0.3], [0.45, -0.3], [0.35, 0.06], [0.35, 0.32], [0.2, 0.5], [0, 0.5]], 18), '#3f8f5c');
    g.add(ring(0.46, 0.06, 0.035), '#f2d489', move(0, -0.27, 0)).add(ring(0.375, 0.08, 0.05), '#7a4a26', move(0, 0.06, 0));
    g.add(box(0.1, 0.7, 0.06, 0.02), '#f2d489', chain(move(0, 0.1, 0.36), rotX(-0.13)));
    g.add(box(0.13, 0.11, 0.06, 0.02), '#ffcf5a', move(0, 0.06, 0.4));
    g.add(ring(0.3, 0.12, 0.07), '#e05a3c', move(0, 0.47, 0));
    for (const s of [-1, 1]) g.add(ball(0.17, 0.12, 0.18, 14), '#3f8f5c', chain(move(s * 0.31, 0.41, 0), rotZ(s * -0.35)));
  },
  'snow-cloak': (g) => {
    const cape = (w: number, y: number): [[number, number][], [number, number][]] => [[[-0.3, 0.45], [0, 0.48], [0.3, 0.45]], [[-w, y], [0, y - 0.06], [w, y]]];
    const back = chain(move(0, 0, -0.34), rotX(0.14));
    g.add(strip(...cape(0.56, -0.62), 0.06), '#3f86d8', back).add(strip([[-0.56, -0.56], [0, -0.62], [0.56, -0.56]], [[-0.59, -0.7], [0, -0.76], [0.59, -0.7]], 0.1), '#ffffff', back);
    g.add(lathe([[0, -0.16], [0.38, -0.16], [0.33, 0.1], [0.35, 0.34], [0.2, 0.5], [0, 0.5]], 18), '#dff2ff').add(ring(0.355, 0.07, 0.05), '#3f86d8', move(0, 0.08, 0));
    for (let i = 0; i < 12; i++) g.add(ball(0.115, 0.1, 0.115, 10), '#ffffff', chain(rotY((i / 12) * P * 2), move(0, 0.45, 0.29)));
    g.add(ball(0.06), '#6fd0ff', move(0, 0.36, 0.38));
  },
  'dragon-armor': (g) => {
    g.add(lathe([[0, -0.08], [0.37, -0.08], [0.33, 0.12], [0.36, 0.34], [0.2, 0.5], [0, 0.5]], 18), '#b81f24');
    // Ngực giáp ba lớp vảy, thắt lưng vàng, váy giáp sáu mảnh.
    for (const [y, w] of [[0.36, 0.27], [0.25, 0.23], [0.15, 0.18]]) g.add(ball(w, 0.085, 0.1, 14), '#ffc53d', move(0, y, 0.3)).add(ball(w - 0.03, 0.07, 0.11, 14), '#e23a24', move(0, y + 0.015, 0.305));
    g.add(ring(0.38, 0.07, 0.05), '#ffc53d', move(0, 0.04, 0)).add(ball(0.07), '#7dffe0', move(0, 0.05, 0.39), false);
    for (let i = 0; i < 6; i++) g.add(box(0.3, 0.32, 0.05, 0.02), i % 2 ? '#8c1420' : '#b81f24', chain(rotY(((i + 0.5) / 6) * P * 2), move(0, -0.17, 0.38), rotX(-0.22)));
    for (const s of [-1, 1]) {
      const at = chain(move(s * 0.36, 0.42, 0), rotZ(s * -0.55));
      g.add(lathe([[0.23, -0.05], [0.23, 0.02], [0.2, 0.03]], 14), '#ffc53d', at).add(lathe([[0.21, 0], [0.18, 0.1], [0.1, 0.17], [0, 0.19]], 14), '#b81f24', at);
      for (const k of [-0.5, 0, 0.5]) g.add(spike(0.045, 0.2, 6), '#fff1c9', chain(at, rotZ(k), move(0, 0.15, 0)));
    }
  },
  'feather-hat': (g) => {
    g.add(lathe([[0, 0.24], [0.86, 0.2], [0.9, 0.24], [0.6, 0.31], [0, 0.33]], 26), '#2f8f7d', on(rotX(-0.06)));
    g.add(lathe([[0.57, 0.28], [0.53, 0.5], [0.36, 0.68], [0, 0.72]], 22), '#38b39a', HEAD).add(ring(0.59, 0.06, 0.05), '#ffcf5a', on(move(0, 0.36, 0)));
    for (const [r, l, c] of [[0.35, 1, '#ffffff'], [0.75, 0.82, '#7dffd0'], [1.1, 0.62, '#ffb65c']] as const) g.add(strip([[0, 0.02], [0.25 * l, 0.1], [0.6 * l, 0.09], [0.8 * l, 0]], [[0, -0.02], [0.25 * l, -0.07], [0.6 * l, -0.06], [0.8 * l, -0.01]], 0.03), c, on(chain(move(-0.52, 0.38, 0.12), rotY(0.5), rotZ(P / 2 + r))));
  },
  'thunder-helmet': (g) => {
    g.add(lathe([[0.67, 0.18], [0.65, 0.34], [0.52, 0.54], [0.28, 0.67], [0, 0.7]], 22), '#4b4a86', on(move(0, 0, -0.04)));
    g.add(ring(0.7, 0.08, 0.05), '#ffcf3d', on(move(0, 0.21, -0.04))).add(box(0.09, 0.14, 1.1, 0.03), '#ffcf3d', on(move(0, 0.63, -0.04)));
    // Hai tia chớp dựng hai bên trán, che tai và gáy.
    for (const s of [-1, 1]) {
      g.add(strip(zigzag[0].map(([x, y]) => [x * 0.75, y]), zigzag[1].map(([x, y]) => [x * 0.75, y]), 0.06), '#ffe95c', on(chain(move(s * 0.4, 0.68, 0.42), rotY(s > 0 ? 0 : P), rotZ(P / 2 - 0.55))));
      g.add(box(0.08, 0.4, 0.34, 0.03), '#4b4a86', on(chain(move(s * 0.65, 0.04, -0.12), rotZ(s * 0.12))));
    }
    g.add(ball(0.11), '#9ab8ff', on(move(0, 0.34, 0.6)), false);
  },
  'wind-charm': (g) => charm(g, '#2fbf9a', '#eafff7', (at) => g.add(ring(0.055, 0.02, 0.012), '#ffffff', chain(at, move(0, 0, 0.045), FWD), false)),
  'bolt-charm': (g) => charm(g, '#6a4bd0', '#ffe95c', (at) => g.add(strip(zigzag[0].map(([x, y]) => [x * 0.17, y * 0.35]), zigzag[1].map(([x, y]) => [x * 0.17, y * 0.35]), 0.02), '#fff27a', chain(at, move(0, 0, 0.045), rotZ(P / 2)), false)),
};
// Mặt khiên hướng ra trước và hơi ra ngoài, để người xem thấy cả khi tay buông.
const SHIELD: M4 = chain(move(0.12, -0.16, 0.1), rotY(0.75), rotX(0.2));
// Bùa omamori: túi vải nhỏ treo trước ngực, nằm ngoài áo.
function charm(g: Geo, bag: string, cord: string, mark: (at: M4) => unknown) {
  const at = chain(move(0, 0.2, 0.47), rotX(-0.08));
  g.add(ring(0.27, 0.03, 0.02), cord, chain(move(0, 0.47, 0.06), rotX(0.35))).add(rod(0.014, 0.014, 0.17, 6), cord, chain(move(0, 0.3, 0.42), rotX(-0.2)));
  g.add(box(0.19, 0.22, 0.07, 0.03), bag, at).add(box(0.2, 0.045, 0.085, 0.015), cord, chain(at, move(0, 0.08, 0)));
  mark(chain(at, move(0, -0.03, 0)));
}

export function itemMeshes(p: Pick<Painter, 'mesh'>, who: FighterId, worn: Worn): Kit {
  const out: Kit = {};
  const build = (ids: (ItemId | null)[]) => {
    const g = new Geo();
    for (const id of ids) if (id) DRAW[id](g);
    return p.mesh(g);
  };
  if (worn.weapon) out.weapon = build([worn.weapon]);
  if (worn.shield) out.shield = build([worn.shield]);
  if (worn.clothes || worn.charm) out.torso = build([worn.clothes, worn.charm]);
  if (worn.hat) out.head = build([worn.hat]);
  return out;
}
