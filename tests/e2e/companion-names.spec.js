// ICO-17: tên bố mẹ đặt ở /admin hiện ở mọi chỗ có tên nhân vật.
import { test, expect } from './fixtures.js';
import { mockApi } from './api-mock.js';
import { openSession, cellAt, checkBtn, btn, waitQuestion } from './code-helpers.js';

const NAMES = [{ name: 'Pip', stage: 1, label: 'Bé Cam' }, { name: 'Pip', stage: 2, label: '<b>Rồng</b>' }, { name: 'Mebu', stage: 1, label: 'Mầm' }];

async function answerRight(page, s, i) {
  await waitQuestion(page, i + 1);
  await cellAt(page, s[i].result.final.x, s[i].result.final.y).click();
  await checkBtn(page).click();
  await expect(page.getByText('Correct ✓')).toBeVisible();
}

test('ICO-17: nút chạm, khung nhân vật mới và rương dùng tên đã đặt; chỉ một lần gọi danh sách', async ({ page }) => {
  await page.addInitScript(() => { Math.random = () => 0.5; }); // rương ra Mebu
  const state = await mockApi(page, { loggedIn: true, icons: { icons: [], names: NAMES } });
  const s = await openSession(page, 3, 11);
  const companion = page.getByTestId('companion');
  await expect(companion.getByRole('button', { name: 'Tap Bé Cam for a cheer' })).toBeVisible();
  await answerRight(page, s, 0);
  await page.getByRole('button', { name: 'Chest 1' }).click();
  await expect(page.getByTestId('sticker-reveal')).toContainText('You got Mầm!');
  await expect(page.getByTestId('sticker-reveal')).not.toContainText('Mebu');
  await btn(page, 'Next').click();
  await answerRight(page, s, 1);
  await btn(page, 'Next').click();
  await answerRight(page, s, 2);
  await expect(page.getByTestId('evolve')).toContainText('<b>Rồng</b> joins you!');
  await expect(companion.getByRole('button', { name: 'Tap <b>Rồng</b> for a cheer' })).toBeVisible();
  expect(state.iconLists).toBe(1);
});

test('ICO-17: Sổ sticker dùng tên đã đặt, ô chưa có không lộ tên', async ({ page }) => {
  await mockApi(page, { loggedIn: true, icons: { icons: [], names: NAMES }, stickers: { 'Mebu-1': 1, 'Aquo-1': 1 } });
  await page.goto('/stickers');
  await expect(page.getByText('2 of 12 collected')).toBeVisible();
  await expect(page.getByText('Mầm', { exact: true })).toBeVisible();
  await expect(page.getByText('Aquo', { exact: true })).toBeVisible();
  await expect(page.getByText('Bé Cam')).toHaveCount(0);
});

test('ICO-17: API lỗi thì dùng tên mặc định', async ({ page }) => {
  await mockApi(page, { loggedIn: true, iconsStatus: 502 });
  await openSession(page, 1, 5);
  await expect(page.getByTestId('companion').getByRole('button', { name: 'Tap Pip for a cheer' })).toBeVisible();
});
