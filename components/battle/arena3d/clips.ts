// Động tác của chiến binh: mỗi động tác là vài khung chính, ở giữa thì nội suy. Góc tính bằng radian.
// Tay buông xuống theo −y; góc âm đưa tay hay chân ra trước.
export type Pose = {
  dash: number; // 0 ở chỗ đứng, 1 sát đối thủ, âm là lùi
  up: number;
  pitch: number; // lộn cả người
  squash: number;
  yaw: number; // 1: quay mặt ra người xem
  lean: number;
  twist: number;
  head: number;
  armR: number;
  outR: number;
  foreR: number;
  wrist: number;
  armL: number;
  outL: number;
  foreL: number;
  legR: number;
  legL: number;
};
export const GUARD: Pose = { dash: 0, up: 0, pitch: 0, squash: 0, yaw: 0, lean: 0.08, twist: -0.25, head: 0, armR: -0.55, outR: 0.25, foreR: -0.75, wrist: 0.85, armL: -0.5, outL: 0.3, foreL: -1, legR: 0.28, legL: -0.28 };
type Key = [number, Partial<Pose>];
export type Clip = { len: number; keys: Key[]; loop?: boolean };

const COCK: Partial<Pose> = { armR: -2.9, foreR: -0.6, wrist: 0, twist: 0.5, armL: -1.3 };
const CHOP: Partial<Pose> = { armR: -0.7, foreR: -0.1, wrist: 1, twist: -0.8, lean: 0.55, armL: 0.7, legR: 0.7, legL: -0.8 };

export const CLIPS: Record<'idle' | 'windup' | 'attack' | 'special' | 'throw' | 'hurt' | 'down' | 'cheer' | 'block', Clip> = {
  idle: { len: 1.5, loop: true, keys: [[0, {}], [0.75, { squash: 0.05, armR: -0.48, armL: -0.42, head: 0.06 }], [1.5, {}]] },
  windup: { len: 0.22, loop: true, keys: [[0, { ...COCK, lean: -0.22, legL: -0.7, legR: 0.4, squash: 0.06 }], [0.11, { ...COCK, armR: -2.8, lean: -0.26, legL: -0.7, legR: 0.4, squash: 0.08 }], [0.22, { ...COCK, lean: -0.22, legL: -0.7, legR: 0.4, squash: 0.06 }]] },
  attack: {
    len: 0.95,
    keys: [
      [0, {}], [0.1, { dash: -0.16, lean: -0.2, squash: 0.14, armR: 0.3 }],
      [0.17, { dash: 0.2, lean: 0.45, ...COCK, legR: -1, legL: 0.9 }], [0.25, { dash: 0.6, up: 0.1, lean: 0.45, ...COCK, legR: 0.9, legL: -1 }],
      [0.33, { dash: 1, up: 0.2, ...COCK, lean: -0.1, legR: -0.6, legL: 0.6 }], [0.41, { dash: 1.05, ...CHOP }], [0.58, { dash: 1.05, ...CHOP }],
      [0.76, { dash: 0.45, up: 0.55, lean: 0.1, legR: -0.7, legL: -0.9 }], [0.9, { squash: 0.14 }], [0.95, {}],
    ],
  },
  special: {
    len: 1.2,
    keys: [
      [0, {}], [0.16, { squash: 0.28, armR: 0.5, armL: 0.5, lean: 0.35 }],
      [0.3, { dash: 0.45, up: 1.35, pitch: 2.6, ...COCK, legR: -1.3, legL: -1.3 }], [0.42, { dash: 0.95, up: 0.9, pitch: 6.283, ...COCK, legR: -0.6, legL: 0.5 }],
      [0.5, { dash: 1.02, pitch: 6.283, squash: 0.18, ...CHOP }], [0.8, { dash: 1.02, pitch: 6.283, squash: 0.08, ...CHOP }],
      [0.98, { dash: 0.45, up: 0.7, pitch: 6.283, legR: -0.7, legL: -0.9 }], [1.13, { pitch: 6.283, squash: 0.14 }], [1.2, { pitch: 6.283 }],
    ],
  },
  // Sora: nhảy lên cao ném phi tiêu rồi mới lao xuống.
  throw: {
    len: 1.2,
    keys: [
      [0, {}], [0.13, { squash: 0.28, armR: 0.5, armL: 0.5, lean: 0.35 }], [0.26, { dash: 0.12, up: 1.2, twist: 1, ...COCK, legR: -1.2, legL: -0.3 }],
      [0.36, { dash: 0.2, up: 1.3, twist: -0.9, armR: -1.2, foreR: 0, armL: 0.8, legR: 0.4, legL: -0.9 }], [0.46, { dash: 0.28, up: 1.2, twist: 0.9, armL: -1.5, foreL: 0, armR: 0.8, legR: -0.6 }],
      [0.58, { dash: 0.34, up: 1, twist: -0.9, armR: -1.2, foreR: 0, armL: 0.8 }], [0.8, { dash: 0.34, squash: 0.25, lean: 0.4 }], [1, { dash: 0.1, up: 0.3 }], [1.2, {}],
    ],
  },
  hurt: {
    len: 1.2,
    keys: [
      [0, {}], [0.34, { armL: -1.3, lean: -0.1 }], [0.42, { dash: -0.12, up: 0.1, lean: -0.5, head: -0.5, armR: -1.6, armL: -1.8, legL: -0.8 }],
      [0.58, { dash: -0.42, up: 0.5, pitch: -1.1, armR: -2, armL: -2.2, legR: -0.9, legL: -0.5 }], [0.74, { dash: -0.58, up: -0.32, pitch: -1.5, armR: -2.6, armL: -2.4, legR: -0.5, legL: -0.2 }],
      [0.92, { dash: -0.58, up: -0.32, pitch: -1.5, armR: -2.6, armL: -2.4, legR: -0.2, legL: -0.6 }], [1.06, { dash: -0.2, up: 0.4, pitch: -0.3, legR: -0.9, legL: -0.9 }], [1.2, {}],
    ],
  },
  down: {
    len: 1.1,
    keys: [
      [0, {}], [0.34, { armL: -1.3, lean: -0.1 }], [0.44, { dash: -0.15, up: 0.3, lean: -0.5, head: -0.5, armR: -1.8, armL: -2 }],
      [0.62, { dash: -0.45, up: 0.95, pitch: -1, armR: -2.4, armL: -2.4, legR: -0.9, legL: -0.4 }], [0.84, { dash: -0.68, up: -0.32, pitch: -1.55, armR: -2.5, armL: -2.7, legR: -0.2, legL: -0.5 }],
      [0.94, { dash: -0.72, up: -0.15, pitch: -1.5, armR: -2.6, armL: -2.6, legR: -0.5, legL: -0.7 }], [1.1, { dash: -0.74, up: -0.33, pitch: -1.57, head: 0.1, outR: 0.7, outL: 0.7, armR: -2.7, foreR: -0.1, armL: -2.6, foreL: -0.2, legR: -0.1, legL: -0.25 }],
    ],
  },
  cheer: {
    len: 0.8,
    loop: true,
    keys: [
      [0, { yaw: 1, squash: 0.12, lean: 0, twist: 0, armR: -2.5, outR: 0.5, foreR: -0.3, wrist: 1.1, armL: 0.1, outL: 0.7, foreL: -1.6, legR: 0, legL: 0 }],
      [0.4, { yaw: 1, up: 0.28, lean: 0, twist: 0, armR: -2.8, outR: 0.4, foreR: -0.1, wrist: 1.2, armL: 0.1, outL: 0.8, foreL: -1.7, legR: 0.3, legL: -0.3 }],
      [0.8, { yaw: 1, squash: 0.12, lean: 0, twist: 0, armR: -2.5, outR: 0.5, foreR: -0.3, wrist: 1.1, armL: 0.1, outL: 0.7, foreL: -1.6, legR: 0, legL: 0 }],
    ],
  },
  // Dành cho người đỡ đòn: biến mất trong khói (cảnh tự ẩn), rơi từ trên xuống rồi chém trả.
  block: {
    len: 1.2,
    keys: [
      [0, { up: 3.2 }], [0.2, { up: 3.2, ...COCK }], [0.36, { dash: 0.9, up: 1.5, ...COCK, legR: -0.9, legL: -0.4 }], [0.46, { dash: 1.02, squash: 0.15, ...CHOP }], [0.72, { dash: 1.02, ...CHOP }],
      [0.92, { dash: 0.45, up: 0.6, legR: -0.7, legL: -0.9 }], [1.08, { squash: 0.14 }], [1.2, {}],
    ],
  },
};

export function sample(c: Clip, t: number): Pose {
  const s = c.loop ? t % c.len : Math.min(t, c.len);
  let i = 0;
  while (i + 2 < c.keys.length && c.keys[i + 1][0] <= s) i++;
  const [t0, a] = c.keys[i];
  const [t1, b] = c.keys[i + 1];
  const k = Math.min(1, Math.max(0, (s - t0) / (t1 - t0)));
  const e = k * k * (3 - 2 * k);
  const out = { ...GUARD };
  for (const n of Object.keys(GUARD) as (keyof Pose)[]) out[n] = (a[n] ?? GUARD[n]) * (1 - e) + (b[n] ?? GUARD[n]) * e;
  return out;
}
export const mix = (a: Pose, b: Pose, k: number): Pose => {
  const out = { ...a };
  for (const n of Object.keys(a) as (keyof Pose)[]) out[n] = a[n] * (1 - k) + b[n] * k;
  return out;
};
