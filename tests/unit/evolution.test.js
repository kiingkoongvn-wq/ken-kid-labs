// CMP-32..34: tiến hóa nhân vật theo chuỗi đúng dài nhất của lượt chơi.
import { describe, it, expect } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { stageFor, stageName, NAMES, EXPRESSIONS } from '../../lib/game/companions.ts';
import { initialBoost, nextBoost } from '../../lib/game/boost.ts';
import Companion from '../../components/Companion.tsx';

const html = (character, expression, stage) => renderToStaticMarkup(createElement(Companion, { character, expression, stage, line: 'hi' }));
const R = { ok: true, hard: false };
const W = { ok: false, hard: false };

describe('stageFor, stageName', () => {
  it('CMP-32: 1 khi < 3, 2 khi 3–4, 3 khi ≥ 5; đầu vào lạ thì 1', () => {
    expect([0, 1, 2, 3, 4, 5, 9, 30].map(stageFor)).toEqual([1, 1, 1, 2, 2, 3, 3, 3]);
    for (const bad of [-2, NaN, '5', null, undefined, {}]) expect(stageFor(bad), String(bad)).toBe(1);
  });

  it('CMP-32: tên theo bảng; stage lạ coi là 1, tên lạ coi là Pip', () => {
    expect(NAMES).toEqual(['Aquo', 'Fuwa', 'Mebu', 'Pip']);
    expect([1, 2, 3].map((s) => stageName('Aquo', s))).toEqual(['Aquo', 'Rippo', 'Tsunamo']);
    expect([1, 2, 3].map((s) => stageName('Fuwa', s))).toEqual(['Fuwa', 'Yurei', 'Phantomo']);
    expect([1, 2, 3].map((s) => stageName('Mebu', s))).toEqual(['Mebu', 'Leafy', 'Sylvagon']);
    expect([1, 2, 3].map((s) => stageName('Pip', s))).toEqual(['Pip', 'Voltowl', 'Thundra']);
    expect(stageName('Aquo', 7)).toBe('Aquo');
    expect(stageName('Pikachu', 2)).toBe('Voltowl');
  });
});

describe('Companion có dạng tiến hóa', () => {
  it('CMP-33: data-stage 1–3, thiếu hay lạ thì 1', () => {
    expect(html('Aquo', 'happy', 2)).toContain('data-stage="2"');
    for (const bad of [undefined, 0, 4, '2', NaN]) expect(html('Aquo', 'happy', bad), String(bad)).toContain('data-stage="1"');
  });

  it('CMP-33: 36 tổ hợp (nhân vật, dạng, biểu cảm) vẽ ra 36 SVG khác nhau, vẫn an toàn và aria-hidden', () => {
    const all = new Set();
    for (const n of NAMES)
      for (const s of [1, 2, 3])
        for (const e of EXPRESSIONS) {
          const h = html(n, e, s);
          const svg = h.match(/<svg[\s\S]*<\/svg>/)[0];
          all.add(svg);
          expect(svg).toMatch(/<svg\b[^>]*viewBox=/);
          expect(svg).toMatch(/<svg\b[^>]*aria-hidden="true"/);
          expect(svg).not.toMatch(/<image\b|<foreignObject\b|<script\b|href\s*=|https?:\/\/(?!www\.w3\.org\/)/i);
        }
    expect(all.size).toBe(36);
  });
});

describe('nextBoost báo tiến hóa', () => {
  const run = (answers) => {
    let s = initialBoost();
    return answers.map((a) => {
      const r = nextBoost(s, a);
      s = r.state;
      return r.boost;
    });
  };

  it('CMP-34: evolved ở câu thứ 3 và thứ 5 liên tiếp, kèm stage mới', () => {
    const out = run([R, R, R, R, R, R]);
    expect(out.map((b) => b?.evolved === true)).toEqual([false, false, true, false, true, false]);
    expect(out[2].stage).toBe(2);
    expect(out[4].stage).toBe(3);
  });

  it('CMP-34: chuỗi tụt rồi lên lại 3 thì không tiến hóa lại; dạng không lùi', () => {
    const out = run([R, R, R, W, R, R, R]);
    expect(out.filter((b) => b?.evolved).length).toBe(1);
    expect(out[6].stage).toBe(2);
    let s = initialBoost();
    for (const a of [R, R, R, W]) s = nextBoost(s, a).state;
    expect(s.best).toBe(3);
    expect(stageFor(s.best)).toBe(2);
  });
});
