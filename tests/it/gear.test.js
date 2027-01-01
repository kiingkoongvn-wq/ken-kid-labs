// MAP-26..31, MAP-33 (specs/ban-do.md): vật phẩm, trang bị, lưu và gộp.
import { describe, it, expect, afterEach, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { BARE, ITEMS, SLOTS, bonusOf, cleanItems, cleanWorn, itemOf, nextItem, ownedCount, owns, wear } from '../../lib/game/gear.ts';
import { STAGES, loadMap, recordStage, saveMap, starsFor } from '../../lib/game/adventure.ts';
import { MAX_HP, answer, maxHp, newBattle, next, raging, tick, toBattleRow } from '../../lib/game/battle.ts';
import { newStageBattle } from '../../lib/game/stageBattle.ts';
import { cleanSave, mergeSave, readLocal, settleBase, writeLocal } from '../../lib/game/save.ts';
import { FIGHTER_IDS, FIGHTERS, armed } from '../../components/battle/cast.ts';
import { itemMeshes } from '../../components/battle/arena3d/items.ts';
import { Geo } from '../../components/battle/arena3d/gl.ts';
import { handleSavePut } from '../../lib/server/save.ts';
import { FAKE_ENV, KID_ID, jsonRes, mockFetch, req } from '../helpers/fake.js';
import { signKid } from '../../lib/server/session.ts';

afterEach(() => vi.unstubAllGlobals());
const ID = '00000000-0000-4000-8000-000000000001';
const store = (init = {}) => { const m = new Map(Object.entries(init)); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), m }; };
const best = { weapon: 'dragon-sword', shield: 'dragon-shield', clothes: 'dragon-armor', hat: 'thunder-helmet', charm: 'bolt-charm' };
const FULL = [3, 3, 3, 3, 3];
const stars = (over = {}) => Array.from({ length: STAGES }, (_, i) => over[i + 1] ?? 0);
const empty = () => loadMap(store(), ID);
const BOSS = [11, 22, 33, 44, 55];

describe('MAP-26: 15 vật phẩm', () => {
  it('MAP-26: mỗi boss ba món, đủ năm chỗ đeo, tên không trùng', () => {
    expect(ITEMS).toHaveLength(15);
    for (let r = 0; r < 5; r++) expect(ITEMS.filter((x) => x.region === r)).toHaveLength(3);
    expect(new Set(ITEMS.map((x) => x.slot))).toEqual(new Set(SLOTS));
    for (const k of ['id', 'name', 'ja']) expect(new Set(ITEMS.map((x) => x[k])).size).toBe(15);
    expect(ITEMS.map((x) => x.name)).toEqual(['Maple Leaf Sword', 'Sacred Wood Shield', "Traveler's Coat", 'Wind Bow', 'Feather Hat', 'Wind Charm', 'Ice Spear', 'Crystal Shield', 'Snow Cloak', 'Thunder Hammer', 'Thunder Helmet', 'Lightning Charm', 'Fire Dragon Sword', 'Dragon Shield', 'Dragon Armor']);
  });
});

describe('MAP-27: nhận vật phẩm', () => {
  it('MAP-27: mỗi lần thắng boss được một món chưa có, theo thứ tự, đủ ba thì thôi', () => {
    for (const [r, n] of BOSS.entries()) {
      let m = empty();
      const got = [];
      for (let i = 0; i < 5; i++) {
        got.push(nextItem(m.items, r)?.id ?? null);
        m = recordStage(m, n, 'won', 1);
      }
      expect(got).toEqual([...ITEMS.filter((x) => x.region === r).map((x) => x.id), null, null]);
      expect(m.items).toEqual([0, 1, 2, 3, 4].map((k) => (k === r ? 3 : 0)));
    }
  });
  it('MAP-27: thua, hòa hay chặng thường không có vật phẩm', () => {
    expect(recordStage(empty(), 11, 'lost', 0).items).toEqual([0, 0, 0, 0, 0]);
    expect(recordStage(empty(), 11, 'draw', 0).items).toEqual([0, 0, 0, 0, 0]);
    for (const n of [1, 10, 12, 54]) expect(recordStage(empty(), n, 'won', 3).items).toEqual([0, 0, 0, 0, 0]);
  });
  it('MAP-27: hạ boss từ trước thì được bù món đầu, lần sau nhận món thứ hai', () => {
    const s = store({ [`kl_map_${ID}`]: JSON.stringify({ stars: stars({ 11: 1, 22: 3 }), losses: {} }) });
    const m = loadMap(s, ID);
    expect(m.items).toEqual([1, 1, 0, 0, 0]);
    expect(m.worn).toEqual(BARE);
    expect(recordStage(m, 11, 'won', 3).items).toEqual([2, 1, 0, 0, 0]);
    expect(cleanSave({ map: { stars: stars({ 33: 2 }) } }).map.items).toEqual([0, 0, 1, 0, 0]);
  });
});

describe('MAP-28: phần cộng thêm', () => {
  it('MAP-28: đồ tốt nhất được đúng 15, 15, 15; không cách mặc nào hơn', () => {
    expect(bonusOf(BARE)).toEqual({ attack: 0, block: 0, hp: 0 });
    expect(bonusOf(best)).toEqual({ attack: 15, block: 15, hp: 15 });
    for (const k of ['attack', 'block', 'hp']) {
      const top = SLOTS.reduce((n, s) => n + Math.max(0, ...ITEMS.filter((x) => x.slot === s).map((x) => x[k] ?? 0)), 0);
      expect(top, k).toBe(15);
      for (const x of ITEMS) expect(x[k] ?? 1, x.id).toBeGreaterThan(0);
    }
    for (const x of ITEMS) expect((x.attack ?? 0) + (x.block ?? 0) + (x.hp ?? 0), x.id).toBeGreaterThan(0);
  });
  const run = (gear, stage, right) => {
    let b = newStageBattle({ stage, seed: 7, gear });
    const start = b.hp;
    let dealt = 0;
    let taken = 0;
    let first = 0;
    b = { ...b, foePlan: b.foePlan.map(() => ({ hits: false, at: 0 })), foeHp: 1e6, hp: 1e6 };
    while (b.status === 'play') {
      const q = b.questions[b.round];
      const r = answer(b, right ? q.answer : (q.answer + 1) % q.choices.length);
      dealt += r.hit.damage;
      first ||= r.hit.damage;
      taken += r.hit.taken;
      b = next(r.battle);
    }
    return { start, dealt, taken, first };
  };
  it('MAP-28: máu, sức đánh và đỡ đòn đúng phần trăm qua cả trận, kể cả đòn nhỏ', () => {
    for (const stage of [1, 30, 55]) {
      const [a, b] = [run(undefined, stage, true), run(bonusOf(best), stage, true)];
      expect([a.start, b.start]).toEqual([MAX_HP, MAX_HP + 15]);
      // Đòn đầu chưa có câu đúng nào trước đó nên không được cộng.
      expect(b.first).toBe(a.first);
      expect(Math.abs(b.dealt - b.first - (a.dealt - a.first) * 1.15), `đánh ${stage}`).toBeLessThanOrEqual(1);
      // Sai thì tắt: đòn phạt không được giảm.
      expect(run(bonusOf(best), stage, false).taken).toBe(run(undefined, stage, false).taken);
    }
  });
  it('MAP-28: đỡ 15% đòn hẹn giờ của quái vật khi bé vừa trả lời đúng', () => {
    const hurt = (gear, streak) => {
      let b = { ...newStageBattle({ stage: 30, seed: 7, gear }), hp: 1e6 };
      b = { ...b, foePlan: b.foePlan.map(() => ({ hits: true, at: 0 })) };
      let taken = 0;
      for (let i = 0; i < 40; i++) {
        let s = { ...b, streak, elapsed: 0, foeMove: 'wait' };
        while (s.foeMove !== 'done') { const r = tick(s, 250); taken += r.hit.taken; s = r.battle; }
        b = { ...b, spare: s.spare };
      }
      return taken;
    };
    const base = hurt(undefined, 1);
    expect(Math.abs(hurt(bonusOf(best), 1) - base * 0.85)).toBeLessThanOrEqual(1);
    expect(hurt(bonusOf(best), 0)).toBe(base);
  });
  it('MAP-28: đoán bừa với đủ đồ, bấm nhanh hay chậm, ở mọi chặng thắng không quá 25%', { timeout: 40000 }, () => {
    let seed = 1;
    const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const gear = bonusOf(best);
    let pass = 0;
    let all = 0;
    const measure = (stage, from, to, fights) => {
      let won = 0;
      let two = 0;
      for (let k = 0; k < fights; k++) {
        let b = newStageBattle({ stage, seed: k + 1, gear });
        while (b.status === 'play') {
          const stop = from + rand() * (to - from);
          while (b.phase === 'ask' && b.elapsed < stop) b = tick(b, 250).battle;
          if (b.phase === 'ask') b = answer(b, Math.floor(rand() * b.questions[b.round].choices.length)).battle;
          b = next(b);
        }
        if (b.status === 'won') won++;
        if (starsFor(b.status, b.answers.filter((x) => x.correct).length, b.answers.length) >= 2) two++;
      }
      return { won: won / fights, two: two / fights };
    };
    for (const [from, to] of [[300, 1000], [2000, 10000]]) for (let stage = 1; stage <= STAGES; stage++) {
      let r = measure(stage, from, to, 600);
      pass += r.two;
      all++;
      // 600 trận còn sai số khoảng 5 điểm phần trăm: vượt mức thì đo lại chặng đó bằng 4000 trận, giới hạn giữ nguyên.
      if (r.won > 0.25 || r.two > 0.05) r = measure(stage, from, to, 4000);
      expect.soft(r.won, `chặng ${stage}, nhịp ${from}`).toBeLessThanOrEqual(0.25);
      expect.soft(r.two, `chặng ${stage}, nhịp ${from}, 2 sao`).toBeLessThanOrEqual(0.05);
    }
    expect(pass / all).toBeLessThanOrEqual(0.03);
  });
  it('MAP-28: Quick Fight không cộng gì; trận lưu máu theo phần trăm', () => {
    const q = newBattle({ subject: 'mix', level: 1, seed: 3 });
    expect([q.hp, maxHp(q)]).toEqual([MAX_HP, MAX_HP]);
    const b = newStageBattle({ stage: 11, seed: 3, gear: bonusOf(best) });
    expect(maxHp(b)).toBe(115);
    expect(raging(b)).toBe(false);
    const info = { id: ID, subject: 'mix', fighter: 'ren', foe: 'kaede', played_at: '2026-12-26T03:00:00.000Z', stage: 11 };
    expect(toBattleRow({ ...b, status: 'won', foeHp: 0 }, info).hp).toBe(100);
    expect(toBattleRow({ ...b, status: 'won', foeHp: 0, hp: 1 }, info).hp).toBe(1);
  });
});

describe('MAP-29: lưu và gộp', () => {
  it('MAP-29: chỉ đeo được món đang có và đúng chỗ, dữ liệu hỏng thì bỏ', () => {
    expect(cleanWorn(best, FULL)).toEqual(best);
    expect(cleanWorn(best, [3, 3, 3, 3, 0])).toEqual({ ...BARE, hat: 'thunder-helmet', charm: 'bolt-charm' });
    expect(cleanWorn({ weapon: 'dragon-shield', hat: '<script>', charm: 5 }, FULL)).toEqual(BARE);
    for (const bad of [null, 'x', [], 7]) expect(cleanWorn(bad, FULL)).toEqual(BARE);
    expect(cleanItems([4, -1, '2', 2.5, 3], [])).toEqual([0, 0, 0, 0, 3]);
    expect(cleanItems(null, [true])).toEqual([1, 0, 0, 0, 0]);
    expect(ownedCount(FULL)).toBe(15);
    expect(ITEMS.filter((x) => owns([1, 0, 2, 0, 0], x)).map((x) => x.id)).toEqual(['maple-sword', 'ice-spear', 'crystal-shield']);
  });
  it('MAP-29: ghi và đọc lại trên máy', () => {
    const s = store();
    const m = { stars: stars({ 11: 2 }), losses: { 3: 1 }, items: [2, 0, 0, 0, 0], worn: { ...BARE, shield: 'wood-shield' } };
    saveMap(s, ID, m);
    expect(loadMap(s, ID)).toEqual(m);
  });
  const save = (items, worn = BARE) => cleanSave({ map: { stars: [], items, worn } });
  it('MAP-29: vật phẩm lấy số nhiều hơn, đồ đang đeo lấy bên vừa đổi', () => {
    const base = save(FULL, { ...BARE, weapon: 'maple-sword', hat: 'feather-hat' });
    const a = save(FULL, { ...BARE, weapon: 'ice-spear', hat: 'feather-hat' });
    const b = save(FULL, { ...BARE, weapon: 'maple-sword', hat: null });
    expect(mergeSave(a, b, base).map.worn).toEqual({ ...BARE, weapon: 'ice-spear' });
    expect(mergeSave(save([1, 0, 3, 0, 0]), save([2, 1, 0, 0, 0])).map.items).toEqual([2, 1, 3, 0, 0]);
    // Máy mới tinh không tháo đồ đang đeo.
    expect(mergeSave(a, cleanSave(null)).map).toEqual(a.map);
  });
  it('MAP-29: đang chơi mà bản gộp đã gửi, đồ vừa đổi trên máy không bị trả về cũ', () => {
    const base = save(FULL);
    const local = save(FULL, { ...BARE, weapon: 'ice-spear' });
    const server = save(FULL, { ...BARE, weapon: 'wind-bow' });
    const merged = mergeSave(server, local, base);
    const settled = settleBase(base, local, merged);
    expect(mergeSave(merged, local, settled).map.worn).toEqual(merged.map.worn);
    const later = save(FULL, { ...BARE, weapon: 'dragon-sword' });
    expect(mergeSave(merged, later, settled).map.worn.weapon).toBe('dragon-sword');
  });
  it('MAP-29: bản trên máy chủ về tới máy', () => {
    const s = store();
    writeLocal(s, ID, readLocal(s, ID), save([3, 0, 0, 0, 0], { ...BARE, clothes: 'travel-coat' }), true);
    expect(loadMap(s, ID)).toMatchObject({ items: [3, 0, 0, 0, 0], worn: { clothes: 'travel-coat' } });
  });
  it('MAP-29: trang cũ gửi bản đồ không có vật phẩm thì máy chủ giữ vật phẩm và đồ đang đeo', async () => {
    const kept = save([2, 0, 0, 0, 0], { ...BARE, weapon: 'maple-sword' });
    const f = mockFetch((url, init) => jsonRes(init?.method === 'PATCH' ? [{ rev: 5 }] : [{ rev: 4, data: kept }]));
    const old = JSON.parse(JSON.stringify(cleanSave({ map: { stars: stars({ 11: 2, 22: 2 }) } })));
    delete old.map.items;
    delete old.map.worn;
    const r = await handleSavePut(req('/api/save', { method: 'PUT', body: { id: KID_ID, rev: 4, save: old }, cookie: `kl_kid=${await signKid(FAKE_ENV, KID_ID)}` }), FAKE_ENV);
    expect(r.status).toBe(200);
    const sent = JSON.parse(f.mock.calls.find(([, i]) => i?.method === 'PATCH')[1].body).data.map;
    expect(sent).toMatchObject({ items: [2, 1, 0, 0, 0], worn: { weapon: 'maple-sword' } });
    expect(sent.stars[21]).toBe(2);
  });
});

describe('MAP-30: trang bị trên chiến binh', () => {
  it('MAP-30: món nào cũng có hình 3D trên cả bốn chiến binh, không giá trị hỏng', () => {
    const paint = { mesh: (g) => { const f = g instanceof Geo ? g.pack() : g; return { n: f.length, bad: f.some((v) => !Number.isFinite(v)) }; } };
    const part = { weapon: 'weapon', shield: 'shield', clothes: 'torso', hat: 'head', charm: 'torso' };
    for (const who of FIGHTER_IDS) {
      expect(itemMeshes(paint, who, BARE)).toEqual({});
      for (const x of ITEMS) {
        const m = itemMeshes(paint, who, { ...BARE, [x.slot]: x.id })[part[x.slot]];
        expect(m?.n, `${who} ${x.id}`).toBeGreaterThan(0);
        expect(m.bad, `${who} ${x.id}`).toBe(false);
      }
    }
  });
  it('MAP-30: vũ khí đổi nguyên tố của đòn thường, tuyệt chiêu giữ nguyên', () => {
    const move = FIGHTERS.ren.moves[0];
    expect(armed(move, BARE)).toBe(move);
    const el = ITEMS.filter((x) => x.slot === 'weapon').map((x) => armed(move, { ...BARE, weapon: x.id }));
    expect(new Set(el.map((x) => x.color)).size).toBe(5);
    for (const x of el) expect(x).toMatchObject({ name: move.name, ja: move.ja, motion: move.motion });
    // Quả cầu lửa vẫn là lửa dù cầm giáo băng, chỉ thêm phép của giáo.
    const ball = armed(FIGHTERS.ren.moves[1], { ...BARE, weapon: 'ice-spear' });
    expect(ball).toMatchObject({ element: 'fire', spells: ['circle', 'fireball', 'shards'] });
    expect(ball.color).toBeUndefined();
    const ult = FIGHTERS.ren.ults[0];
    expect(armed(ult, best)).toBe(ult);
  });
  it('MAP-30: mã vẽ không có liên kết hay ảnh ngoài', () => {
    for (const f of ['ItemArt.tsx', 'GearScreen.tsx', 'arena3d/items.ts']) expect(readFileSync(new URL(`../../components/battle/${f}`, import.meta.url), 'utf8'), f).not.toMatch(/https?:|url\(|<img/);
  });
});

describe('MAP-31: đeo và tháo', () => {
  it('MAP-31: chỗ trống thì đeo luôn, đang có món khác thì giữ', () => {
    const a = recordStage(empty(), 11, 'won', 2);
    expect(a.worn.weapon).toBe('maple-sword');
    const b = recordStage({ ...a, items: [1, 0, 0, 0, 0] }, 22, 'won', 2);
    expect(b.items[1]).toBe(1);
    expect(b.worn.weapon).toBe('maple-sword');
    expect(wear(a.worn, 'maple-sword').weapon).toBe(null);
    expect(wear(a.worn, 'wind-bow').weapon).toBe('wind-bow');
    expect(itemOf('wind-bow').slot).toBe('weapon');
  });
});

describe('MAP-33: trang bố mẹ', () => {
  it('MAP-33: nói vật phẩm được lưu, không mua bán, không rút thăm', () => {
    const page = readFileSync(new URL('../../app/parents/page.tsx', import.meta.url), 'utf8').replace(/\s+/g, ' ');
    expect(page).toContain('vật phẩm và đồ đang đeo');
    expect(page).toContain('không mua bán, không rút thăm');
  });
});
