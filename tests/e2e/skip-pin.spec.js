// PRF-19: chế độ thử nhanh không cần PIN, /api/* được giả lập.
import { test, expect } from './fixtures.js';
import { mockApi } from './api-mock.js';

test('PRF-19: pinRequired false thì chọn hồ sơ là vào thẳng sảnh, không có bàn phím PIN', async ({ page }) => {
  const state = await mockApi(page, { skipPin: true });
  await page.goto('/');
  await page.getByLabel('Family code').fill('fake-family-code');
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByRole('button', { name: /Ken/ }).click();
  await expect(page.getByRole('heading', { name: 'Hi, Ken!' })).toBeVisible();
  await expect(page.getByRole('group', { name: 'PIN keypad' })).toHaveCount(0);
  expect(state.logins).toEqual([{ profileId: '11111111-2222-4333-8444-555555555555' }]);
});

test('PRF-19: không có pinRequired thì vẫn hỏi PIN', async ({ page }) => {
  await mockApi(page);
  await page.goto('/');
  await page.getByLabel('Family code').fill('fake-family-code');
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByRole('button', { name: /Ken/ }).click();
  await expect(page.getByRole('heading', { name: 'Hi Ken, enter your PIN' })).toBeVisible();
});
