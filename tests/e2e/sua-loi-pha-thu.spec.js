// Lỗi các agent phá thử tìm ra (specs/sua-loi-pha-thu.md, SLP-01, 03, 04, 05, 07..10).
import { readFileSync } from 'node:fs';
import { test, expect } from './fixtures.js';
import { mockApi, KEN } from './api-mock.js';
import { findScience, typeNumber, WRONG_NUMBER, startButton, dailyHeader, resultOf } from './daily-helpers.js';

const BANK = new Map(JSON.parse(readFileSync(new URL('../../content/spelling.json', import.meta.url), 'utf8')).questions.map((q) => [q.id, q]));
const HERO = { hero: { name: 'Bin', scarf: '#E5484D' }, story: true, stars: {}, coins: 0, cards: [], potions: 0, potionsUsed: 0, missed: [] };
const btn = (page, name) => page.getByRole('button', { name, exact: true });
const stored = (page, key) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? 'null'), `${key}_${KEN.id}`);
const strip = (w) => w.replace(/[.,!?;:"]/g, '');

// Trả lời đúng câu Quái Vật đang hỏi, trả về mã câu.
async function hit(page) {
  const box = page.getByTestId('qvt-question');
  const id = await box.getAttribute('data-qid');
  const q = BANK.get(id);
  const pick = (t) => page.getByTestId('qvt-options').getByRole('button', { name: t, exact: true }).first().click();
  if (q.type === 'build' || q.type === 'order') for (const w of q.type === 'build' ? q.parts : q.words) await pick(w);
  else if (q.type === 'find') await page.getByTestId('qvt-options').getByRole('button').filter({ hasText: new RegExp(`^\\s*${q.wrong}[.,!?]?\\s*$`) }).first().click();
  else await pick(q.answer);
  return id;
}
// Đánh tới khi quái hết máu; dừng ở màn còn rương, chưa bấm "Câu tiếp".
async function kill(page) {
  for (let n = 0; n < 16; n++) {
    const id = await hit(page);
    if (n === 9) return;
    const next = btn(page, 'Câu tiếp');
    await expect(next.or(page.locator(`[data-testid="qvt-question"]:not([data-qid="${id}"])`))).toBeVisible({ timeout: 4000 });
    if (await next.isVisible()) await next.click();
  }
}
// Làm sai cả 5 câu Daily (hoặc đúng các câu khoa học).
async function daily(page) {
  for (let n = 1; n <= 5; n++) {
    await expect(dailyHeader(page, n)).toBeVisible();
    if (await page.getByTestId('science-choices').count()) {
      const { item } = findScience((await page.getByTestId('daily-question').innerText()).trim());
      await btn(page, item.choices[item.answer]).click();
    } else {
      await typeNumber(page, WRONG_NUMBER);
      await btn(page, 'Submit').click();
    }
    await btn(page, n === 5 ? 'Finish' : 'Next').click();
  }
  await expect(resultOf(page)).toBeVisible();
}

test('SLP-01, SLP-07: hạ quái ở câu có rương rồi rời trang ngay vẫn có sao, xu và thẻ; lần gửi nào cũng kèm mã bé', async ({ page }) => {
  const state = await mockApi(page, { loggedIn: true, spelling: HERO });
  const ids = [];
  page.on('request', (r) => {
    if (/\/api\/(spelling|stickers)$/.test(r.url()) && r.method() !== 'GET') ids.push(r.postDataJSON().id);
  });
  await page.goto('/quai-vat?monster=tai-tay&seed=3');
  await kill(page);
  await page.getByTestId('chest').getByRole('button', { name: 'Rương 1' }).click();
  await expect(page.getByTestId('sticker-reveal')).toBeVisible();
  await expect.poll(() => state.spelling.stars['tai-tay']).toBe(3);
  expect(state.spelling).toMatchObject({ coins: 30, cards: ['tai-tay'] });
  await btn(page, 'Câu tiếp').click();
  await expect(page.getByRole('heading', { name: 'Chiến thắng!' })).toBeVisible();
  expect((await stored(page, 'kl_spelling')).coins).toBe(30);
  expect(ids.length).toBeGreaterThan(1);
  expect(new Set(ids)).toEqual(new Set([KEN.id]));
});

test('SLP-03: đồng hồ bị chỉnh lùi giữa bài Math thì thời gian làm bài không âm', async ({ page }) => {
  const state = await mockApi(page, { loggedIn: true });
  await page.addInitScript((k) => {
    const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tokyo' }).format(new Date());
    if (!localStorage.getItem(k)) localStorage.setItem(k, JSON.stringify({ learned: [], tiers: {}, history: {}, warmup: day }));
  }, `kl_progress_${KEN.id}`);
  await page.goto('/math?skill=neg.add&seed=5');
  await btn(page, 'Got it').click();
  await page.evaluate(() => {
    const now = Date.now;
    Date.now = () => now() - 120_000;
  });
  await page.keyboard.type('99');
  await btn(page, 'Check this step').click();
  await btn(page, 'Next').click();
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await expect.poll(() => state.attempts.length).toBeGreaterThan(0);
  for (const a of state.attempts.flatMap((x) => x.attempts ?? x)) expect(a.time_ms).toBeGreaterThanOrEqual(0);
});

test('SLP-04: Daily mở từ tối qua: bấm Start thì chơi bài hôm nay, chuỗi nối tiếp', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-27T21:00:00+09:00') });
  await mockApi(page, { loggedIn: true });
  await page.addInitScript((k) => {
    if (!localStorage.getItem(k)) localStorage.setItem(k, JSON.stringify({ lastDate: '2026-12-27', streak: 5, best: 5, correct: 3, stars: 1 }));
  }, `kl_daily_${KEN.id}`);
  await page.goto('/daily');
  await expect(resultOf(page)).toBeVisible();
  await expect(page.getByRole('button', { name: /A new day/ })).toHaveCount(0);
  await page.clock.setSystemTime(new Date('2026-12-28T09:00:00+09:00'));
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await expect(page.getByText('Come back tomorrow')).toHaveCount(0);
  await page.getByRole('button', { name: /A new day/ }).click();
  await expect(dailyHeader(page, 1)).toBeVisible();
  await page.clock.runFor(400);
  for (let n = 1; n <= 5; n++) {
    if (await page.getByTestId('science-choices').count()) await page.getByTestId('science-choices').getByRole('button').first().click();
    else {
      await typeNumber(page, WRONG_NUMBER);
      await btn(page, 'Submit').click();
    }
    await btn(page, n === 5 ? 'Finish' : 'Next').click();
    await page.clock.runFor(400);
  }
  expect(await stored(page, 'kl_daily')).toMatchObject({ lastDate: '2026-12-28', streak: 6 });
});

test('SLP-04: Daily đợi ở màn Start qua nửa đêm thì lấy đề của ngày mới', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-27T21:00:00+09:00') });
  await mockApi(page, { loggedIn: true });
  await page.goto('/daily');
  await expect(startButton(page)).toBeVisible();
  await page.clock.setSystemTime(new Date('2026-12-28T09:00:00+09:00'));
  await startButton(page).click();
  const late = await page.getByTestId('daily-question').innerText();
  await page.goto('/daily?date=2026-12-28');
  await startButton(page).click();
  expect(await page.getByTestId('daily-question').innerText()).toBe(late);
});

test('SLP-05: máy mới mất mạng lúc mở rương, có mạng lại thì tổng sticker tăng đúng 1; có mạng thì hiện đúng số đang có', async ({ page }) => {
  const five = Object.fromEntries(['Aquo', 'Fuwa', 'Mebu', 'Pip'].flatMap((n) => [1, 2, 3].map((s) => [`${n}-${s}`, 5])));
  const state = await mockApi(page, { loggedIn: true, stickers: five });
  const total = () => Object.values(state.stickers).reduce((a, b) => a + b, 0);
  let down = true;
  await page.route('**/api/stickers', (r) => (down && r.request().method() === 'POST' ? r.abort() : r.fallback()));
  const openChest = async () => {
    await page.goto('/science?topic=life&tier=3&seed=3');
    const text = (await page.getByTestId('science-question').innerText()).trim();
    const item = JSON.parse(readFileSync(new URL('../../content/science.json', import.meta.url), 'utf8')).life['3'].find((x) => x.question === text);
    await btn(page, item.choices[item.answer]).click();
    await page.getByTestId('chest').getByRole('button').first().click();
    await expect(page.getByTestId('sticker-reveal')).toBeVisible();
  };
  await openChest();
  await expect.poll(() => stored(page, 'kl_sticker_wait')).not.toBeNull();
  expect(total()).toBe(60);
  down = false;
  await page.goto('/stickers');
  await expect.poll(total).toBe(61);
  await page.goto('/stickers');
  await expect(page.getByText('12 of 12 collected')).toBeVisible();
  expect(total()).toBe(61);
  await page.evaluate((k) => localStorage.removeItem(k), `kl_stickers_${KEN.id}`);
  await openChest();
  await expect(page.getByTestId('sticker-reveal')).toContainText(/×[67]/);
  expect(total()).toBe(62);
});

for (const [game, url, start, grid] of [
  ['Science', '/science?topic=life&tier=2&seed=3', null, 'science-choices'],
  ['Reading', '/reading?topic=space&level=2&seed=3', 'Start questions', 'reading-choices'],
])
  test(`SLP-08: ${game}, cú bấm rơi vào đáp án ngay khi câu mới hiện ra không được tính`, async ({ page }) => {
    await mockApi(page, { loggedIn: true });
    await page.goto(url);
    if (start) await btn(page, start).click();
    await page.getByTestId(grid).getByRole('button').first().click();
    await expect(btn(page, 'Next')).toBeVisible();
    // Bấm Next, rồi bấm ngay mọi đáp án của câu mới trong cùng một nhịp.
    await page.evaluate(async (id) => {
      [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Next').click();
      await new Promise((r) => setTimeout(r, 60));
      document.querySelectorAll(`[data-testid="${id}"] button`).forEach((b) => b.click());
    }, grid);
    await expect(page.getByText(/Question 2 of/)).toBeVisible();
    await page.waitForTimeout(400);
    await expect(btn(page, 'Next')).toHaveCount(0);
    await page.getByTestId(grid).getByRole('button').first().click();
    await expect(btn(page, 'Next')).toBeVisible();
  });

test('SLP-09: Daily ở hai tab chỉ được tính một lần', async ({ page, context }) => {
  const state = await mockApi(page, { loggedIn: true });
  await page.goto('/daily?date=2026-12-20');
  await startButton(page).click();
  const other = await context.newPage();
  const state2 = await mockApi(other, { loggedIn: true });
  await other.goto('/daily?date=2026-12-20');
  await startButton(other).click();
  await page.bringToFront(); // tab nằm sau thì trình duyệt ngừng vẽ
  await daily(page);
  await expect(page.getByTestId('daily-boss')).toBeVisible();
  await other.bringToFront();
  await daily(other);
  await expect(other.getByTestId('chest')).toHaveCount(0);
  await expect(other.getByTestId('daily-boss')).toHaveCount(0);
  expect(state.attempts.flatMap((x) => x.attempts ?? x)).toHaveLength(5);
  expect(state2.attempts).toHaveLength(0);
  expect(state2.spellingPuts).toHaveLength(0);
});

test('SLP-10: Daily ở tab khác cộng xu giữa trận Quái Vật thì thắng trận có đủ cả hai khoản', async ({ page }) => {
  const state = await mockApi(page, { loggedIn: true, spelling: { ...HERO, coins: 30 } });
  await page.goto('/quai-vat?monster=tai-tay&seed=3');
  await expect(page.getByTestId('qvt-question')).toBeVisible();
  await page.evaluate((k) => {
    const p = JSON.parse(localStorage.getItem(k));
    localStorage.setItem(k, JSON.stringify({ ...p, coins: p.coins + 25 }));
  }, `kl_spelling_${KEN.id}`);
  await kill(page);
  await btn(page, 'Câu tiếp').click();
  await expect(page.getByRole('heading', { name: 'Chiến thắng!' })).toBeVisible();
  expect((await stored(page, 'kl_spelling')).coins).toBe(85);
  expect(state.spelling.coins).toBe(85);
});

test('SLP-09: bài hôm qua xong sau khi tab khác đã xong bài hôm nay thì không ghi lùi ngày', async ({ page }) => {
  const state = await mockApi(page, { loggedIn: true });
  await page.goto('/daily?date=2026-12-20');
  await startButton(page).click();
  await expect(dailyHeader(page, 1)).toBeVisible();
  const today = { lastDate: '2026-12-21', streak: 6, best: 6, correct: 4, stars: 2 };
  await page.evaluate(([k, v]) => localStorage.setItem(k, JSON.stringify(v)), [`kl_daily_${KEN.id}`, today]);
  await daily(page);
  expect(await stored(page, 'kl_daily')).toEqual(today);
  expect(state.attempts).toHaveLength(0);
});

test('SLP-08: câu hỏi lại y hệt câu vừa sai vẫn khóa lưới một nhịp', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  await page.goto('/science?topic=life&tier=2&seed=3');
  const bank = JSON.parse(readFileSync(new URL('../../content/science.json', import.meta.url), 'utf8')).life['2'];
  const text = async () => (await page.getByTestId('science-question').innerText()).trim();
  for (let n = 1; n <= 10; n++) {
    const t = await text();
    const q = bank.find((x) => x.question === t);
    const right = q.choices[q.answer];
    await btn(page, n === 10 ? q.choices.find((c) => c !== right) : right).click();
    if (n < 10) await btn(page, 'Next').click();
  }
  const last = await text();
  await page.evaluate(async () => {
    [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Next').click();
    await new Promise((r) => setTimeout(r, 60));
    document.querySelectorAll('[data-testid="science-choices"] button').forEach((b) => b.click());
  });
  await page.waitForTimeout(400);
  expect(await text()).toBe(last);
  await expect(btn(page, 'Next')).toHaveCount(0);
});

for (const off of [1, -1])
  test(`SLP-02: đồng hồ lệch ${off} ngày lúc mở Daily, chỉnh đúng rồi mới bấm Start: vẫn chơi đúng bài hôm nay`, async ({ page }) => {
    const real = new Date('2026-12-28T09:00:00+09:00');
    await page.clock.install({ time: new Date(real.getTime() + off * 86400000) });
    await mockApi(page, { loggedIn: true });
    await page.route('**/api/me', (r) => r.fulfill({ status: 200, headers: { 'content-type': 'application/json', date: real.toUTCString() }, body: JSON.stringify(KEN) }));
    await page.addInitScript((k) => {
      if (!localStorage.getItem(k)) localStorage.setItem(k, JSON.stringify({ lastDate: '2026-12-27', streak: 10, best: 10, correct: 3, stars: 1 }));
    }, `kl_daily_${KEN.id}`);
    await page.goto('/daily');
    await expect(startButton(page)).toBeVisible();
    await page.clock.setSystemTime(real);
    await startButton(page).click();
    for (let n = 1; n <= 5; n++) {
      await expect(dailyHeader(page, n)).toBeVisible();
      await page.clock.runFor(400);
      if (await page.getByTestId('science-choices').count()) await page.getByTestId('science-choices').getByRole('button').first().click();
      else {
        await typeNumber(page, WRONG_NUMBER);
        await btn(page, 'Submit').click();
      }
      await btn(page, n === 5 ? 'Finish' : 'Next').click();
    }
    expect(await stored(page, 'kl_daily')).toMatchObject({ lastDate: '2026-12-28', streak: 11 });
  });

test('SLP-04: đúng cả 5 câu rồi sang ngày mới thì chuỗi đúng đếm lại từ 0', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-27T21:00:00+09:00') });
  await mockApi(page, { loggedIn: true });
  await page.goto('/daily');
  await startButton(page).click();
  const right = [8,null,54,null,64]; // đáp số của đề 27/12/2026; null là câu khoa học
  for (const [i, answer] of right.entries()) {
    await expect(dailyHeader(page, i + 1)).toBeVisible();
    await page.clock.runFor(400);
    if (answer === null) {
      const { item } = findScience((await page.getByTestId('daily-question').innerText()).trim());
      await btn(page, item.choices[item.answer]).click();
    } else {
      await typeNumber(page, String(answer));
      await btn(page, 'Submit').click();
    }
    await btn(page, i === 4 ? 'Finish' : 'Next').click();
  }
  await page.clock.setSystemTime(new Date('2026-12-28T09:00:00+09:00'));
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await page.getByRole('button', { name: /A new day/ }).click();
  await expect(dailyHeader(page, 1)).toBeVisible();
  await expect(page.getByTestId('streak')).toHaveCount(0);
});

test('SLP-08: bấm đúp "Câu tiếp" sau khi hạ quái vẫn thấy màn Chiến thắng', async ({ page }) => {
  await mockApi(page, { loggedIn: true, spelling: HERO });
  await page.goto('/quai-vat?monster=tai-tay&seed=3');
  await kill(page);
  await page.evaluate(async () => {
    [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Câu tiếp').click();
    await new Promise((r) => setTimeout(r, 60));
    document.querySelectorAll('main button').forEach((b) => b.click());
  });
  await page.waitForTimeout(500);
  await expect(page.getByRole('heading', { name: 'Chiến thắng!' })).toBeVisible();
});
