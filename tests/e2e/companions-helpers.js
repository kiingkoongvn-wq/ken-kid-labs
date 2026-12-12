// Dùng chung cho e2e Nhân vật hỗ trợ và màn chúc mừng (specs/companions.md, CMP-09..30). Không phải file test.
//
// Hợp đồng giao diện mà các test dựa vào (implementer phải theo):
// - `<Companion>`: phần tử bao `data-testid="companion"` có `data-companion` = mochi | pochi | hoshi | kumo (chữ thường) và
//   `data-expression` = happy | thinking | cheer; dòng thoại `data-testid="companion-line"` (aria-live=polite, aria-atomic=true; không dùng role=status).
//   Lời thoại là một phần tử của LINES[<Tên>][start|correct|wrong] trong lib/game/companions.ts.
// - Màn chơi của cả 7 game có đúng một `companion` (trước khu câu hỏi trong DOM); màn chọn tầng/chủ đề/đăng nhập thì không có.
// - Màn chúc mừng `data-testid="celebration"` (chứa `companion` cheer, một heading, `celebration-score` "<n> points", chữ "Stars: <S>",
//   `celebration-best` "Personal best!" trong vùng role=status khi vượt kỷ lục, và một câu `correct` trong `companion-line`).
// - Hoa giấy: vùng `aria-hidden="true"` có các phần tử con span/i (tối đa 40), `pointer-events: none`, animation CSS hữu hạn ≤ 4 giây.
// - Kỷ lục ở localStorage khóa `kl_best_<profileId>`, JSON { <game>: <điểm nguyên 0–10000> }.
// - Test dựng lời giải bằng cách gọi lib/game/*.ts trong Node (nhập động, chỉ gọi sau khi trang đã hiện ra).
import { expect } from './fixtures.js';
import { KEN } from './api-mock.js';
import { cardsOf, accName, playAll } from './memory-helpers.js';
import { stationUrl, questionOf as sciQuestion, choiceByText as sciChoice, liveFeedback as sciLive, nextButton as sciNext, header as sciHeader, findIn, playStation, hasHScroll } from './science-helpers.js';
import { startButton as dailyStart, dailyHeader, typeNumber, submitButton, resultOf as dailyResult, WRONG_NUMBER, playDaily, findScience } from './daily-helpers.js';
import { openPuzzle, fill, wrongGrid, checkBtn as logicCheck, resultOf as logicResult, notYet } from './logic-helpers.js';
import { openSession, playSession, cellAt, checkBtn as codeCheck, feedbackLive as codeLive, btn as codeBtn, resultOf as codeResult } from './code-helpers.js';
import { openReading, startQuestions, currentQuestion, choiceByText as rdgChoice, liveFeedback as rdgLive, nextButton as rdgNext, seeResultButton, playPassage, resultBox as rdgResult } from './reading-helpers.js';

export { hasHScroll };
export const GAMES = ['math', 'memory', 'science', 'daily', 'logic', 'code', 'reading'];
export const CAST = { math: 'mochi', memory: 'pochi', science: 'hoshi', reading: 'hoshi', logic: 'kumo', code: 'kumo', daily: 'kumo' };
export const NAME_OF = { mochi: 'Mochi', pochi: 'Pochi', hoshi: 'Hoshi', kumo: 'Kumo' };
// Số kết quả gửi lên /api/attempts khi chơi hết một bộ toàn đúng (không đổi so với trước PR, CMP-12).
export const ATTEMPTS = { math: 5, memory: 1, science: 10, daily: 5, logic: 1, code: 5, reading: 4 };
export const BEST_KEY = `kl_best_${KEN.id}`;
export const FORBIDDEN = /Failed|\bFail\b|Game over|\bWrong\b|Incorrect|Loser|Stupid/i;

export const companion = (page) => page.getByTestId('companion');
export const companionLine = (page) => page.getByTestId('companion-line');
export const celebration = (page) => page.getByTestId('celebration');
export const scoreOfPage = async (page) => {
  const text = (await page.getByTestId('celebration-score').innerText()).trim();
  const m = /^(\d+) points?$/.exec(text);
  expect(m, `celebration-score phải dạng "<điểm> points": "${text}"`).not.toBeNull();
  return Number(m[1]);
};
export const storedBest = (page) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? 'null'), BEST_KEY);
export const setStored = (page, key, raw) => page.evaluate(([k, v]) => localStorage.setItem(k, v), [key, raw]);
// Đặt giá trị localStorage trước khi trang chạy (chỉ đặt nếu chưa có, để tải lại trang không ghi đè).
export async function seedRaw(page, key, raw) {
  await page.addInitScript(([k, v]) => { if (localStorage.getItem(k) === null) localStorage.setItem(k, v); }, [key, raw]);
}

// Lời thoại thật của sản phẩm (nhập động để test đỏ vì thiếu phần tử/module chứ không vì thiếu file ngay khi nạp).
export const linesModule = () => import('../../lib/game/companions.ts');
export async function kindsOf(text, name) {
  const { LINES } = await linesModule();
  return ['start', 'correct', 'wrong'].filter((k) => LINES[name][k].includes(text));
}
export async function lineKind(page, game, kind) {
  const name = NAME_OF[CAST[game]];
  const { LINES } = await linesModule();
  const text = (await companionLine(page).first().innerText()).trim();
  expect(LINES[name][kind], `"${text}" phải là câu ${kind} của ${name}`).toContain(text);
  return text;
}

// Đếm và đọc mọi dòng thoại hiện có (màn chúc mừng có thể thêm một nhân vật nữa).
export const allLines = (page) => companionLine(page).allInnerTexts().then((xs) => xs.map((s) => s.trim()));

// ---- Mỗi game: open → answer → advance → complete → old result ----
const drivers = {};

// Math Dojo: /math?skill=neg.add&seed=3 (một khối: 1 ví dụ + 5 bài giá trị; sai thì chèn bài 類題).
drivers.math = {
  url: '/math?skill=neg.add&seed=3',
  anchor: (page) => page.getByTestId('prompt'),
  oldText: (page) => page.locator('main').innerText(),
  oldBox: (page) => page.getByText(/problems right on the first try/),
  oldButtons: (page) => [page.getByRole('link', { name: 'Back to lobby' })],
  async open(page) {
    const seed = 3;
    // Tiến độ đã lưu (kl_progress_*) làm đổi bộ bài của lượt sau: xóa để bộ bài khớp planSession({ due: [], learned: [] }).
    if (page.url().startsWith('http')) await page.evaluate(() => { for (const k of Object.keys(localStorage)) if (k.startsWith('kl_progress')) localStorage.removeItem(k); });
    const { planSession } = await import('../../lib/game/plan.ts');
    const { generate } = await import('../../lib/game/templates.ts');
    await page.goto(`/math?skill=neg.add&seed=${seed}`);
    await page.getByRole('button', { name: 'Skip warm-up' }).click();
    await page.getByRole('button', { name: 'Got it' }).click();
    await expect(page.getByTestId('prompt')).toBeVisible();
    return { items: planSession({ due: [], learned: [], tiers: {}, seed, focus: 'neg.add' }), index: 1, generate, count: 0 };
  },
  async answer(page, ctx, ok) {
    const { insertRetry } = await import('../../lib/game/plan.ts');
    const it = ctx.items[ctx.index];
    const p = ctx.generate(it.template, it.tier, it.seed);
    await expect(page.getByTestId('prompt')).toHaveText(p.prompt);
    for (const ch of String(ok ? p.answer : p.answer + 7)) await page.keyboard.press(ch);
    await page.getByRole('button', { name: 'Check this step' }).click();
    await expect(page.getByRole('button', { name: 'Next', exact: true })).toBeVisible();
    if (!ok && !it.retry) ctx.items = insertRetry(ctx.items, ctx.index);
    ctx.count++;
  },
  async advance(page, ctx) {
    await page.getByRole('button', { name: 'Next', exact: true }).click();
    ctx.index++;
  },
  async complete(page, ctx, { wrong = new Set() } = {}) {
    while (ctx.index < ctx.items.length) {
      await this.answer(page, ctx, !wrong.has(ctx.count));
      await this.advance(page, ctx);
    }
    await expect(page.getByRole('heading', { name: /Great work/ })).toBeVisible();
  },
  parse(text) {
    const m = /(\d+) of (\d+) problems right/.exec(text);
    return { correct: Number(m[1]), total: Number(m[2]), stars: null };
  },
  async again(page) {
    return this.open(page); // Math Dojo chỉ có liên kết về sảnh: mở lại trang để chơi bộ mới
  },
};

// Memory Match: /memory?theme=planets&tier=1&seed=7 (6 cặp).
const HIDDEN = /^Card \d+, hidden$/;
const keyOfCard = (n) => n.replace(/^Picture: /, '');
drivers.memory = {
  url: '/memory?theme=planets&tier=1&seed=7',
  anchor: (page) => page.getByTestId('memory-grid'),
  oldText: (page) => page.locator('main').innerText(),
  oldBox: (page) => page.getByText('All matched!'),
  oldButtons: (page) => [page.getByRole('button', { name: 'Play again', exact: true }), page.getByRole('button', { name: 'Choose a theme', exact: true })],
  async open(page) {
    await page.goto('/memory?theme=planets&tier=1&seed=7');
    await expect(cardsOf(page).first()).toBeVisible();
    return { known: new Map(), done: new Set(), pending: null, pairs: (await cardsOf(page).count()) / 2 };
  },
  // Lật cho tới khi được đúng kết quả mong muốn ('match' | 'mismatch'); trả kết quả cuối cùng quan sát được.
  async step(page, ctx, want) {
    const cards = cardsOf(page);
    const n = await cards.count();
    const settle = async () => {
      if (!ctx.pending) return;
      for (const i of ctx.pending) await expect(cards.nth(i)).toHaveAccessibleName(HIDDEN, { timeout: 5000 });
      ctx.pending = null;
    };
    const flip = async (i) => {
      await cards.nth(i).click();
      await expect(cards.nth(i)).not.toHaveAccessibleName(HIDDEN);
      ctx.known.set(i, keyOfCard(await accName(cards.nth(i))));
      return ctx.known.get(i);
    };
    const open = () => Array.from({ length: n }, (_, i) => i).filter((i) => !ctx.done.has(i));
    for (let guard = 0; guard < 20; guard++) {
      await settle();
      const rest = open();
      const known = rest.filter((i) => ctx.known.has(i));
      const pair = known.map((i) => [i, known.find((j) => j !== i && ctx.known.get(j) === ctx.known.get(i))]).find(([, j]) => j !== undefined);
      let a;
      let b;
      let aUp = false;
      if (want === 'match' && pair) [a, b] = pair;
      else {
        a = rest.find((i) => !ctx.known.has(i)) ?? rest[0];
        if (!ctx.known.has(a)) {
          await flip(a);
          aUp = true;
        }
        const ka = ctx.known.get(a);
        const partner = known.find((j) => j !== a && ctx.known.get(j) === ka);
        const unknownOther = rest.find((j) => j !== a && !ctx.known.has(j));
        const differing = known.find((j) => j !== a && ctx.known.get(j) !== ka);
        b = (want === 'match' ? partner ?? unknownOther : differing ?? unknownOther) ?? rest.find((j) => j !== a);
      }
      if (!aUp) await cards.nth(a).click();
      if (!ctx.known.has(b)) await flip(b);
      else await cards.nth(b).click();
      if (ctx.known.get(a) === ctx.known.get(b)) {
        ctx.done.add(a);
        ctx.done.add(b);
        if (want === 'match') return 'match';
        continue; // chỉ muốn lật sai: ghép được thì thử tiếp
      }
      ctx.pending = [a, b];
      if (want === 'mismatch') return 'mismatch';
    }
    throw new Error(`không tạo được kết quả ${want}`);
  },
  async answer(page, ctx, ok) {
    const r = await this.step(page, ctx, ok ? 'match' : 'mismatch');
    expect(r).toBe(ok ? 'match' : 'mismatch');
  },
  async advance() {},
  async complete(page) {
    await playAll(page);
    await expect(page.getByText('All matched!')).toBeVisible();
  },
  parse(text, ctx) {
    const stars = Number(/(?<![\d/])([0-3]) stars?\b/.exec(text)[1]);
    const total = ctx.pairs;
    return { correct: Math.round((total * stars) / 3), total, stars };
  },
  async again(page, ctx) {
    await page.getByRole('button', { name: 'Play again', exact: true }).click();
    await expect(cardsOf(page).first()).toBeVisible();
    ctx.known = new Map();
    ctx.done = new Set();
    ctx.pending = null;
    await expect(page.getByTestId('memory-grid').getByRole('button').first()).toHaveAccessibleName(HIDDEN);
    return ctx;
  },
};

// Science Quiz: /science?topic=life&tier=1&seed=3.
drivers.science = {
  url: stationUrl('life', 1, 3),
  anchor: (page) => page.getByTestId('science-question'),
  oldText: (page) => page.getByTestId('science-result').innerText(),
  oldBox: (page) => page.getByTestId('science-result'),
  oldButtons: (page) => [page.getByRole('button', { name: 'Play again', exact: true }), page.getByRole('button', { name: 'Choose topic', exact: true })],
  async open(page) {
    await page.goto(stationUrl('life', 1, 3));
    await expect(sciHeader(page, 1)).toBeVisible();
    await expect(page.getByTestId('science-choices').getByRole('button').first()).toBeVisible();
    return { topic: 'life', tier: 1 };
  },
  async answer(page, ctx, ok) {
    await expect(sciQuestion(page)).toBeVisible();
    const text = (await sciQuestion(page).innerText()).trim();
    const { item } = findIn(ctx.topic, ctx.tier, text);
    const pick = ok ? item.answer : (item.answer + 1) % item.choices.length;
    await sciChoice(page, item.choices[pick]).click();
    await expect(sciLive(page)).toContainText(ok ? 'Correct ✓' : 'Not quite ✗');
  },
  async advance(page) {
    await sciNext(page).click();
  },
  async complete(page, ctx, { wrong = new Set() } = {}) {
    await playStation(page, { topic: ctx.topic, tier: ctx.tier, wrong });
    await expect(page.getByTestId('science-result')).toBeVisible();
  },
  parse(text) {
    const m = /(\d+) of (\d+) correct/.exec(text);
    return { correct: Number(m[1]), total: Number(m[2]), stars: Number(/(?<![\d/])([0-3]) stars?\b/.exec(text)[1]) };
  },
  async again(page, ctx) {
    await page.getByRole('button', { name: 'Play again', exact: true }).click();
    await expect(sciHeader(page, 1)).toBeVisible();
    return ctx;
  },
};

// Daily Challenge: /daily?date=2026-03-04. Đáp số của câu toán/dãy số được học bằng một lượt trả lời sai (như daily.spec.js),
// rồi xóa bản ghi ngày và mở lại; vì vậy open() gửi thêm 5 kết quả sai vào mock trước khi bộ thật bắt đầu.
const DAILY_DATE = '2026-03-04';
drivers.daily = {
  url: `/daily?date=${DAILY_DATE}`,
  anchor: (page) => page.getByTestId('daily-question'),
  oldText: (page) => dailyResult(page).innerText(),
  oldBox: (page) => dailyResult(page),
  oldButtons: () => [],
  async open(page) {
    await page.goto(`/daily?date=${DAILY_DATE}`);
    const first = await playDaily(page);
    await expect(dailyResult(page)).toBeVisible();
    await page.evaluate(() => {
      for (const k of Object.keys(localStorage)) if (k.startsWith('kl_daily_') || k.startsWith('kl_best_')) localStorage.removeItem(k);
    });
    await page.goto(`/daily?date=${DAILY_DATE}`);
    await expect(dailyStart(page)).toBeVisible();
    await dailyStart(page).click();
    await expect(dailyHeader(page, 1)).toBeVisible();
    return { learned: first.learned, n: 1 };
  },
  async answer(page, ctx, ok) {
    await expect(dailyHeader(page, ctx.n)).toBeVisible();
    const choices = page.getByTestId('science-choices');
    const keypad = page.getByTestId('keypad');
    await expect(choices.or(keypad).first()).toBeVisible();
    if (await choices.isVisible()) {
      const { item } = findScience((await page.getByTestId('daily-question').innerText()).trim());
      const pick = ok ? item.answer : (item.answer + 1) % item.choices.length;
      await sciChoice(page, item.choices[pick]).click();
    } else {
      await typeNumber(page, ok ? String(ctx.learned[ctx.n]) : WRONG_NUMBER);
      await submitButton(page).click();
    }
    await expect(sciLive(page)).toContainText(ok ? 'Correct ✓' : 'Not quite ✗');
  },
  async advance(page, ctx) {
    await page.getByRole('button', { name: ctx.n === 5 ? 'Finish' : 'Next', exact: true }).click();
    ctx.n++;
  },
  async complete(page, ctx, { wrong = new Set() } = {}) {
    for (let k = 0; k < 5; k++) {
      await this.answer(page, ctx, !wrong.has(k));
      await this.advance(page, ctx);
    }
    await expect(dailyResult(page)).toBeVisible();
  },
  parse(text) {
    const m = /(\d+) of (\d+) correct/.exec(text);
    return { correct: Number(m[1]), total: Number(m[2]), stars: Number(/(?<![\d/])([0-3]) stars?\b/.exec(text)[1]) };
  },
  async again(page, ctx) {
    await page.evaluate(() => {
      for (const k of Object.keys(localStorage)) if (k.startsWith('kl_daily_')) localStorage.removeItem(k);
    });
    await page.goto(`/daily?date=${DAILY_DATE}`);
    await expect(dailyStart(page)).toBeVisible();
    await dailyStart(page).click();
    await expect(dailyHeader(page, 1)).toBeVisible();
    ctx.n = 1;
    return ctx;
  },
};

// Logic Lab: /logic?tier=1&seed=21 (đáp án lấy từ generatePuzzle).
drivers.logic = {
  url: '/logic?tier=1&seed=21',
  anchor: (page) => page.getByTestId('logic-clues'),
  oldText: (page) => logicResult(page).innerText(),
  oldBox: (page) => logicResult(page),
  oldButtons: (page) => [page.getByRole('button', { name: 'Next puzzle', exact: true }), page.getByRole('button', { name: 'Choose tier', exact: true })],
  async open(page, seed = 21) {
    return { pz: await openPuzzle(page, 1, seed) };
  },
  async answer(page, ctx, ok) {
    await fill(page, ctx.pz, ok ? ctx.pz.solution : wrongGrid(ctx.pz));
    await logicCheck(page).click();
    if (ok) await expect(logicResult(page)).toBeVisible();
    else await expect(notYet(page)).toBeVisible();
  },
  async advance() {},
  async complete(page, ctx) {
    await this.answer(page, ctx, true);
  },
  parse(text) {
    return { correct: null, total: null, stars: Number(/(?<![\d/])([0-3]) stars?\b/.exec(text)[1]) };
  },
  async again(page, ctx) {
    await page.getByRole('button', { name: 'Next puzzle', exact: true }).click();
    await expect(page.getByTestId('logic-clues')).toBeVisible();
    return ctx; // puzzle mới có seed ngẫu nhiên: test dùng bản mở bằng URL khi cần lời giải
  },
};

// Code Quest: /code?tier=1&seed=5.
drivers.code = {
  url: '/code?tier=1&seed=5',
  anchor: (page) => page.getByTestId('code-program'),
  oldText: (page) => codeResult(page).innerText(),
  oldBox: (page) => codeResult(page),
  oldButtons: (page) => [page.getByRole('button', { name: 'Play again', exact: true }), page.getByRole('button', { name: 'Choose tier', exact: true })],
  async open(page) {
    return { session: await openSession(page, 1, 5), i: 0 };
  },
  async answer(page, ctx, ok) {
    const q = ctx.session[ctx.i];
    const cell = ok ? q.result.final : q.puzzle.start;
    await cellAt(page, cell.x, cell.y).click();
    await codeCheck(page).click();
    await expect(codeLive(page)).toContainText(ok ? 'Correct ✓' : 'Not quite ✗');
  },
  async advance(page, ctx) {
    await codeBtn(page, ctx.i === 4 ? 'Finish' : 'Next').click();
    ctx.i++;
  },
  async complete(page, ctx, { wrong = new Set() } = {}) {
    await playSession(page, ctx.session, { right: (i) => !wrong.has(i) });
    await expect(codeResult(page)).toBeVisible();
  },
  parse(text) {
    const m = /(\d+) of (\d+) correct/.exec(text);
    return { correct: Number(m[1]), total: Number(m[2]), stars: Number(/(?<![\d/])([0-3]) stars?\b/.exec(text)[1]) };
  },
  async again(page, ctx) {
    await page.getByRole('button', { name: 'Play again', exact: true }).click();
    await expect(page.getByTestId('code-program')).toBeVisible();
    ctx.i = 0;
    return ctx; // phiên mới có seed ngẫu nhiên
  },
};

// STEM Reading: /reading?topic=space&level=1&seed=9.
drivers.reading = {
  url: '/reading?topic=space&level=1&seed=9',
  anchor: (page) => page.getByTestId('reading-passage'),
  oldText: (page) => rdgResult(page).innerText(),
  oldBox: (page) => rdgResult(page),
  oldButtons: (page) => [page.getByRole('button', { name: 'Next passage', exact: true }), page.getByRole('button', { name: 'Choose topic', exact: true })],
  async open(page) {
    const { passage } = await openReading(page, 'space', 1, 9);
    return { passage, k: 0, started: false };
  },
  async answer(page, ctx, ok) {
    if (!ctx.started) {
      await startQuestions(page);
      ctx.started = true;
    }
    const it = await currentQuestion(page, ctx.passage, ctx.k);
    const pick = ok ? it.answer : (it.answer + 1) % it.choices.length;
    await rdgChoice(page, it.choices[pick]).click();
    await expect(rdgLive(page)).toContainText(ok ? 'Correct ✓' : 'Not quite ✗');
  },
  async advance(page, ctx) {
    await (ctx.k < 3 ? rdgNext(page) : seeResultButton(page)).click();
    ctx.k++;
  },
  async complete(page, ctx, { wrong = new Set() } = {}) {
    await playPassage(page, { passage: ctx.passage, wrong });
  },
  parse(text) {
    const m = /(\d+) of (\d+) correct/.exec(text);
    return { correct: Number(m[1]), total: Number(m[2]), stars: Number(/(?<![\d/])([0-3]) stars?\b/.exec(text)[1]) };
  },
  async again(page) {
    await page.getByRole('button', { name: 'Next passage', exact: true }).click();
    const { passage } = await (async () => {
      const heading = page.getByTestId('reading-passage').getByRole('heading').first();
      await expect(heading).toBeVisible();
      const title = (await heading.innerText()).trim();
      const { passagesOf } = await import('./reading-helpers.js');
      return { passage: passagesOf('space', 1).find((p) => p.title === title) };
    })();
    return { passage, k: 0, started: false };
  },
};

export const driver = (game) => drivers[game];

// Mở màn chơi rồi chơi hết một bộ; trả { d, ctx } sau khi phần tử kết quả cũ đã hiện.
export async function playToEnd(page, game, opts = {}) {
  const d = drivers[game];
  const ctx = await d.open(page);
  await d.complete(page, ctx, opts);
  return { d, ctx };
}

// Phần tử hoa giấy: vùng aria-hidden có ít nhất 3 phần tử con span/i; trả mảng tính toán style của từng mảnh.
export function confettiInfo(page) {
  return page.evaluate(() => {
    const pieces = [];
    const containers = [];
    for (const el of document.querySelectorAll('[aria-hidden="true"]')) {
      const kids = el.querySelectorAll('span, i');
      if (kids.length < 3 || el.closest('svg') || el.tagName.toLowerCase() === 'svg') continue;
      containers.push({
        pe: getComputedStyle(el).pointerEvents,
        display: getComputedStyle(el).display,
        inCelebration: !!el.closest('[data-testid="celebration"]'),
        count: kids.length,
      });
      for (const k of kids) {
        const cs = getComputedStyle(k);
        const first = (v) => parseFloat(String(v).split(',')[0]) || 0;
        pieces.push({
          name: cs.animationName,
          iterations: cs.animationIterationCount.split(',')[0].trim(),
          duration: first(cs.animationDuration),
          delay: first(cs.animationDelay),
          display: cs.display,
        });
      }
    }
    return { pieces, containers, canvas: document.querySelectorAll('canvas').length };
  });
}

// Hộp kích thước điện thoại.
export const PHONE = { width: 360, height: 740 };
