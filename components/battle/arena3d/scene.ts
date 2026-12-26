// Cảnh đấu 3D của Brain Battle (BTL-21): vẽ mỗi khung hình từ trạng thái mà giao diện đưa vào, không giữ luật chơi.
import { ACTORS, isMonster, type ActorId, type Element, type FighterId, type Move } from '../cast.ts';
import { PLAIN, scaleOf, type FoeLook } from '../looks.ts';
import { MOODS, aura as around } from './aura.ts';
import { BLOCK, CLIPS, FINISH, mix, sample, type Clip, type Pose } from './clips.ts';
import { GLOW_PARTS, gearOf, type Gear } from './gear.ts';
import { itemMeshes, type Kit } from './items.ts';
import { BARE, SLOTS, type Worn } from '@/lib/game/gear.ts';
import { ID, Painter, chain, lens, lookAt, move, mul, rotX, rotY, rotZ, size, type M4, type Mesh, type V3 } from './gl.ts';
import { HIT, SPELLS, circle, clamp, glow, hump, light, shield, shine, solid, type Cast } from './magic.ts';
import { dice, props, scenery, type Model } from './models.ts';
import { SIZE, bones, model } from './monsters.ts';

const P = Math.PI;
const TALL = 2.15; // chiều cao thế giới ứng với cạnh ô dành cho một chiến binh
const YAW = 1.12; // quay về phía đối thủ, hơi hở mặt ra người xem
const FOV = 0.78;
const AWAY = 0.22; // quái vật to nên đứng lùi ra một chút
const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as V3;
const TINT: Partial<Record<Element, V3>> = { fire: [1, 0.48, 0.18], wind: [0.45, 1, 0.8], earth: [1, 0.74, 0.38], thunder: [0.58, 0.72, 1], ice: [0.5, 0.85, 1], seal: [0.75, 0.45, 1] };
const tintOf = (who: ActorId, m: Move) => m.color ? rgb(m.color) : (m.motion === 'special' || m.motion === 'throw' ? null : TINT[m.element]) ?? rgb(ACTORS[who].color);

// foul: chiêu của quái vật vừa bị đỡ, nổ trên mặt khiên trước khi bé phản công (BTL-25).
export type Strike = { id: number; by: 'me' | 'foe'; special: boolean; blocked: boolean; move: Move; foul?: Move };
export type State = { me: FighterId; foe: ActorId; windup: boolean; strike: Strike | null; down: 'me' | 'foe' | null; look?: FoeLook; worn?: Worn }; // worn: đồ bé đang đeo (MAP-30); look: cấp của quái vật trên bản đồ (MAP-18), không có là Quick Fight
export type Frame = { spot: number; gap: number; foot: number }; // px: cạnh ô, khoảng từ giữa tới ô, chân ô cách đáy

type Part = [Mesh, M4];
const wardrobe = new WeakMap<Painter, Map<string, Gear & Kit>>();
function gear(p: Painter, who: ActorId, rank: number, worn: Worn): (Gear & Kit) | undefined {
  if (isMonster(who) ? rank < 2 : SLOTS.every((s) => !worn[s])) return undefined;
  const mine = wardrobe.get(p) ?? new Map<string, Gear & Kit>();
  wardrobe.set(p, mine);
  const key = isMonster(who) ? `${who}${rank}` : `${who} ${SLOTS.map((s) => worn[s]).join()}`;
  const g = mine.get(key) ?? (isMonster(who) ? gearOf(p, who, rank) : itemMeshes(p, who, worn));
  mine.set(key, g);
  return g;
}
// Từ tâm tới mép sau lưng, so với cỡ mô hình: cánh, vòng trống và gai thò ra xa hơn thân.
const REACH: Partial<Record<ActorId, number>> = { drago: 1.75, tengu: 1.6, narukami: 1.4, ryuo: 1.8 };
const PALE: V3 = [1.2, 1.18, 1.14]; // quái vật con màu nhạt
// Boss đổi dạng: ngả hẳn sang màu của chính nó và sáng lên, kể cả bộ lông trắng.
const fury = (who: ActorId) => rgb(ACTORS[who].color).map((v) => 0.46 + 0.84 * v * v) as V3;
// Ghép các khớp thành danh sách lưới + ma trận.
export function rig(m: Model, who: ActorId, q: Pose, root: M4, face: 'eyes' | 'shut' | 'glad', time: number, extra?: Gear & Kit, lights?: Part[]): Part[] {
  const v = (p: V3) => move(...p);
  const b = bones(who);
  const body = chain(root, move(0, b.hip, 0), rotX(q.pitch), move(0, -b.hip, 0), size(1 + q.squash * 0.5, 1 - q.squash, 1 + q.squash * 0.5), move(0, b.hip, 0));
  const torso = chain(body, rotX(q.lean), rotY(q.twist));
  const head = chain(torso, v(b.neck), rotY(-q.twist * 0.8), rotX(q.head - q.lean * 0.6));
  const wave = Math.sin(time * 5) * 0.12;
  const sway = who === 'ren' ? 0.5 + wave : who === 'yuki' ? 0.22 + wave * 0.5 : wave;
  const tail = b.tailOn === 'head' ? chain(head, v(b.tail), rotX(sway + q.lean * 0.3), rotZ(wave * 0.5)) : chain(torso, v(b.tail), rotX(sway * 0.6), rotY(wave * (isMonster(who) ? 2 : 1)));
  const out: Part[] = [[m.torso, torso], [m.head, head], [m[face], head], [m.cloth, tail]];
  if (extra?.head) out.push([extra.head, head]);
  if (extra?.torso) out.push([extra.torso, torso]);
  if (extra && lights) for (const k of ['eyes', 'veins', 'spikes'] as const) if (extra[k] && (k !== 'eyes' || face === 'eyes')) lights.push([extra[k], GLOW_PARTS[k] === 'head' ? head : torso]);
  for (const s of [1, -1] as const) {
    const r = s === 1;
    // +x là bên trái của nhân vật nhìn từ sau; tay cầm vũ khí ở phía người xem (−x sau khi quay).
    const side = r ? -1 : 1;
    const arm = chain(torso, move(side * b.shoulder[0], b.shoulder[1], b.shoulder[2]), rotZ(side * (r ? q.outR : q.outL)), rotX(r ? q.armR : q.armL));
    const fore = chain(arm, v(b.elbow), rotX(r ? q.foreR : q.foreL));
    out.push([r ? m.armR : m.armL, arm], [r ? m.foreR : m.foreL, fore]);
    if (extra?.fore) out.push([extra.fore, fore]);
    if (!r && extra?.shield) out.push([extra.shield, fore]);
    const held = extra?.weapon ?? m.weapon;
    if (r && held) out.push([held, chain(fore, v(b.wrist), rotX(q.wrist))]);
    const wing = r ? m.wingR : m.wingL;
    if (wing && b.wing) out.push([wing, chain(torso, move(side * b.wing[0], b.wing[1], b.wing[2]), rotY(side * (0.55 + Math.sin(time * 4) * 0.22 - q.up * 0.5)), rotZ(side * (Math.sin(time * 4 + 0.6) * 0.12 + q.up * 0.3)))]);
    out.push([r ? m.legR : m.legL, chain(body, move(side * b.leg[0], b.leg[1], b.leg[2]), rotX(r ? q.legR : q.legL))]);
  }
  return out;
}
// Độ nét của cảnh (1 là đủ nét). Khung hình chậm liên tục thì hạ dần; một lần khựng do chuyển tab thì bỏ qua (BTL-22).
export type Pace = { scale: number; slow: number; gap: boolean };
export function pace(p: Pace, dt: number): Pace {
  const gap = dt >= 400;
  const slow = gap ? p.slow + (p.gap ? 5 : 0) : dt > 40 ? p.slow + 1 : Math.max(0, p.slow - 0.5);
  return slow > 12 && p.scale > 0.45 ? { scale: p.scale * 0.75, slow: 0, gap } : { scale: p.scale, slow, gap };
}
const MOST = 2_400_000; // số điểm ảnh tối đa, để màn 4K không phải vẽ gấp nhiều lần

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
  let speed: Pace = { scale: 1, slow: 0, gap: false };
  let raf = 0;
  let alive = true;
  let lit = 0; // độ tối của cảnh, đổi dần

  const look = () => st.look ?? PLAIN;
  const wait = () => (st.strike?.blocked ? BLOCK : 0); // đỡ xong mới phản công
  const late = () => wait() + (st.strike?.special ? FINISH - HIT : 0); // K.O. bằng tuyệt chiêu: chờ nhịp kết liễu

  const fit = () => {
    const area = canvas.clientWidth * canvas.clientHeight || 1;
    const ratio = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(MOST / area)) * speed.scale;
    const [w, h] = [Math.max(1, Math.round(canvas.clientWidth * ratio)), Math.max(1, Math.round(canvas.clientHeight * ratio))];
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
  };

  // t: giây kể từ lúc chiêu bắt đầu (âm là còn đang đỡ đòn).
  function figure(who: ActorId, side: 1 | -1, t: number, now: number, x: number, reach: number, back: number) {
    // side 1: người chơi bên trái nhìn sang phải.
    const mine = side === 1;
    const hit = st.strike;
    const b = bones(who);
    const byThis = hit && (hit.by === 'me') === mine;
    const isDown = st.down === (mine ? 'me' : 'foe');
    const idle = sample(CLIPS.idle, now + (mine ? 0 : 0.6));
    let q = idle;
    let clip: Clip | null = null;
    if (hit && t < 0) q = mine ? sample(CLIPS.guard, t + BLOCK) : sample(CLIPS.cast, t + BLOCK + 0.1);
    else if (hit && t < 1.9) {
      clip = CLIPS[byThis ? hit.move.motion : hit.special ? 'crush' : isMonster(who) ? 'stagger' : 'hurt'];
      q = mix(sample(clip, t), idle, clamp((t - clip.len + 0.08) / 0.08));
      if (t < 0.06) q = mix(hit.blocked ? (mine ? sample(CLIPS.guard, BLOCK) : sample(CLIPS.cast, BLOCK + 0.1)) : idle, q, t / 0.06);
    }
    const ko = now - downAt - late();
    if (isDown) q = ko < 0.3 && hit?.special && !byThis ? sample(CLIPS.crush, Math.max(0, t)) : ko < 0 ? q : sample(CLIPS.down, ko);
    else if (st.down && ko > 1.25) q = mix(idle, sample(CLIPS.cheer, now - downAt), clamp((ko - 1.25) / 0.25));
    else if (st.windup && !mine && !clip) q = sample(CLIPS.windup, now);
    const up = q.up < 0 ? (q.up / 0.32) * b.flat * b.size : q.up;
    const grow = mine ? 1 : scaleOf(look());
    const root = chain(move(-side * x + side * q.dash * (q.dash > 0 ? reach : back), up, q.dash > 0.5 ? 0.12 : 0), rotY(side * YAW * (1 - q.yaw) + side * 0.25 * q.yaw), size(side * b.size * grow, b.size * grow, b.size * grow));
    const hurtNow = (hit && !byThis && t > 0.36 && t < (hit.special ? 1.6 : 1)) || (isDown && ko > 0);
    const flash = hit && !byThis && ((t > 0.37 && t < 0.45) || (hit.special && t > FINISH && t < FINISH + 0.08)) ? 1 : hit?.special && byThis && t < 0.2 ? 0.55 * hump(t, 0, 0.2) : 0;
    const face = hurtNow ? 'shut' : st.down && !isDown && ko > 0 ? 'glad' : (now + (mine ? 0 : 1.7)) % 3.4 < 0.1 ? 'shut' : 'eyes';
    const lights: Part[] = [];
    const { rank, rage } = mine ? PLAIN : look();
    return { parts: rig(model(paint, who), who, q, root, face, now, gear(paint, who, rank, st.worn ?? BARE), lights), lights, tint: rage ? fury(who) : rank === 1 && !look().boss ? PALE : undefined, flash, mirror: side === -1, glow: st.windup && !mine && !hit };
  }

  // xs: chỗ đứng của [người chơi, đối thủ].
  function effects(t: number, now: number, xs: [number, number]) {
    const s = st.strike;
    const spot = (who: 'me' | 'foe') => (who === 'me' ? -xs[0] : xs[1]);
    const cast = (by: 'me' | 'foe', at: number, m: Move, power = 1): Cast => {
      const who = by === 'me' ? st.me : st.foe;
      const b = bones(who);
      return { paint, fx, t: at, now, dir: by === 'me' ? 1 : -1, a: spot(by), b: spot(by === 'me' ? 'foe' : 'me'), y: (b.hip + b.shoulder[1]) * b.size + 0.12, c: tintOf(who, m), power };
    };
    if (st.down !== 'foe') around(paint, fx, look(), spot('foe'), now, look().rage ? [1, 0.42, 0.25] : rgb(ACTORS[st.foe].color), speed.scale);
    // Quái vật gồng: vòng phép sáng và khí bốc lên dưới chân.
    const aura = st.windup && !(s && t < 1);
    canvas.dataset.aura = `${aura}`;
    if (aura) {
      const w = { ...cast('foe', 0, ACTORS[st.foe].moves[0]), c: rgb(ACTORS[st.foe].color) };
      circle(w, spot('foe'), 1.45 + Math.sin(now * 9) * 0.06, 1);
      for (let i = 0; i < 14; i++) {
        const h = (i / 14 + now * 1.3) % 1;
        const a = i * 2.4;
        paint.draw(fx.spark, chain(move(spot('foe') + Math.cos(a) * 1.15, h * 2.6, Math.sin(a) * 0.7), size(0.7, 1.9 * (1 - h), 1)), glow(i % 2 ? w.c : [1, 1, 1], 1 - h));
      }
    }
    // Đất nứt dưới chỗ ngã sau tuyệt chiêu hay K.O.
    if (s && t < 99 && (s.special || st.down)) {
      const k = clamp((t - (s.special ? FINISH : 0.4)) / 0.08) * (st.down ? 1 : 1 - clamp((t - 2.6) / 0.4));
      if (k > 0) paint.draw(fx.crack, chain(move(spot(s.by === 'me' ? 'foe' : 'me') * 1.15, 0.03, 0), size(1.5 * k, 1, 1.5 * k)), { flat: true });
    }
    if (!s || t > 1.9) return;
    if (s.blocked && s.foul) {
      // Đòn của quái vật nổ trên khiên, rồi khiên tan.
      const at = t + BLOCK;
      const foul = cast('foe', at + 0.24, s.foul, 1 - clamp((at - 0.28) / 0.2));
      if (at < 0.48) for (const n of s.foul.spells) SPELLS[n](foul);
      shield({ ...foul, t: at, power: 1 });
      canvas.dataset.shield = `${s.id}`;
    }
    if (t < 0) return;
    const to = s.by === 'me' ? 1 : -1; // hướng đánh
    const { rank } = look();
    const main = cast(s.by, t, s.move, s.by === 'foe' ? [1, 0.75, 0.9, 1, 1.15, 1.3][rank] : 1);
    const { c, a: ax, b: hx } = main;
    for (const n of s.move.spells) SPELLS[n](main);
    // Nhịp kết liễu của tuyệt chiêu gọi phép: diễn thêm một lượt phép, to hơn.
    if (s.move.end && t > FINISH - HIT) for (const n of s.move.end) SPELLS[n]({ ...main, t: t - FINISH + HIT, power: 1.35 });
    // Cấp cao đánh nứt đất dưới chân bé (MAP-20).
    if (s.by === 'foe' && rank >= 4 && t > HIT) paint.draw(fx.crack, chain(move(hx * 1.1, 0.03, 0), size(1.2 * clamp((t - HIT) / 0.08) * (1 - clamp((t - 1.5) / 0.4)))), { flat: true });
    const swing = (at0: number, len: number, turnZ: number, big: number) => {
      const k = (t - at0) / len;
      if (k <= 0 || k >= 1) return;
      const m = (grow: number, z: number) => chain(move(hx - to * 0.55, 1.05, z), size(to, 1, 1), rotY(-0.25), rotZ(turnZ + 1.5 - 2.3 * clamp(k * 2.4)), size(big * grow));
      const a = 1 - clamp((k - 0.45) / 0.55);
      paint.draw(fx.arc, m(1.06, 0.62), glow(c, a * 0.9));
      paint.draw(fx.arc, m(0.97, 0.7), glow([1, 1, 1], a));
    };
    const melee = s.move.motion === 'special';
    if (melee || s.move.motion === 'throw') swing(FINISH - 0.05, 0.42, -0.4, 1.55);
    if (melee) {
      swing(0.35, 0.36, 0, 1.15);
      swing(0.43, 0.38, -1.5, 1.1);
    }
    // Tia lửa, vòng sóng, quầng sáng cho từng nhịp trúng đòn.
    const impact = (h: number, power: number) => {
      if (h <= 0 || h > 0.6) return;
      if (h < 0.26) {
        const g = power * (0.35 + clamp(h / 0.09)) * (s.move.element === 'steel' ? 1 : 0.6); // chiêu nguyên tố có hình riêng nên ngôi sao nhỏ lại
        const a = 1 - clamp((h - 0.13) / 0.13);
        paint.draw(fx.star, chain(move(hx - to * 0.2, 0.95, 0.95), rotZ(h * 3), size(g * 1.18)), glow(c, a * 0.95));
        paint.draw(fx.star, chain(move(hx - to * 0.2, 0.95, 1), rotZ(h * 3 + 0.2), size(g * 0.8)), glow([1, 1, 1], a));
      }
      const wide = 0.3 + h * power * 4.4;
      paint.draw(fx.ring, chain(move(hx, 0.05, 0), size(wide, 1, wide)), glow(power > 0.7 ? c : [1, 1, 1], 1 - h / 0.6));
      if (power > 0.7) paint.draw(fx.ring, chain(move(hx, 0.95, 0.3), rotX(P / 2), size(wide * 0.5, 1, wide * 0.5)), glow(c, 1 - h / 0.45));
      shine(main, hx, 0.9, 0.9, 1.9 * power + h * 2, 0.95 - h / 0.6, c);
      for (let i = 0; i < 11; i++) {
        const a = i * 0.6 - 2.6;
        paint.draw(fx.spark, chain(move(hx + Math.cos(a) * h * 5, 1 + Math.sin(a) * h * 4 - h * h * 5, 0.9), rotZ(h * 9 + i), size(Math.max(0, 1.3 - h * 2.2))), glow(i % 2 ? c : [1, 1, 1]));
      }
    };
    const h = t - HIT;
    impact(h, s.special ? 0.7 : 0.62);
    if (s.special) {
      impact(t - FINISH, 1);
      // Cột sáng dội xuống lúc kết liễu, hào quang sau lưng người ra chiêu.
      const k = t - FINISH;
      if (k > 0 && k < 0.4) paint.draw(fx.beam, chain(move(hx, 0, 0), size(1.6 * (1 - k / 0.4), 1, 1.6 * (1 - k / 0.4))), light(c, 0.9));
      const g = clamp(t / 0.15) * (1 - clamp((t - 0.24) / 0.12));
      if (g > 0) {
        paint.draw(fx.halo, chain(move(ax, 1.25, -0.5), rotZ(t * 2), size(0.75 + g * 0.4)), light(c, g));
        shine(main, ax, 1.1, -0.4, 2.3, g * 0.8, c);
      }
      shine(main, hx, 0.6, 0.5, 2.6, hump(t, 0.4, 1.7) * 0.45, c);
    }
    for (let i = 0; i < 8; i++) {
      const g = hump(t, 0.42 + (i % 3) * 0.03, 0.95);
      const a = (i / 8) * P * 2;
      if (g > 0) paint.draw(fx.puff, chain(move(hx + Math.cos(a) * (0.35 + h), 0.12 + h * 0.3, Math.sin(a) * (0.3 + h * 0.8)), size(g * (s.special ? 0.8 : 0.5))), solid([0.93, 0.87, 0.72]));
    }
    // Bụi chân lúc lấy đà.
    for (let i = 0; i < 3; i++) {
      const g = hump(t, 0.12 + i * 0.05, 0.5 + i * 0.05);
      if (g > 0) paint.draw(fx.puff, chain(move(ax - to * (0.2 + i * 0.22), 0.14, 0.1), size(g * 0.5)), solid([0.93, 0.87, 0.72]));
    }
  }

  function render(now: number) {
    fit();
    const [w, h] = [canvas.clientWidth || 1, canvas.clientHeight || 1];
    const t = st.strike ? now - start - wait() : 99;
    const special = !!st.strike?.special && t < 1.85;
    const unit = TALL / fr.spot; // một px là bao nhiêu đơn vị ở mặt phẳng z = 0
    const x = (fr.gap + fr.spot / 2) * unit;
    const xs: [number, number] = [x, isMonster(st.foe) ? x + AWAY + Math.max(0, SIZE[st.foe] * scaleOf(look()) - 1.42) * 0.7 : x];
    // Máy quay: lắc nhẹ, tiến gần khi ra tuyệt chiêu, rung khi trúng đòn.
    const far = (h * unit) / 2 / Math.tan(FOV / 2);
    const zoom = special ? 1 - (w * unit < 9 ? 0.07 : 0.2) * hump(t, 0.05, 1.8) : 1 - 0.05 * hump(t, 0.2, 0.9);
    const koTurn = st.down ? clamp((now - downAt - late() - 0.4) / 0.5) * (1 - 0.75 * clamp((now - downAt - late() - 1.3) / 0.7)) : 0;
    const side = st.strike?.by === 'foe' ? -1 : 1;
    const orbit = Math.sin(now * 0.32) * 0.045 + (special ? side * 0.22 * hump(t, 0, 1.8) : 0) + (st.down ? (st.down === 'foe' ? -1 : 1) * 0.14 * koTurn : 0);
    const jolt = (from: number, power: number) => (t > from && t < from + 0.36 ? power * (1 - (t - from) / 0.36) : 0);
    const shake = Math.max(jolt(0.37, st.strike?.by === 'foe' && look().rank >= 4 ? 0.11 : 0.055), st.strike?.blocked ? jolt(0.1 - BLOCK, 0.04) : 0, special ? jolt(FINISH, 0.14) : 0);
    // K.O.: áp sát rồi lùi ra; màn hẹp thì lùi xa hơn để thấy cả người thua.
    const wide = st.down && w * unit < 9 ? 0.4 * clamp((now - downAt - late() - 1.3) / 0.7) : 0;
    // Màn hẹp: quái vật to thì lùi máy cho thấy trọn cả cánh, trống và gai (MAP-24).
    // Lùi máy tới đâu thì lia theo tới đó, nên bên bé vẫn sát mép như cũ và chiến binh không bị thu nhỏ quá.
    const half = (w * unit) / 2;
    const over = isMonster(st.foe) && look().rank ? Math.min(1.1, Math.max(0, (xs[1] + (REACH[st.foe] ?? 1.1) * SIZE[st.foe] * scaleOf(look()) - half) / half)) : 0;
    const crowd = 1 + over / 1.9;
    const pan = half * over * (0.9 / 1.9);
    const d = far * crowd * zoom * (1 - 0.3 * koTurn + wide);
    const lift = 0.2; // máy quay nhìn hơi chếch xuống
    const eye: V3 = [pan + Math.sin(orbit) * d + Math.sin(now * 71) * shake, 1 + Math.sin(lift) * d + Math.cos(now * 83) * shake, Math.cos(orbit) * Math.cos(lift) * d];
    // Mặt đất dưới chân chiến binh phải rơi đúng độ cao fr.foot của giao diện.
    const drop = Math.cos(lift) / ((d + Math.sin(lift)) * Math.tan(FOV / 2)); // gốc tọa độ thấp hơn tâm nhìn bấy nhiêu NDC
    const shift = (fr.foot / h) * 2 - 1 + drop;
    const vp = mul(lens(FOV, w / h, 0.5, 90, shift), lookAt(eye, [pan, 1, 0]));
    lit += ((t < (st.strike?.special ? 1.6 : 1.05) ? 1 : st.windup ? 0.55 : 0) - lit) * 0.25;
    const mood = MOODS[Math.max(0, look().rank - 1)];
    const sky = mood.sky.map((v, i) => v * (1 - lit * (1 - [0.42, 0.55, 0.58][i]))) as V3;
    paint.begin(vp, sky, [d + 9, d + 42]);
    paint.draw(world.ground, ID, { dim: lit, tint: mood.tint });
    paint.draw(world.solid, ID, { ink: 0.028, dim: lit, tint: mood.tint });
    const edge = half * crowd + pan;
    const back = (at: number) => Math.min(1.6, Math.max(0.35, (edge - at) / 0.74 - 0.3)); // văng ra nhưng không khỏi khung hình
    const two = [figure(st.me, 1, t, now, xs[0], xs[0] + xs[1] - 1.05 - (xs[1] - x) * 1.6, back(xs[0])), figure(st.foe, -1, t, now, xs[1], xs[0] + xs[1] - 1.35, back(xs[1]) * (isMonster(st.foe) ? 0.4 : 1))];
    paint.shadow(two.flatMap((f) => f.parts));
    for (const f of two) for (const [m, at4] of f.parts) paint.draw(m, at4, { ink: 0.022, flash: f.flash, mirror: f.mirror, tint: f.glow ? [1.12, 0.82, 0.82] : f.tint });
    for (const p of petals) {
      const y = 7 - ((p.y + now * 0.55 * p.s) % 7);
      paint.draw(fx.petal, chain(move(p.x + Math.sin(now * 0.8 + p.c * 9) * 0.7 - now * 0.12 * p.s % 20, y, p.z), rotY(now * 1.4 + p.c * 6), rotX(now * 1.8 + p.c * 9), size(1.2)), { tint: mood.petals[p.c > 0.6 ? 0 : p.c > 0.3 ? 1 : 2], flat: true, bothSides: true, dim: lit });
    }
    effects(t, now, xs);
    // Mắt, vân và gai sáng của quái vật cấp cao, nhịp thở nhẹ.
    const beat = 0.6 + 0.2 * Math.sin(now * 3);
    for (const f of two) for (const [m, at4] of f.lights) paint.draw(m, at4, { ...light(rgb(ACTORS[st.foe].color), beat), mirror: f.mirror });
    canvas.dataset.look = `${look().rank}${look().rage ? 'r' : ''}`;
    if (st.strike && t < 1 && canvas.dataset.strike !== `${st.strike.id}`) {
      canvas.dataset.move = st.strike.move.name;
      canvas.dataset.strike = `${st.strike.id}`;
    }
    // Lóe sáng cả màn hình đúng một lần ở nhịp kết liễu, mờ để không chói mắt.
    if (special && t > FINISH && t < FINISH + 0.22) paint.draw(fx.wall, chain(move(0, 1, eye[2] - 1)), { alpha: 0.5 * (1 - (t - FINISH) / 0.22), flat: true, bothSides: true });
  }

  function loop(ms: number) {
    if (!alive) return;
    const dt = ms - last;
    last = ms;
    // Máy yếu: khung hình chậm liên tục thì hạ độ nét.
    speed = pace(speed, dt);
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
type Card = { to: HTMLCanvasElement; who: ActorId; glad: boolean; look: FoeLook; worn: Worn; lost: () => void };
let studio: { paint: Painter; from: HTMLCanvasElement } | null = null;
const cards = new Set<Card>();
let showing = 0;
export function portrait(to: HTMLCanvasElement, who: ActorId, glad: boolean, lost: () => void, look = PLAIN, worn = BARE): () => void {
  if (!studio) {
    const from = document.createElement('canvas');
    from.width = from.height = 320;
    from.addEventListener('webglcontextlost', () => {
      studio = null;
      for (const c of [...cards]) c.lost();
    });
    studio = { from, paint: new Painter(from, true) };
  }
  const { from, paint } = studio;
  const card = { to, who, glad, lost, look, worn };
  cards.add(card);
  to.width = to.height = 320;
  const tick = (ms: number) => {
    const now = ms / 1000;
    for (const c of cards) {
      const q = sample(c.glad ? CLIPS.cheer : CLIPS.idle, now);
      // Chiến binh giơ vũ khí và đội mũ cao nên máy lùi ra; cầm vũ khí thì xoay nghiêng để thấy cả chiều dài.
      const far = isMonster(c.who) ? 0 : 1;
      const vp = mul(lens(0.5, 1, 0.5, 30, 0), lookAt([0, 1.55 + far * 0.3, 5.5 + far * 1.05], [0, 1.22 + far * 0.22, 0]));
      paint.begin(vp, [0, 0, 0], [50, 60], 0);
      const lights: Part[] = [];
      const parts = rig(model(paint, c.who), c.who, q, chain(move(0, q.up, 0), rotY((c.worn.weapon && far ? 0.95 : 0.55) - q.yaw * 0.25), size(isMonster(c.who) ? 0.94 * scaleOf(c.look) * (c.look.boss ? 0.92 : 1) : 1)), c.glad ? 'glad' : now % 3.4 < 0.1 ? 'shut' : 'eyes', now, gear(paint, c.who, c.look.rank, c.worn), lights);
      for (const [m, at4] of parts) paint.draw(m, at4, { ink: 0.024, tint: c.look.rank === 1 && !c.look.boss ? PALE : undefined });
      for (const [m, at4] of lights) paint.draw(m, at4, light(rgb(ACTORS[c.who].color), 0.7));
      const g = c.to.getContext('2d');
      g?.clearRect(0, 0, 320, 320);
      g?.drawImage(from, 0, 0);
    }
    showing = cards.size ? requestAnimationFrame(tick) : 0;
  };
  if (!showing) showing = requestAnimationFrame(tick);
  return () => void cards.delete(card);
}
