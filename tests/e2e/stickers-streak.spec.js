// STK-13, STK-14, STK-17 (specs/stickers.md, mục "Sửa 12/2026"): rương theo chuỗi đúng ở tầng dễ, vị trí rương trên điện thoại,
// sticker đồng bộ với /api/stickers. /api/* giả lập (api-mock.js).
import { test, expect } from './fixtures.js';
import { mockApi, KEN } from './api-mock.js';
import { stationUrl, findIn, questionOf, liveFeedback, choiceByText, header, choicesOf, nextButton } from './science-helpers.js';

const KEY = `kl_stickers_${KEN.id}`;
const stored = (page) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? 'null'), KEY);
const chest = (page) => page.getByTestId('chest');

// Trả lời đúng câu Science đang hiện (câu thứ n của trạm).
async function rightAnswer(page, tier, n) {
  await expect(header(page, n)).toBeVisible();
  await expect(choicesOf(page).first()).toBeVisible();
  const { item } = findIn('life', tier, (await questionOf(page).innerText()).trim());
  await choiceByText(page, item.choices[item.answer]).click();
  await expect(liveFeedback(page)).toContainText('Correct ✓');
}

test('STK-13: Science Easy: đúng 5 câu liền thì câu thứ 5 có rương, câu 1–4 không', async ({ page }) => {
  const state = await mockApi(page, { loggedIn: true });
  await page.addInitScript(() => { Math.random = () => 0.5; });
  await page.goto(stationUrl('life', 1, 7));
  for (let n = 1; n <= 4; n++) {
    await rightAnswer(page, 1, n);
    await expect(chest(page), `câu ${n}`).toHaveCount(0);
    await nextButton(page).click();
  }
  await rightAnswer(page, 1, 5);
  await expect(chest(page)).toBeVisible();
  await expect(chest(page)).toContainText('Pick a chest!');
  await chest(page).getByRole('button', { name: 'Chest 2' }).click();
  await expect(page.getByTestId('sticker-reveal')).toContainText('Mebu');
  await expect.poll(() => stored(page)).toEqual({ 'Mebu-1': 1 });
  // STK-17: mở rương thì gửi thêm lên máy chủ.
  await expect.poll(() => state.stickerPosts).toEqual([{ id: KEN.id, add: 'Mebu-1' }]);
});

test('STK-14: trên điện thoại, rương nằm ngay trên nút Next và trọn trong màn hình', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mockApi(page, { loggedIn: true });
  await page.goto(stationUrl('life', 3, 7));
  await rightAnswer(page, 3, 1);
  await expect(chest(page)).toBeVisible();
  await page.waitForTimeout(700); // rương tự cuộn vào màn hình trong nửa giây đầu (STK-14)
  const box = await chest(page).evaluate((el) => { const r = el.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, vh: innerHeight }; });
  expect(box.top).toBeGreaterThanOrEqual(0);
  expect(box.bottom).toBeLessThanOrEqual(box.vh);
  // Thứ tự trong trang: phản hồi → rương → Next.
  const order = await page.evaluate(() => {
    const c = document.querySelector('[data-testid="chest"]');
    const n = [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Next');
    return !!(c && n && c.compareDocumentPosition(n) & Node.DOCUMENT_POSITION_FOLLOWING);
  });
  expect(order).toBe(true);
});

test('STK-17: Sổ sticker gộp sticker trên máy chủ với máy bé, gửi phần máy bé có thêm', async ({ page }) => {
  const state = await mockApi(page, { loggedIn: true, stickers: { 'Pip-3': 2, 'Aquo-1': 1 } });
  await page.addInitScript(([k]) => localStorage.setItem(k, JSON.stringify({ 'Aquo-1': 3, 'Fuwa-2': 1 })), [KEY]);
  await page.goto('/stickers');
  await expect(page.getByText('3 of 12 collected')).toBeVisible();
  const slots = page.getByTestId('sticker-slot');
  await expect(slots.nth(0)).toContainText('×3'); // Aquo-1: máy bé 3 > máy chủ 1
  await expect(slots.nth(11)).toContainText('Thundra');
  await expect(slots.nth(11)).toContainText('×2');
  await expect.poll(() => stored(page)).toEqual({ 'Aquo-1': 3, 'Fuwa-2': 1, 'Pip-3': 2 });
  await expect.poll(() => state.stickerPosts).toEqual([{ id: KEN.id, merge: { 'Aquo-1': 3, 'Fuwa-2': 1 } }]);
});

test('STK-17: máy mới chưa có gì vẫn thấy sticker đã lưu trên máy chủ', async ({ page }) => {
  const state = await mockApi(page, { loggedIn: true, stickers: { 'Mebu-2': 1 } });
  await page.goto('/stickers');
  await expect(page.getByText('1 of 12 collected')).toBeVisible();
  await expect(page.getByTestId('sticker-slot').nth(7)).toContainText('Leafy');
  expect(state.stickerPosts).toEqual([]);
});
