// CQ-01..15: logic thuần của Code Quest (lib/game/codequest.ts). Không đụng DOM, không eval.
//
// API mà test này yêu cầu (hợp đồng cho implementer; đặt tên theo lib/game/science.ts):
//
//   Node = { op: 'move' } | { op: 'left' } | { op: 'right' } | { op: 'repeat', n, body: Node[] } | { op: 'if', then: Node[], else: Node[] }
//   generateProgram(tier, seed) => { tier, seed, size, walls: { x, y }[], start: { x, y, dir }, program: Node[] }   (CQ-01..04; thuần)
//     dir là 'N' | 'E' | 'S' | 'W'; (0, 0) ở góc trên trái, N là y giảm, E là x tăng.
//   run(program, start, grid /* { size, walls } */) => { final: { x, y, dir }, path, steps, capped }   (CQ-06..09)
//     path[0] là start; path[k] (k >= 1) là { x, y, dir, op } sau lệnh thứ k, op là 'move' | 'left' | 'right' (lệnh vừa chạy);
//     path có steps + 1 phần tử. Mỗi move/left/right đã chạy là một bước (kể cả move bị chặn); repeat và if không tính bước.
//     Quá 500 bước thì dừng đúng ở 500, capped true. Chương trình dài đúng 500 bước thì capped false.
//   renderProgram(program) => string[]                (CQ-05)
//   sessionSeeds(base) => number[5]                   (CQ-10)
//
//   Phiên 5 câu (thuần: mọi hàm trả state mới; thao tác bị bỏ qua thì trả ĐÚNG state cũ, cùng tham chiếu):
//   start(tier, base) => State                        câu thứ n dùng generateProgram(tier, sessionSeeds(base)[n - 1])
//   question(state) => { number: 1..5, of: 5, puzzle, result }    puzzle = kết quả generateProgram; result = kết quả run của nó
//                                                     sau câu cuối đã trả lời, question vẫn trả câu cuối
//   answer(state, x, y, elapsedMs = 0) => State       (CQ-11) một lần mỗi câu; ghi lại thời gian (kẹp 0..3600000)
//   feedback(state) => null | { ok, x, y, final }     null nếu câu hiện tại chưa trả lời; final là { x, y, dir } của run
//   next(state) => State                              sang câu kế; bỏ qua nếu chưa trả lời hay isDone
//   isDone(state) => boolean                          true ngay khi câu thứ 5 được trả lời
//   finish(state) => null | { correct, total: 5, stars }     (CQ-12)
//
//   Tiến độ trên máy (CQ-13, CQ-14):
//   loadProgress(storage, profileId) => { unlocked: 1..4, stars: [n, n, n, n] }    khóa `kl_code_<profileId>`
//   saveProgress(storage, profileId, progress) => void                    không bao giờ ném lỗi
//   afterSession(progress, tier, result /* đọc correct */) => progress    thuần
//
//   Ghi kết quả (CQ-15):
//   toAttempts(state) => Attempt[]                    mỗi câu đã trả lời một phần tử, theo thứ tự; Attempt có đúng 11 trường PRG-02
import { describe, it, expect } from 'vitest';
import {
  generateProgram, run, renderProgram, sessionSeeds, start, question, answer, feedback, next, isDone, finish,
  loadProgress, saveProgress, afterSession, toAttempts,
} from '../../lib/game/codequest.ts';
import { FAKE_ENV, KID_ID, OTHER_ID, mockFetch, req } from '../helpers/fake.js';
import { handleAttempts } from '../../lib/server/progress.ts';
import { signKid } from '../../lib/server/profiles.ts';

const memStorage = (init = {}) => {
  const m = new Map(Object.entries(init));
  return { map: m, getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
};

// ---------- trình thông dịch độc lập, viết riêng trong test (không dùng run của sản phẩm) ----------
const DELTA = { N: [0, -1], E: [1, 0], S: [0, 1], W: [-1, 0] };
const TURN_L = { N: 'W', W: 'S', S: 'E', E: 'N' };
const TURN_R = { N: 'E', E: 'S', S: 'W', W: 'N' };
function interp(program, startPos, grid) {
  const walls = new Set(grid.walls.map((w) => `${w.x},${w.y}`));
  let { x, y, dir } = startPos;
  const path = [{ x, y, dir }];
  let capped = false;
  const blocked = () => {
    const nx = x + DELTA[dir][0];
    const ny = y + DELTA[dir][1];
    return nx < 0 || ny < 0 || nx >= grid.size || ny >= grid.size || walls.has(`${nx},${ny}`);
  };
  const exec = (nodes) => {
    for (const nd of nodes) {
      if (capped) return;
      if (nd.op === 'repeat') {
        for (let i = 0; i < nd.n && !capped; i++) exec(nd.body);
      } else if (nd.op === 'if') {
        exec(blocked() ? nd.then : nd.else);
      } else {
        if (path.length - 1 >= 500) {
          capped = true;
          return;
        }
        if (nd.op === 'move') {
          if (!blocked()) {
            x += DELTA[dir][0];
            y += DELTA[dir][1];
          }
        } else if (nd.op === 'left') dir = TURN_L[dir];
        else if (nd.op === 'right') dir = TURN_R[dir];
        else throw new Error(`lệnh lạ ${nd.op}`);
        path.push({ x, y, dir, op: nd.op });
      }
    }
  };
  exec(program);
  return { final: { x, y, dir }, path, steps: path.length - 1, capped };
}
const gridOf = (g) => ({ size: g.size, walls: g.walls });
const count = (nodes) => nodes.reduce((a, n) => a + 1 + (n.op === 'repeat' ? count(n.body) : n.op === 'if' ? count(n.then) + count(n.else) : 0), 0);
// Số `repeat` lồng nhau sâu nhất trên một nhánh (if xen giữa không tính cấp).
const repDepth = (nodes) => Math.max(0, ...nodes.map((n) => (n.op === 'repeat' ? 1 + repDepth(n.body) : n.op === 'if' ? Math.max(repDepth(n.then), repDepth(n.else)) : 0)));
const all = (nodes) => nodes.flatMap((n) => [n, ...(n.op === 'repeat' ? all(n.body) : n.op === 'if' ? [...all(n.then), ...all(n.else)] : [])]);

const TIERS = {
  1: { size: 5, walls: [0, 0], cmds: [4, 10] },
  2: { size: 6, walls: [2, 4], cmds: [5, 12] },
  3: { size: 7, walls: [4, 7], cmds: [6, 16] },
};
const R = (n, body) => ({ op: 'repeat', n, body });
const M = { op: 'move' };
const L = { op: 'left' };
const Rt = { op: 'right' };
const IF = (t, e) => ({ op: 'if', then: t, else: e });
const g5 = { size: 5, walls: [] };

describe('bộ sinh chương trình', () => {
  it('CQ-01: đúng cỡ lưới, số tường, ô xuất phát hợp lệ, số lệnh trong khoảng theo tầng', () => {
    for (const tier of [1, 2, 3]) {
      const t = TIERS[tier];
      for (let seed = 1; seed <= 200; seed++) {
        const g = generateProgram(tier, seed);
        const where = `tầng ${tier} seed ${seed}`;
        for (const k of ['tier', 'seed', 'size', 'walls', 'start', 'program']) expect(g, `${where}: ${k}`).toHaveProperty(k);
        expect(g.tier, where).toBe(tier);
        expect(g.seed, where).toBe(seed);
        expect(g.size, where).toBe(t.size);
        expect(g.walls.length, where).toBeGreaterThanOrEqual(t.walls[0]);
        expect(g.walls.length, where).toBeLessThanOrEqual(t.walls[1]);
        const keys = g.walls.map((w) => `${w.x},${w.y}`);
        expect(new Set(keys).size, where).toBe(keys.length);
        for (const w of g.walls) {
          expect(Number.isInteger(w.x) && Number.isInteger(w.y), where).toBe(true);
          expect(w.x >= 0 && w.x < t.size && w.y >= 0 && w.y < t.size, `${where}: tường ${keys}`).toBe(true);
        }
        const s = g.start;
        expect(Number.isInteger(s.x) && Number.isInteger(s.y), where).toBe(true);
        expect(s.x >= 0 && s.x < t.size && s.y >= 0 && s.y < t.size, `${where}: start`).toBe(true);
        expect(keys, where).not.toContain(`${s.x},${s.y}`);
        expect(['N', 'E', 'S', 'W'], where).toContain(s.dir);
        const n = count(g.program);
        expect(n, `${where}: số lệnh`).toBeGreaterThanOrEqual(t.cmds[0]);
        expect(n, `${where}: số lệnh`).toBeLessThanOrEqual(t.cmds[1]);
      }
    }
  });

  it('CQ-01: tier ngoài 1–4 hay seed không phải số nguyên dương thì ném lỗi', () => {
    for (const tier of [0, 5, -1, 1.5, NaN, '1', null, undefined]) expect(() => generateProgram(tier, 5), `tier ${String(tier)}`).toThrow();
    for (const seed of [0, -3, 1.5, NaN, Infinity, '5', null, undefined]) expect(() => generateProgram(1, seed), `seed ${String(seed)}`).toThrow();
  });

  it('CQ-02: chỉ dùng lệnh được phép theo tầng, đúng dạng nút, khối con không rỗng', () => {
    for (const tier of [1, 2, 3]) {
      for (let seed = 1; seed <= 200; seed++) {
        const { program } = generateProgram(tier, seed);
        const where = `tầng ${tier} seed ${seed}`;
        const nodes = all(program);
        for (const nd of nodes) {
          if (nd.op === 'move' || nd.op === 'left' || nd.op === 'right') expect(Object.keys(nd), where).toEqual(['op']);
          else if (nd.op === 'repeat') {
            expect(Object.keys(nd).sort(), where).toEqual(['body', 'n', 'op']);
            expect([2, 3, 4], where).toContain(nd.n);
            expect(Array.isArray(nd.body) && nd.body.length > 0, where).toBe(true);
          } else if (nd.op === 'if') {
            expect(Object.keys(nd).sort(), where).toEqual(['else', 'op', 'then']);
            expect(Array.isArray(nd.then) && nd.then.length > 0, where).toBe(true);
            expect(Array.isArray(nd.else) && nd.else.length > 0, where).toBe(true);
          } else throw new Error(`${where}: lệnh lạ ${nd.op}`);
        }
        const ops = new Set(nodes.map((n) => n.op));
        if (tier === 1) expect([...ops].every((o) => ['move', 'left', 'right'].includes(o)), where).toBe(true);
        if (tier === 2) {
          expect(ops.has('repeat'), where).toBe(true);
          expect(ops.has('if'), where).toBe(false);
          expect(repDepth(program), `${where}: repeat không lồng`).toBe(1);
        }
        if (tier === 3) {
          expect(ops.has('repeat'), where).toBe(true);
          expect(ops.has('if'), where).toBe(true);
          expect(repDepth(program), `${where}: repeat lồng tối đa 2 cấp`).toBeLessThanOrEqual(2);
        }
      }
    }
  });

  it('CQ-03: cùng (tier, seed) thì cùng kết quả; seed 1–50 cho ít nhất 40 chương trình khác nhau mỗi tầng', () => {
    for (const tier of [1, 2, 3]) {
      expect(generateProgram(tier, 99)).toEqual(generateProgram(tier, 99));
      expect(JSON.stringify(generateProgram(tier, 12345))).toBe(JSON.stringify(generateProgram(tier, 12345)));
      const set = new Set(Array.from({ length: 50 }, (_, i) => JSON.stringify(generateProgram(tier, i + 1))));
      expect(set.size, `tầng ${tier}`).toBeGreaterThanOrEqual(40);
    }
  });

  it('CQ-04: seed 1–200 mỗi tầng: ô cuối khác ô xuất phát, không phải tường, ≤ 100 lệnh đã chạy, không chạm 500 (đối chiếu trình thông dịch độc lập)', () => {
    for (const tier of [1, 2, 3]) {
      for (let seed = 1; seed <= 200; seed++) {
        const g = generateProgram(tier, seed);
        const where = `tầng ${tier} seed ${seed}`;
        const mine = interp(g.program, g.start, gridOf(g));
        const out = run(g.program, g.start, gridOf(g));
        expect(out.final, where).toEqual(mine.final);
        expect(out.steps, where).toBe(mine.steps);
        expect(out.capped, where).toBe(false);
        expect(mine.capped, where).toBe(false);
        expect(out.steps, where).toBeLessThanOrEqual(100);
        expect(`${out.final.x},${out.final.y}`, `${where}: ô cuối khác ô xuất phát`).not.toBe(`${g.start.x},${g.start.y}`);
        expect(g.walls.some((w) => w.x === out.final.x && w.y === out.final.y), `${where}: ô cuối là tường`).toBe(false);
        expect(out.final.x >= 0 && out.final.x < g.size && out.final.y >= 0 && out.final.y < g.size, where).toBe(true);
      }
    }
  });

  it('CQ-05: renderProgram cho chương trình dựng tay đúng các dòng, thụt lề 2 khoảng trắng mỗi cấp', () => {
    const prog = [M, L, R(3, [M, IF([Rt], [M, L])]), Rt];
    expect(renderProgram(prog)).toEqual([
      'move',
      'turn left',
      'repeat 3 times {',
      '  move',
      '  if wall ahead {',
      '    turn right',
      '  } else {',
      '    move',
      '    turn left',
      '  }',
      '}',
      'turn right',
    ]);
    expect(renderProgram([R(2, [R(4, [M, Rt])])])).toEqual(['repeat 2 times {', '  repeat 4 times {', '    move', '    turn right', '  }', '}']);
    expect(renderProgram([M])).toEqual(['move']);
  });

  it('CQ-05: renderProgram cho chương trình sinh ra: số dòng khớp số nút, ngoặc cân, thụt lề đúng, không dòng nào thừa khoảng trắng cuối', () => {
    for (const tier of [1, 2, 3]) {
      for (let seed = 1; seed <= 60; seed++) {
        const { program } = generateProgram(tier, seed);
        const lines = renderProgram(program);
        const nodes = all(program);
        const want = nodes.reduce((a, n) => a + (n.op === 'repeat' ? 2 : n.op === 'if' ? 3 : 1), 0);
        expect(lines.length, `tầng ${tier} seed ${seed}`).toBe(want);
        let depth = 0;
        for (const line of lines) {
          const indent = line.length - line.trimStart().length;
          const t = line.trim();
          expect(line, `tầng ${tier} seed ${seed}`).toBe(line.trimEnd());
          expect(t, `tầng ${tier} seed ${seed}`).toMatch(/^(move|turn left|turn right|repeat [2-4] times \{|\}|if wall ahead \{|\} else \{)$/);
          if (t === '}' || t.startsWith('} else')) depth--;
          expect(indent, `tầng ${tier} seed ${seed}: ${line}`).toBe(depth * 2);
          if (t.endsWith('{')) depth++;
        }
        expect(depth, `tầng ${tier} seed ${seed}`).toBe(0);
      }
    }
  });
});

describe('trình thông dịch', () => {
  it('CQ-06: move đi một ô theo hướng; turn đổi hướng đúng; final, path, steps khớp', () => {
    const o = run([M, M], { x: 1, y: 1, dir: 'E' }, g5);
    expect(o.final).toEqual({ x: 3, y: 1, dir: 'E' });
    expect(o.steps).toBe(2);
    expect(o.capped).toBe(false);
    expect(o.path).toHaveLength(3);
    expect(o.path[0]).toMatchObject({ x: 1, y: 1, dir: 'E' });
    expect(o.path[1]).toMatchObject({ x: 2, y: 1, dir: 'E', op: 'move' });
    expect(o.path[2]).toMatchObject({ x: 3, y: 1, dir: 'E', op: 'move' });
    for (const [dir, dx, dy] of [['N', 0, -1], ['E', 1, 0], ['S', 0, 1], ['W', -1, 0]]) {
      expect(run([M], { x: 2, y: 2, dir }, g5).final, dir).toEqual({ x: 2 + dx, y: 2 + dy, dir });
    }
    const lefts = run([L, L, L, L], { x: 2, y: 2, dir: 'N' }, g5);
    expect(lefts.path.map((p) => p.dir)).toEqual(['N', 'W', 'S', 'E', 'N']);
    expect(lefts.path.slice(1).map((p) => p.op)).toEqual(['left', 'left', 'left', 'left']);
    const rights = run([Rt, Rt, Rt, Rt], { x: 2, y: 2, dir: 'N' }, g5);
    expect(rights.path.map((p) => p.dir)).toEqual(['N', 'E', 'S', 'W', 'N']);
    expect(rights.path.slice(1).map((p) => p.op)).toEqual(['right', 'right', 'right', 'right']);
    expect(lefts.final).toEqual({ x: 2, y: 2, dir: 'N' });
    expect(run([L, M], { x: 2, y: 2, dir: 'N' }, g5).final).toEqual({ x: 1, y: 2, dir: 'W' });
    expect(run([Rt, M, M], { x: 0, y: 4, dir: 'N' }, g5).final).toEqual({ x: 2, y: 4, dir: 'E' });
    expect(run([], { x: 2, y: 2, dir: 'S' }, g5)).toMatchObject({ final: { x: 2, y: 2, dir: 'S' }, steps: 0, capped: false });
  });

  it('CQ-06: path có steps + 1 phần tử mỗi lệnh một phần tử; không sửa chương trình hay ô xuất phát; không dùng eval', () => {
    const prog = Object.freeze([M, R(2, Object.freeze([L, M])), IF(Object.freeze([Rt]), Object.freeze([M]))]);
    const s = Object.freeze({ x: 2, y: 2, dir: 'N' });
    const o = run(prog, s, Object.freeze({ size: 5, walls: Object.freeze([]) }));
    expect(o.path).toHaveLength(o.steps + 1);
    expect(o.steps).toBe(1 + 4 + 1);
    expect(o).toEqual({ ...interp(prog, s, g5), path: expect.any(Array) });
    expect(o.path.map((p) => ({ x: p.x, y: p.y, dir: p.dir }))).toEqual(interp(prog, s, g5).path.map((p) => ({ x: p.x, y: p.y, dir: p.dir })));
    expect(s).toEqual({ x: 2, y: 2, dir: 'N' });
  });

  it('CQ-07: move bị tường hay mép lưới chặn thì đứng yên, không đổi hướng, vẫn là một bước, không ném lỗi', () => {
    for (const [dir, x, y] of [['N', 2, 0], ['S', 2, 4], ['W', 0, 2], ['E', 4, 2]]) {
      const o = run([M], { x, y, dir }, g5);
      expect(o.final, `mép ${dir}`).toEqual({ x, y, dir });
      expect(o.steps).toBe(1);
      expect(o.path).toHaveLength(2);
      expect(o.path[1]).toMatchObject({ x, y, dir });
    }
    const wall = { size: 5, walls: [{ x: 2, y: 1 }] };
    const o = run([M, M, L, M], { x: 1, y: 1, dir: 'E' }, wall);
    expect(o.path.map((p) => [p.x, p.y, p.dir])).toEqual([[1, 1, 'E'], [1, 1, 'E'], [1, 1, 'E'], [1, 1, 'N'], [1, 0, 'N']]);
    expect(o.steps).toBe(4);
    expect(() => run([M, M, M, M, M, M, M, M], { x: 0, y: 0, dir: 'N' }, { size: 5, walls: [] })).not.toThrow();
  });

  it('CQ-08: repeat chạy đúng n lần, repeat lồng nhân số lần', () => {
    expect(run([R(3, [M])], { x: 0, y: 2, dir: 'E' }, g5).final).toEqual({ x: 3, y: 2, dir: 'E' });
    expect(run([R(3, [M])], { x: 0, y: 2, dir: 'E' }, g5).steps).toBe(3);
    const big = { size: 7, walls: [] };
    const nested = run([R(2, [R(3, [M])])], { x: 0, y: 0, dir: 'E' }, big);
    expect(nested.final).toEqual({ x: 6, y: 0, dir: 'E' });
    expect(nested.steps).toBe(6);
    const square = run([R(4, [M, Rt])], { x: 1, y: 1, dir: 'E' }, g5);
    expect(square.final).toEqual({ x: 1, y: 1, dir: 'E' });
    expect(square.steps).toBe(8);
    expect(run([R(2, [R(2, [L])])], { x: 2, y: 2, dir: 'N' }, g5).final.dir).toBe('N'); // 4 lần quay trái
    expect(run([R(2, [M, L]), M], { x: 2, y: 2, dir: 'N' }, g5).path.map((p) => [p.x, p.y, p.dir])).toEqual([[2, 2, 'N'], [2, 1, 'N'], [2, 1, 'W'], [1, 1, 'W'], [1, 1, 'S'], [1, 2, 'S']]);
  });

  it('CQ-08: if wall ahead chạy then khi phía trước là tường hay ngoài lưới, else trong trường hợp còn lại', () => {
    const prog = [IF([L], [M])];
    expect(run(prog, { x: 0, y: 0, dir: 'N' }, g5).final).toEqual({ x: 0, y: 0, dir: 'W' }); // ngoài lưới: then
    expect(run(prog, { x: 2, y: 2, dir: 'N' }, g5).final).toEqual({ x: 2, y: 1, dir: 'N' }); // trống: else
    const wall = { size: 5, walls: [{ x: 2, y: 1 }] };
    expect(run([IF([Rt, M], [M])], { x: 1, y: 1, dir: 'E' }, wall).final).toEqual({ x: 1, y: 2, dir: 'S' }); // tường: then
    expect(run([IF([Rt, M], [M])], { x: 1, y: 2, dir: 'E' }, wall).final).toEqual({ x: 2, y: 2, dir: 'E' }); // trống: else
    // if không tính là một bước.
    expect(run(prog, { x: 2, y: 2, dir: 'N' }, g5).steps).toBe(1);
  });

  it('CQ-08: điều kiện được tính lại mỗi lần dòng if chạy trong repeat (lần đầu và lần sau rẽ nhánh khác nhau)', () => {
    const o = run([R(4, [IF([Rt], [M])])], { x: 2, y: 2, dir: 'N' }, g5);
    expect(o.path.map((p) => [p.x, p.y, p.dir])).toEqual([[2, 2, 'N'], [2, 1, 'N'], [2, 0, 'N'], [2, 0, 'E'], [3, 0, 'E']]);
    expect(o.final).toEqual({ x: 3, y: 0, dir: 'E' });
    expect(o.steps).toBe(4);
    // if lồng trong repeat lồng: đối chiếu trình thông dịch độc lập.
    const nested = [R(2, [R(3, [IF([L], [M])]), Rt])];
    const grid = { size: 6, walls: [{ x: 3, y: 2 }] };
    const s0 = { x: 1, y: 2, dir: 'E' };
    expect(run(nested, s0, grid).final).toEqual(interp(nested, s0, grid).final);
  });

  it('CQ-09: chạy quá 500 bước thì dừng đúng ở 500, capped true, không treo; đúng 500 hay ít hơn thì capped false', () => {
    const t0 = Date.now();
    const o = run([R(99, [R(99, [M])])], { x: 0, y: 0, dir: 'E' }, { size: 7, walls: [] });
    expect(Date.now() - t0).toBeLessThan(2000);
    expect(o.capped).toBe(true);
    expect(o.steps).toBe(500);
    expect(o.path).toHaveLength(501);
    const spin = run([R(99, [R(99, [L])])], { x: 2, y: 2, dir: 'N' }, g5);
    expect(spin).toMatchObject({ steps: 500, capped: true });
    expect(spin.final.dir).toBe('N'); // 500 lần quay trái = 125 vòng
    const exact = run([R(5, [R(100, [L])])], { x: 2, y: 2, dir: 'N' }, g5);
    expect(exact).toMatchObject({ steps: 500, capped: false });
    const over = run([R(5, [R(100, [L])]), Rt], { x: 2, y: 2, dir: 'N' }, g5);
    expect(over).toMatchObject({ steps: 500, capped: true });
    expect(over.final).toEqual(exact.final); // lệnh thứ 501 không chạy
    expect(run([M, M], { x: 0, y: 0, dir: 'E' }, g5).capped).toBe(false);
  });

  it('CQ-06/07/08/09: 400 chương trình ngẫu nhiên (tường, mép, lặp, if lồng) cho kết quả giống hệt trình thông dịch độc lập trong test', () => {
    let seed = 20260101;
    const rnd = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    const ri = (a, b) => a + Math.floor(rnd() * (b - a + 1));
    const gen = (depth) => {
      const n = ri(1, 4);
      return Array.from({ length: n }, () => {
        const r = rnd();
        if (depth < 3 && r < 0.2) return R(ri(1, 5), gen(depth + 1));
        if (depth < 3 && r < 0.4) return IF(gen(depth + 1), gen(depth + 1));
        return [M, M, L, Rt][ri(0, 3)];
      });
    };
    let cappedSeen = 0;
    for (let i = 0; i < 400; i++) {
      const size = ri(3, 7);
      const walls = [];
      for (let k = ri(0, 6); k > 0; k--) walls.push({ x: ri(0, size - 1), y: ri(0, size - 1) });
      const startPos = { x: ri(0, size - 1), y: ri(0, size - 1), dir: ['N', 'E', 'S', 'W'][ri(0, 3)] };
      // Cho phép ô xuất phát là tường: run vẫn phải khớp trình thông dịch (không ném lỗi).
      const prog = gen(0);
      if (i % 40 === 0) prog.push(R(99, [R(99, [M, L])])); // thỉnh thoảng ép vượt 500 bước
      const grid = { size, walls };
      const want = interp(prog, startPos, grid);
      const got = run(prog, startPos, grid);
      if (want.capped) cappedSeen++;
      expect(got.final, `ca ${i}`).toEqual(want.final);
      expect(got.steps, `ca ${i}`).toBe(want.steps);
      expect(got.capped, `ca ${i}`).toBe(want.capped);
      expect(got.path.map((p) => [p.x, p.y, p.dir, ...(p.op ? [p.op] : [])]).slice(1), `ca ${i}`).toEqual(want.path.map((p) => [p.x, p.y, p.dir, ...(p.op ? [p.op] : [])]).slice(1));
      expect(got.path[0], `ca ${i}`).toMatchObject(startPos);
      expect(got.path).toHaveLength(got.steps + 1);
    }
    expect(cappedSeen).toBeGreaterThanOrEqual(10);
  });
});

// ---------- phiên 5 câu ----------
const finalOf = (s) => question(s).result.final;
const answerRight = (s, ms = 1000) => answer(s, finalOf(s).x, finalOf(s).y, ms);
const answerWrong = (s, ms = 1000) => answer(s, question(s).puzzle.start.x, question(s).puzzle.start.y, ms); // ô xuất phát: không phải ô cuối (CQ-04), không phải tường
// Chơi cả phiên: right(i) cho biết câu thứ i (từ 0) trả lời đúng hay sai.
function play(s, right, ms = 1000) {
  for (let i = 0; i < 5; i++) {
    s = right(i) ? answerRight(s, ms) : answerWrong(s, ms);
    if (isDone(s)) break;
    s = next(s);
  }
  return s;
}
const firstK = (k) => (i) => i < k;

describe('phiên 5 câu', () => {
  it('CQ-10: sessionSeeds trả 5 seed nguyên dương khác nhau, xác định theo base, base khác thì khác', () => {
    const seen = new Set();
    for (const base of [1, 2, 3, 7, 42, 100, 9999, 123456, 2147483647]) {
      const a = sessionSeeds(base);
      expect(a, `base ${base}`).toHaveLength(5);
      expect(new Set(a).size, `base ${base}`).toBe(5);
      for (const x of a) expect(Number.isInteger(x) && x > 0, `base ${base}: ${x}`).toBe(true);
      expect(sessionSeeds(base)).toEqual(a);
      seen.add(JSON.stringify(a));
    }
    expect(seen.size).toBe(9);
    const many = new Set(Array.from({ length: 50 }, (_, i) => JSON.stringify(sessionSeeds(i + 1))));
    expect(many.size).toBe(50);
  });

  it('CQ-10: câu thứ n của phiên dùng generateProgram(tier, sessionSeeds(base)[n - 1]), số thứ tự 1–5', () => {
    for (const tier of [1, 2, 3]) {
      for (const base of [5, 31]) {
        const seeds = sessionSeeds(base);
        let s = start(tier, base);
        for (let n = 1; n <= 5; n++) {
          const q = question(s);
          expect(q.number, `tầng ${tier} base ${base}`).toBe(n);
          expect(q.of).toBe(5);
          expect(q.puzzle, `tầng ${tier} base ${base} câu ${n}`).toEqual(generateProgram(tier, seeds[n - 1]));
          expect(q.result, `tầng ${tier} base ${base} câu ${n}`).toEqual(run(q.puzzle.program, q.puzzle.start, gridOf(q.puzzle)));
          s = answerRight(s);
          if (n < 5) s = next(s);
        }
      }
    }
  });

  it('CQ-11: answer ghi ô bé chọn, đúng khi bằng ô cuối của run; không sửa state cũ', () => {
    const s0 = start(2, 8);
    const before = JSON.stringify(s0);
    expect(feedback(s0)).toBeNull();
    const f = finalOf(s0);
    const ok = answer(s0, f.x, f.y, 2500);
    expect(JSON.stringify(s0)).toBe(before);
    expect(feedback(ok)).toMatchObject({ ok: true, x: f.x, y: f.y, final: f });
    const bad = answerWrong(s0);
    expect(feedback(bad)).toMatchObject({ ok: false, x: question(s0).puzzle.start.x, y: question(s0).puzzle.start.y, final: f });
    // Ô đúng vị trí nhưng khác hướng vẫn đúng: chỉ hỏi ô.
    expect(feedback(answer(s0, f.x, f.y)).ok).toBe(true);
  });

  it('CQ-11: ô ngoài lưới, ô tường hay đã trả lời rồi thì bị bỏ qua; chỉ câu đã trả lời mới sang câu kế', () => {
    const s = start(2, 8);
    const { size, walls } = question(s).puzzle;
    expect(walls.length).toBeGreaterThan(0);
    for (const [x, y] of [[-1, 0], [0, -1], [size, 0], [0, size], [0.5, 1], [NaN, 0], ['1', 1], [undefined, 0], [1, null]]) {
      expect(answer(s, x, y), JSON.stringify([x, y])).toBe(s);
    }
    for (const w of walls) expect(answer(s, w.x, w.y), `tường ${w.x},${w.y}`).toBe(s);
    expect(next(s)).toBe(s); // chưa trả lời thì không sang được
    expect(question(next(s)).number).toBe(1);
    const a = answerWrong(s);
    expect(answer(a, finalOf(s).x, finalOf(s).y)).toBe(a); // đã trả lời: không đổi ý
    expect(feedback(a).ok).toBe(false);
    expect(question(next(a)).number).toBe(2);
    expect(feedback(next(a))).toBeNull();
  });

  it('CQ-11: sau câu thứ 5 phiên kết thúc: isDone, next bị bỏ qua, answer bị bỏ qua', () => {
    let s = start(1, 3);
    for (let i = 0; i < 4; i++) {
      expect(isDone(s)).toBe(false);
      s = next(answerRight(s));
    }
    expect(question(s).number).toBe(5);
    expect(isDone(s)).toBe(false);
    s = answerRight(s);
    expect(isDone(s)).toBe(true);
    expect(next(s)).toBe(s);
    expect(answerWrong(s)).toBe(s);
    expect(question(s).number).toBe(5); // vẫn trả câu cuối
  });

  it('CQ-12: finish là null khi chưa xong; sao 0 khi ≤ 2 đúng, 1 khi 3, 2 khi 4, 3 khi 5', () => {
    expect(finish(start(1, 4))).toBeNull();
    expect(finish(answerRight(start(1, 4)))).toBeNull();
    let part = start(1, 4);
    for (let i = 0; i < 4; i++) part = next(answerRight(part));
    expect(finish(part)).toBeNull();
    const want = { 0: 0, 1: 0, 2: 0, 3: 1, 4: 2, 5: 3 };
    for (let k = 0; k <= 5; k++) {
      const fin = finish(play(start(2, 17), firstK(k)));
      expect(fin, `k=${k}`).toEqual({ correct: k, total: 5, stars: want[k] });
    }
    // Đúng ở câu nào không quan trọng, chỉ số lượng.
    expect(finish(play(start(3, 17), (i) => i % 2 === 0))).toEqual({ correct: 3, total: 5, stars: 1 });
    expect(finish(play(start(3, 17), (i) => i !== 0))).toEqual({ correct: 4, total: 5, stars: 2 });
  });
});

describe('mở tầng và lưu trên máy', () => {
  // Sửa ở giai đoạn Expert (spec expert-tier.md, EXP-01..04, EXP-19): `stars` bốn số, `unlocked` tối đa 4.
  const fresh = () => ({ unlocked: 1, stars: [0, 0, 0, 0] });
  const res = (correct) => ({ correct, total: 5, stars: correct <= 2 ? 0 : correct - 2 });

  it('CQ-13: ≥ 3 đúng ở tầng cao nhất đã mở thì mở tầng kế (tối đa 4); ≤ 2 đúng thì không đổi', () => {
    let p = afterSession(fresh(), 1, res(2));
    expect(p).toEqual({ unlocked: 1, stars: [0, 0, 0, 0] });
    p = afterSession(p, 1, res(3));
    expect(p).toEqual({ unlocked: 2, stars: [1, 0, 0, 0] });
    p = afterSession(p, 2, res(5));
    expect(p).toEqual({ unlocked: 3, stars: [1, 3, 0, 0] });
    p = afterSession(p, 3, res(4));
    expect(p).toEqual({ unlocked: 4, stars: [1, 3, 2, 0] });
    p = afterSession(p, 4, res(5));
    expect(p).toEqual({ unlocked: 4, stars: [1, 3, 2, 3] });
    expect(afterSession({ unlocked: 2, stars: [1, 0, 0, 0] }, 2, res(0))).toEqual({ unlocked: 2, stars: [1, 0, 0, 0] });
  });

  it('CQ-13: chơi tầng thấp hơn hay cao hơn tầng đã mở thì không đổi tầng; sao chỉ tăng; thuần', () => {
    const p0 = { unlocked: 2, stars: [2, 0, 0, 0] };
    const before = structuredClone(p0);
    expect(afterSession(p0, 1, res(5))).toEqual({ unlocked: 2, stars: [3, 0, 0, 0] });
    expect(afterSession(p0, 1, res(3))).toEqual({ unlocked: 2, stars: [2, 0, 0, 0] }); // 1 sao không hạ 2 sao
    expect(afterSession(p0, 3, res(5))).toEqual({ unlocked: 2, stars: [2, 0, 3, 0] }); // tầng cao hơn qua URL: sao tăng, tầng không nhảy
    expect(p0).toEqual(before);
    const top = { unlocked: 4, stars: [3, 2, 1, 1] };
    expect(afterSession(top, 4, res(1))).toEqual(top);
    expect(afterSession(top, 1, res(3)).unlocked).toBe(4);
  });

  it('CQ-14: lưu trong khóa kl_code_<profileId> theo hồ sơ, JSON { unlocked, stars }', () => {
    const st = memStorage();
    expect(loadProgress(st, KID_ID)).toEqual({ unlocked: 1, stars: [0, 0, 0, 0] });
    saveProgress(st, KID_ID, afterSession(loadProgress(st, KID_ID), 1, res(4)));
    expect([...st.map.keys()]).toEqual([`kl_code_${KID_ID}`]);
    expect(JSON.parse(st.map.get(`kl_code_${KID_ID}`))).toEqual({ unlocked: 2, stars: [2, 0, 0, 0] });
    expect(loadProgress(st, KID_ID)).toEqual({ unlocked: 2, stars: [2, 0, 0, 0] });
    expect(loadProgress(st, OTHER_ID)).toEqual({ unlocked: 1, stars: [0, 0, 0, 0] });
    saveProgress(st, OTHER_ID, afterSession(loadProgress(st, OTHER_ID), 1, res(5)));
    expect(loadProgress(st, KID_ID)).toEqual({ unlocked: 2, stars: [2, 0, 0, 0] });
    expect(loadProgress(st, OTHER_ID)).toEqual({ unlocked: 2, stars: [3, 0, 0, 0] });
  });

  it('CQ-14: giá trị hỏng, không phải JSON, không phải object, hay ngoài khoảng thì dùng tầng 1 và 0 sao; bộ nhớ bị chặn không ném lỗi', () => {
    const key = `kl_code_${KID_ID}`;
    const dflt = { unlocked: 1, stars: [0, 0, 0, 0] };
    for (const bad of ['not json{', '[]', '"x"', 'null', '123', 'true']) expect(loadProgress(memStorage({ [key]: bad }), KID_ID), bad).toEqual(dflt);
    const bads = [
      { unlocked: 5, stars: [0, 0, 0, 0] },
      { unlocked: 0, stars: [0, 0, 0, 0] },
      { unlocked: 1.5, stars: [0, 0, 0, 0] },
      { unlocked: '2', stars: [0, 0, 0, 0] },
      { unlocked: 2, stars: [0, 4, 0, 0] },
      { unlocked: 2, stars: [0, -1, 0, 0] },
      { unlocked: 2, stars: [0, 0] },
      { unlocked: 2, stars: [0, 0, 0, 0, 0] },
      { unlocked: 2, stars: [0, 1.5, 0, 0] },
      { unlocked: 2, stars: ['1', 0, 0, 0] },
      { unlocked: 2, stars: 'abc' },
      { unlocked: 2 },
      { stars: [1, 1, 1, 1] },
    ];
    for (const b of bads) expect(loadProgress(memStorage({ [key]: JSON.stringify(b) }), KID_ID), JSON.stringify(b)).toEqual(dflt);
    expect(loadProgress(memStorage({ [key]: JSON.stringify({ unlocked: 3, stars: [3, 0, 2, 0] }) }), KID_ID)).toEqual({ unlocked: 3, stars: [3, 0, 2, 0] });
    const throwing = { getItem: () => null, setItem: () => { throw new Error('QuotaExceededError'); } };
    expect(() => saveProgress(throwing, KID_ID, { unlocked: 2, stars: [1, 0, 0, 0] })).not.toThrow();
    const blockedRead = { getItem: () => { throw new Error('SecurityError'); }, setItem: () => {} };
    expect(loadProgress(blockedRead, KID_ID)).toEqual(dflt);
  });
});

describe('ghi kết quả', () => {
  it('CQ-15: mỗi câu đã trả lời một kết quả đủ 11 trường, đúng skill/template theo tầng, params { x, y, n }', () => {
    for (const [tier, skill] of [[1, 'code.basic'], [2, 'code.loop'], [3, 'code.cond']]) {
      let s = start(tier, 14);
      const first = question(s);
      expect(toAttempts(s), 'chưa trả lời câu nào').toEqual([]);
      s = answerRight(s, 2500);
      const one = toAttempts(s);
      expect(one).toHaveLength(1);
      s = next(s);
      s = answerWrong(s, 4100);
      s = next(s);
      s = answerRight(s, 0);
      const list = toAttempts(s);
      expect(list).toHaveLength(3); // câu chưa trả lời thì chưa có
      const f1 = run(first.puzzle.program, first.puzzle.start, gridOf(first.puzzle)).final;
      expect(Object.keys(list[0]).sort()).toEqual(['answer', 'correct', 'error_code', 'game', 'hint_used', 'params', 'skill', 'step', 'template', 'tier', 'time_ms']);
      expect(list[0]).toMatchObject({
        game: 'code',
        skill,
        template: `code.t${tier}`,
        tier,
        params: { x: f1.x, y: f1.y, n: 1 },
        answer: `${f1.x},${f1.y}`,
        correct: true,
        error_code: null,
        step: null,
        time_ms: 2500,
        hint_used: false,
      });
      expect(Object.keys(list[0].params).sort()).toEqual(['n', 'x', 'y']);
      const st2 = generateProgram(tier, sessionSeeds(14)[1]).start;
      expect(list[1]).toMatchObject({ params: { x: st2.x, y: st2.y, n: 2 }, answer: `${st2.x},${st2.y}`, correct: false, time_ms: 4100, hint_used: false });
      expect(list.map((a) => a.params.n)).toEqual([1, 2, 3]);
      expect(list[2].time_ms).toBe(0);
    }
  });

  it('CQ-15: phiên đủ 5 câu cho đúng 5 kết quả; answer tối đa 40 ký tự, x, y trong 0–6; thời gian kẹp 0–3600000', () => {
    const s = play(start(3, 21), (i) => i % 2 === 0, 99999999);
    const list = toAttempts(s);
    expect(list).toHaveLength(5);
    expect(list.map((a) => a.correct)).toEqual([true, false, true, false, true]);
    for (const a of list) {
      expect(a.answer.length).toBeLessThanOrEqual(40);
      expect(a.answer).toMatch(/^[0-6],[0-6]$/);
      expect(a.params.x).toBeGreaterThanOrEqual(0);
      expect(a.params.x).toBeLessThanOrEqual(6);
      expect(a.params.y).toBeGreaterThanOrEqual(0);
      expect(a.params.y).toBeLessThanOrEqual(6);
      expect(a.time_ms).toBe(3600000);
    }
    for (const bad of [-5, NaN]) expect(toAttempts(answerRight(start(1, 2), bad))[0].time_ms, String(bad)).toBe(0);
    expect(Number.isInteger(toAttempts(answerRight(start(1, 2), 1234.6))[0].time_ms)).toBe(true);
    const s0 = start(1, 2);
    expect(toAttempts(answer(s0, finalOf(s0).x, finalOf(s0).y))[0].time_ms).toBe(0); // mặc định 0
  });

  it('CQ-15: kết quả hợp lệ theo PRG-02 (qua handleAttempts), không chứa mã hồ sơ hay chữ của chương trình', async () => {
    const f = mockFetch(() => new Response(null, { status: 201 }));
    const s = play(start(3, 33), (i) => i !== 1);
    const list = toAttempts(s);
    expect(list).toHaveLength(5);
    const cookie = `kl_kid=${await signKid(FAKE_ENV, KID_ID)}`;
    const res = await handleAttempts(req('/api/attempts', { method: 'POST', body: { attempts: list }, cookie }), FAKE_ENV);
    expect(res.status).toBe(200);
    const insert = f.mock.calls.find(([url, init]) => url.endsWith('/rest/v1/kid_attempts') && init.method === 'POST');
    const rows = JSON.parse(insert[1].body);
    expect(rows).toHaveLength(5);
    expect(rows.every((r) => r.game === 'code' && r.skill === 'code.cond' && r.profile_id === KID_ID)).toBe(true);
    const sent = JSON.stringify(list);
    expect(sent).not.toMatch(/profile/i);
    for (const line of renderProgram(question(start(3, 33)).puzzle.program).filter((l) => /[a-z]/.test(l))) expect(sent).not.toContain(line.trim());
  });
});
