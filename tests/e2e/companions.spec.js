// CMP-09..12, CMP-14, CMP-16, CMP-18..27, CMP-29, CMP-30: nhân vật hỗ trợ và màn chúc mừng trên bản build.
// /api/* được giả lập; speechSynthesis không dùng. Hợp đồng giao diện: xem đầu file companions-helpers.js
// (data-testid companion / companion-line / celebration / celebration-score / celebration-best, data-companion, data-expression).
import { test, expect } from './fixtures.js';
import AxeBuilder from '@axe-core/playwright';
import { mockApi, KEN } from './api-mock.js';
import { tierButton as logicTier } from './logic-helpers.js';
import { tierButton as codeTier } from './code-helpers.js';
import {
  GAMES, CAST, NAME_OF, ATTEMPTS, BEST_KEY, FORBIDDEN, PHONE,
  companion, companionLine, celebration, scoreOfPage, storedBest, setStored, seedRaw, kindsOf, lineKind, allLines,
  driver, playToEnd, confettiInfo, hasHScroll,
} from './companions-helpers.js';

const login = (page) => mockApi(page, { loggedIn: true });
const STARS = /\bStars: ([0-3])\b/;
const SLOW = { timeout: 90_000 };

async function a11y(page, where) {
  const r = await new AxeBuilder({ page }).analyze();
  expect(r.violations.filter((v) => ['serious', 'critical'].includes(v.impact)).map((v) => `${where}: ${v.id}`)).toEqual([]);
}
// Chờ dòng thoại hiện một câu thuộc loại `kind` của nhân vật game (xác nhận cả việc nó là câu của đúng nhân vật).
async function waitKind(page, game, kind) {
  const name = NAME_OF[CAST[game]];
  await expect
    .poll(async () => (await Promise.all((await allLines(page)).map((t) => kindsOf(t, name)))).some((ks) => ks.includes(kind)), { timeout: 5000, message: `companion-line phải là câu ${kind} của ${name}` })
    .toBe(true);
}
async function finish(page, game, opts) {
  const run = await playToEnd(page, game, opts);
  await expect(celebration(page)).toBeVisible();
  return run;
}
// Chơi lại một bộ mới: Logic và Code mở lại bằng URL (cùng seed) để còn biết lời giải; còn lại dùng nút/hàm `again` của game.
async function replay(page, game, ctx) {
  const d = driver(game);
  if (game === 'logic' || game === 'code') {
    const next = await d.open(page);
    await d.complete(page, next);
    return next;
  }
  const next = await d.again(page, ctx);
  await d.complete(page, next);
  return next;
}
const ATTEMPT_RE = /points|best|aquo|fuwa|mebu|pip|celebration|companion|kl_best/i;

// ---------- CMP-09: xuất hiện trong game ----------
for (const game of GAMES) {
  test(`CMP-09: ${game}: màn chơi có đúng một nhân vật ${NAME_OF[CAST[game]]}, biểu cảm thinking hoặc happy, lời thoại là câu start, đứng trước khu câu hỏi`, async ({ page }) => {
    await login(page);
    const d = driver(game);
    await d.open(page);
    await expect(companion(page)).toHaveCount(1);
    await expect(companion(page)).toHaveAttribute('data-companion', CAST[game]);
    expect(['thinking', 'happy']).toContain(await companion(page).getAttribute('data-expression'));
    await expect(companionLine(page)).toHaveCount(1);
    await lineKind(page, game, 'start');
    const anchor = await d.anchor(page).elementHandle();
    const before = await companion(page).evaluate((el, a) => !el.contains(a) && !!(el.compareDocumentPosition(a) & Node.DOCUMENT_POSITION_FOLLOWING), anchor);
    expect(before, 'nhân vật phải đứng trước khu câu hỏi trong thứ tự DOM').toBe(true);
    await expect(celebration(page)).toHaveCount(0);
  });
}

test('CMP-09: chưa đăng nhập thì mọi game nhắc chọn người chơi và không có nhân vật; đăng nhập rồi mới có', async ({ page }) => {
  const state = await mockApi(page);
  for (const path of ['/math', '/memory', '/science', '/daily', '/logic', '/code', '/reading']) {
    await page.goto(path);
    await expect(page.getByText('Please choose your player first.'), path).toBeVisible();
    await expect(companion(page), path).toHaveCount(0);
    await expect(celebration(page), path).toHaveCount(0);
  }
  state.loggedIn = true;
  await page.goto('/reading?topic=space&level=1&seed=9');
  await expect(page.getByTestId('reading-passage')).toBeVisible();
  await expect(companion(page)).toHaveCount(1);
});

test('CMP-09: màn chọn chủ đề hay tầng (Memory, Science, Logic, Code, Reading) không có nhân vật; vào màn chơi rồi mới có', async ({ page }) => {
  await login(page);
  const picks = {
    '/memory': page.getByRole('button', { name: /Planets/i }),
    '/science': page.getByTestId('topic-life'),
    '/logic': logicTier(page, 1),
    '/code': codeTier(page, 1),
    '/reading': page.getByTestId('topic-space'),
  };
  for (const [path, picker] of Object.entries(picks)) {
    await page.goto(path);
    await expect(picker, path).toBeVisible();
    await expect(companion(page), `${path}: màn chọn`).toHaveCount(0);
  }
  await page.goto('/reading');
  await page.getByTestId('topic-space').getByRole('button', { name: /^B1/ }).click();
  await expect(companion(page)).toHaveCount(1);
  await expect(companion(page)).toHaveAttribute('data-companion', 'mebu');
});

// ---------- CMP-10, CMP-11: lời thoại đổi theo đúng/sai ----------
for (const game of ['math', 'science', 'daily', 'code', 'reading']) {
  test(`CMP-10: ${game}: trả lời đúng ba câu liên tiếp thì lời thoại đổi sang câu correct, nhân vật cheer hoặc happy, các câu liền nhau khác nhau`, async ({ page }) => {
    await login(page);
    const d = driver(game);
    const ctx = await d.open(page);
    const lines = [];
    for (let k = 0; k < 3; k++) {
      await d.answer(page, ctx, true);
      await waitKind(page, game, 'correct');
      expect(['cheer', 'happy']).toContain(await companion(page).first().getAttribute('data-expression'));
      lines.push((await companionLine(page).first().innerText()).trim());
      await d.advance(page, ctx);
    }
    expect(new Set(lines).size, `ba câu trả lời đúng cho ${lines.join(' | ')}`).toBeGreaterThanOrEqual(2);
    for (let k = 1; k < lines.length; k++) expect(lines[k], `câu ${k} lặp lại câu trước`).not.toBe(lines[k - 1]);
  });

  test(`CMP-11: ${game}: trả lời sai thì lời thoại là câu wrong, nhân vật thinking, không có Failed, Game over hay Wrong`, async ({ page }) => {
    await login(page);
    const d = driver(game);
    const ctx = await d.open(page);
    await d.answer(page, ctx, false);
    await waitKind(page, game, 'wrong');
    await expect(companion(page).first()).toHaveAttribute('data-expression', 'thinking');
    expect(await companion(page).first().innerText()).not.toMatch(FORBIDDEN);
    expect(await page.locator('body').innerText()).not.toMatch(/Failed|Game over|\bWrong\b/);
  });
}

test('CMP-10: memory: ghép được một cặp thì lời thoại là câu correct, nhân vật cheer hoặc happy', async ({ page }) => {
  await login(page);
  const d = driver('memory');
  const ctx = await d.open(page);
  await d.answer(page, ctx, true);
  await waitKind(page, 'memory', 'correct');
  expect(['cheer', 'happy']).toContain(await companion(page).first().getAttribute('data-expression'));
  const first = (await companionLine(page).first().innerText()).trim();
  await d.answer(page, ctx, true);
  await waitKind(page, 'memory', 'correct');
  expect((await companionLine(page).first().innerText()).trim(), 'hai cặp liền nhau không lặp một câu').not.toBe(first);
});

test('CMP-11: memory: lật hai thẻ không khớp thì lời thoại là câu wrong, nhân vật thinking, không có Failed hay Game over', async ({ page }) => {
  await login(page);
  const d = driver('memory');
  const ctx = await d.open(page);
  await d.answer(page, ctx, false);
  await waitKind(page, 'memory', 'wrong');
  await expect(companion(page).first()).toHaveAttribute('data-expression', 'thinking');
  expect(await page.locator('body').innerText()).not.toMatch(/Failed|Game over|\bWrong\b/);
});

test('CMP-10: logic: giải đúng câu đố thì lời thoại là câu correct', async ({ page }) => {
  await login(page);
  const d = driver('logic');
  const ctx = await d.open(page);
  await d.answer(page, ctx, true);
  await waitKind(page, 'logic', 'correct');
  expect(['cheer', 'happy']).toContain(await companion(page).first().getAttribute('data-expression'));
});

test('CMP-11: logic: kiểm chưa đúng thì lời thoại là câu wrong, nhân vật thinking, không có Failed hay Game over', async ({ page }) => {
  await login(page);
  const d = driver('logic');
  const ctx = await d.open(page);
  await d.answer(page, ctx, false);
  await waitKind(page, 'logic', 'wrong');
  await expect(companion(page).first()).toHaveAttribute('data-expression', 'thinking');
  expect(await companion(page).first().innerText()).not.toMatch(FORBIDDEN);
  expect(await page.locator('body').innerText()).not.toMatch(/Failed|Game over|\bWrong\b/);
});

// ---------- CMP-12: không đổi hành vi game ----------
const LIVE = { math: /Correct!/, science: /Correct ✓/, daily: /Correct ✓/, code: /Correct ✓/, reading: /Correct ✓/ };
for (const game of Object.keys(LIVE)) {
  test(`CMP-12: ${game}: vùng thông báo có sẵn của game vẫn có mặt, nhân vật không có phần tử bấm được hay nhận Tab`, async ({ page }) => {
    await login(page);
    const d = driver(game);
    const ctx = await d.open(page);
    await expect(companion(page)).toHaveCount(1);
    await d.answer(page, ctx, true);
    const own = page.locator(':is([aria-live], [role="status"]):not([data-testid="companion-line"])').filter({ hasText: LIVE[game] });
    await expect(own.first(), 'vùng aria-live của game vẫn là nguồn thông báo chính').toBeVisible();
    // Sửa 12/2026 (HLP-04): math, science, code, reading có đúng một nút chạm nhân vật "Tap <tên> for a cheer"; daily vẫn không có gì bấm được.
    const tapGame = game !== 'daily';
    await expect(companion(page).locator('a, input, select, textarea, summary, [tabindex], [contenteditable]')).toHaveCount(0);
    await expect(companion(page).locator('button')).toHaveCount(tapGame ? 1 : 0);
    // Tab chỉ có thể dừng ở nút chạm nhân vật (nếu có), không dừng ở phần tử nào khác trong nhân vật.
    const startTag = await page.evaluate(() => document.activeElement?.tagName);
    for (let i = 0; i < 12; i++) {
      await page.keyboard.press('Tab');
      const where = await page.evaluate(() => {
        const el = document.activeElement;
        if (!el?.closest('[data-testid="companion"]')) return 'outside';
        return el.matches('button[aria-label^="Tap "]') ? 'tap' : 'other';
      });
      expect(tapGame ? where !== 'other' : where === 'outside', `Tab lần ${i + 1} (bắt đầu ở ${startTag})`).toBe(true);
    }
  });
}

test('CMP-12: logic: "Not yet — N of M correct" vẫn là vùng aria-live của game; memory: dòng sự thật vẫn có', async ({ page }) => {
  await login(page);
  const logic = driver('logic');
  const lctx = await logic.open(page);
  await expect(companion(page)).toHaveCount(1);
  await logic.answer(page, lctx, false);
  await expect(page.locator(':is([aria-live], [role="status"]):not([data-testid="companion-line"])').filter({ hasText: /Not yet — \d+ of \d+ correct/ })).toBeVisible();
  // Sửa 12/2026 (HLP-04): Logic Lab có nút chạm nhân vật; Memory Match thì không.
  await expect(companion(page).locator('a, input, [tabindex]')).toHaveCount(0);
  await expect(companion(page).locator('button')).toHaveCount(1);
  const memory = driver('memory');
  await memory.open(page);
  await expect(companion(page)).toHaveCount(1);
  await expect(page.locator('[aria-live="polite"]:not([data-testid="companion-line"])').first()).toBeAttached();
  await expect(companion(page).locator('a, button, input, [tabindex]')).toHaveCount(0);
});

for (const game of GAMES) {
  test(`CMP-12: ${game}: chơi hết một bộ toàn đúng thì POST /api/attempts đúng số kết quả như trước, không thêm trường hay dữ liệu của nhân vật`, async ({ page }) => {
    const state = await login(page);
    const d = driver(game);
    const ctx = await d.open(page);
    const baseline = state.attempts.flatMap((b) => b.attempts).length; // daily đã gửi 5 kết quả ở lượt học đáp số
    await d.complete(page, ctx);
    await expect(celebration(page)).toBeVisible();
    await expect.poll(() => state.attempts.flatMap((b) => b.attempts).length - baseline).toBe(ATTEMPTS[game]);
    await page.waitForTimeout(600);
    const all = state.attempts.flatMap((b) => b.attempts);
    expect(all.length - baseline, 'không có kết quả nào thêm sau màn chúc mừng').toBe(ATTEMPTS[game]);
    const mine = all.slice(baseline);
    expect(JSON.stringify(mine)).not.toMatch(ATTEMPT_RE);
    expect(JSON.stringify(mine)).not.toContain(KEN.id);
    for (const a of mine) {
      expect(a.game).toBe(game);
      expect(Object.keys(a).sort()).toEqual(Object.keys(mine[0]).sort());
    }
  });
}

// ---------- CMP-14, CMP-18, CMP-19: màn chúc mừng ----------
for (const game of GAMES) {
  test(`CMP-18: ${game}: màn chúc mừng chỉ hiện khi bộ đã xong; có nhân vật cheer, heading, điểm, sao và một câu correct`, async ({ page }) => {
    await login(page);
    const d = driver(game);
    const ctx = await d.open(page);
    await expect(celebration(page)).toHaveCount(0);
    if (!['memory', 'logic'].includes(game)) {
      await d.answer(page, ctx, true);
      await expect(celebration(page), 'giữa chừng chưa có màn chúc mừng').toHaveCount(0);
      await d.advance(page, ctx);
      await expect(celebration(page)).toHaveCount(0);
      const again = await d.open(page);
      await d.complete(page, again);
    } else {
      await d.complete(page, ctx);
    }
    const box = celebration(page);
    await expect(box).toBeVisible();
    await expect(box.getByTestId('companion')).toHaveCount(1);
    await expect(box.getByTestId('companion')).toHaveAttribute('data-companion', CAST[game]);
    await expect(box.getByTestId('companion')).toHaveAttribute('data-expression', 'cheer');
    const heading = box.getByRole('heading');
    expect(await heading.count(), 'một heading ngắn').toBeGreaterThanOrEqual(1);
    expect((await heading.first().innerText()).trim().length).toBeGreaterThan(0);
    expect((await heading.first().innerText()).trim().length).toBeLessThanOrEqual(40);
    expect(await scoreOfPage(page)).toBeGreaterThan(0);
    expect(await box.innerText()).toMatch(STARS);
    expect(await box.innerText()).not.toMatch(FORBIDDEN);
    const name = NAME_OF[CAST[game]];
    const said = (await box.getByTestId('companion-line').first().innerText()).trim();
    expect(await kindsOf(said, name), `lời chúc "${said}" phải là câu correct`).toContain('correct');
    await expect(box.getByTestId('companion-line')).toHaveCount(1);
  });

  const variants = ['memory', 'logic'].includes(game) ? [['toàn đúng', new Set()]] : [['toàn đúng', new Set()], ['sai một câu', new Set([1])]];
  for (const [label, wrong] of variants) {
    test(`CMP-14: ${game}: ${label} thì điểm = correct × 10 và số sao trên màn chúc mừng khớp phần tử kết quả cũ`, async ({ page }) => {
      await login(page);
      const { d, ctx } = await finish(page, game, { wrong });
      const old = d.parse(await d.oldText(page), ctx);
      const score = await scoreOfPage(page);
      expect(Number.isInteger(score) && score >= 0 && score <= 10000).toBe(true);
      expect(score % 10).toBe(0);
      if (old.correct !== null) {
        expect(old.total, 'total ≥ 1').toBeGreaterThanOrEqual(1);
        expect(old.correct).toBeLessThanOrEqual(old.total);
        expect(score, `điểm của ${game}: ${old.correct}/${old.total}`).toBe(old.correct * 10);
      }
      const text = await celebration(page).innerText();
      const shown = STARS.exec(text);
      expect(shown, `màn chúc mừng phải có "Stars: <S>": ${text}`).not.toBeNull();
      if (old.stars !== null) expect(Number(shown[1]), 'sao phải bằng phần tử kết quả cũ').toBe(old.stars);
      expect(Number(shown[1])).toBeLessThanOrEqual(3);
      if (game === 'reading' && label === 'toàn đúng') expect(score).toBe(40);
      if (game === 'reading' && label === 'sai một câu') expect(score).toBe(30);
      if (game === 'science' && label === 'sai một câu') expect(score).toBe(90);
      if (game === 'code' && label === 'sai một câu') expect(score).toBe(40);
    });
  }

  test(`CMP-19: ${game}: phần tử kết quả cũ vẫn có đủ chữ và nút, nằm cùng màn với màn chúc mừng và không bị che`, async ({ page }) => {
    await login(page);
    const { d } = await finish(page, game);
    const expectText = {
      math: [/Great work/, /problems right on the first try/],
      memory: [/All matched!/, /\d+ turns/],
      science: [/Station complete!/, /\d+ of 10 correct/],
      daily: [/Today's challenge is done!/, /\d+ of 5 correct/, /Come back tomorrow/, /Streak: /],
      logic: [/Solved ✓/],
      code: [/\d+ of 5 correct/],
      reading: [/\d+ of 4 correct/],
    }[game];
    await expect(d.oldBox(page).first()).toBeVisible();
    const text = game === 'math' || game === 'memory' ? await page.locator('main').innerText() : await d.oldText(page);
    for (const re of expectText) expect(text, `${game}: ${re}`).toMatch(re);
    await expect(celebration(page)).toBeVisible();
    for (const b of d.oldButtons(page)) {
      await expect(b).toBeVisible();
      await b.click({ trial: true }); // trial: kiểm nhận được lượt bấm, không bị phần tử khác (màn chúc mừng, hoa giấy) che
    }
  });
}

test('CMP-18: reading: 0 sao thì màn chúc mừng có lời động viên, vẫn có điểm và câu correct, không có Failed hay Game over', async ({ page }) => {
  await login(page);
  await finish(page, 'reading', { wrong: new Set([0, 1, 2, 3]) });
  const box = celebration(page);
  const text = await box.innerText();
  expect(STARS.exec(text)?.[1], text).toBe('0');
  expect(await scoreOfPage(page)).toBe(0);
  expect(text).not.toMatch(FORBIDDEN);
  const rest = text.replace(/\d+ points?|Stars: \d+/g, '').replace(/[^A-Za-z]/g, '');
  expect(rest.length, `lời động viên trong: ${text}`).toBeGreaterThanOrEqual(8);
  await expect(box.getByTestId('companion')).toHaveAttribute('data-expression', 'cheer');
  const said = (await box.getByTestId('companion-line').first().innerText()).trim();
  expect(await kindsOf(said, 'Mebu')).toContain('correct');
  await expect(page.getByTestId('celebration-best'), 'điểm 0 không bao giờ là kỷ lục').toHaveCount(0);
  expect(await storedBest(page)).toBeNull();
});

// ---------- CMP-20, CMP-21: kỷ lục ----------
for (const game of GAMES) {
  test(`CMP-20: ${game}: vượt kỷ lục thì hiện "Personal best!" trong vùng status và lưu điểm; bằng hay thấp hơn thì không hiện và kỷ lục không đổi`, async ({ page }) => {
    test.setTimeout(120_000);
    await login(page);
    const { ctx } = await finish(page, game);
    const score = await scoreOfPage(page);
    expect(score).toBeGreaterThan(0);
    // Lần đầu: chưa có kỷ lục nên điểm > 0 là kỷ lục.
    const best = page.getByTestId('celebration-best');
    await expect(best).toBeVisible();
    await expect(best).toHaveText(/Personal best!/);
    expect(await best.evaluate((el) => !!el.closest('[aria-live="polite"], [role="status"]')), '"Personal best!" phải nằm trong vùng role=status').toBe(true);
    expect((await storedBest(page))?.[game]).toBe(score);
    // Mỗi lượt chơi lại: điểm đọc từ chính màn chúc mừng của lượt đó, kỳ vọng suy ra từ kỷ lục đang lưu.
    const expectRun = async (prev, label) => {
      await expect(celebration(page)).toBeVisible();
      const s = await scoreOfPage(page);
      if (s > prev) {
        await expect(page.getByTestId('celebration-best'), `${label}: ${s} > ${prev} thì là kỷ lục`).toBeVisible();
        expect((await storedBest(page))?.[game]).toBe(s);
      } else {
        await expect(page.getByTestId('celebration-best'), `${label}: ${s} <= ${prev} thì không hiện`).toHaveCount(0);
        expect((await storedBest(page))?.[game]).toBe(prev);
      }
      return s;
    };
    let cur = await replay(page, game, ctx);
    const s1 = await expectRun(score, 'lượt hai');
    // Kỷ lục bằng đúng điểm lượt này: lượt kế tiếp không thể hiện "Personal best!" nếu điểm không cao hơn.
    await setStored(page, BEST_KEY, JSON.stringify({ [game]: s1 }));
    cur = await replay(page, game, cur);
    await expectRun(s1, 'kỷ lục bằng điểm lượt trước');
    // Kỷ lục cũ cao hơn hẳn: không hiện và không giảm.
    await setStored(page, BEST_KEY, JSON.stringify({ [game]: 10000 }));
    cur = await replay(page, game, cur);
    await expect(celebration(page)).toBeVisible();
    await expect(page.getByTestId('celebration-best')).toHaveCount(0);
    expect((await storedBest(page))?.[game]).toBe(10000);
    // Kỷ lục cũ là 0: điểm > 0 vượt và được lưu.
    await setStored(page, BEST_KEY, JSON.stringify({ [game]: 0 }));
    await replay(page, game, cur);
    await expect(celebration(page)).toBeVisible();
    await expect(page.getByTestId('celebration-best')).toBeVisible();
    expect((await storedBest(page))?.[game]).toBe(await scoreOfPage(page));
  });

  test(`CMP-21: ${game}: kỷ lục ghi đúng một lần mỗi bộ; đổi cỡ cửa sổ không ghi lại hay đổi; chơi tiếp thì màn chúc mừng cũ biến mất`, async ({ page }) => {
    test.setTimeout(120_000);
    await page.addInitScript(() => {
      window.__bestWrites = 0;
      const set = Storage.prototype.setItem;
      Storage.prototype.setItem = function (k, v) {
        if (String(k).startsWith('kl_best_')) window.__bestWrites++;
        return set.call(this, k, v);
      };
    });
    await login(page);
    const { ctx } = await finish(page, game);
    const score = await scoreOfPage(page);
    await expect(page.getByTestId('celebration-best')).toBeVisible();
    await expect.poll(() => page.evaluate(() => window.__bestWrites)).toBe(1);
    const stored = await storedBest(page);
    for (const size of [{ width: 500, height: 800 }, { width: 1100, height: 700 }, { width: 360, height: 640 }]) {
      await page.setViewportSize(size);
      await expect(celebration(page)).toBeVisible();
      await expect(page.getByTestId('celebration-best'), 'không hiện lại hay mất khi đổi cỡ cửa sổ').toHaveCount(1);
      expect(await scoreOfPage(page)).toBe(score);
    }
    await page.waitForTimeout(500);
    expect(await page.evaluate(() => window.__bestWrites), 'đổi cỡ cửa sổ không ghi thêm').toBe(1);
    expect(await storedBest(page)).toEqual(stored);
    // Bộ mới: màn chúc mừng cũ ẩn đi; làm xong với điểm bằng thì không có kỷ lục mới.
    const d = driver(game);
    if (game === 'logic' || game === 'code') await d.open(page);
    else await d.again(page, ctx);
    await expect(celebration(page), 'bộ mới thì màn chúc mừng cũ phải ẩn').toHaveCount(0);
    await expect(page.getByTestId('celebration-best')).toHaveCount(0);
    expect(await storedBest(page)).toEqual(stored);
  });
}

// ---------- CMP-22, CMP-23: hoa giấy và chuyển động ----------
test('CMP-22: hoa giấy chỉ dùng CSS: vùng aria-hidden, tối đa 40 mảnh, pointer-events none, không canvas, không cuộn ngang, animation hữu hạn ≤ 4 giây, không chặn bấm nút', async ({ page, external }) => {
  await login(page);
  const { d } = await finish(page, 'reading');
  await expect(page.getByTestId('celebration-best')).toBeVisible();
  const info = await confettiInfo(page);
  expect(info.containers.length, 'phải có vùng hoa giấy aria-hidden').toBeGreaterThanOrEqual(1);
  expect(info.pieces.length, 'có mảnh hoa giấy').toBeGreaterThanOrEqual(3);
  expect(info.pieces.length, 'tối đa 40 mảnh').toBeLessThanOrEqual(40);
  expect(info.canvas).toBe(0);
  for (const c of info.containers) expect(c.pe, 'vùng hoa giấy không được chặn bấm').toBe('none');
  for (const p of info.pieces) {
    expect(p.name, 'mảnh phải có animation CSS').not.toBe('none');
    expect(p.iterations, 'không lặp vô hạn').not.toBe('infinite');
    expect((p.duration + p.delay) * (Number(p.iterations) || 1), `animation ${JSON.stringify(p)} phải xong trong 4 giây`).toBeLessThanOrEqual(4.05);
  }
  expect(await hasHScroll(page)).toBe(false);
  for (const b of d.oldButtons(page)) await b.click({ trial: true });
  await page.waitForTimeout(4300);
  expect(await hasHScroll(page)).toBe(false);
  for (const b of d.oldButtons(page)) await b.click({ trial: true });
  expect(external).toEqual([]);
});

test('CMP-23: prefers-reduced-motion: reduce thì hoa giấy không hiện hoặc không chuyển động, nhân vật không có hoạt ảnh lặp, màn chúc mừng vẫn đủ chữ và nút', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await login(page);
  const { d } = await finish(page, 'reading');
  const box = celebration(page);
  await expect(box.getByRole('heading').first()).toBeVisible();
  await expect(page.getByTestId('celebration-score')).toBeVisible();
  expect(await box.innerText()).toMatch(STARS);
  await expect(page.getByTestId('celebration-best')).toBeVisible();
  for (const b of d.oldButtons(page)) await expect(b).toBeVisible();
  const info = await confettiInfo(page);
  for (const c of info.containers.filter((x) => x.display !== 'none'))
    for (const p of info.pieces) expect(p.name === 'none' || p.display === 'none', `mảnh còn chuyển động: ${JSON.stringify(p)}`).toBe(true);
  const looping = await page.evaluate(() =>
    [...document.querySelectorAll('[data-testid="companion"], [data-testid="companion"] *')]
      .map((el) => getComputedStyle(el))
      .filter((cs) => cs.animationName !== 'none' && cs.animationIterationCount.split(',').some((x) => x.trim() === 'infinite' || Number(x) > 1)).length,
  );
  expect(looping, 'nhân vật không được có hoạt ảnh lặp khi giảm chuyển động').toBe(0);
});

test('CMP-23: không đặt reduced-motion thì hoa giấy có chuyển động', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await login(page);
  await finish(page, 'reading');
  const info = await confettiInfo(page);
  expect(info.pieces.filter((p) => p.name !== 'none' && p.display !== 'none').length, 'phải có mảnh hoa giấy chuyển động').toBeGreaterThanOrEqual(1);
});

// ---------- CMP-24..26: truy cập và giao diện ----------
test('CMP-24: màn chúc mừng có heading ngắn; nút và liên kết trong đó là phần tử thật, có tên, cao rộng ≥ 44 px, không bẫy focus; nút của game dùng được bằng Enter và Space', async ({ page }) => {
  await login(page);
  await finish(page, 'reading');
  const box = celebration(page);
  const headings = await box.getByRole('heading').allInnerTexts();
  expect(headings.length).toBeGreaterThanOrEqual(1);
  for (const h of headings) expect(h.trim().length).toBeLessThanOrEqual(40);
  const bad = await box.evaluate((el) => {
    const out = [];
    for (const c of el.querySelectorAll('button, a, [role="button"], [role="link"], [tabindex], [onclick]')) {
      const tag = c.tagName.toLowerCase();
      const r = c.getBoundingClientRect();
      const name = (c.getAttribute('aria-label') || c.textContent || '').trim();
      if (!(tag === 'button' || (tag === 'a' && c.getAttribute('href')))) out.push(`${tag} không phải nút/liên kết thật`);
      if (!name) out.push(`${tag} không có tên`);
      if (r.width < 43.5 || r.height < 43.5) out.push(`${name}: ${Math.round(r.width)}x${Math.round(r.height)}`);
    }
    return out;
  });
  expect(bad).toEqual([]);
  // Không bẫy focus: Tab từ nút đầu của màn chúc mừng (nếu có) rồi Shift+Tab đều ra được ngoài.
  const own = box.locator('button, a[href]');
  if ((await own.count()) > 0) {
    await own.first().focus();
    let left = false;
    for (let i = 0; i < 40 && !left; i++) {
      await page.keyboard.press('Tab');
      left = await page.evaluate(() => !document.activeElement?.closest('[data-testid="celebration"]'));
    }
    expect(left, 'Tab phải ra khỏi màn chúc mừng').toBe(true);
    await own.first().focus();
    left = false;
    for (let i = 0; i < 40 && !left; i++) {
      await page.keyboard.press('Shift+Tab');
      left = await page.evaluate(() => !document.activeElement?.closest('[data-testid="celebration"]'));
    }
    expect(left, 'Shift+Tab phải ra khỏi màn chúc mừng').toBe(true);
  }
  // Nút có sẵn của game vẫn dùng được bằng Enter và Space.
  const choose = page.getByTestId('reading-result').getByRole('button', { name: 'Choose topic', exact: true });
  await choose.focus();
  await page.keyboard.press(' ');
  await expect(page.getByTestId('topic-space')).toBeVisible();
  await page.getByTestId('topic-space').getByRole('button', { name: /^B1/ }).click();
  await expect(page.getByTestId('reading-passage')).toBeVisible();
  await page.getByRole('button', { name: 'Start questions', exact: true }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByText(/\bQuestion 1 of 4\b/)).toBeVisible();
});

for (const game of GAMES) {
  test(`CMP-25: ${game}: điện thoại 360 px không cuộn ngang ở màn chơi và màn chúc mừng; nhân vật cao tối đa 120 px và nằm trong màn hình đầu`, async ({ page }) => {
    await page.setViewportSize(PHONE);
    await login(page);
    const d = driver(game);
    const ctx = await d.open(page);
    expect(await hasHScroll(page), 'cuộn ngang ở màn chơi').toBe(false);
    await expect(companion(page)).toHaveCount(1);
    const box = await companion(page).boundingBox();
    expect(box, 'nhân vật phải hiện').not.toBeNull();
    expect(box.height, `nhân vật cao ${box.height}px`).toBeLessThanOrEqual(120);
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(PHONE.width);
    expect(box.y + box.height, 'nhân vật phải nằm trong màn hình đầu').toBeLessThanOrEqual(PHONE.height);
    await d.complete(page, ctx);
    await expect(celebration(page)).toBeVisible();
    expect(await hasHScroll(page), 'cuộn ngang ở màn chúc mừng').toBe(false);
    const c = await celebration(page).boundingBox();
    expect(c.x).toBeGreaterThanOrEqual(0);
    expect(c.x + c.width).toBeLessThanOrEqual(PHONE.width + 0.5);
    const inner = await companion(page).last().boundingBox();
    expect(inner.height).toBeLessThanOrEqual(180);
  });

  test(`CMP-26: ${game}: không lỗi trợ năng serious/critical ở màn chơi có nhân vật và ở màn chúc mừng có "Personal best!"`, async ({ page }) => {
    await login(page);
    const d = driver(game);
    const ctx = await d.open(page);
    await expect(companion(page)).toHaveCount(1);
    await a11y(page, `${game}: màn chơi`);
    await d.complete(page, ctx);
    await expect(page.getByTestId('celebration-best')).toBeVisible();
    await a11y(page, `${game}: màn chúc mừng có Personal best!`);
  });
}

test('CMP-26: reading: màn chúc mừng không có "Personal best!" cũng không lỗi trợ năng serious/critical', async ({ page }) => {
  await login(page);
  await seedRaw(page, BEST_KEY, JSON.stringify({ reading: 10000 }));
  await finish(page, 'reading');
  await expect(page.getByTestId('celebration-best')).toHaveCount(0);
  await a11y(page, 'reading: màn chúc mừng không có kỷ lục');
});

// ---------- CMP-27, CMP-30: không lộ dữ liệu, không request mới ----------
for (const game of GAMES) {
  test(`CMP-27: ${game}: từ màn chơi tới màn chúc mừng chỉ gọi /api/* của Kids Lab, không ảnh hay media mới, không host ngoài (kể cả font), không gửi điểm, kỷ lục hay lời thoại, không liên kết ra ngoài`, async ({ page, external, baseURL }) => {
    await login(page);
    const d = driver(game);
    const ctx = await d.open(page);
    const requests = [];
    page.on('request', (r) => requests.push({ url: r.url(), type: r.resourceType(), method: r.method(), body: r.postData() ?? '' }));
    await d.complete(page, ctx);
    await expect(celebration(page)).toBeVisible();
    await page.waitForTimeout(600);
    const origin = new URL(baseURL).origin;
    expect(requests.filter((r) => new URL(r.url).origin !== origin).map((r) => r.url)).toEqual([]);
    expect(requests.filter((r) => ['fetch', 'xhr', 'ping', 'websocket', 'eventsource'].includes(r.type) && !new URL(r.url).pathname.startsWith('/api/')).map((r) => r.url)).toEqual([]);
    expect(requests.filter((r) => ['image', 'media'].includes(r.type)).map((r) => r.url), 'không ảnh hay media mới (font tự host cùng origin được phép)').toEqual([]);
    const posts = requests.filter((r) => r.method !== 'GET' && r.method !== 'HEAD');
    for (const r of posts) {
      // Sửa 12/2026 (MHA-21): Daily cộng xu vào ví Quái Vật qua PUT /api/spelling.
      const coins = game === 'daily' && r.method === 'PUT' && new URL(r.url).pathname === '/api/spelling';
      if (!coins) expect(new URL(r.url).pathname, 'chỉ POST /api/attempts').toBe('/api/attempts');
      expect(r.body).not.toMatch(ATTEMPT_RE);
    }
    for (const r of requests) expect(decodeURIComponent(r.url), 'URL không mang điểm hay lời thoại').not.toMatch(/points|best|celebration|aquo|fuwa|mebu|pip/i);
    const hrefs = await page.locator('a[href]').evaluateAll((as) => as.map((a) => a.getAttribute('href')));
    expect(hrefs.filter((h) => !/^\/(?!\/)|^#/.test(h))).toEqual([]);
    expect(external).toEqual([]);
  });

  test(`CMP-30: ${game}: chỉ thêm khóa kl_best_<mã hồ sơ> chứa điểm số nguyên theo game; không tên, không PIN, không cookie mới`, async ({ page, context }) => {
    await login(page);
    await finish(page, game);
    await expect.poll(() => storedBest(page)).not.toBeNull();
    const dump = await page.evaluate(() => Object.fromEntries(Object.keys(localStorage).map((k) => [k, localStorage.getItem(k)])));
    const bestKeys = Object.keys(dump).filter((k) => k.startsWith('kl_best'));
    expect(bestKeys).toEqual([BEST_KEY]);
    // Sửa 12/2026 (MHA-21): riêng Daily còn ghi xu vào kl_spelling và ví chờ kl_coins.
    for (const k of Object.keys(dump).filter((x) => !(game === 'daily' && /^kl_(spelling|coins)_/.test(x)))) expect(k, `khóa lạ: ${k}`).toMatch(/^kl_(best|progress|queue|memory|science|daily|logic|code|reading|hyakumasu_best|stickers)(_.+)?$/);
    expect(dump[BEST_KEY]).not.toMatch(/Ken|Aya|2468|fake-family-code|PIN|family/i);
    const rec = JSON.parse(dump[BEST_KEY]);
    for (const [g, v] of Object.entries(rec)) {
      expect(GAMES, g).toContain(g);
      expect(Number.isInteger(v) && v >= 0 && v <= 10000, `${g}=${v}`).toBe(true);
    }
    expect(await context.cookies()).toEqual([]);
    expect(await page.evaluate(() => document.cookie)).toBe('');
  });
}

// ---------- CMP-16, CMP-29: dữ liệu kỷ lục hỏng ----------
test('CMP-16: reading: localStorage ném lỗi với kỷ lục (chế độ riêng tư, đầy bộ nhớ) thì màn chúc mừng vẫn hiện, không lỗi', async ({ page, consoleErrors }) => {
  await page.addInitScript(() => {
    const get = Storage.prototype.getItem;
    const set = Storage.prototype.setItem;
    Storage.prototype.getItem = function (k) {
      if (String(k).startsWith('kl_best_')) throw new DOMException('denied', 'SecurityError');
      return get.call(this, k);
    };
    Storage.prototype.setItem = function (k, v) {
      if (String(k).startsWith('kl_best_')) throw new DOMException('full', 'QuotaExceededError');
      return set.call(this, k, v);
    };
  });
  await login(page);
  await finish(page, 'reading');
  expect(await scoreOfPage(page)).toBe(40);
  await expect(page.getByTestId('reading-result')).toContainText('4 of 4 correct');
  await expect(celebration(page).getByRole('heading').first()).toBeVisible();
  expect(consoleErrors.filter((e) => !/Failed to load resource/.test(e))).toEqual([]);
});

const HOSTILE = [
  ['chuỗi rác', 'garbage{{{'],
  ['mảng', '[1,2,3]'],
  ['số', '12345'],
  ['điểm 1e9', '{"reading":1e9}'],
  ['điểm -5', '{"reading":-5}'],
  ['điểm "abc"', '{"reading":"abc"}'],
  ['khóa __proto__', '{"__proto__":{"polluted":1},"reading":5}'],
  ['lồng sâu', `{"reading":${'['.repeat(3000)}1${']'.repeat(3000)},"math":${'{"a":'.repeat(500)}1${'}'.repeat(500)}}`],
  ['dung lượng rất lớn', JSON.stringify({ reading: 20, junk: 'x'.repeat(2_000_000) })],
];
for (const [name, raw] of HOSTILE) {
  test(`CMP-29: reading: kỷ lục bị sửa bậy (${name}) thì màn chúc mừng vẫn hiện đúng điểm, không lỗi, không cuộn ngang, bản ghi lưu lại hợp lệ`, async ({ page, consoleErrors }) => {
    await login(page);
    await seedRaw(page, BEST_KEY, raw);
    await finish(page, 'reading');
    expect(await scoreOfPage(page), 'celebration-score phải là điểm của lượt vừa xong').toBe(40);
    await expect(page.getByTestId('celebration-best'), 'phần hỏng coi là 0 nên 40 là kỷ lục').toBeVisible();
    expect((await page.locator('body').innerText()).length, 'trang không được trắng').toBeGreaterThan(100);
    expect(await hasHScroll(page)).toBe(false);
    expect(consoleErrors.filter((e) => !/Failed to load resource/.test(e))).toEqual([]);
    await expect.poll(async () => (await page.evaluate((k) => localStorage.getItem(k), BEST_KEY)) ?? '').toMatch(/"reading":40/);
    const saved = await page.evaluate((k) => localStorage.getItem(k), BEST_KEY);
    expect(saved.length, 'bản ghi lưu lại phải gọn').toBeLessThan(500);
    const rec = JSON.parse(saved);
    expect(rec && typeof rec === 'object' && !Array.isArray(rec)).toBe(true);
    for (const [g, v] of Object.entries(rec)) {
      expect(GAMES, `khóa lạ ${g}`).toContain(g);
      expect(Number.isInteger(v) && v >= 0 && v <= 10000, `${g}=${v}`).toBe(true);
    }
    expect(await page.evaluate(() => ({}).polluted), 'Object.prototype không bị ô nhiễm').toBeUndefined();
    const keys = await page.evaluate(() => Object.keys(localStorage));
    for (const k of keys) expect(k).toMatch(/^kl_(best|progress|queue|reading)_/);
  });
}
