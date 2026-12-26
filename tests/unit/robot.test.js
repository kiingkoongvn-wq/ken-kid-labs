// RBT-01..13 (specs/robot-kho-bau.md): màn chơi, trình chạy robot, ghép khối, sao, tiến độ, kết quả gửi lên.
import { describe, it, expect, vi, afterEach } from 'vitest';
import { FAKE_ENV, KID_ID, mockFetch, jsonRes, req } from '../helpers/fake.js';
import { signKid } from '../../lib/server/profiles.ts';
import { handleAttempts } from '../../lib/server/progress.ts';
import { handleSavePut } from '../../lib/server/save.ts';
import { cleanSave, mergeSave, settleBase, readLocal, writeLocal } from '../../lib/game/save.ts';
import {
  STAGES, PALETTE, SKINS, MAX_BLOCKS, parseMap, compile, countBlocks, runRobot, goalsOf, addBlock, removeBlock, setRepeat, moveCursor, emptyDraft,
  cleanRobot, loadRobot, saveRobot, recordStars, keepBest, wear, nextStage, stageById, toAttempt, totalOf,
} from '../../lib/game/robot.ts';

afterEach(() => vi.unstubAllGlobals());
const store = (init = {}) => {
  const map = new Map(Object.entries(init));
  return { map, getItem: (k) => map.get(k) ?? null, setItem: (k, v) => void map.set(k, String(v)) };
};
const KEY = `kl_robot_${KID_ID}`;
const stars = (o = {}) => STAGES.map((_, i) => o[i] ?? 0);
const last = (r) => r.frames.at(-1);
const go = (sol, map) => runRobot(compile(sol), parseMap(map));

// Bộ giải độc lập với trình chạy của sản phẩm: số lệnh Move/Turn ít nhất để lấy đủ kim cương rồi tới rương (tìm theo chiều rộng).
function fewest(rows) {
  const D = [[0, -1], [1, 0], [0, 1], [-1, 0]];
  const gems = [];
  let first;
  rows.forEach((r, y) => [...r].forEach((c, x) => {
    if (c === '*') gems.push(`${x},${y}`);
    if ('^>v<'.includes(c)) first = { x, y, d: '^>v<'.indexOf(c), g: 0, o: false };
  }));
  const all = 2 ** gems.length - 1;
  const key = (s) => [s.x, s.y, s.d, s.g, s.o].join();
  const shut = (x, y, o) => { const c = rows[y]?.[x]; return !c || c === '#' || (c === 'D' && !o); };
  const seen = new Set([key(first)]);
  for (let layer = [first], n = 1; layer.length; n++) {
    const more = [];
    for (const s of layer) {
      const moved = { ...s };
      const [dx, dy] = D[s.d];
      let end = false;
      while (!shut(moved.x + dx, moved.y + dy, moved.o)) {
        moved.x += dx;
        moved.y += dy;
        const c = rows[moved.y][moved.x];
        const i = gems.indexOf(`${moved.x},${moved.y}`);
        if (i >= 0) moved.g |= 2 ** i;
        if (c === 'b') moved.o = true;
        if (c === 'G') end = true;
        if (c !== '~') break;
      }
      if (end) {
        if (moved.g === all) return n;
      } else more.push(moved);
      more.push({ ...s, d: (s.d + 1) % 4 }, { ...s, d: (s.d + 3) % 4 });
    }
    layer = more.filter((s) => !seen.has(key(s)) && seen.add(key(s)));
  }
  return Infinity;
}

describe('32 màn', () => {
  it('RBT-01: đủ 32 màn, mỗi màn một robot, một rương, 1–3 kim cương, không trùng', () => {
    expect(STAGES.map((s) => s.id)).toEqual([1, 2, 3, 4].flatMap((w) => [1, 2, 3, 4, 5, 6, 7, 8].map((n) => `${w}-${n}`)));
    expect(STAGES.every((s, i) => s.index === i)).toBe(true);
    for (const s of STAGES) {
      const flat = s.map.join('');
      expect(s.map.every((r) => r.length === s.map[0].length), s.id).toBe(true);
      expect(flat, s.id).toMatch(/^[.#~bDG*<>^v]+$/);
      expect(s.map[0].length, s.id).toBeLessThanOrEqual(9);
      expect(s.map.length, s.id).toBeLessThanOrEqual(7);
      expect(flat.match(/[<>^v]/g), s.id).toHaveLength(1);
      expect(flat.match(/G/g), s.id).toHaveLength(1);
      expect(s.level.gems.length, s.id).toBeGreaterThanOrEqual(1);
      expect(s.level.gems.length, s.id).toBeLessThanOrEqual(3);
      expect(flat.includes('D'), s.id).toBe(flat.includes('b'));
      for (const text of [s.name, s.tip]) expect(text, s.id).toMatch(/^[\x20-\x7e]{4,140}$/);
    }
    expect(new Set(STAGES.map((s) => s.map.join('/'))).size).toBe(32);
    expect(new Set(STAGES.map((s) => s.name)).size).toBe(32);
  });

  it('RBT-02: lời giải mẫu của mọi màn chỉ dùng khối của vùng và được 3 sao', () => {
    for (const s of STAGES) {
      const t = compile(s.sol);
      const used = new Set(t.map((x) => x.k).filter((k) => k !== 'end' && k !== 'else'));
      for (const k of used) expect(PALETTE[s.world], s.id).toContain(k);
      for (const x of t) if (x.k === 'repeat') expect(x.n >= 2 && x.n <= 12, s.id).toBe(true);
      expect(goalsOf(s, t, runRobot(t, s.level)), s.id).toEqual({ chest: true, gems: true, blocks: true, stars: 3 });
    }
    expect(PALETTE[1]).not.toContain('repeat');
    expect(PALETTE[2]).not.toContain('if');
  });

  it('RBT-03: vùng 1 mục tiêu là số lệnh ít nhất; vùng 2–4 không dùng Repeat thì không đạt mục tiêu khối', () => {
    for (const s of STAGES) {
      const n = fewest(s.map);
      if (s.world === 1) expect(s.par, s.id).toBe(n);
      else expect(s.par, `${s.id}: không Repeat cần ${n}`).toBeLessThan(n);
    }
  });
});

describe('robot chạy', () => {
  it('RBT-04: đi, quay, đụng tường thì đứng yên và chạy tiếp, nhặt kim cương, tới rương thì dừng', () => {
    let r = go('MLMRM', ['...', '>#.', '...']);
    expect(r.frames.map((f) => [f.x, f.y, f.dir, f.event])).toEqual([[0, 1, 'E', null], [0, 1, 'E', 'bump'], [0, 1, 'N', null], [0, 0, 'N', null], [0, 0, 'E', null], [1, 0, 'E', null]]);
    expect(r.won).toBe(false);
    r = go('LM', ['>..']);
    expect(last(r)).toMatchObject({ x: 0, y: 0, event: 'bump' });
    r = go('9(M)', ['>*G..']);
    expect(r).toMatchObject({ won: true, capped: false });
    expect(last(r)).toMatchObject({ x: 2, y: 0, gems: [0] });
    expect(r.frames).toHaveLength(3);
  });

  it('RBT-05: băng trượt tới hết băng hoặc bị chặn; nút mở cửa; cửa đóng là tường', () => {
    let r = go('M', ['>~~.G']);
    expect(last(r)).toMatchObject({ x: 3, event: 'slide' });
    expect(last(go('M', ['>~~#G']))).toMatchObject({ x: 2 });
    expect(go('M', ['>~~G.']).won).toBe(true);
    r = go('M', ['>DbG']);
    expect(last(r)).toMatchObject({ x: 0, event: 'bump', open: false });
    r = go('5(?(LL:M))', ['D.>b']); // tới nút rồi quay lại: cửa đã mở
    expect(last(r)).toMatchObject({ open: true });
    expect(last(go('MLL5(M)', ['D.>b']))).toMatchObject({ x: 0, open: true });
    expect(last(go('?(L:M)', ['>Db']))).toMatchObject({ x: 0, dir: 'N' });
  });

  it('RBT-06: Repeat lồng nhau, If theo ô phía trước lúc chạy tới, khối rỗng an toàn, chương trình dài thì dừng', () => {
    expect(last(go('2(3(M)R)', ['>...', '....', '....', '....']))).toMatchObject({ x: 3, y: 3, dir: 'W' });
    expect(last(go('5(?(R:M))', ['>..', '...', '...']))).toMatchObject({ x: 2, y: 2, dir: 'S' });
    expect(go('3()?(:)', ['>.']).frames).toHaveLength(1);
    const long = go('12(12(12(L)))', ['>.']);
    expect(long.capped).toBe(true);
    expect(long.frames.length).toBeLessThanOrEqual(402);
    const t0 = Date.now();
    expect(go('12(12(12(12(12(12(12(12())))))))', ['>.']).won).toBe(false);
    expect(Date.now() - t0).toBeLessThan(1000);
    expect(compile('2(M)')[0]).toEqual({ k: 'repeat', n: 2 });
  });

  it('RBT-07: ba mục tiêu tính riêng; không tới rương thì 0 sao', () => {
    const stage = { level: parseMap(['...', '>*G']), par: 2 };
    const of = (sol) => goalsOf(stage, compile(sol), runRobot(compile(sol), stage.level));
    expect(of('MM')).toEqual({ chest: true, gems: true, blocks: true, stars: 3 });
    expect(of('LRMM').stars).toBe(2);
    expect(of('LMRMMRM')).toEqual({ chest: true, gems: false, blocks: false, stars: 1 });
    expect(goalsOf({ ...stage, par: 7 }, compile('LMRMMRM'), runRobot(compile('LMRMMRM'), stage.level)).stars).toBe(2);
    expect(of('M')).toMatchObject({ chest: false, gems: true, blocks: true, stars: 0 });
  });
});

describe('RBT-08: ghép khối', () => {
  const kinds = (d) => d.tokens.map((t) => t.k).join(' ');
  const build = (...ks) => ks.reduce(addBlock, emptyDraft());
  it('RBT-08: thêm tại con trỏ, vào trong Repeat và If', () => {
    let d = build('move', 'repeat', 'left');
    expect(kinds(d)).toBe('move repeat left end');
    d = addBlock(moveCursor(d, d.tokens.length), 'if');
    expect(kinds(addBlock(d, 'right'))).toBe('move repeat left end if right else end');
    expect(setRepeat(d, 1, 12).tokens[1]).toEqual({ k: 'repeat', n: 12 });
    for (const n of [1, 13, 2.5, NaN]) expect(setRepeat(d, 1, n)).toBe(d);
    expect(setRepeat(d, 0, 3)).toBe(d);
  });
  it('RBT-08: xóa Repeat hay If (từ đầu, giữa hay cuối khối) thì giữ khối bên trong', () => {
    const d = { tokens: compile('M4(LR)?(M:L)'), cursor: 0 };
    expect(kinds(removeBlock(moveCursor(d, 2)))).toBe('move left right if move else left end');
    expect(removeBlock(moveCursor(d, 2)).cursor).toBe(1);
    expect(kinds(removeBlock(moveCursor(d, 5)))).toBe('move left right if move else left end');
    expect(removeBlock(moveCursor(d, 5)).cursor).toBe(3);
    expect(kinds(removeBlock(moveCursor(d, 8)))).toBe('move repeat left right end move left');
    expect(kinds(removeBlock(moveCursor(d, 1)))).toBe('repeat left right end if move else left end');
    expect(removeBlock(d)).toBe(d);
  });
  it('RBT-08: tối đa 40 khối; mọi chuỗi thao tác đều chạy được', () => {
    let d = emptyDraft();
    for (let i = 0; i < 60; i++) d = addBlock(d, 'move');
    expect(countBlocks(d.tokens)).toBe(MAX_BLOCKS);
    let seed = 7;
    const rnd = (n) => (seed = (seed * 1103515245 + 12345) % 2147483648) % n;
    d = emptyDraft();
    for (let i = 0; i < 1500; i++) {
      const a = rnd(8);
      d = a < 5 ? addBlock(d, PALETTE[4][a]) : a === 5 ? removeBlock(d) : moveCursor(d, rnd(d.tokens.length + 1));
      if (i % 200 === 199) d = emptyDraft();
      let depth = 0;
      for (const t of d.tokens) {
        if (t.k === 'repeat' || t.k === 'if') depth++;
        if (t.k === 'end') depth--;
        expect(depth).toBeGreaterThanOrEqual(0);
      }
      expect(depth).toBe(0);
      expect(runRobot(d.tokens, STAGES[31].level).frames.length).toBeGreaterThan(0);
    }
  });
});

describe('tiến độ', () => {
  it('RBT-09: lưu theo bé, sao chỉ tăng, dữ liệu hỏng về mặc định, bộ nhớ bị chặn vẫn chơi được', () => {
    const s = store();
    expect(loadRobot(s, KID_ID)).toEqual({ stars: stars(), skin: 0 });
    const a = recordStars(loadRobot(s, KID_ID), 3, 2);
    expect(recordStars(a, 3, 1)).toBe(a);
    saveRobot(s, KID_ID, a);
    expect([...s.map.keys()]).toEqual([KEY]);
    expect(s.map.get(KEY)).toMatch(/^\{"stars":\[[0-3,]+\],"skin":\d\}$/);
    expect(loadRobot(s, KID_ID)).toEqual({ stars: stars({ 3: 2 }), skin: 0 });
    for (const raw of ['{', '[]', 'null', '"x"', '{"stars":"abc"}', '{"stars":[9,-1,"3",1.5,null]}']) expect(loadRobot(store({ [KEY]: raw }), KID_ID), raw).toEqual({ stars: stars(), skin: 0 });
    const broken = { getItem: () => { throw new Error('chặn'); }, setItem: () => { throw new Error('chặn'); } };
    expect(loadRobot(broken, KID_ID).skin).toBe(0);
    expect(() => saveRobot(broken, KID_ID, a)).not.toThrow();
    // Hai tab cùng mở: ghi từ tab này không xóa sao tab kia vừa được.
    expect(keepBest({ stars: stars({ 1: 3 }), skin: 0 }, { stars: stars({ 0: 3, 1: 1 }), skin: 0 }).stars).toEqual(stars({ 0: 3, 1: 3 }));
    expect(nextStage(stars()).id).toBe('1-1');
    expect(nextStage(stars({ 0: 1 })).id).toBe('1-2');
    expect(nextStage(STAGES.map((_, i) => (i === 4 ? 2 : 3))).id).toBe('1-5');
    expect(nextStage(STAGES.map(() => 3))).toBeNull();
    for (const id of [null, '', '0-1', '5-1', '1-9', '<script>']) expect(stageById(id)).toBeNull();
    expect(stageById('4-8').index).toBe(31);
  });

  it('RBT-10: trang phục mở theo số sao, thiếu sao thì không mặc được', () => {
    expect(SKINS.map((s) => s.need)).toEqual([0, 8, 20, 36, 56, 80]);
    const full = (n) => STAGES.map((_, i) => Math.min(3, Math.max(0, n - i * 3)));
    for (const [i, { need }] of SKINS.entries()) {
      expect(totalOf(full(need))).toBe(need);
      expect(wear({ stars: full(need), skin: 0 }, i).skin).toBe(i);
      if (i) expect(wear({ stars: full(need - 1), skin: 0 }, i).skin).toBe(0);
      if (i) expect(cleanRobot({ stars: full(need - 1), skin: i }).skin).toBe(0);
    }
    for (const skin of [-1, 6, 1.5, '1', null]) expect(cleanRobot({ stars: full(96), skin }).skin).toBe(0);
  });

  it('RBT-11: gộp hai máy lấy sao cao hơn, trang phục bên vừa đổi; tiến độ Code Quest cũ giữ nguyên', () => {
    const many = Object.fromEntries(Array.from({ length: 10 }, (_, i) => [i, 3]));
    const base = cleanSave({ robot: { stars: stars(many), skin: 1 }, code: { unlocked: 3, stars: [3, 2, 0, 0] } });
    const server = cleanSave({ ...base, robot: { stars: stars({ ...many, 11: 2 }), skin: 1 } });
    const local = cleanSave({ ...base, robot: { stars: stars({ ...many, 11: 1, 12: 3 }), skin: 2 } });
    const m = mergeSave(server, local, base);
    expect(m.robot).toEqual({ stars: stars({ ...many, 11: 2, 12: 3 }), skin: 2 });
    expect(m.code).toEqual({ unlocked: 3, stars: [3, 2, 0, 0] });
    expect(mergeSave(m, m, m)).toEqual(m);
    expect(settleBase(base, local, m).robot.skin).toBe(2);
    expect(settleBase(base, cleanSave({ ...local, robot: { ...local.robot, skin: 0 } }), m).robot.skin).toBe(1);
    const s = store();
    writeLocal(s, KID_ID, readLocal(s, KID_ID), m, true);
    expect(loadRobot(s, KID_ID)).toEqual(m.robot);
    expect(readLocal(s, KID_ID).save.robot).toEqual(m.robot);
  });

  it('RBT-12: trang cũ gửi bản lưu không có mục robot thì máy chủ giữ mục đang lưu', async () => {
    const kept = { stars: stars({ 0: 3, 1: 2 }), skin: 0 };
    let sent;
    mockFetch((url, init) => {
      if (init?.method === 'PATCH') {
        sent = JSON.parse(init.body).data;
        return jsonRes([{ rev: 5 }]);
      }
      return jsonRes([{ rev: 4, data: cleanSave({ robot: kept, map: { stars: [3] } }) }]);
    });
    const put = async (save) => handleSavePut(req('/api/save', { method: 'PUT', body: { id: KID_ID, rev: 4, save }, cookie: `kl_kid=${await signKid(FAKE_ENV, KID_ID)}` }), FAKE_ENV);
    const { robot: _, ...old } = cleanSave({ best: { math: 50 }, map: { stars: [2, 1] } });
    expect((await put(old)).status).toBe(200);
    expect(sent.robot).toEqual(kept);
    expect(sent.best.math).toBe(50);
    expect(sent.map.stars.slice(0, 2)).toEqual([2, 1]);
    expect((await put(cleanSave({ robot: { stars: [3, 3] } }))).status).toBe(200);
    expect(sent.robot.stars.slice(0, 2)).toEqual([3, 3]);
  });

  it('RBT-13: kết quả đúng mẫu, chỉ có số, và máy chủ nhận ở mọi màn', async () => {
    const calls = [];
    mockFetch((url, init) => {
      calls.push(JSON.parse(init.body));
      return new Response(null, { status: 201 });
    });
    const SKILL = ['code.basic', 'code.loop', 'code.cond', 'code.expert'];
    const cookie = `kl_kid=${await signKid(FAKE_ENV, KID_ID)}`;
    for (const w of [1, 2, 3, 4]) {
      const list = STAGES.filter((s) => s.world === w).map((s) => toAttempt(s, { stars: 2, runs: 5000, blocks: 40, hint: true, ms: 12.6 }));
      for (const a of list) {
        expect(a).toMatchObject({ game: 'code', skill: SKILL[w - 1], template: `code.q${w}`, tier: w, correct: true, hint_used: true, time_ms: 13 });
        expect(Object.keys(a.params).sort()).toEqual(['blocks', 'runs', 's', 'stars']);
        expect(Object.values(a.params).every(Number.isInteger)).toBe(true);
      }
      const r = await handleAttempts(req('/api/attempts', { method: 'POST', body: { attempts: list }, cookie }), FAKE_ENV);
      expect(r.status, `vùng ${w}`).toBe(200);
    }
    expect(calls.flat()).toHaveLength(32);
    expect(calls.flat().every((r) => r.profile_id === KID_ID)).toBe(true);
    for (const ms of [NaN, -5, Infinity]) expect(toAttempt(STAGES[0], { stars: 1, runs: 1, blocks: 1, hint: false, ms }).time_ms).toBe(0);
  });
});
