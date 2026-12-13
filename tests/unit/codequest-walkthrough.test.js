// CQ-26: walkthrough(start, result) trả các dòng hướng dẫn từng bước robot đi (lib/game/codequest.ts).
import { describe, test, expect } from 'vitest';
import { generateProgram, run, walkthrough } from '../../lib/game/codequest.ts';

const WORD = { N: 'north', E: 'east', S: 'south', W: 'west' };
const at = (p) => `row ${p.y + 1}, column ${p.x + 1}, facing ${WORD[p.dir]}`;
const OPS = { move: 'move', left: 'turn left', right: 'turn right' };

describe('CQ-26: walkthrough', () => {
  test('CQ-26: chương trình không lệnh nào chỉ có dòng đầu và dòng cuối', () => {
    const start = { x: 1, y: 2, dir: 'E' };
    const r = run([], start, { size: 5, walls: [] });
    expect(walkthrough(start, r)).toEqual([`Start: ${at(start)}`, `Ends at ${at(start)}`]);
  });

  test('CQ-26: mỗi lệnh một dòng đánh số kèm vị trí sau lệnh; move bị tường hay mép lưới chặn ghi blocked', () => {
    const start = { x: 0, y: 0, dir: 'N' };
    const prog = [{ op: 'move' }, { op: 'right' }, { op: 'move' }, { op: 'move' }];
    const grid = { size: 5, walls: [{ x: 2, y: 0 }] };
    const r = run(prog, start, grid);
    expect(r.final).toEqual({ x: 1, y: 0, dir: 'E' });
    expect(walkthrough(start, r)).toEqual([
      'Start: row 1, column 1, facing north',
      '1. move: blocked, stays at row 1, column 1, facing north',
      '2. turn right: row 1, column 1, facing east',
      '3. move: row 1, column 2, facing east',
      '4. move: blocked, stays at row 1, column 2, facing east',
      'Ends at row 1, column 2, facing east',
    ]);
  });

  test.each([1, 2, 3, 4])('CQ-26: tầng %i: khớp path của run cho nhiều seed', (tier) => {
    for (const seed of [1, 7, 42, 1234, 99999]) {
      const p = generateProgram(tier, seed);
      const r = run(p.program, p.start, { size: p.size, walls: p.walls });
      const lines = walkthrough(p.start, r);
      expect(lines).toHaveLength(r.steps + 2);
      expect(lines[0]).toBe(`Start: ${at(p.start)}`);
      expect(lines.at(-1)).toBe(`Ends at ${at(r.final)}`);
      for (let k = 1; k <= r.steps; k++) {
        const a = r.path[k - 1];
        const b = r.path[k];
        const blocked = b.op === 'move' && a.x === b.x && a.y === b.y;
        expect(lines[k]).toBe(blocked ? `${k}. move: blocked, stays at ${at(b)}` : `${k}. ${OPS[b.op]}: ${at(b)}`);
      }
    }
  });
});
