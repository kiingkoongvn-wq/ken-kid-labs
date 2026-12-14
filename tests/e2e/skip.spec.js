// SKP-05..08: thẻ Skip trong game (specs/skip.md), trên bản build, /api/* giả lập.
import { test, expect } from './fixtures.js';
import AxeBuilder from '@axe-core/playwright';
import { mockApi } from './api-mock.js';
import { openSession, cellAt, checkBtn, btn, waitQuestion, programOf, feedbackLive } from './code-helpers.js';
import { stationUrl, header, hasHScroll, questionOf, choicesOf, nextButton, playStation } from './science-helpers.js';

const skipBtn = (page) => page.getByRole('button', { name: /^Skip, 1 left$|^Skip used$/ });
const keys = (page) => page.evaluate(() => Object.keys(localStorage).sort());

test('SKP-05/06/07: Science: Skip đổi câu, dùng một lần, vẫn gửi đúng 10 kết quả', async ({ page }) => {
  const api = await mockApi(page, { loggedIn: true });
  await page.goto(stationUrl('life', 1, 7));
  await expect(header(page, 1)).toBeVisible();
  await expect(skipBtn(page)).toHaveAccessibleName('Skip, 1 left');
  await expect(skipBtn(page)).toContainText('Skip (1 left)');
  const b = await skipBtn(page).boundingBox();
  expect(b.width).toBeGreaterThanOrEqual(44);
  expect(b.height).toBeGreaterThanOrEqual(44);
  const before = await keys(page);
  const first = (await questionOf(page).innerText()).trim();
  await skipBtn(page).click();
  await expect(header(page, 1)).toBeVisible();
  await expect.poll(async () => (await questionOf(page).innerText()).trim()).not.toBe(first);
  await expect(skipBtn(page)).toHaveAccessibleName('Skip used');
  await expect(skipBtn(page)).toBeDisabled();
  expect(await keys(page)).toEqual(before);
  expect(api.attempts).toEqual([]);
  // Chơi hết trạm: đúng 10 kết quả và không có câu bị bỏ.
  const asked = [];
  await playStation(page, { topic: 'life', tier: 1, onQuestion: async ({ text }) => { asked.push(text); await expect(skipBtn(page)).toBeDisabled(); } });
  expect(asked).not.toContain(first);
  await expect.poll(() => api.attempts.flatMap((b) => b.attempts).length).toBe(10);
});

test('SKP-06: Science: chưa dùng thì sang câu kế vẫn còn 1 lần, chơi lại có lại 1 lần', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  await page.goto(stationUrl('matter', 1, 3));
  await expect(header(page, 1)).toBeVisible();
  await choicesOf(page).first().click();
  await expect(skipBtn(page)).toBeDisabled(); // đã trả lời
  await nextButton(page).click();
  await expect(header(page, 2)).toBeVisible();
  await expect(skipBtn(page)).toBeEnabled();
  await expect(skipBtn(page)).toHaveAccessibleName('Skip, 1 left');
});

test('SKP-05/06/07: Code Quest: Skip đổi chương trình, một lần mỗi phiên, vẫn 5 kết quả', async ({ page }) => {
  const api = await mockApi(page, { loggedIn: true });
  const s = await openSession(page, 1, 11);
  await expect(skipBtn(page)).toContainText('Skip (1 left)');
  const before = await keys(page);
  const prog = await programOf(page).innerText();
  await skipBtn(page).click();
  await waitQuestion(page, 1);
  await expect.poll(async () => programOf(page).innerText()).not.toBe(prog);
  await expect(skipBtn(page)).toBeDisabled();
  await expect(skipBtn(page)).toContainText('Skip used');
  expect(await keys(page)).toEqual(before);
  expect(api.attempts).toEqual([]);
  // Chơi hết phiên: câu 1 là câu thay (tính bằng chính mã sản phẩm), 4 câu còn lại như cũ; đúng 5 kết quả.
  const m = await import('../../lib/game/codequest.ts');
  const swapped = m.question(m.skip(m.start(1, 11))).result.final;
  const finals = [swapped, ...s.slice(1).map((q) => q.result.final)];
  for (let i = 0; i < 5; i++) {
    await waitQuestion(page, i + 1);
    await cellAt(page, finals[i].x, finals[i].y).click();
    await checkBtn(page).click();
    await expect(feedbackLive(page)).toContainText('Correct ✓');
    await expect(skipBtn(page)).toBeDisabled();
    await btn(page, i === 4 ? 'Finish' : 'Next').click();
  }
  await expect.poll(() => api.attempts.flatMap((b) => b.attempts).length).toBe(5);
});

test('SKP-05/06/07: Math Dojo: Skip đổi bài, một lần, không gửi kết quả cho bài bị bỏ', async ({ page }) => {
  const api = await mockApi(page, { loggedIn: true });
  await page.goto('/math?skill=neg.add&seed=1');
  await page.getByRole('button', { name: 'Skip warm-up' }).click();
  await page.getByRole('button', { name: 'Got it' }).click();
  await expect(page.getByTestId('prompt')).toBeVisible();
  await expect(skipBtn(page)).toContainText('Skip (1 left)');
  const before = await keys(page);
  const p0 = await page.getByTestId('prompt').innerText();
  await skipBtn(page).click();
  await expect.poll(async () => page.getByTestId('prompt').innerText()).not.toBe(p0);
  await expect(skipBtn(page)).toBeDisabled();
  await expect(skipBtn(page)).toContainText('Skip used');
  expect(await keys(page)).toEqual(before);
  expect(api.attempts).toEqual([]);
});

test('SKP-08: điện thoại 360 px, Skip dùng được bằng bàn phím, không cuộn ngang, axe sạch', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await mockApi(page, { loggedIn: true });
  await page.goto(stationUrl('life', 1, 7));
  await expect(header(page, 1)).toBeVisible();
  const first = (await questionOf(page).innerText()).trim();
  await skipBtn(page).focus();
  await page.keyboard.press('Enter');
  await expect.poll(async () => (await questionOf(page).innerText()).trim()).not.toBe(first);
  expect(await hasHScroll(page)).toBe(false);
  const r = await new AxeBuilder({ page }).analyze();
  expect(r.violations.filter((v) => ['serious', 'critical'].includes(v.impact)).map((v) => v.id)).toEqual([]);
});
