// CMP-01..08, CMP-13..17, CMP-28..31: nhân vật hỗ trợ, lời thoại, điểm và kỷ lục (specs/companions.md).
//
// Hợp đồng (implementer phải theo):
// - lib/game/companions.ts xuất: NAMES (['Aquo','Fuwa','Mebu','Pip']), EXPRESSIONS (['happy','thinking','cheer']),
//   LINES: { [Tên]: { start: string[], correct: string[], wrong: string[] } }, companionFor(game) -> tên ('Aquo'…),
//   pickLine(tên, kind, index) -> string.
// - lib/game/celebration.ts xuất: scoreOf({correct,total,stars}), loadBest(profileId) -> { math, memory, science, daily, logic, code, reading },
//   recordScore(profileId, game, score) -> { isBest, best }. Đọc/ghi qua globalThis.localStorage tại thời điểm gọi (không giữ tham chiếu lúc nạp module).
// - components/Companion.tsx: export default Companion, props { character: 'Aquo'|…, expression?: string, line?: string }.
// - components/Celebration.tsx: export default Celebration.
import { describe, it, expect, afterEach, vi } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => readFileSync(new URL(p, ROOT), 'utf8');
const exists = (p) => existsSync(new URL(p, ROOT));
const comp = () => import('@/lib/game/companions.ts');
const celeb = () => import('@/lib/game/celebration.ts');
const Comp = async () => (await import('@/components/Companion.tsx')).default;

const GAMES = ['math', 'memory', 'science', 'daily', 'logic', 'code', 'reading'];
const NAMES = ['Aquo', 'Fuwa', 'Mebu', 'Pip'];
const EXPR = ['happy', 'thinking', 'cheer'];
const KINDS = ['start', 'correct', 'wrong'];
const CAST = { math: 'Aquo', memory: 'Fuwa', science: 'Mebu', reading: 'Mebu', logic: 'Pip', code: 'Pip', daily: 'Pip' };
const FORBIDDEN = ['failed', 'fail', 'game over', 'wrong', 'incorrect', 'loser', 'stupid'];

const stripComments = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');

async function render(character, expression, line = 'Nice try!') {
  const Companion = await Comp();
  return renderToStaticMarkup(createElement(Companion, { character, expression, line }));
}

// localStorage giả (Node không có sẵn).
class FakeStorage {
  constructor(init = {}, { failGet = false, failSet = false } = {}) {
    this.map = new Map(Object.entries(init));
    this.failGet = failGet;
    this.failSet = failSet;
  }
  getItem(k) {
    if (this.failGet) throw new Error('SecurityError');
    return this.map.has(k) ? this.map.get(k) : null;
  }
  setItem(k, v) {
    if (this.failSet) throw new Error('QuotaExceededError');
    this.map.set(k, String(v));
  }
  removeItem(k) {
    this.map.delete(k);
  }
  clear() {
    this.map.clear();
  }
  key(i) {
    return [...this.map.keys()][i] ?? null;
  }
  get length() {
    return this.map.size;
  }
}
const useStorage = (init, opts) => {
  const s = new FakeStorage(init, opts);
  vi.stubGlobal('localStorage', s);
  return s;
};
afterEach(() => vi.unstubAllGlobals());

describe('CMP-01: companionFor', () => {
  it('CMP-01: trả đúng nhân vật theo bảng cho cả 7 game', async () => {
    const { companionFor } = await comp();
    for (const g of GAMES) expect(companionFor(g), g).toBe(CAST[g]);
  });

  it('CMP-01: game lạ hoặc không phải chuỗi thì trả Pip, không lỗi; bốn tên đúng là Aquo, Fuwa, Mebu, Pip', async () => {
    const { companionFor, NAMES: names } = await comp();
    for (const bad of ['', 'chess', 'MATH', ' math', undefined, null, 7, NaN, {}, [], ['math'], () => 'math', Symbol.iterator, '__proto__', 'constructor', 'toString']) {
      expect(() => companionFor(bad), String(typeof bad)).not.toThrow();
      expect(companionFor(bad), String(typeof bad)).toBe('Pip');
    }
    expect([...names].sort()).toEqual([...NAMES].sort());
  });
});

describe('CMP-02, CMP-03, CMP-04: SVG nhân vật', () => {
  it('CMP-02: mỗi nhân vật có đúng 3 biểu cảm happy, thinking, cheer', async () => {
    const { EXPRESSIONS } = await comp();
    expect([...EXPRESSIONS].sort()).toEqual([...EXPR].sort());
  });

  it('CMP-02: 12 tổ hợp (nhân vật, biểu cảm) vẽ ra 12 chuỗi HTML đôi một khác nhau', async () => {
    const out = new Map();
    for (const n of NAMES) for (const e of EXPR) out.set(`${n}/${e}`, await render(n, e));
    expect(out.size).toBe(12);
    expect(new Set(out.values()).size, 'mỗi tổ hợp một SVG riêng').toBe(12);
    for (const [k, html] of out) expect(html, k).toContain('<svg');
  });

  it('CMP-02: biểu cảm không hợp lệ dùng happy', async () => {
    for (const n of NAMES) {
      const happy = await render(n, 'happy');
      for (const bad of ['angry', '', undefined, null, 5, '<script>', 'CHEER', {}]) expect(await render(n, bad), `${n} ${String(bad)}`).toBe(happy);
    }
    expect(await render('Aquo', 'bogus')).toContain('data-expression="happy"');
  });

  it('CMP-03: SVG inline có viewBox, không ảnh, không foreignObject, không script, không địa chỉ ngoài', async () => {
    for (const n of NAMES)
      for (const e of EXPR) {
        const html = await render(n, e);
        const where = `${n}/${e}`;
        const svgs = html.match(/<svg\b[^>]*>/g) ?? [];
        expect(svgs.length, where).toBeGreaterThanOrEqual(1);
        for (const tag of svgs) expect(tag, where).toMatch(/viewBox=/);
        expect(html, where).not.toMatch(/<image\b|<foreignObject\b|<script\b|<img\b|<use\b/i);
        expect(html, where).not.toMatch(/(xlink:)?href\s*=|\ssrc\s*=/i);
        expect(html, where).not.toMatch(/url\(\s*['"]?\s*(https?:|\/\/)/i);
        expect(html, where).not.toMatch(/https?:\/\/(?!www\.w3\.org\/)/i);
        expect(html, where).not.toMatch(/@import|<link\b/i);
      }
  });

  it('CMP-04: mỗi svg hoặc aria-hidden="true" hoặc role="img" kèm aria-label bắt đầu bằng tên nhân vật; không vừa ẩn vừa có nhãn', async () => {
    for (const n of NAMES)
      for (const e of EXPR) {
        const html = await render(n, e);
        for (const tag of html.match(/<svg\b[^>]*>/g) ?? []) {
          const hidden = /aria-hidden="true"/.test(tag);
          const named = /role="img"/.test(tag) && /aria-label="[^"]+"/.test(tag);
          expect(hidden !== named, `${n}/${e}: phải đúng một trong hai: ${tag}`).toBe(true);
          if (hidden) expect(tag, 'ẩn thì không có nhãn').not.toMatch(/aria-label|role="img"|<title/);
          if (named) expect(/aria-label="([^"]+)"/.exec(tag)[1]).toMatch(new RegExp(`^${n}\\b`, 'i'));
        }
      }
  });

  it('CMP-04: lời thoại là chữ thật trong DOM (không chỉ nằm trong SVG hay màu)', async () => {
    const html = await render('Aquo', 'cheer', 'Great job, friend');
    const line = /<[^>]*data-testid="companion-line"[^>]*>([\s\S]*?)<\/[a-z]+>/.exec(html);
    expect(line?.[1]).toContain('Great job, friend');
  });
});

describe('CMP-05, CMP-06, CMP-07: lời thoại', () => {
  it('CMP-05: mỗi nhân vật có start/correct/wrong, mỗi danh sách ít nhất 4 câu hợp lệ, không trùng', async () => {
    const { LINES } = await comp();
    expect(Object.keys(LINES).sort()).toEqual([...NAMES].sort());
    for (const n of NAMES) {
      expect(Object.keys(LINES[n]).sort(), n).toEqual([...KINDS].sort());
      for (const k of KINDS) {
        const list = LINES[n][k];
        expect(Array.isArray(list), `${n}.${k}`).toBe(true);
        expect(list.length, `${n}.${k} ít nhất 4 câu`).toBeGreaterThanOrEqual(4);
        expect(new Set(list).size, `${n}.${k} không trùng`).toBe(list.length);
        for (const line of list) {
          expect(typeof line).toBe('string');
          expect(line.length, `${n}.${k}: "${line}"`).toBeGreaterThanOrEqual(1);
          expect(line.length, `${n}.${k}: "${line}"`).toBeLessThanOrEqual(60);
          expect(line, `${n}.${k}: "${line}" thừa khoảng trắng`).toBe(line.trim());
          expect(line, `${n}.${k}: "${line}" xuống dòng`).not.toMatch(/[\r\n\t]/);
          expect(line, `${n}.${k}: "${line}" có mã đánh dấu hay địa chỉ`).not.toMatch(/[<>]|http|www\.|:\/\//i);
          expect(line, `${n}.${k}: "${line}" phải là chữ tiếng Anh`).toMatch(/[A-Za-z]{2}/);
        }
      }
    }
  });

  it('CMP-06: pickLine trả câu thuộc danh sách tương ứng, xác định, và với index 0-19 có ít nhất 2 câu khác nhau', async () => {
    const { pickLine, LINES } = await comp();
    for (const n of NAMES)
      for (const k of KINDS) {
        const seen = new Set();
        for (let i = 0; i < 20; i++) {
          const a = pickLine(n, k, i);
          expect(LINES[n][k], `${n}.${k}[${i}]`).toContain(a);
          expect(pickLine(n, k, i), 'cùng tham số cùng câu').toBe(a);
          seen.add(a);
        }
        expect(seen.size, `${n}.${k}`).toBeGreaterThanOrEqual(2);
      }
  });

  it('CMP-06: không dùng Math.random hay giờ; index âm, thập phân, NaN, Infinity, không phải số vẫn trả câu hợp lệ', async () => {
    const rnd = vi.spyOn(Math, 'random');
    const now = vi.spyOn(Date, 'now');
    const { pickLine, LINES } = await comp();
    for (const n of NAMES)
      for (const k of KINDS)
        for (const bad of [-1, -7, 2.5, -0.5, NaN, Infinity, -Infinity, '3', null, undefined, {}, [], 1e21, Number.MAX_SAFE_INTEGER, -Number.MAX_SAFE_INTEGER]) {
          let out;
          expect(() => (out = pickLine(n, k, bad)), `${n}.${k} index ${String(bad)}`).not.toThrow();
          expect(LINES[n][k], `${n}.${k} index ${String(bad)}`).toContain(out);
        }
    expect(rnd).not.toHaveBeenCalled();
    expect(now).not.toHaveBeenCalled();
    expect(read('lib/game/companions.ts')).not.toMatch(/Math\.random|Date\.now|new Date|performance\.now/);
  });

  it('CMP-07: không câu nào chứa Failed, Fail, Game over, Wrong, Incorrect, Loser, Stupid (không phân biệt hoa thường)', async () => {
    const { LINES } = await comp();
    for (const n of NAMES)
      for (const k of KINDS)
        for (const line of LINES[n][k]) for (const w of FORBIDDEN) expect(line.toLowerCase(), `${n}.${k}: "${line}"`).not.toContain(w);
  });

  it('CMP-07: danh sách wrong có giọng động viên: mỗi nhân vật có ít nhất một câu kiểu "try", "look again", "almost", "next time" và không câu nào trách', async () => {
    const { LINES } = await comp();
    for (const n of NAMES) {
      const wrong = LINES[n].wrong;
      expect(wrong.some((l) => /try|again|almost|close|next|learn|mistake|okay|ok\b|together|help|let's/i.test(l)), `${n}.wrong cần giọng động viên`).toBe(true);
      for (const l of wrong) expect(l, `${n}.wrong: "${l}"`).not.toMatch(/\b(never|dumb|shame|fault|stupid|silly|should have)\b/i);
    }
  });

  it('CMP-07: chữ do Companion và Celebration tự thêm (mã nguồn, bỏ chú thích) không chứa từ bị cấm', () => {
    for (const f of ['components/Companion.tsx', 'components/Celebration.tsx']) {
      expect(exists(f), `${f} phải có`).toBe(true);
      expect(stripComments(read(f)), f).not.toMatch(/\b(Failed|Fail|Game over|Wrong|Incorrect|Loser|Stupid)\b/i);
    }
  });
});

describe('CMP-08: <Companion> truy cập', () => {
  it('CMP-08: bao ngoài data-testid="companion" (kèm data-companion, data-expression) và dòng thoại aria-live=polite aria-atomic (không role=status)', async () => {
    const html = await render('Fuwa', 'cheer', 'Nice try!');
    expect(html).toMatch(/data-testid="companion"/);
    expect(html).toMatch(/data-companion="fuwa"/);
    expect(html).toMatch(/data-expression="cheer"/);
    const line = /<[a-z]+\b[^>]*data-testid="companion-line"[^>]*>/.exec(html)?.[0] ?? '';
    expect(line, 'companion-line').not.toBe('');
    expect(line).not.toMatch(/role="status"/);
    expect(line).toMatch(/aria-live="polite"/);
    expect(line).toMatch(/aria-atomic="true"/);
    expect(html).not.toMatch(/aria-live="assertive"|autofocus|autoFocus|tabindex|<button|<a\b|<input/i);
    expect(html).toContain('Nice try!');
  });

  it('CMP-08: data-companion đúng theo từng nhân vật (chữ thường)', async () => {
    for (const n of NAMES) expect(await render(n, 'happy')).toContain(`data-companion="${n.toLowerCase()}"`);
  });

  it('CMP-08: mã nguồn không tự phát âm thanh, không gọi speechSynthesis, không autoplay; Companion không focus hay autoFocus', () => {
    for (const f of ['components/Companion.tsx', 'components/Celebration.tsx', 'lib/game/companions.ts', 'lib/game/celebration.ts']) {
      expect(exists(f), `${f} phải có`).toBe(true);
      const src = stripComments(read(f));
      expect(src, f).not.toMatch(/speechSynthesis|SpeechSynthesisUtterance|new Audio|AudioContext|<audio|<video|\.play\(|autoPlay|aria-live="assertive"|aria-live=\{?'assertive'/);
    }
    for (const f of ['components/Companion.tsx', 'lib/game/companions.ts']) expect(stripComments(read(f)), f).not.toMatch(/autoFocus|\.focus\(|tabIndex/);
  });
});

describe('CMP-13: scoreOf', () => {
  it('CMP-13: điểm = correct × 10 (7 -> 70, 0 -> 0)', async () => {
    const { scoreOf } = await celeb();
    expect(scoreOf({ correct: 7, total: 10, stars: 2 })).toBe(70);
    expect(scoreOf({ correct: 0, total: 10, stars: 0 })).toBe(0);
    expect(scoreOf({ correct: 4, total: 4, stars: 3 })).toBe(40);
    expect(scoreOf({ correct: 10, total: 10, stars: 3 })).toBe(100);
  });

  it('CMP-13: correct âm, thập phân, NaN hay không phải số thì coi là 0', async () => {
    const { scoreOf } = await celeb();
    for (const bad of [-1, -10, 2.5, 0.1, NaN, Infinity, -Infinity, '7', null, undefined, {}, [], true]) expect(scoreOf({ correct: bad, total: 10, stars: 1 }), String(bad)).toBe(0);
    for (const bad of [null, undefined, 5, 'x', [], {}]) expect(() => scoreOf(bad), String(bad)).not.toThrow();
    for (const bad of [null, undefined, 5, 'x']) expect(scoreOf(bad), String(bad)).toBe(0);
  });

  it('CMP-13: correct lớn hơn total thì tính theo total; điểm không vượt 10000', async () => {
    const { scoreOf } = await celeb();
    expect(scoreOf({ correct: 15, total: 10, stars: 3 })).toBe(100);
    expect(scoreOf({ correct: 5, total: 0, stars: 0 })).toBe(0);
    expect(scoreOf({ correct: 5, total: 5, stars: 3 })).toBe(50);
    expect(scoreOf({ correct: 1e9, total: 1e9, stars: 3 })).toBe(10000);
    expect(scoreOf({ correct: 1e9, total: NaN, stars: 3 })).toBe(10000);
    expect(scoreOf({ correct: 5000, total: 99999, stars: 3 })).toBeLessThanOrEqual(10000);
    expect(scoreOf({ correct: Number.MAX_SAFE_INTEGER, total: Number.MAX_SAFE_INTEGER, stars: 3 })).toBeLessThanOrEqual(10000);
    for (const total of [-3, 2.5, NaN, undefined]) expect(scoreOf({ correct: 5, total, stars: 1 }), `total ${String(total)}`).toBe(50);
  });
});

describe('CMP-15, CMP-16, CMP-17: kỷ lục', () => {
  it('CMP-15: loadBest luôn trả đủ 7 game, mặc định 0, kể cả khi chưa có gì', async () => {
    const { loadBest } = await celeb();
    useStorage();
    const best = loadBest('11111111-2222-4333-8444-555555555555');
    expect(Object.keys(best).sort()).toEqual([...GAMES].sort());
    for (const g of GAMES) expect(best[g], g).toBe(0);
  });

  it('CMP-15: recordScore ghi đúng một bản ghi JSON khóa kl_best_<profileId>, chỉ số nguyên 0-10000 theo 7 game, khóa chỉ chứa mã hồ sơ', async () => {
    const { recordScore, loadBest } = await celeb();
    const s = useStorage();
    const id = '11111111-2222-4333-8444-555555555555';
    recordScore(id, 'math', 70);
    recordScore(id, 'reading', 40);
    expect([...s.map.keys()]).toEqual([`kl_best_${id}`]);
    const rec = JSON.parse(s.getItem(`kl_best_${id}`));
    expect(Array.isArray(rec) || rec === null || typeof rec !== 'object').toBe(false);
    for (const [g, v] of Object.entries(rec)) {
      expect(GAMES, g).toContain(g);
      expect(Number.isInteger(v) && v >= 0 && v <= 10000, `${g}=${v}`).toBe(true);
    }
    expect(loadBest(id)).toMatchObject({ math: 70, reading: 40, science: 0 });
    expect(s.getItem(`kl_best_${id}`)).not.toMatch(/Ken|Aya/);
  });

  it('CMP-15: bé khác trên cùng máy có bản ghi riêng', async () => {
    const { recordScore, loadBest } = await celeb();
    const s = useStorage();
    const a = '11111111-2222-4333-8444-555555555555';
    const b = '99999999-8888-4777-8666-555555555555';
    recordScore(a, 'science', 90);
    expect(loadBest(b).science).toBe(0);
    expect(recordScore(b, 'science', 30)).toEqual({ isBest: true, best: 30 });
    expect(loadBest(a).science).toBe(90);
    expect(loadBest(b).science).toBe(30);
    expect([...s.map.keys()].sort()).toEqual([`kl_best_${a}`, `kl_best_${b}`].sort());
  });

  it('CMP-16: giá trị lưu hỏng thì phần hỏng là 0, phần hợp lệ khác giữ, không ném lỗi', async () => {
    const { loadBest } = await celeb();
    const id = 'p1';
    for (const raw of ['', 'not json{', 'null', '[]', '[1,2,3]', '42', '"abc"', 'true', '{"math":', '{}']) {
      useStorage({ [`kl_best_${id}`]: raw });
      let best;
      expect(() => (best = loadBest(id)), raw).not.toThrow();
      expect(Object.keys(best).sort(), raw).toEqual([...GAMES].sort());
      for (const g of GAMES) expect(best[g], `${raw} ${g}`).toBe(0);
    }
    const mixed = JSON.stringify({ math: 70, science: -5, daily: 1e9, logic: 'abc', code: 3.5, reading: null, memory: 20000, chess: 50 });
    useStorage({ [`kl_best_${id}`]: mixed });
    const best = loadBest(id);
    expect(best).toEqual({ math: 70, memory: 0, science: 0, daily: 0, logic: 0, code: 0, reading: 0 });
    expect(best).not.toHaveProperty('chess');
    useStorage({ [`kl_best_${id}`]: '{"math":NaN,"code":40}' });
    expect(() => loadBest(id)).not.toThrow();
  });

  it('CMP-16: localStorage ném lỗi khi đọc hoặc ghi thì không ném lỗi; recordScore vẫn trả kết quả', async () => {
    const { loadBest, recordScore } = await celeb();
    useStorage({}, { failGet: true });
    expect(() => loadBest('p1')).not.toThrow();
    expect(loadBest('p1').math).toBe(0);
    let r;
    expect(() => (r = recordScore('p1', 'math', 60))).not.toThrow();
    expect(typeof r.isBest).toBe('boolean');
    expect(Number.isInteger(r.best)).toBe(true);
    useStorage({}, { failSet: true });
    expect(() => (r = recordScore('p1', 'math', 60))).not.toThrow();
    expect(r).toEqual({ isBest: true, best: 60 });
    vi.unstubAllGlobals();
    vi.stubGlobal('localStorage', undefined);
    expect(() => loadBest('p1')).not.toThrow();
    expect(() => recordScore('p1', 'math', 60)).not.toThrow();
  });

  it('CMP-17: recordScore trả isBest khi score lớn hơn kỷ lục cũ; bằng hay thấp hơn thì không và kỷ lục không đổi, không giảm', async () => {
    const { recordScore, loadBest } = await celeb();
    useStorage();
    expect(recordScore('p1', 'math', 70)).toEqual({ isBest: true, best: 70 });
    expect(recordScore('p1', 'math', 70)).toEqual({ isBest: false, best: 70 });
    expect(recordScore('p1', 'math', 60)).toEqual({ isBest: false, best: 70 });
    expect(loadBest('p1').math).toBe(70);
    expect(recordScore('p1', 'math', 80)).toEqual({ isBest: true, best: 80 });
    expect(recordScore('p1', 'math', 10)).toEqual({ isBest: false, best: 80 });
    expect(loadBest('p1').math).toBe(80);
  });

  it('CMP-17: chỉ đổi game được chơi; điểm đầu tiên > 0 là kỷ lục; điểm 0 không bao giờ là kỷ lục', async () => {
    const { recordScore, loadBest } = await celeb();
    useStorage();
    expect(recordScore('p1', 'reading', 0)).toEqual({ isBest: false, best: 0 });
    expect(loadBest('p1').reading).toBe(0);
    expect(recordScore('p1', 'reading', 10)).toEqual({ isBest: true, best: 10 });
    expect(recordScore('p1', 'science', 50)).toEqual({ isBest: true, best: 50 });
    const best = loadBest('p1');
    expect(best).toMatchObject({ reading: 10, science: 50, math: 0, memory: 0, daily: 0, logic: 0, code: 0 });
    expect(recordScore('p1', 'reading', 0)).toEqual({ isBest: false, best: 10 });
    expect(recordScore('p1', 'math', 0)).toEqual({ isBest: false, best: 0 });
  });

  it('CMP-17: score không hợp lệ (NaN, âm, chuỗi, game lạ) thì không ném lỗi, không là kỷ lục và không ghi khóa lạ', async () => {
    const { recordScore, loadBest } = await celeb();
    const s = useStorage();
    for (const bad of [NaN, -5, -Infinity, '70', null, undefined, {}]) {
      let r;
      expect(() => (r = recordScore('p1', 'math', bad)), String(bad)).not.toThrow();
      expect(r.isBest, String(bad)).toBe(false);
    }
    for (const game of ['chess', '__proto__', 'constructor', '', undefined, 5]) {
      expect(() => recordScore('p1', game, 50), String(game)).not.toThrow();
    }
    expect(Object.keys(loadBest('p1')).sort()).toEqual([...GAMES].sort());
    const raw = s.getItem('kl_best_p1');
    if (raw !== null) for (const k of Object.keys(JSON.parse(raw))) expect(GAMES).toContain(k);
    expect(recordScore('p1', 'math', 1e9).best).toBeLessThanOrEqual(10000);
    expect(loadBest('p1').math).toBeLessThanOrEqual(10000);
  });
});

describe('CMP-29: kỷ lục bị sửa bậy', () => {
  const HOSTILE = [
    ['chuỗi rác', 'garbage{{{'],
    ['mảng', '[1,2,3]'],
    ['null', 'null'],
    ['số', '123'],
    ['điểm 1e9', '{"reading":1e9}'],
    ['điểm -5', '{"reading":-5}'],
    ['điểm "abc"', '{"reading":"abc"}'],
    ['khóa __proto__', '{"__proto__":{"polluted":1},"reading":20}'],
    ['khóa constructor', '{"constructor":{"prototype":{"polluted":1}},"reading":20}'],
    ['lồng sâu', `{"reading":${'['.repeat(5000)}1${']'.repeat(5000)}}`],
    ['lồng sâu không đóng', '['.repeat(200000)],
    ['dung lượng rất lớn', JSON.stringify({ reading: 20, junk: 'x'.repeat(3_000_000) })],
  ];

  it('CMP-29: loadBest không ném lỗi, trả đủ 7 game, không ô nhiễm Object.prototype', async () => {
    const { loadBest } = await celeb();
    for (const [name, raw] of HOSTILE) {
      useStorage({ 'kl_best_p1': raw });
      let best;
      expect(() => (best = loadBest('p1')), name).not.toThrow();
      expect(Object.keys(best).sort(), name).toEqual([...GAMES].sort());
      for (const g of GAMES) expect(Number.isInteger(best[g]) && best[g] >= 0 && best[g] <= 10000, `${name}: ${g}=${best[g]}`).toBe(true);
      expect(({}).polluted, name).toBeUndefined();
      expect(Object.prototype.hasOwnProperty.call(best, '__proto__'), name).toBe(false);
      expect(Object.getPrototypeOf(best) === Object.prototype || Object.getPrototypeOf(best) === null, name).toBe(true);
    }
  });

  it('CMP-29: recordScore trên dữ liệu hỏng vẫn đúng và bản ghi lưu lại hợp lệ theo CMP-15, không khóa lạ', async () => {
    const { recordScore, loadBest } = await celeb();
    for (const [name, raw] of HOSTILE) {
      const s = useStorage({ 'kl_best_p1': raw });
      const before = Object.keys(Object.prototype).length;
      let r;
      expect(() => (r = recordScore('p1', 'reading', 40)), name).not.toThrow();
      expect(r.best, name).toBeGreaterThanOrEqual(40);
      expect(r.best, name).toBeLessThanOrEqual(10000);
      const saved = JSON.parse(s.getItem('kl_best_p1'));
      expect(saved && typeof saved === 'object' && !Array.isArray(saved), name).toBe(true);
      for (const [g, v] of Object.entries(saved)) {
        expect(GAMES, `${name}: khóa lạ ${g}`).toContain(g);
        expect(Number.isInteger(v) && v >= 0 && v <= 10000, `${name}: ${g}=${v}`).toBe(true);
      }
      expect(s.getItem('kl_best_p1').length, `${name}: bản ghi lưu lại phải gọn`).toBeLessThan(500);
      expect([...s.map.keys()], name).toEqual(['kl_best_p1']);
      expect(loadBest('p1').reading, name).toBeGreaterThanOrEqual(40);
      expect(({}).polluted, name).toBeUndefined();
      expect(Object.keys(Object.prototype).length, name).toBe(before);
    }
  });

  it('CMP-29: phần hợp lệ trong bản ghi lẫn rác vẫn được giữ; điểm hỏng coi là 0', async () => {
    const { recordScore, loadBest } = await celeb();
    useStorage({ 'kl_best_p1': '{"__proto__":{"polluted":1},"reading":20,"math":1e9}' });
    expect(loadBest('p1')).toMatchObject({ reading: 20, math: 0 });
    expect(recordScore('p1', 'reading', 20)).toEqual({ isBest: false, best: 20 });
    expect(recordScore('p1', 'math', 10)).toEqual({ isBest: true, best: 10 });
  });
});

describe('CMP-30: dữ liệu lưu', () => {
  it('CMP-30: chỉ ghi khóa kl_best_<profileId>, giá trị chỉ là điểm số nguyên theo khóa game cố định', async () => {
    const { recordScore } = await celeb();
    const s = useStorage();
    const id = '11111111-2222-4333-8444-555555555555';
    for (const g of GAMES) recordScore(id, g, 30);
    expect([...s.map.keys()]).toEqual([`kl_best_${id}`]);
    const rec = JSON.parse(s.getItem(`kl_best_${id}`));
    expect(Object.keys(rec).sort()).toEqual([...GAMES].sort());
    for (const v of Object.values(rec)) expect(v).toBe(30);
    expect(s.getItem(`kl_best_${id}`)).toMatch(/^\{("[a-z]+":\d+,?)+\}$/);
  });

  it('CMP-30: mã nguồn không đụng cookie, sessionStorage, IndexedDB hay khóa localStorage nào khác', () => {
    for (const f of ['lib/game/celebration.ts', 'lib/game/companions.ts', 'components/Celebration.tsx', 'components/Companion.tsx']) {
      expect(exists(f), `${f} phải có`).toBe(true);
      const src = stripComments(read(f));
      expect(src, f).not.toMatch(/document\.cookie|sessionStorage|indexedDB|navigator\.sendBeacon|XMLHttpRequest|\bfetch\s*\(/);
    }
    const keys = [...stripComments(read('lib/game/celebration.ts')).matchAll(/['"`](kl_[a-z_]*)/g)].map((m) => m[1]);
    expect(keys.length, 'phải có khóa kl_best_').toBeGreaterThan(0);
    for (const k of keys) expect(k).toBe('kl_best_');
  });
});

describe('CMP-28: mã nguồn an toàn', () => {
  const FILES = ['components/Companion.tsx', 'components/Celebration.tsx', 'lib/game/companions.ts', 'lib/game/celebration.ts'];

  it('CMP-28: không dangerouslySetInnerHTML, innerHTML, eval, new Function, document.write', () => {
    for (const f of FILES) {
      expect(exists(f), `${f} phải có`).toBe(true);
      expect(stripComments(read(f)), f).not.toMatch(/dangerouslySetInnerHTML|innerHTML|outerHTML|insertAdjacentHTML|\beval\s*\(|new\s+Function|document\.write/);
    }
  });

  it('CMP-28: không import từ lib/server, không khóa bí mật, không process.env ngoài NEXT_PUBLIC_*', () => {
    for (const f of FILES) {
      expect(exists(f), `${f} phải có`).toBe(true);
      const src = stripComments(read(f));
      expect(src, f).not.toMatch(/lib\/server|server-only/);
      expect(src, f).not.toMatch(/SUPABASE_SECRET_KEY|ADMIN_PASSWORD|SESSION_SECRET|FAMILY_CODE|service_role/);
      for (const m of src.matchAll(/process\.env\.([A-Z0-9_]+)/g)) expect(m[1], f).toMatch(/^NEXT_PUBLIC_/);
    }
  });

  it('CMP-28: lời thoại và SVG là dữ liệu tĩnh: không lấy từ URL, localStorage hay mạng', () => {
    for (const f of ['components/Companion.tsx', 'lib/game/companions.ts']) {
      expect(exists(f), `${f} phải có`).toBe(true);
      expect(stripComments(read(f)), f).not.toMatch(/localStorage|location|searchParams|URLSearchParams|document\.cookie|\bfetch\s*\(|import\s*\(/);
    }
    expect(stripComments(read('lib/game/companions.ts'))).not.toMatch(/from ['"][^'"]*(content|\.json)/);
  });
});

describe('CMP-09, CMP-14: mỗi game nhúng nhân vật và cung cấp { correct, total, stars }', () => {
  const FILES = {
    math: 'components/MathDojo.tsx',
    memory: 'components/MemoryMatch.tsx',
    science: 'components/Science.tsx',
    daily: 'components/Daily.tsx',
    logic: 'components/LogicLab.tsx',
    code: 'components/CodeQuest.tsx',
    reading: 'components/Reading.tsx',
  };

  it('CMP-09: component của cả 7 game dùng Companion với nhân vật của game (companionFor)', () => {
    for (const [g, f] of Object.entries(FILES)) {
      const src = read(f);
      expect(src, `${g}: import Companion`).toMatch(/import[^;]*from\s+['"][^'"]*Companion(\.tsx)?['"]/);
      expect(src, `${g}: dùng <Companion`).toMatch(/<\w*Companion\w*\b/);
      expect(src, `${g}: nhân vật lấy từ companionFor (hoặc game truyền cho component dùng chung)`).toMatch(/companionFor|game=|character=/);
    }
  });

  it('CMP-14: component của cả 7 game dùng Celebration và truyền { correct, total, stars }', () => {
    for (const [g, f] of Object.entries(FILES)) {
      const src = read(f);
      expect(src, `${g}: import Celebration`).toMatch(/import[^;]*from\s+['"][^'"]*Celebration(\.tsx)?['"]/);
      expect(src, `${g}: dùng <Celebration`).toMatch(/<\w*Celebration\w*\b/);
      expect(src, `${g}: truyền correct`).toMatch(/correct/);
      expect(src, `${g}: truyền total`).toMatch(/total/);
      expect(src, `${g}: truyền stars`).toMatch(/stars/);
    }
  });

  it('CMP-14: Celebration nhận game và kết quả { correct, total, stars } (không tự tính lại sao)', () => {
    expect(exists('components/Celebration.tsx')).toBe(true);
    const src = stripComments(read('components/Celebration.tsx'));
    expect(src).toMatch(/recordScore/);
    expect(src).toMatch(/scoreOf/);
    expect(src).toMatch(/stars/);
    expect(src).not.toMatch(/turns\s*<=|pairs\s*\+\s*2|\bstarsFor\b|Math\.round\(\s*total/);
  });
});

describe('CMP-31: không đổi thư viện, cấu hình, API, migration', () => {
  const BANNED = /confetti|lottie|framer-motion|\bmotion\b|gsap|react-spring|animejs|anime\.js|react-confetti|party-js|particles|tsparticles|three|pixi|svgr|react-icons|@fortawesome|rive|howler|use-sound/i;

  it('CMP-31: package.json và package-lock.json không có thư viện hoạt hình, hoa giấy hay SVG mới', () => {
    const pkg = JSON.parse(read('package.json'));
    for (const name of Object.keys({ ...pkg.dependencies, ...pkg.devDependencies })) expect(name, `package.json: ${name}`).not.toMatch(BANNED);
    const lock = JSON.parse(read('package-lock.json'));
    for (const name of Object.keys(lock.packages ?? {})) {
      const short = name.replace(/^.*node_modules\//, '');
      if (short) expect(short, `package-lock.json: ${name}`).not.toMatch(BANNED);
    }
  });

  it('CMP-31: commit của PR A không đổi package.json, package-lock.json, next.config.*, wrangler.jsonc, supabase/migrations và app/api không đổi', () => {
    const run = (...args) => execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
    // PR A (commit 72ff364) không được đụng các file này. Kiểm đúng commit của PR A, không so với main:
    // các PR sau (ví dụ thống kê tiến bộ) được phép thêm lib/server và app/api của riêng chúng.
    const PR_A = '72ff364';
    try {
      run('cat-file', '-e', `${PR_A}^{commit}`);
    } catch {
      return; // bản tải rút gọn không có commit này: chỉ còn kiểm danh sách thư viện ở test trên
    }
    const changed = run('show', '--name-only', '--format=', PR_A, '--', 'package.json', 'package-lock.json', 'next.config.ts', 'next.config.js', 'next.config.mjs', 'wrangler.jsonc', 'supabase/migrations', 'app/api', 'lib/security-headers.ts', 'lib/server', 'worker');
    expect(changed.split('\n').filter(Boolean)).toEqual([]);
  });

  it('CMP-31: header bảo mật vẫn không cần nới CSP (không unsafe-inline, không img-src/style-src mới)', async () => {
    const { PUBLIC_SECURITY_HEADERS } = await import('@/lib/security-headers.ts');
    const csp = PUBLIC_SECURITY_HEADERS.find((h) => h.key === 'Content-Security-Policy').value;
    expect(csp).not.toMatch(/unsafe-inline|unsafe-eval|data:|img-src|style-src|font-src/);
    expect(csp).toContain("connect-src 'self'");
  });

  it('CMP-31: Companion và Celebration không dùng ảnh, font hay tệp tĩnh mới', () => {
    for (const f of ['components/Companion.tsx', 'components/Celebration.tsx']) {
      expect(exists(f), `${f} phải có`).toBe(true);
      const src = stripComments(read(f));
      // Sửa 12/2026 (ICO-11): Companion được có <img> cho icon bố mẹ tải lên; Celebration vẫn không.
      const imgRule = f.endsWith('Companion.tsx') ? '' : '<img\\b|';
      expect(src, f).not.toMatch(new RegExp(`next\\/image|${imgRule}<Image\\b|\\.(png|jpe?g|gif|webp|svg|woff2?|ttf|mp3|wav|ogg)['"\`]|next\\/font|@font-face|url\\(`, 'i'));
    }
  });
});
