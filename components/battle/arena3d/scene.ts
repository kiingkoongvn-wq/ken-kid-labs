// Cảnh đấu 3D của Brain Battle (BTL-21): vẽ mỗi khung hình từ trạng thái mà giao diện đưa vào, không giữ luật chơi.
import type { FighterId } from '../Fighter.tsx';
import { CLIPS, mix, sample, type Clip, type Pose } from './clips.ts';
import { ID, Painter, chain, lens, lookAt, move, mul, rotX, rotY, rotZ, size, type Look, type M4, type Mesh, type V3 } from './gl.ts';
import { ELBOW, HIP, LEG, NECK, SHOULDER, TAIL, WRIST, dice, model, props, scenery, type Joint, type Model } from './models.ts';

const P = Math.PI;
const SKY: V3 = [0.42, 0.79, 0.79];
const TALL = 2.15; // chiều cao thế giới ứng với cạnh ô dành cho một chiến binh
const YAW = 1.12; // quay về phía đối thủ, hơi hở mặt ra người xem
const FOV = 0.78;
const COLOR: Record<FighterId, V3> = { ren: [1, 0.45, 0.22], sora: [0.4, 0.95, 0.75], yuki: [0.6, 0.88, 1], tora: [1, 0.86, 0.35] };

export type Strike = { id: number; by: 'me' | 'foe'; special: boolean; blocked: boolean };
export type State = { me: FighterId; foe: FighterId; windup: boolean; strike: Strike | null; down: 'me' | 'foe' | null };
export type Frame = { spot: number; gap: number; foot: number }; // px: cạnh ô, khoảng từ giữa tới ô, chân ô cách đáy

type Part = [Mesh, M4];
// Ghép các khớp thành danh sách lưới + ma trận.
export function rig(m: Model, who: FighterId, q: Pose, root: M4, face: 'eyes' | 'shut' | 'glad', time: number): Part[] {
  const v = (p: V3) => move(...p);
  const body = chain(root, move(0, HIP, 0), rotX(q.pitch), move(0, -HIP, 0), size(1 + q.squash * 0.5, 1 - q.squash, 1 + q.squash * 0.5), move(0, HIP, 0));
  const torso = chain(body, rotX(q.lean), rotY(q.twist));
  const head = chain(torso, v(NECK), rotY(-q.twist * 0.8), rotX(q.head - q.lean * 0.6));
  const wave = Math.sin(time * 5) * 0.12;
  const sway = who === 'ren' ? 0.5 + wave : who === 'yuki' ? 0.22 + wave * 0.5 : wave;
  const tail = who === 'ren' || who === 'yuki' ? chain(head, v(TAIL[who]), rotX(sway + q.lean * 0.3), rotZ(wave * 0.5)) : chain(torso, v(TAIL[who]), move(0, 0.45, 0), rotX(sway), rotY(wave));
  const out: Part[] = [[m.torso, torso], [m.head, head], [m[face], head], [m.cloth, tail]];
  for (const s of [1, -1] as const) {
    const r = s === 1;
    // +x là bên trái của nhân vật nhìn từ sau; tay cầm vũ khí ở phía người xem (−x sau khi quay).
    const side = r ? -1 : 1;
    const arm = chain(torso, move(side * SHOULDER[0], SHOULDER[1], SHOULDER[2]), rotZ(side * (r ? q.outR : q.outL)), rotX(r ? q.armR : q.armL));
    const fore = chain(arm, v(ELBOW), rotX(r ? q.foreR : q.foreL));
    out.push([r ? m.armR : m.armL, arm], [r ? m.foreR : m.foreL, fore]);
    if (r) out.push([m.weapon, chain(fore, v(WRIST), rotX(q.wrist))]);
    out.push([r ? m.legR : m.legL, chain(body, move(side * LEG[0], LEG[1], LEG[2]), rotX(r ? q.legR : q.legL))]);
  }
  return out;
}
export const JOINTS: Joint[] = ['torso', 'head', 'cloth', 'armR', 'foreR', 'armL', 'foreL', 'legR', 'legL', 'weapon'];

const clamp = (x: number) => Math.min(1, Math.max(0, x));
// 0 → 1 → 0 trong khoảng [a, b].
const hump = (t: number, a: number, b: number) => (t <= a || t >= b ? 0 : Math.sin(((t - a) / (b - a)) * P));

export function createScene(canvas: HTMLCanvasElement) {
  const paint = new Painter(canvas);
  const world = scenery(paint);
  const fx = props(paint);
  const rnd = dice(5);
  const petals = Array.from({ length: 34 }, () => ({ x: rnd() * 20 - 10, y: rnd() * 7, z: rnd() * 8 - 6, s: 0.6 + rnd() * 0.8, c: rnd() }));
  let st: State = { me: 'ren', foe: 'sora', windup: false, strike: null, down: null };
  let fr: Frame = { spot: 240, gap: 80, foot: 300 };
  let start = 0; // lúc đòn hiện tại bắt đầu
  let downAt = 0;
  let last = 0;
  let slow = 0;
  let scale = 1;
  let raf = 0;
  let alive = true;
  let lit = 0; // độ tối của cảnh, đổi dần

  const fit = () => {
    const ratio = Math.min(window.devicePixelRatio || 1, 2) * scale;
    const [w, h] = [Math.max(1, Math.round(canvas.clientWidth * ratio)), Math.max(1, Math.round(canvas.clientHeight * ratio))];
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
  };

  function figure(who: FighterId, side: 1 | -1, t: number, now: number, x: number, back: number) {
    // side 1: người chơi bên trái nhìn sang phải.
    const mine = side === 1;
    const hit = st.strike;
    const byThis = hit && (hit.by === 'me') === mine;
    const isDown = st.down === (mine ? 'me' : 'foe');
    const idle = sample(CLIPS.idle, now + (mine ? 0 : 0.6));
    let clip: Clip | null = null;
    if (hit && t < 1.25) clip = byThis ? (hit.blocked ? CLIPS.block : hit.special ? (who === 'sora' ? CLIPS.throw : CLIPS.special) : CLIPS.attack) : CLIPS.hurt;
    let q = clip ? mix(sample(clip, t), idle, clamp((t - clip.len + 0.08) / 0.08)) : idle;
    if (clip && t < 0.06) q = mix(idle, q, clip === CLIPS.block ? 1 : t / 0.06);
    if (isDown) q = sample(CLIPS.down, now - downAt);
    else if (st.down && now - downAt > 1.25) q = mix(idle, sample(CLIPS.cheer, now - downAt), clamp((now - downAt - 1.25) / 0.25));
    else if (st.windup && !mine && !(clip && t < 1.2)) q = sample(CLIPS.windup, now);
    const gone = !!hit?.blocked && byThis === true && t < 0.2; // đang thế thân
    const reach = 2 * x - 1.05;
    const root = chain(move(-side * x + side * q.dash * (q.dash > 0 ? reach : back), q.up, q.dash > 0.5 ? 0.12 : 0), rotY(side * YAW * (1 - q.yaw) + side * 0.25 * q.yaw), size(side, 1, 1));
    const hurtNow = (hit && !byThis && t > 0.36 && t < 1) || isDown;
    const flash = hit && !byThis && t > 0.37 && t < 0.46 ? 1 : hit?.special && byThis && t < 0.2 ? 0.55 * hump(t, 0, 0.2) : 0;
    const face = hurtNow ? 'shut' : st.down && !isDown ? 'glad' : (now + (mine ? 0 : 1.7)) % 3.4 < 0.1 ? 'shut' : 'eyes';
    return { parts: gone ? [] : rig(model(paint, who), who, q, root, face, now), flash, mirror: side === -1, glow: st.windup && !mine && !hit };
  }

  function effects(t: number, x: number) {
    const s = st.strike;
    if (!s || t > 1.25) return;
    const to = s.by === 'me' ? 1 : -1; // hướng đánh
    const who = s.by === 'me' ? st.me : st.foe;
    const c = COLOR[who];
    const hx = to * x; // chỗ người trúng đòn
    const glow = (tint: V3 = [1, 1, 1], alpha = 1): Look => ({ tint, alpha: Math.min(alpha, 0.99), flat: true, bothSides: true });
    const solid = (tint?: V3): Look => ({ tint, ink: 0.02 });

    if (s.blocked) {
      // Thế thân: khúc gỗ hiện ra trong khói rồi đổ.
      const k = clamp((t - 0.65) / 0.3);
      if (t < 1) paint.draw(fx.log, chain(move(-to * x, 0, 0), rotZ(to * k * k * 1.5), size(1 - clamp((t - 0.88) / 0.12))), solid());
      for (let i = 0; i < 9; i++) {
        const r = hump(t, 0, 0.55 + (i % 3) * 0.08);
        if (r > 0) paint.draw(fx.puff, chain(move(-to * x + Math.sin(i * 2.4) * (0.3 + t), 0.35 + (i / 9) * 1.4 + t * 0.4, 0.35 + Math.cos(i * 1.7) * 0.3), size(r * (1 + (i % 3) * 0.35))), solid([0.93, 0.9, 0.97]));
      }
    }
    // Vệt chém quét theo tay.
    const swing = (at0: number, len: number, turnZ: number, big: number, tint: V3) => {
      const k = (t - at0) / len;
      if (k <= 0 || k >= 1) return;
      const m = (grow: number, z: number) => chain(move(hx - to * 0.55, 1.05, z), size(to, 1, 1), rotY(-0.25), rotZ(turnZ + 1.5 - 2.3 * clamp(k * 2.4)), size(big * grow));
      const a = 1 - clamp((k - 0.45) / 0.55);
      paint.draw(fx.arc, m(1.06, 0.62), glow(tint, a * 0.9));
      paint.draw(fx.arc, m(0.97, 0.7), glow([1, 1, 1], a));
    };
    const thrown = s.special && who === 'sora' && !s.blocked;
    if (!thrown) swing(0.35, 0.36, 0, s.special ? 1.15 : 0.9, c);
    if (s.special && !thrown) swing(0.43, 0.38, -1.5, 1.1, c);
    // Tia lửa, vòng sóng, bụi.
    const h = t - 0.38;
    if (h > 0 && h < 0.26) {
      const g = (s.special ? 0.85 : 0.62) * (0.35 + clamp(h / 0.09));
      const a = 1 - clamp((h - 0.13) / 0.13);
      paint.draw(fx.star, chain(move(hx - to * 0.2, 0.95, 0.75), rotZ(h * 3), size(g * 1.18)), glow(c, a * 0.95));
      paint.draw(fx.star, chain(move(hx - to * 0.2, 0.95, 0.8), rotZ(h * 3 + 0.2), size(g * 0.8)), glow([1, 1, 1], a));
    }
    if (h > 0 && h < 0.5) paint.draw(fx.ring, chain(move(hx, 0.03, 0), size(0.3 + h * (s.special ? 6 : 3.6), 1, 0.3 + h * (s.special ? 6 : 3.6))), glow([1, 1, 1], 1 - h * 2));
    if (h > 0 && h < 0.5)
      for (let i = 0; i < 9; i++) {
        const a = i * 0.7 - 2.4;
        paint.draw(fx.spark, chain(move(hx + Math.cos(a) * h * 5, 1 + Math.sin(a) * h * 4 - h * h * 5, 0.7), rotZ(h * 9 + i), size(1.3 - h * 2.4)), glow(i % 2 ? c : [1, 1, 1]));
      }
    for (let i = 0; i < 8; i++) {
      const g = hump(t, 0.42 + (i % 3) * 0.03, 0.95);
      const a = (i / 8) * P * 2;
      if (g > 0) paint.draw(fx.puff, chain(move(hx + Math.cos(a) * (0.35 + h), 0.12 + h * 0.3, Math.sin(a) * (0.3 + h * 0.8)), size(g * (s.special ? 0.8 : 0.5))), solid([0.93, 0.87, 0.72]));
    }
    // Bụi chân lúc lấy đà.
    for (let i = 0; i < 3; i++) {
      const g = hump(t, 0.12 + i * 0.05, 0.5 + i * 0.05);
      if (g > 0) paint.draw(fx.puff, chain(move(-to * x - to * (0.2 + i * 0.22), 0.14, 0.1), size(g * 0.5)), solid([0.93, 0.87, 0.72]));
    }
    if (!s.special) return;
    if (who === 'ren')
      for (let i = 0; i < 11; i++) {
        const g = hump(t, 0.4 + (i % 4) * 0.05, 1.05 + (i % 3) * 0.05);
        if (g <= 0) continue;
        const a = (i / 11) * P * 2;
        const at4 = chain(move(hx + Math.cos(a) * 0.95, 0, Math.sin(a) * 0.7), rotZ(Math.sin(t * 22 + i) * 0.12), size(1, g * (1.3 + (i % 3) * 0.35), 1), size(1.15));
        paint.draw(fx.flame, at4, { ink: 0.02, flat: true });
        paint.draw(fx.core, chain(at4, move(0, 0.03, 0.17)), { flat: true });
      }
    if (who === 'sora')
      for (let i = 0; i < 12; i++) {
        const t0 = 0.27 + i * 0.03;
        const k = (t - t0) / 0.16;
        if (k <= 0 || k > 3.4) continue;
        const [y0, y1] = [2.5, 0.35 + ((i * 7) % 10) * 0.13];
        const z = ((i * 5) % 7) * 0.12 - 0.3;
        const f = Math.min(1, k);
        const x0 = -to * x * 0.55;
        const stuck = k > 1;
        paint.draw(fx.shuriken, chain(move(x0 + (hx + to * (((i * 3) % 5) * 0.12 - 0.2) - x0) * f, y0 + (y1 - y0) * f - (stuck ? (k - 1) * 0.35 : 0), z + 0.45), rotY(to * 0.4), rotZ(stuck ? i : k * 14 + i), size(1.1)), solid());
      }
    if (who === 'yuki') {
      for (let i = 0; i < 9; i++) {
        const g = clamp((t - 0.4 - (i % 4) * 0.03) / 0.1) * (1 - clamp((t - 1.02) / 0.16));
        if (g <= 0) continue;
        const a = (i / 9) * P * 2;
        paint.draw(fx.ice, chain(move(hx + Math.cos(a) * 0.95, 0, Math.sin(a) * 0.65), rotZ(-Math.cos(a) * 0.4), size(g * (1 + (i % 3) * 0.3))), solid());
      }
      const g = hump(t, 0.18, 1.2);
      if (g > 0) paint.draw(fx.moon, chain(move(hx, 2, -1.6), rotZ(0.4), size(g * 1.25)), glow());
    }
    if (who === 'tora')
      for (let i = 0; i < 3; i++) {
        const on = (t > 0.36 + i * 0.06 && t < 0.52 + i * 0.06) || (t > 0.62 + i * 0.05 && t < 0.72 + i * 0.05);
        if (on) paint.draw(fx.bolt, chain(move(hx + (i - 1) * 0.85, 0, i === 1 ? 0.5 : -0.4), size(i % 2 ? -1 : 1, 1, 1), size(i === 1 ? 1.3 : 0.9, 1, 1)), glow(i === 1 ? [1, 1, 1] : [1, 0.9, 0.5]));
      }
  }

  function render(now: number) {
    fit();
    const [w, h] = [canvas.clientWidth || 1, canvas.clientHeight || 1];
    const t = st.strike ? now - start : 99;
    const special = !!st.strike?.special && t < 1.25;
    const unit = TALL / fr.spot; // một px là bao nhiêu đơn vị ở mặt phẳng z = 0
    const x = (fr.gap + fr.spot / 2) * unit;
    // Máy quay: lắc nhẹ, tiến gần khi ra tuyệt chiêu, rung khi trúng đòn.
    const far = (h * unit) / 2 / Math.tan(FOV / 2);
    const zoom = special ? 1 - 0.2 * hump(t, 0.05, 1.25) : 1 - 0.05 * hump(t, 0.2, 0.9);
    const koTurn = st.down ? clamp((now - downAt - 0.4) / 1.2) : 0;
    const side = st.strike?.by === 'foe' ? -1 : 1;
    const orbit = Math.sin(now * 0.32) * 0.045 + (special ? side * 0.22 * hump(t, 0, 1.25) : 0) + (st.down ? (st.down === 'foe' ? -1 : 1) * 0.14 * koTurn : 0);
    const shake = t > 0.36 && t < 0.72 ? (special ? 0.11 : 0.055) * (1 - (t - 0.36) / 0.36) : 0;
    const d = far * zoom;
    const lift = 0.2; // máy quay nhìn hơi chếch xuống
    const eye: V3 = [Math.sin(orbit) * d + Math.sin(now * 71) * shake, 1 + Math.sin(lift) * d + Math.cos(now * 83) * shake, Math.cos(orbit) * Math.cos(lift) * d];
    // Mặt đất dưới chân chiến binh phải rơi đúng độ cao fr.foot của giao diện.
    const drop = Math.cos(lift) / ((d + Math.sin(lift)) * Math.tan(FOV / 2)); // gốc tọa độ thấp hơn tâm nhìn bấy nhiêu NDC
    const shift = (fr.foot / h) * 2 - 1 + drop;
    const vp = mul(lens(FOV, w / h, 0.5, 90, shift), lookAt(eye, [0, 1, 0]));
    lit += ((t < 1.05 ? 1 : 0) - lit) * 0.25;
    const sky = SKY.map((v, i) => v * (1 - lit * (1 - [0.42, 0.55, 0.58][i]))) as V3;
    paint.begin(vp, sky, [d + 9, d + 42]);
    paint.draw(world.ground, ID, { dim: lit });
    paint.draw(world.solid, ID, { ink: 0.028, dim: lit });
    const back = Math.min(1.6, Math.max(0.5, ((w * unit) / 2 - x) / 0.74 - 0.3)); // văng ra nhưng không khỏi khung hình
    const two = [figure(st.me, 1, t, now, x, back), figure(st.foe, -1, t, now, x, back)];
    paint.shadow(two.flatMap((f) => f.parts));
    for (const f of two) for (const [m, at4] of f.parts) paint.draw(m, at4, { ink: 0.022, flash: f.flash, mirror: f.mirror, tint: f.glow ? [1.12, 0.82, 0.82] : undefined });
    for (const p of petals) {
      const y = 7 - ((p.y + now * 0.55 * p.s) % 7);
      paint.draw(fx.petal, chain(move(p.x + Math.sin(now * 0.8 + p.c * 9) * 0.7 - now * 0.12 * p.s % 20, y, p.z), rotY(now * 1.4 + p.c * 6), rotX(now * 1.8 + p.c * 9), size(1.2)), { tint: p.c > 0.6 ? [1, 0.6, 0.42] : p.c > 0.3 ? [1, 0.85, 0.6] : [1, 0.93, 0.85], flat: true, bothSides: true, dim: lit });
    }
    effects(t, x);
  }

  function loop(ms: number) {
    if (!alive) return;
    const dt = ms - last;
    last = ms;
    // Máy yếu: khung hình chậm liên tục thì hạ độ nét.
    slow = dt > 40 && dt < 400 ? slow + 1 : Math.max(0, slow - 0.5);
    if (slow > 12 && scale > 0.45) {
      scale *= 0.75;
      slow = 0;
    }
    render(ms / 1000);
    raf = requestAnimationFrame(loop);
  }
  raf = requestAnimationFrame(loop);

  return {
    set(next: State) {
      const now = performance.now() / 1000;
      if (next.strike && next.strike.id !== st.strike?.id) start = now;
      if (next.down && !st.down) downAt = now;
      st = next;
    },
    frame(next: Frame) {
      fr = next;
    },
    stop() {
      alive = false;
      cancelAnimationFrame(raf);
      paint.free();
    },
  };
}

// Tranh động cho màn chọn và màn kết quả: một ngữ cảnh WebGL vẽ lần lượt rồi chép sang canvas 2D của từng ô.
type Card = { to: HTMLCanvasElement; who: FighterId; glad: boolean };
let studio: { paint: Painter; from: HTMLCanvasElement } | null = null;
const cards = new Set<Card>();
let showing = 0;
export function portrait(to: HTMLCanvasElement, who: FighterId, glad: boolean): () => void {
  if (!studio) {
    const from = document.createElement('canvas');
    from.width = from.height = 320;
    studio = { from, paint: new Painter(from, true) };
  }
  const { from, paint } = studio;
  const card = { to, who, glad };
  cards.add(card);
  to.width = to.height = 320;
  const tick = (ms: number) => {
    const now = ms / 1000;
    for (const c of cards) {
      const q = sample(c.glad ? CLIPS.cheer : CLIPS.idle, now);
      const vp = mul(lens(0.5, 1, 0.5, 30, 0), lookAt([0, 1.55, 5.5], [0, 1.22, 0]));
      paint.begin(vp, [0, 0, 0], [50, 60], 0);
      const parts = rig(model(paint, c.who), c.who, q, chain(move(0, q.up, 0), rotY(0.55 - q.yaw * 0.25)), c.glad ? 'glad' : now % 3.4 < 0.1 ? 'shut' : 'eyes', now);
      for (const [m, at4] of parts) paint.draw(m, at4, { ink: 0.024 });
      const g = c.to.getContext('2d');
      g?.clearRect(0, 0, 320, 320);
      g?.drawImage(from, 0, 0);
    }
    showing = cards.size ? requestAnimationFrame(tick) : 0;
  };
  if (!showing) showing = requestAnimationFrame(tick);
  return () => void cards.delete(card);
}
