// HLP-01..04: gợi ý, lời cổ vũ và nhân vật chạm được (specs/helps.md).
import { describe, it, expect } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const helps = () => import('@/lib/game/helps.ts');
const GAMES = ['math', 'science', 'reading', 'code'];
const NAMES = ['Aquo', 'Fuwa', 'Mebu', 'Pip'];

describe('HLP-01: số lần gợi ý', () => {
  it('HLP-01: giới hạn 3, hintsLeft kẹp 0..3, giá trị lạ coi như đã dùng hết', async () => {
    const { HINT_LIMIT, hintsLeft } = await helps();
    expect(HINT_LIMIT).toBe(3);
    expect([0, 1, 2, 3, 4, 99].map(hintsLeft)).toEqual([3, 2, 1, 0, 0, 0]);
    for (const bad of [-1, 1.5, NaN, Infinity, '1', null, undefined, {}, []]) expect(hintsLeft(bad), String(bad)).toBe(0);
  });
  it('HLP-01: hintAt trả gợi ý thứ used + 1, null khi hết, khi used lạ hoặc game không có gợi ý', async () => {
    const { hintAt } = await helps();
    for (const g of GAMES) {
      const all = [0, 1, 2].map((u) => hintAt(g, u));
      expect(new Set(all).size, g).toBe(3);
      all.forEach((t) => expect(typeof t).toBe('string'));
      expect(hintAt(g, 3)).toBeNull();
      expect(hintAt(g, -1)).toBeNull();
      expect(hintAt(g, 0.5)).toBeNull();
      expect(hintAt(g, '0')).toBeNull();
    }
    for (const g of ['daily', 'memory', 'logic', '', 'x', null, undefined, 7, '__proto__', 'constructor', 'toString']) expect(hintAt(g, 0), String(g)).toBeNull();
  });
});

describe('HLP-02: nội dung gợi ý', () => {
  it('HLP-02: 3 gợi ý mỗi game, 20–140 ký tự, chữ thuần, không chữ số, không dấu =, không nói đáp án', async () => {
    const { HINTS } = await helps();
    expect(Object.keys(HINTS).sort()).toEqual([...GAMES].sort());
    const seen = new Set();
    for (const g of GAMES) {
      expect(HINTS[g]).toHaveLength(3);
      for (const t of HINTS[g]) {
        expect(t.length, t).toBeGreaterThanOrEqual(20);
        expect(t.length, t).toBeLessThanOrEqual(140);
        expect(t).not.toMatch(/[<>&]/);
        expect(t).not.toMatch(/\d/);
        expect(t).not.toContain('=');
        expect(t.toLowerCase()).not.toMatch(/the answer is|correct answer/);
        expect(seen.has(t), `trùng giữa các game: ${t}`).toBe(false);
        seen.add(t);
      }
    }
  });
});

describe('HLP-03: lời cổ vũ', () => {
  it('HLP-03: mỗi nhân vật 4 lời khác nhau 10–80 ký tự, chọn theo n mod 4, xác định', async () => {
    const { CHEERS, cheerLine } = await helps();
    expect(Object.keys(CHEERS).sort()).toEqual([...NAMES].sort());
    for (const n of NAMES) {
      expect(CHEERS[n]).toHaveLength(4);
      expect(new Set(CHEERS[n]).size).toBe(4);
      CHEERS[n].forEach((t) => {
        expect(t.length).toBeGreaterThanOrEqual(10);
        expect(t.length).toBeLessThanOrEqual(80);
        expect(t).not.toMatch(/[<>&]/);
      });
      for (let i = 0; i < 9; i++) expect(cheerLine(n, i)).toBe(CHEERS[n][i % 4]);
      expect(cheerLine(n, 5)).toBe(cheerLine(n, 5));
    }
  });
  it('HLP-03: n không hợp lệ coi như 0; nhân vật lạ dùng Pip', async () => {
    const { CHEERS, cheerLine } = await helps();
    for (const bad of [-1, 1.5, NaN, '2', null, undefined]) expect(cheerLine('Aquo', bad), String(bad)).toBe(CHEERS.Aquo[0]);
    for (const bad of ['Pikachu', '', null, undefined, 3, '__proto__']) expect(cheerLine(bad, 1), String(bad)).toBe(CHEERS.Pip[1]);
  });
});

const render = async (props) => {
  const Companion = (await import('@/components/Companion.tsx')).default;
  return renderToStaticMarkup(createElement(Companion, { character: 'Mebu', expression: 'happy', line: 'Hello', ...props }));
};

describe('HLP-04: Companion chạm được', () => {
  it('HLP-04: không có onTap thì không có button, giữ nguyên CMP-08', async () => {
    const html = await render({});
    expect(html).not.toContain('<button');
    expect(html).toContain('data-testid="companion-line"');
    expect(html).toContain('aria-live="polite"');
  });
  it('HLP-04: có onTap thì hình nằm trong button có tên truy cập, hình aria-hidden, nút đủ 44 px, dòng thoại giữ aria-live', async () => {
    const html = await render({ onTap: () => {} });
    expect(html.match(/<button/g)).toHaveLength(1);
    expect(html).toContain('type="button"');
    expect(html).toContain('aria-label="Tap Mebu for a cheer"');
    expect(html).toMatch(/<button[^>]*>\s*<svg[^>]*aria-hidden="true"/);
    expect(html).toMatch(/<button[^>]*class="[^"]*min-h-11[^"]*min-w-11|<button[^>]*class="[^"]*min-w-11[^"]*min-h-11/);
    expect(html).toContain('aria-live="polite"');
    expect(html).toContain('data-testid="companion"');
    expect(await render({ onTap: () => {}, character: 'Zzz' })).toContain('aria-label="Tap Pip for a cheer"');
  });
  it('HLP-04: onTap không phải hàm thì không có button', async () => {
    for (const bad of ['x', 1, {}, null]) expect(await render({ onTap: bad }), String(bad)).not.toContain('<button');
  });
});
