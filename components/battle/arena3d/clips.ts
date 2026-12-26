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
const PUSH: Partial<Pose> = { twist: 0, armR: -1.75, outR: 0.05, foreR: -0.05, wrist: 0.9, armL: -1.75, outL: 0.05, foreL: -0.05, legR: 0.55, legL: -0.6 };
const HIGH: Partial<Pose> = { twist: 0, armR: -2.8, foreR: -0.2, wrist: 0, armL: -2.8, foreL: -0.2 };
const LOW: Partial<Pose> = { twist: 0, lean: 0.7, head: -0.2, armR: -0.75, foreR: 0, wrist: 0.8, armL: -0.75, foreL: 0, legR: 0.5, legL: -0.6 };
const SHIELD: Partial<Pose> = { armR: -1.35, outR: -0.5, foreR: -0.9, wrist: 0.2, armL: -1.5, outL: -0.4 };

export const CLIPS: Record<'idle' | 'windup' | 'attack' | 'sweep' | 'special' | 'throw' | 'hurt' | 'crush' | 'down' | 'cheer' | 'guard' | 'cast' | 'breath' | 'slam' | 'summon' | 'stagger', Clip> = {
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
  // Kiểu đòn thường thứ hai: xoay cả người chém ngang.
  sweep: {
    len: 0.95,
    keys: [
      [0, {}], [0.1, { dash: -0.14, lean: -0.15, squash: 0.16, twist: 1.1 }],
      [0.2, { dash: 0.45, lean: 0.4, twist: 1.5, armR: -1.4, outR: -0.9, foreR: -0.2, legR: -1, legL: 0.9 }], [0.32, { dash: 0.98, twist: 1.6, armR: -1.5, outR: -1, foreR: -0.1, legR: 0.6, legL: -0.7 }],
      [0.42, { dash: 1.05, twist: -1.7, armR: -1.5, outR: 0.7, foreR: 0, wrist: 1.4, lean: 0.25, squash: 0.08, armL: 0.8, legR: 0.8, legL: -0.7 }], [0.6, { dash: 1.05, twist: -1.8, armR: -1.4, outR: 0.8, foreR: 0, wrist: 1.4, lean: 0.25, squash: 0.08, armL: 0.8, legR: 0.8, legL: -0.7 }],
      [0.77, { dash: 0.45, up: 0.5, legR: -0.7, legL: -0.9 }], [0.9, { squash: 0.14 }], [0.95, {}],
    ],
  },
  // Tuyệt chiêu hai nhịp: lộn vòng bổ xuống (0,42 giây) rồi bật lên bổ đòn kết liễu (FINISH).
  special: {
    len: 1.85,
    keys: [
      [0, {}], [0.16, { squash: 0.28, armR: 0.5, armL: 0.5, lean: 0.35 }],
      [0.28, { dash: 0.45, up: 1.35, pitch: 2.6, ...COCK, legR: -1.3, legL: -1.3 }], [0.36, { dash: 0.95, up: 0.9, pitch: 6.283, ...COCK, legR: -0.6, legL: 0.5 }],
      [0.43, { dash: 1, pitch: 6.283, squash: 0.18, ...CHOP }], [0.58, { dash: 1, pitch: 6.283, squash: 0.1, ...CHOP }],
      [0.76, { dash: 0.85, up: 1.25, pitch: 6.283, ...COCK, legR: -1.2, legL: -0.8 }], [0.88, { dash: 0.92, up: 1.35, pitch: 6.283, ...COCK, armR: -3.2, legR: -1.3, legL: -1 }],
      [0.98, { dash: 1.05, pitch: 6.283, squash: 0.24, ...CHOP, lean: 0.75 }], [1.35, { dash: 1.05, pitch: 6.283, squash: 0.14, ...CHOP, lean: 0.65 }],
      [1.58, { dash: 0.45, up: 0.7, pitch: 6.283, legR: -0.7, legL: -0.9 }], [1.76, { pitch: 6.283, squash: 0.14 }], [1.85, { pitch: 6.283 }],
    ],
  },
  // Sora: nhảy lên cao ném phi tiêu rồi mới lao xuống kết liễu.
  throw: {
    len: 1.85,
    keys: [
      [0, {}], [0.13, { squash: 0.28, armR: 0.5, armL: 0.5, lean: 0.35 }], [0.24, { dash: 0.12, up: 1.2, twist: 1, ...COCK, legR: -1.2, legL: -0.3 }],
      [0.34, { dash: 0.2, up: 1.35, twist: -0.9, armR: -1.2, foreR: 0, armL: 0.8, legR: 0.4, legL: -0.9 }], [0.46, { dash: 0.26, up: 1.3, twist: 0.9, armL: -1.5, foreL: 0, armR: 0.8, legR: -0.6 }],
      [0.58, { dash: 0.3, up: 1.25, twist: -0.9, armR: -1.2, foreR: 0, armL: 0.8 }], [0.74, { dash: 0.36, up: 1.5, pitch: 3.2, ...COCK, legR: -1.3, legL: -1.3 }], [0.88, { dash: 0.85, up: 1, pitch: 6.283, ...COCK }],
      [0.98, { dash: 1.05, pitch: 6.283, squash: 0.24, ...CHOP }], [1.35, { dash: 1.05, pitch: 6.283, squash: 0.14, ...CHOP }],
      [1.58, { dash: 0.45, up: 0.7, pitch: 6.283, legR: -0.7, legL: -0.9 }], [1.76, { pitch: 6.283, squash: 0.14 }], [1.85, { pitch: 6.283 }],
    ],
  },
  // Trúng tuyệt chiêu: khựng lại ở nhịp đầu, văng đi ở nhịp kết liễu.
  crush: {
    len: 1.85,
    keys: [
      [0, {}], [0.34, { armL: -1.3, lean: -0.1 }], [0.44, { dash: -0.1, up: 0.12, lean: -0.6, head: -0.5, armR: -1.8, armL: -2, legL: -0.8 }], [0.62, { dash: -0.14, squash: 0.2, lean: 0.5, head: 0.4, armR: -0.2, armL: -0.1 }],
      [0.9, { dash: -0.14, squash: 0.16, lean: 0.4, head: 0.3, armR: -0.3, armL: -0.2 }], [1, { dash: -0.2, up: 0.25, lean: -0.5, pitch: -0.4, armR: -2, armL: -2.2 }],
      [1.16, { dash: -0.42, up: 0.75, pitch: -1.2, armR: -2.2, armL: -2.4, legR: -0.9, legL: -0.4 }], [1.32, { dash: -0.58, up: -0.32, pitch: -1.5, armR: -2.6, armL: -2.4, legR: -0.4, legL: -0.2 }],
      [1.56, { dash: -0.58, up: -0.32, pitch: -1.5, armR: -2.6, armL: -2.4, legR: -0.2, legL: -0.5 }], [1.72, { dash: -0.2, up: 0.4, pitch: -0.3, legR: -0.9, legL: -0.9 }], [1.85, {}],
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
  // Đỡ đòn: giơ vũ khí sau khiên; hết BLOCK giây thì cảnh chuyển sang chiêu phản công.
  guard: {
    len: 0.4,
    keys: [
      [0, { ...SHIELD, lean: -0.1, squash: 0.08 }], [0.08, { ...SHIELD, dash: -0.08, lean: -0.26, squash: 0.14 }], [0.28, { ...SHIELD, dash: -0.04, lean: -0.1, squash: 0.1 }], [0.4, {}],
    ],
  },
  // Ra phép: kéo tay về rồi đẩy hai bàn tay về phía đối phương.
  cast: {
    len: 0.98,
    keys: [
      [0, {}], [0.07, { lean: -0.2, squash: 0.12, twist: 0.6, armR: 0.5, foreR: -1.5, armL: -0.2, foreL: -1.6 }], [0.16, { ...PUSH, dash: 0.06, lean: 0.38 }], [0.42, { ...PUSH, dash: 0.05, lean: 0.3 }], [0.78, { ...PUSH, lean: 0.26 }], [0.98, {}],
    ],
  },
  // Phun hơi hay gầm: ngửa ra lấy hơi rồi rướn tới.
  breath: {
    len: 1.02,
    keys: [
      [0, {}], [0.15, { lean: -0.4, head: -0.35, squash: -0.04, twist: 0, armR: 0.6, outR: 0.8, armL: 0.6, outL: 0.8 }], [0.24, { dash: 0.08, lean: 0.34, head: 0, twist: 0, armR: 0.9, outR: 0.9, armL: 0.9, outL: 0.9, legR: 0.5, legL: -0.5 }],
      [0.8, { dash: 0.06, lean: 0.4, head: 0.05, twist: 0, armR: 0.8, outR: 1, armL: 0.8, outL: 1, legR: 0.5, legL: -0.5 }], [1.02, {}],
    ],
  },
  // Nhảy lên đập hai tay xuống đất.
  slam: {
    len: 0.98,
    keys: [
      [0, {}], [0.07, { squash: 0.22, armR: 0.4, armL: 0.4, twist: 0 }], [0.17, { up: 0.5, lean: -0.2, ...HIGH, legR: -0.9, legL: -0.7 }],
      [0.27, { dash: 0.1, squash: 0.24, ...LOW }], [0.7, { dash: 0.1, squash: 0.18, ...LOW }], [0.88, { squash: 0.05 }], [0.98, {}],
    ],
  },
  // Tuyệt chiêu gọi phép: lơ lửng trên vòng phép, đẩy phép hai lần.
  summon: {
    len: 1.85,
    keys: [
      [0, {}], [0.12, { squash: 0.24, armR: 0.4, armL: 0.4, twist: 0 }], [0.26, { up: 0.5, lean: -0.15, ...HIGH, outR: 0.6, outL: 0.6, legR: 0.3, legL: -0.2 }], [0.38, { up: 0.45, ...PUSH, lean: 0.35, legR: 0.7, legL: 0.2 }],
      [0.6, { up: 0.5, ...PUSH, lean: 0.25, legR: 0.6, legL: 0.2 }], [0.82, { up: 0.95, lean: -0.3, ...HIGH, outR: 0.5, outL: 0.5, legR: -0.5, legL: -0.7 }], [0.96, { dash: 0.06, squash: 0.24, ...LOW }],
      [1.4, { dash: 0.06, squash: 0.16, ...LOW }], [1.68, { squash: 0.04 }], [1.85, {}],
    ],
  },
  // Quái vật to nặng nên trúng đòn thường chỉ lảo đảo, không văng.
  stagger: {
    len: 1.05,
    keys: [
      [0, {}], [0.34, { armL: -1.1, lean: -0.05 }], [0.42, { dash: -0.18, up: 0.06, lean: -0.5, head: -0.45, armR: -1.5, outR: 0.7, armL: -1.7, outL: 0.7, legL: -0.7 }], [0.56, { dash: -0.3, lean: -0.3, head: 0.3, squash: 0.12, armR: -0.6, armL: -0.4, legR: 0.6, legL: -0.6 }],
      [0.74, { dash: -0.24, lean: 0.35, head: 0.35, squash: 0.12, armR: -0.2, armL: -0.1 }], [1.05, {}],
    ],
  },
};

export const BLOCK = 0.3; // giây: đỡ đòn xong thì mới phản công
export const FINISH = 0.96; // giây: nhịp kết liễu của tuyệt chiêu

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
