// BST-01..08: logic thuần của hiệu ứng động viên.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { initialBoost, nextBoost, isHard, BOOST_LINES } from '../../lib/game/boost.ts';

const run = (answers) => {
  let s = initialBoost();
  const out = [];
  for (const a of answers) {
    const r = nextBoost(s, a);
    s = r.state;
    out.push(r.boost);
  }
  return { state: s, out };
};
const R = { ok: true, hard: false };
const W = { ok: false, hard: false };
const H = { ok: true, hard: true };

describe('nextBoost', () => {
  it('BST-01: sai thì streak về 0, missed true, không có boost', () => {
    const { state, out } = run([R, R, W]);
    expect(state).toEqual({ streak: 0, missed: true, best: 2 });
    expect(out[2]).toBeNull();
    expect(run([{ ok: false, hard: true }]).out[0]).toBeNull();
  });

  it('BST-02: đúng câu khó thì Power up!, ưu tiên hơn comeback và mốc chuỗi', () => {
    const a = run([H]);
    expect(a.out[0]).toMatchObject({ kind: 'hard', title: 'Power up!', streak: 1 });
    expect(run([W, H]).out[1].kind).toBe('hard');
    expect(run([R, R, H]).out[2]).toMatchObject({ kind: 'hard', streak: 3 });
  });

  it('BST-03: đúng ngay sau câu sai thì Comeback!, rồi missed về false', () => {
    const { state, out } = run([W, R]);
    expect(out[1]).toMatchObject({ kind: 'comeback', title: 'Comeback!', streak: 1 });
    expect(state.missed).toBe(false);
    expect(run([W, R, R]).out[2]).toBeNull();
  });

  it('BST-04: mốc 3, 5, 10, 15, 20 thì "<n> in a row!", số khác thì null', () => {
    const { out } = run(Array(20).fill(R));
    const hits = out.map((b, i) => (b ? i + 1 : null)).filter(Boolean);
    expect(hits).toEqual([3, 5, 10, 15, 20]);
    expect(out[2]).toMatchObject({ kind: 'streak', title: '3 in a row!', streak: 3 });
    expect(out[9].title).toBe('10 in a row!');
  });

  it('BST-05: câu cổ vũ lấy từ bảng tĩnh, xác định, dài 1–60 ký tự', () => {
    for (const kind of ['hard', 'comeback', 'streak']) {
      expect(BOOST_LINES[kind].length).toBeGreaterThanOrEqual(3);
      for (const l of BOOST_LINES[kind]) expect(l.length >= 1 && l.length <= 60, l).toBe(true);
    }
    const a = run([R, R, H]).out[2];
    const b = run([R, R, H]).out[2];
    expect(a.line).toBe(b.line);
    expect(BOOST_LINES.hard).toContain(a.line);
    expect(BOOST_LINES.comeback).toContain(run([W, R]).out[1].line);
    expect(BOOST_LINES.streak).toContain(run([R, R, R]).out[2].line);
  });

  it('BST-06: đầu vào lạ không ném lỗi', () => {
    for (const s of [null, undefined, 5, 'x', { streak: -3, missed: 'y' }, { streak: NaN }]) {
      expect(() => nextBoost(s, R)).not.toThrow();
      expect(nextBoost(s, R).state).toEqual({ streak: 1, missed: false, best: 1 });
    }
    for (const ok of ['true', 1, null, undefined]) expect(nextBoost(initialBoost(), { ok, hard: true }).boost).toBeNull();
    expect(() => nextBoost(initialBoost(), undefined)).not.toThrow();
  });
});

describe('isHard', () => {
  it('BST-07: tầng/cấp nào tính là câu khó', () => {
    expect([1, 2, 3, 4].map((t) => isHard('science', t))).toEqual([false, false, true, true]);
    expect([1, 2, 3, 4].map((t) => isHard('code', t))).toEqual([false, false, true, true]);
    expect([1, 2, 3].map((t) => isHard('reading', t))).toEqual([false, true, true]);
    expect([1, 2, 3].map((t) => isHard('math', t))).toEqual([false, false, true]);
    expect(isHard('daily', 5)).toBe(false);
    expect(isHard('other', 4)).toBe(false);
    expect(isHard('science', '3')).toBe(false);
  });
});

describe('an toàn', () => {
  it('BST-08: boost.ts không import lib/server, không biến môi trường, không ngẫu nhiên/giờ/eval', () => {
    const t = readFileSync(new URL('../../lib/game/boost.ts', import.meta.url), 'utf8');
    expect(t).not.toMatch(/lib\/server|\.\.\/server|process\.env|Math\.random|\bDate\b|\beval\s*\(|new Function/);
  });
});
