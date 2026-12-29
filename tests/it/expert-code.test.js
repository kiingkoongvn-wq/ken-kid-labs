// EXP-15..19: Code Quest tầng 4 (lưới 7×7, chương trình 10–22 lệnh, repeat lồng ba cấp, if lồng nhau), phiên, mở tầng, kết quả.
//
// Hợp đồng cho implementer (lib/game/codequest.ts):
//   generateProgram(4, seed) => { tier: 4, seed, size: 7, walls (5–8), start, program }; tier ngoài 1–4 ném lỗi.
//     Chỉ các nút move/left/right/repeat(n 2–4)/if{then,else}; khối con không rỗng; repeat lồng tối đa 3 (kể cả if xen giữa), if lồng tối đa 2.
//     Tầng 1, 2, 3 KHÔNG đổi (cùng (tier, seed) ra đúng chương trình như trước: bản băm cố định bên dưới); tầng 3 vẫn không có if trong if.
//   run, renderProgram: không đổi hành vi (chỉ phải đúng với khối lồng sâu hơn).
//   start(4, base): 5 câu generateProgram(4, sessionSeeds(base)[n - 1]).
//   afterSession(progress, 3, { correct >= 3 }) khi unlocked 3 thì unlocked 4; sao tầng 4 ở stars[3].
//   toAttempts tầng 4: tier 4, skill `code.expert`, template `code.t4`, params { x, y, n }, answer "x,y".
import { describe, it, expect } from 'vitest';
import { createHash } from 'node:crypto';
import {
  generateProgram, run, renderProgram, sessionSeeds, start, question, answer, next, isDone, finish,
  loadProgress, saveProgress, afterSession, toAttempts,
} from '../../lib/game/codequest.ts';
import { FAKE_ENV, KID_ID, OTHER_ID, mockFetch, req } from '../helpers/fake.js';
import { handleAttempts } from '../../lib/server/progress.ts';
import { signKid } from '../../lib/server/profiles.ts';

const memStorage = (init = {}) => {
  const m = new Map(Object.entries(init));
  return { map: m, getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
};

// ---------- trình thông dịch độc lập trong test ----------
const DELTA = { N: [0, -1], E: [1, 0], S: [0, 1], W: [-1, 0] };
const TURN_L = { N: 'W', W: 'S', S: 'E', E: 'N' };
const TURN_R = { N: 'E', E: 'S', S: 'W', W: 'N' };
function interp(program, startPos, grid) {
  const walls = new Set(grid.walls.map((w) => `${w.x},${w.y}`));
  let { x, y, dir } = startPos;
  let steps = 0;
  let capped = false;
  const blocked = () => {
    const nx = x + DELTA[dir][0];
    const ny = y + DELTA[dir][1];
    return nx < 0 || ny < 0 || nx >= grid.size || ny >= grid.size || walls.has(`${nx},${ny}`);
  };
  const exec = (nodes) => {
    for (const nd of nodes) {
      if (capped) return;
      if (nd.op === 'repeat') for (let i = 0; i < nd.n && !capped; i++) exec(nd.body);
      else if (nd.op === 'if') exec(blocked() ? nd.then : nd.else);
      else {
        if (steps >= 500) {
          capped = true;
          return;
        }
        steps++;
        if (nd.op === 'move') {
          if (!blocked()) {
            x += DELTA[dir][0];
            y += DELTA[dir][1];
          }
        } else if (nd.op === 'left') dir = TURN_L[dir];
        else dir = TURN_R[dir];
      }
    }
  };
  exec(program);
  return { final: { x, y, dir }, steps, capped };
}
const count = (nodes) => nodes.reduce((a, n) => a + 1 + (n.op === 'repeat' ? count(n.body) : n.op === 'if' ? count(n.then) + count(n.else) : 0), 0);
const all = (nodes) => nodes.flatMap((n) => [n, ...(n.op === 'repeat' ? all(n.body) : n.op === 'if' ? [...all(n.then), ...all(n.else)] : [])]);
const kids = (n) => (n.op === 'repeat' ? [n.body] : n.op === 'if' ? [n.then, n.else] : []);
// Độ sâu lồng sâu nhất của một loại nút trên một nhánh (nút khác xen giữa không tính cấp).
const depthOf = (nodes, op) => Math.max(0, ...nodes.map((n) => (n.op === op ? 1 : 0) + Math.max(0, ...kids(n).map((b) => depthOf(b, op)))));
// Số cấp điều khiển (repeat hoặc if) lồng sâu nhất.
const ctlDepth = (nodes) => Math.max(0, ...nodes.map((n) => (n.op === 'repeat' || n.op === 'if' ? 1 : 0) + Math.max(0, ...kids(n).map(ctlDepth))));

const R = (n, body) => ({ op: 'repeat', n, body });
const M = { op: 'move' };
const L = { op: 'left' };
const Rt = { op: 'right' };
const IF = (t, e) => ({ op: 'if', then: t, else: e });
const g7 = (walls = []) => ({ size: 7, walls });

describe('bộ sinh Code tầng 4', () => {
  it('EXP-15: generateProgram(4, seed) trả đúng cấu trúc: size 7, 5–8 tường khác nhau trong lưới, start hợp lệ không phải tường, 10–22 lệnh (seed 1–200)', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const g = generateProgram(4, seed);
      const where = `seed ${seed}`;
      for (const k of ['tier', 'seed', 'size', 'walls', 'start', 'program']) expect(g, `${where}: ${k}`).toHaveProperty(k);
      expect(g.tier, where).toBe(4);
      expect(g.seed, where).toBe(seed);
      expect(g.size, where).toBe(7);
      expect(g.walls.length, where).toBeGreaterThanOrEqual(5);
      expect(g.walls.length, where).toBeLessThanOrEqual(8);
      const keys = g.walls.map((w) => `${w.x},${w.y}`);
      expect(new Set(keys).size, where).toBe(keys.length);
      for (const w of g.walls) {
        expect(Number.isInteger(w.x) && Number.isInteger(w.y), where).toBe(true);
        expect(w.x >= 0 && w.x < 7 && w.y >= 0 && w.y < 7, `${where}: tường ${keys}`).toBe(true);
      }
      const s = g.start;
      expect(Number.isInteger(s.x) && Number.isInteger(s.y), where).toBe(true);
      expect(s.x >= 0 && s.x < 7 && s.y >= 0 && s.y < 7, `${where}: start`).toBe(true);
      expect(keys, where).not.toContain(`${s.x},${s.y}`);
      expect(['N', 'E', 'S', 'W'], where).toContain(s.dir);
      const n = count(g.program);
      expect(n, `${where}: số lệnh`).toBeGreaterThanOrEqual(10);
      expect(n, `${where}: số lệnh`).toBeLessThanOrEqual(22);
    }
  });

  it('EXP-15: tier ngoài 1–4 hay seed không phải số nguyên dương thì ném lỗi; tier 4 hợp lệ không ném', () => {
    expect(() => generateProgram(4, 5)).not.toThrow();
    for (const tier of [0, 5, -1, 1.5, NaN, '4', null, undefined]) expect(() => generateProgram(tier, 5), `tier ${String(tier)}`).toThrow();
    for (const seed of [0, -3, 1.5, NaN, Infinity, '5', null, undefined]) expect(() => generateProgram(4, seed), `seed ${String(seed)}`).toThrow();
  });

  it('EXP-15: tầng 1, 2, 3 không đổi: cùng (tier, seed) ra đúng chương trình như trước (bản băm tính từ bản chưa sửa)', () => {
    expect(generateProgram(4, 1).tier).toBe(4); // điều kiện để phép thử có nghĩa trong giai đoạn đỏ
    const SEEDS = [1, 2, 7, 42, 99, 1234, 20015];
    const GOLD = {
      1: ['06967d204b4860f7', 'b0a1ff585293d494', 'ead97258bfeb3599', '560e491f68874b08', '0cabcc070e6438e5', '1c0323e78938123f', 'afd0d6faad78756d'],
      2: ['9e5f2e9714b363a3', '9409e728bf8d3a83', '32264975297b1e0a', 'f93626422d8456f1', 'ee206bfdb92d36da', '0af5cb33bd397c61', '46f4471c8bbc57bc'],
      3: ['6b9aaf0cca57f8ca', '34761b676c6b6129', '658ce2180f71184e', '73815a1a475406ad', '132f9dde5a468192', 'a32e8a094434eb19', '8e3b2399768a9fe2'],
    };
    for (const tier of [1, 2, 3]) {
      const got = SEEDS.map((s) => createHash('sha256').update(JSON.stringify(generateProgram(tier, s))).digest('hex').slice(0, 16));
      expect(got, `tầng ${tier}`).toEqual(GOLD[tier]);
    }
  });

  it('EXP-15: tầng 3 vẫn không có if lồng trong if (seed 1–200)', () => {
    expect(generateProgram(4, 1).tier).toBe(4);
    for (let seed = 1; seed <= 200; seed++) expect(depthOf(generateProgram(3, seed).program, 'if'), `tầng 3 seed ${seed}`).toBeLessThanOrEqual(1);
  });

  it('EXP-16: chỉ dùng nút hợp lệ (move, left, right, repeat n 2–4, if then/else), khối con không rỗng, đúng khóa của từng nút (seed 1–200)', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const { program } = generateProgram(4, seed);
      const where = `seed ${seed}`;
      for (const nd of all(program)) {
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
    }
  });

  it('EXP-16: repeat lồng tối đa 3 cấp (if xen giữa vẫn tính), if lồng tối đa 2 cấp; có repeat, có if, và ít nhất một khối điều khiển nằm trong khối điều khiển khác', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const { program } = generateProgram(4, seed);
      const where = `seed ${seed}`;
      const ops = new Set(all(program).map((n) => n.op));
      expect(ops.has('repeat'), `${where}: có repeat`).toBe(true);
      expect(ops.has('if'), `${where}: có if`).toBe(true);
      expect(depthOf(program, 'repeat'), `${where}: repeat lồng`).toBeLessThanOrEqual(3);
      expect(depthOf(program, 'if'), `${where}: if lồng`).toBeLessThanOrEqual(2);
      expect(ctlDepth(program), `${where}: có khối điều khiển trong khối điều khiển`).toBeGreaterThanOrEqual(2);
    }
  });

  it('EXP-16: với seed 1–50, ít nhất 10 chương trình có repeat lồng ba cấp hoặc if lồng trong if', () => {
    let hard = 0;
    for (let seed = 1; seed <= 50; seed++) {
      const { program } = generateProgram(4, seed);
      if (depthOf(program, 'repeat') === 3 || depthOf(program, 'if') === 2) hard++;
    }
    expect(hard).toBeGreaterThanOrEqual(10);
  });

  it('EXP-18: cùng (tier, seed) cho cùng kết quả (so sánh sâu); seed 1–50 cho ít nhất 40 chương trình khác nhau (so sánh JSON)', () => {
    expect(generateProgram(4, 99)).toEqual(generateProgram(4, 99));
    expect(JSON.stringify(generateProgram(4, 12345))).toBe(JSON.stringify(generateProgram(4, 12345)));
    const set = new Set(Array.from({ length: 50 }, (_, i) => JSON.stringify(generateProgram(4, i + 1))));
    expect(set.size).toBeGreaterThanOrEqual(40);
  });

  it('EXP-18: seed 1–200: ô cuối khác ô xuất phát, không phải tường, trong lưới, không quá 200 bước, capped false (đối chiếu trình thông dịch độc lập)', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const g = generateProgram(4, seed);
      const where = `seed ${seed}`;
      const out = run(g.program, g.start, { size: g.size, walls: g.walls });
      const mine = interp(g.program, g.start, g);
      expect(out.final, where).toEqual(mine.final);
      expect(out.steps, where).toBe(mine.steps);
      expect(out.capped, where).toBe(false);
      expect(out.steps, where).toBeLessThanOrEqual(200);
      expect(`${out.final.x},${out.final.y}`, `${where}: ô cuối khác ô xuất phát`).not.toBe(`${g.start.x},${g.start.y}`);
      expect(g.walls.some((w) => w.x === out.final.x && w.y === out.final.y), `${where}: ô cuối là tường`).toBe(false);
      expect(out.final.x >= 0 && out.final.x < 7 && out.final.y >= 0 && out.final.y < 7, where).toBe(true);
    }
  });
});

describe('trình thông dịch với khối lồng sâu', () => {
  it('EXP-17: repeat ba cấp: final, path (steps + 1 phần tử) và steps khớp kết quả tính tay', () => {
    // Bắt đầu (3,3) hướng N: [2 move N, phải, 2 move E, phải, trái] rồi lặp: tính tay → (6,3) hướng S, 14 bước.
    const prog = [R(2, [R(2, [R(2, [M]), Rt]), L])];
    const o = run(prog, { x: 3, y: 3, dir: 'N' }, g7());
    expect(o.final).toEqual({ x: 6, y: 3, dir: 'S' });
    expect(o.steps).toBe(14);
    expect(o.capped).toBe(false);
    expect(o.path).toHaveLength(o.steps + 1);
    expect(o.path[0]).toMatchObject({ x: 3, y: 3, dir: 'N' });
    expect(o.path[1]).toMatchObject({ x: 3, y: 2, dir: 'N', op: 'move' });
    expect(o.path[2]).toMatchObject({ x: 3, y: 1, dir: 'N', op: 'move' });
    expect(o.path[3]).toMatchObject({ x: 3, y: 1, dir: 'E', op: 'right' });
    expect(o.path.at(-1)).toMatchObject({ x: 6, y: 3, dir: 'S', op: 'left' });
    expect(interp(prog, { x: 3, y: 3, dir: 'N' }, g7()).final).toEqual(o.final);
  });

  it('EXP-17: if lồng trong if bên trong repeat: điều kiện if wall ahead được tính lại mỗi lần chạy (CQ-08)', () => {
    // Tường (3,0) và (5,1); bắt đầu (3,2) hướng N. Tính tay:
    // lần 1: phía trước (3,1) trống → else: move → (3,1). lần 2: phía trước (3,0) là tường → then: phải (E); if trong: (4,1) trống → else: move → (4,1).
    // lần 3: phía trước (5,1) là tường → then: phải (S); if trong: (4,2) trống → else: move → (4,2). Cuối (4,2) hướng S, 5 bước.
    const prog = [R(3, [IF([Rt, IF([L], [M])], [M])])];
    const o = run(prog, { x: 3, y: 2, dir: 'N' }, g7([{ x: 3, y: 0 }, { x: 5, y: 1 }]));
    expect(o.final).toEqual({ x: 4, y: 2, dir: 'S' });
    expect(o.steps).toBe(5);
    expect(o.path).toHaveLength(6);
    expect(o.path.map((p) => p.op).slice(1)).toEqual(['move', 'right', 'move', 'right', 'move']);
  });

  it('EXP-17: nhánh then của if trong if được chạy khi cả hai điều kiện cùng đúng; ngoài lưới cũng là tường', () => {
    // Tường (3,0), bắt đầu (2,0) hướng E: lần 1 phía trước là tường → then ngoài, then trong: trái → N. Lần 2 phía trước ngoài lưới → trái → W.
    const prog = [R(2, [IF([IF([L], [M])], [Rt])])];
    const o = run(prog, { x: 2, y: 0, dir: 'E' }, g7([{ x: 3, y: 0 }]));
    expect(o.final).toEqual({ x: 2, y: 0, dir: 'W' });
    expect(o.steps).toBe(2);
    expect(o.path).toHaveLength(3);
    // Cùng chương trình, bắt đầu (2,3) hướng N: không tường thì lần 1 phía trước trống → phải (E), lần 2 trống → phải (S): cuối (2,3) hướng S.
    expect(run(prog, { x: 2, y: 3, dir: 'N' }, g7()).final).toEqual({ x: 2, y: 3, dir: 'S' });
    // Có tường (2,2): lần 1 bị chặn → then, if trong cũng chặn → trái (W); lần 2 phía trước (1,3) trống → phải (N): cuối (2,3) hướng N.
    expect(run(prog, { x: 2, y: 3, dir: 'N' }, g7([{ x: 2, y: 2 }])).final).toEqual({ x: 2, y: 3, dir: 'N' });
  });

  it('EXP-17: renderProgram thụt lề 2 khoảng trắng mỗi cấp tới ít nhất 5 cấp, mỗi } ngang hàng dòng mở khối; chương trình tầng 4 sinh ra cũng đúng', () => {
    const deep = [R(2, [R(2, [R(2, [IF([IF([M], [L])], [Rt])])])])];
    expect(renderProgram(deep)).toEqual([
      'repeat 2 times {',
      '  repeat 2 times {',
      '    repeat 2 times {',
      '      if wall ahead {',
      '        if wall ahead {',
      '          move',
      '        } else {',
      '          turn left',
      '        }',
      '      } else {',
      '        turn right',
      '      }',
      '    }',
      '  }',
      '}',
    ]);
    let maxIndent = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const { program } = generateProgram(4, seed);
      const lines = renderProgram(program);
      const want = all(program).reduce((a, n) => a + (n.op === 'repeat' ? 2 : n.op === 'if' ? 3 : 1), 0);
      expect(lines.length, `seed ${seed}`).toBe(want);
      let depth = 0;
      for (const line of lines) {
        const indent = line.length - line.trimStart().length;
        const t = line.trim();
        expect(line, `seed ${seed}`).toBe(line.trimEnd());
        if (t === '}' || t.startsWith('} else')) depth--;
        expect(indent, `seed ${seed}: ${line}`).toBe(depth * 2);
        if (t.endsWith('{')) depth++;
        maxIndent = Math.max(maxIndent, indent);
      }
      expect(depth, `seed ${seed}`).toBe(0);
    }
    expect(maxIndent, 'có chương trình tầng 4 thụt lề ít nhất 3 cấp').toBeGreaterThanOrEqual(6);
  });

  it('EXP-17: vượt 500 bước vẫn dừng với capped: true và đúng 500 bước, kể cả khi lồng ba cấp (CQ-09)', () => {
    const body = [M, L, Rt, M, L, Rt, M, Rt];
    const o = run([R(4, [R(4, [R(4, body)])])], { x: 3, y: 3, dir: 'N' }, g7());
    expect(o.capped).toBe(true);
    expect(o.steps).toBe(500);
    expect(o.path).toHaveLength(501);
    const exactly = run([R(2, [R(2, [R(2, [M, L, Rt, M, L, Rt, M, Rt, M, L, Rt, M, L, Rt, M, Rt, M, L, Rt, M, L, Rt, M, Rt, M, L, Rt, M, L, Rt, M, Rt])])])], { x: 3, y: 3, dir: 'N' }, g7());
    expect(exactly.steps).toBe(256);
    expect(exactly.capped).toBe(false);
    expect(generateProgram(4, 3).tier).toBe(4); // điều kiện để phép thử có nghĩa trong giai đoạn đỏ
  });
});

// ---------- phiên, tiến độ, kết quả ----------
const finalOf = (s) => {
  const { puzzle, result } = question(s);
  void puzzle;
  return result.final;
};
const answerRight = (s, ms = 0) => answer(s, finalOf(s).x, finalOf(s).y, ms);
const answerWrong = (s, ms = 0) => {
  const { puzzle } = question(s);
  const f = finalOf(s);
  for (let y = 0; y < puzzle.size; y++) for (let x = 0; x < puzzle.size; x++) {
    if ((x !== f.x || y !== f.y) && !puzzle.walls.some((w) => w.x === x && w.y === y)) return answer(s, x, y, ms);
  }
  throw new Error('không có ô sai');
};
function play(s, ok, ms = 0) {
  for (let i = 0; i < 5; i++) {
    s = ok(i) ? answerRight(s, ms) : answerWrong(s, ms);
    if (i < 4) s = next(s);
  }
  return s;
}

describe('phiên Code tầng 4', () => {
  it('EXP-19: start(4, base) dựng 5 câu bằng generateProgram(4, sessionSeeds(base)[n - 1]) và run của chúng', () => {
    for (const base of [5, 31]) {
      const seeds = sessionSeeds(base);
      let s = start(4, base);
      for (let n = 1; n <= 5; n++) {
        const q = question(s);
        expect(q.number, `base ${base}`).toBe(n);
        expect(q.of).toBe(5);
        expect(q.puzzle, `base ${base} câu ${n}`).toEqual(generateProgram(4, seeds[n - 1]));
        expect(q.puzzle.tier).toBe(4);
        expect(q.result, `base ${base} câu ${n}`).toEqual(run(q.puzzle.program, q.puzzle.start, { size: q.puzzle.size, walls: q.puzzle.walls }));
        s = answerRight(s);
        if (n < 5) s = next(s);
      }
      expect(isDone(s)).toBe(true);
    }
  });

  it('EXP-19: finish của phiên tầng 4: sao 0 khi ≤ 2 đúng, 1 khi 3, 2 khi 4, 3 khi 5', () => {
    for (const [k, stars] of [[0, 0], [2, 0], [3, 1], [4, 2], [5, 3]]) {
      expect(finish(play(start(4, 17), (i) => i < k)), `k=${k}`).toEqual({ correct: k, total: 5, stars });
    }
  });
});

describe('mở tầng 4 và lưu trên máy (Code)', () => {
  const res = (correct) => ({ correct, total: 5, stars: correct <= 2 ? 0 : correct - 2 });
  const DFLT = { unlocked: 1, stars: [0, 0, 0, 0] };
  const key = `kl_code_${KID_ID}`;

  it('EXP-19: afterSession(progress, 3, …) với correct ≥ 3 khi unlocked 3 thì unlocked thành 4 (tối đa 4); correct ≤ 2 hay chơi tầng thấp hơn thì không đổi', () => {
    const p = { unlocked: 3, stars: [3, 2, 0, 0] };
    expect(afterSession(p, 3, res(3))).toEqual({ unlocked: 4, stars: [3, 2, 1, 0] });
    expect(afterSession(p, 3, res(5))).toEqual({ unlocked: 4, stars: [3, 2, 3, 0] });
    expect(afterSession(p, 3, res(2))).toEqual({ unlocked: 3, stars: [3, 2, 0, 0] });
    expect(afterSession(p, 2, res(5)).unlocked).toBe(3);
    expect(afterSession(p, 1, res(5)).unlocked).toBe(3);
    expect(afterSession({ unlocked: 4, stars: [3, 2, 1, 0] }, 4, res(5))).toEqual({ unlocked: 4, stars: [3, 2, 1, 3] });
    expect(afterSession({ unlocked: 4, stars: [3, 2, 1, 0] }, 3, res(5)).unlocked).toBe(4);
  });

  it('EXP-19: sao tầng 4 ở stars[3], chỉ tăng; tầng 4 qua URL khi chưa mở thì sao tăng nhưng không nhảy tầng; thuần', () => {
    const p0 = { unlocked: 4, stars: [1, 1, 1, 2] };
    const before = structuredClone(p0);
    expect(afterSession(p0, 4, res(3)).stars).toEqual([1, 1, 1, 2]);
    expect(afterSession(p0, 4, res(5)).stars).toEqual([1, 1, 1, 3]);
    expect(p0).toEqual(before);
    expect(afterSession({ unlocked: 2, stars: [3, 0, 0, 0] }, 4, res(5))).toEqual({ unlocked: 2, stars: [3, 0, 0, 3] });
  });

  it('EXP-19: kl_code_<profileId> lưu { unlocked: 1–4, stars: [4 số] }; bản cũ 3 sao đọc được; hỏng thì mặc định; chặn bộ nhớ không ném lỗi', () => {
    const st = memStorage();
    expect(loadProgress(st, KID_ID)).toEqual(DFLT);
    saveProgress(st, KID_ID, afterSession({ unlocked: 3, stars: [3, 2, 0, 0] }, 3, res(4)));
    expect(JSON.parse(st.map.get(key))).toEqual({ unlocked: 4, stars: [3, 2, 2, 0] });
    expect(loadProgress(st, OTHER_ID)).toEqual(DFLT);
    expect(loadProgress(memStorage({ [key]: JSON.stringify({ unlocked: 3, stars: [3, 2, 1] }) }), KID_ID)).toEqual({ unlocked: 3, stars: [3, 2, 1, 0] });
    for (const bad of ['not json{', 'null', JSON.stringify({ unlocked: 5, stars: [0, 0, 0, 0] }), JSON.stringify({ unlocked: 2, stars: [0, 0] }), JSON.stringify({ unlocked: 2, stars: [0, -1, 0, 0] })]) {
      expect(loadProgress(memStorage({ [key]: bad }), KID_ID), bad).toEqual(DFLT);
    }
    const throwing = { getItem: () => null, setItem: () => { throw new Error('QuotaExceededError'); } };
    expect(() => saveProgress(throwing, KID_ID, { unlocked: 2, stars: [1, 0, 0, 0] })).not.toThrow();
    expect(loadProgress({ getItem: () => { throw new Error('x'); }, setItem: () => {} }, KID_ID)).toEqual(DFLT);
  });
});

describe('kết quả Code tầng 4', () => {
  it('EXP-19: mỗi câu tầng 4 một kết quả đủ 11 trường: tier 4, skill code.expert, template code.t4, params { x, y, n }, answer "x,y", x và y trong 0–6', () => {
    let s = start(4, 14);
    const first = question(s);
    expect(toAttempts(s)).toEqual([]);
    s = answerRight(s, 2500);
    s = next(s);
    s = answerWrong(s, 4100);
    s = next(s);
    s = answerRight(s, 0);
    const list = toAttempts(s);
    expect(list).toHaveLength(3);
    const f1 = run(first.puzzle.program, first.puzzle.start, { size: 7, walls: first.puzzle.walls }).final;
    expect(Object.keys(list[0]).sort()).toEqual(['answer', 'correct', 'error_code', 'game', 'hint_used', 'params', 'skill', 'step', 'template', 'tier', 'time_ms']);
    expect(list[0]).toMatchObject({ game: 'code', skill: 'code.expert', template: 'code.t4', tier: 4, params: { x: f1.x, y: f1.y, n: 1 }, answer: `${f1.x},${f1.y}`, correct: true, error_code: null, step: null, time_ms: 2500, hint_used: false });
    expect(Object.keys(list[0].params).sort()).toEqual(['n', 'x', 'y']);
    expect(list[1]).toMatchObject({ skill: 'code.expert', template: 'code.t4', tier: 4, correct: false, time_ms: 4100, params: { n: 2 } });
    for (const a of list) {
      expect(a.answer).toMatch(/^[0-6],[0-6]$/);
      expect(a.answer.length).toBeLessThanOrEqual(40);
      expect(a.params.x).toBeGreaterThanOrEqual(0);
      expect(a.params.x).toBeLessThanOrEqual(6);
      expect(a.params.y).toBeGreaterThanOrEqual(0);
      expect(a.params.y).toBeLessThanOrEqual(6);
    }
  });

  it('EXP-19: phiên đủ 5 câu tầng 4 hợp lệ theo PRG-02 (tier 4 được nhận); Supabase nhận 5 dòng tier 4; không chứa mã hồ sơ hay chữ chương trình', async () => {
    const f = mockFetch(() => new Response(null, { status: 201 }));
    const s = play(start(4, 33), (i) => i !== 1);
    const list = toAttempts(s);
    expect(list).toHaveLength(5);
    const cookie = `kl_kid=${await signKid(FAKE_ENV, KID_ID)}`;
    const res = await handleAttempts(req('/api/attempts', { method: 'POST', body: { attempts: list }, cookie }), FAKE_ENV);
    expect(res.status).toBe(200);
    const insert = f.mock.calls.find(([url, init]) => url.endsWith('/rest/v1/kid_attempts') && init.method === 'POST');
    const rows = JSON.parse(insert[1].body);
    expect(rows).toHaveLength(5);
    expect(rows.every((r) => r.game === 'code' && r.skill === 'code.expert' && r.template === 'code.t4' && r.tier === 4 && r.profile_id === KID_ID)).toBe(true);
    const sent = JSON.stringify(list);
    expect(sent).not.toMatch(/profile/i);
    for (const line of renderProgram(question(start(4, 33)).puzzle.program).filter((l) => /[a-z]/.test(l))) expect(sent).not.toContain(line.trim());
  });
});
