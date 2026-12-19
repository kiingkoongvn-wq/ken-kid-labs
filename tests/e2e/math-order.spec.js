// MDO-02, MDO-07, MDO-08: khởi động một lần mỗi ngày, bài mới lên trước, dễ trước khó sau trên /math (specs/math-order.md).
import { test, expect } from './fixtures.js';
import { mockApi, KEN } from './api-mock.js';

const KEY = `kl_progress_${KEN.id}`;
const tokyo = (offset = 0) => new Date(Date.now() + 9 * 3600000 + offset * 86400000).toISOString().slice(0, 10);
const seedProgress = (page, rec) => page.addInitScript(([k, v]) => { if (!localStorage.getItem(k)) localStorage.setItem(k, v); }, [KEY, JSON.stringify(rec)]);
const stored = (page) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? 'null'), KEY);
const skip = (page) => page.getByRole('button', { name: 'Skip warm-up' });
const gotIt = (page) => page.getByRole('button', { name: 'Got it' });
const prompt = (page) => page.getByTestId('prompt');

test('MDO-02: bỏ qua khởi động thì ghi ngày hôm nay, mở lại và tải lại trong ngày vào thẳng bài học, giữ nguyên tiến độ khác', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  await seedProgress(page, { learned: ['neg.add'], tiers: { 'neg.add': 2 }, history: { 'neg.add': [true] } });
  await page.goto('/math?seed=1');
  await expect(skip(page)).toBeVisible();
  await skip(page).click();
  await expect(page.getByText('例題')).toBeVisible();
  const rec = await stored(page);
  expect(rec.warmup).toBe(tokyo());
  expect(rec).toMatchObject({ learned: ['neg.add'], tiers: { 'neg.add': 2 }, history: { 'neg.add': [true] } });
  // Không thêm khóa localStorage mới cho khởi động.
  const keys = await page.evaluate(() => Object.keys(localStorage));
  expect(keys.filter((k) => /warm/i.test(k))).toEqual([]);
  await page.reload();
  await expect(page.getByText('例題')).toBeVisible();
  await expect(skip(page)).toHaveCount(0);
});

test('MDO-02: sang ngày kế (hoặc bản ghi hỏng/không có ngày) thì hiện lại khởi động; ngày hôm nay thì không', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  await seedProgress(page, { learned: [], tiers: {}, history: {}, warmup: tokyo(-1) });
  await page.goto('/math?seed=1');
  await expect(skip(page)).toBeVisible();
  await page.evaluate((k) => localStorage.setItem(k, JSON.stringify({ learned: [], tiers: {}, history: {}, warmup: 12345 })), KEY);
  await page.reload();
  await expect(skip(page)).toBeVisible();
  await page.evaluate(([k, d]) => localStorage.setItem(k, JSON.stringify({ learned: [], tiers: {}, history: {}, warmup: d })), [KEY, tokyo()]);
  await page.reload();
  await expect(skip(page)).toHaveCount(0);
  await expect(page.getByText('例題')).toBeVisible();
});

test('MDO-07: bài đầu tiên là dạng 平方根 mới, trước các dạng đến hạn ôn', async ({ page }) => {
  await mockApi(page, { loggedIn: true }); // /api/reviews trả neg.add và eq.both đến hạn
  await seedProgress(page, { learned: ['neg.add', 'eq.both'], tiers: {}, history: {}, warmup: tokyo() });
  await page.goto('/math?seed=1');
  await expect(page.getByText('例題')).toBeVisible();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Square roots');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('平方根');
});

// Đáp số đúng của sqrt.basic đọc từ chữ đề.
function answerOf(text) {
  const t = text.replace(/\s/g, '');
  let m;
  if ((m = /^√(\d+)$/.exec(t))) return String(Math.sqrt(+m[1]));
  if ((m = /^−√(\d+)$/.exec(t))) return `-${Math.sqrt(+m[1])}`;
  if ((m = /^\(√(\d+)\)²$/.exec(t))) return m[1];
  throw new Error(text);
}

test('MDO-08: dạng ở tầng 2: 例題 nhãn 基本, năm bài theo nhãn 基本, 基本, 標準, 基本, 標準 và tier gửi 1, 1, 2, 1, 2', async ({ page }) => {
  const state = await mockApi(page, { loggedIn: true });
  await seedProgress(page, { learned: [], tiers: { 'sqrt.basic': 2 }, history: {}, warmup: tokyo() });
  await page.goto('/math?skill=sqrt.basic&seed=1');
  await expect(page.getByText('例題')).toBeVisible();
  await expect(page.locator('main')).toContainText('基本');
  await gotIt(page).click();
  const seen = [];
  for (let i = 0; i < 5; i++) {
    await expect(prompt(page)).toBeVisible();
    seen.push(/標準/.test(await page.locator('main').innerText()) ? 2 : 1);
    for (const ch of answerOf(await prompt(page).innerText())) await page.keyboard.press(ch);
    await page.getByRole('button', { name: 'Check this step' }).click();
    await expect(page.getByText('Correct!')).toBeVisible();
    await page.getByRole('button', { name: 'Next' }).click();
  }
  expect(seen).toEqual([1, 1, 2, 1, 2]);
  await expect.poll(() => state.attempts.flatMap((x) => x.attempts).filter((a) => a.template === 'sqrt.basic').map((a) => a.tier)).toEqual([1, 1, 2, 1, 2]);
});
