// PRF-15, HUB-01..05, MTH-10, MTH-11, SEC-05: luồng chính trên bản build, /api/* được giả lập.
import { test, expect } from './fixtures.js';
import AxeBuilder from '@axe-core/playwright';
import { mockApi } from './api-mock.js';

const box = async (loc) => (await loc.boundingBox());

test('PRF-15: nhập mã gia đình, chọn hồ sơ, nhập PIN rồi vào sảnh', async ({ page, external, consoleErrors }) => {
  await mockApi(page);
  await page.goto('/');
  await page.getByLabel('Family code').fill('fake-family-code');
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByRole('button', { name: /Ken/ }).click();
  for (const d of ['2', '4', '6', '8']) await page.getByRole('button', { name: d, exact: true }).click();
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(page.getByRole('heading', { name: 'Hi, Ken!' })).toBeVisible();
  expect(external, 'SEC-05: không gọi ra ngoài').toEqual([]);
  expect(consoleErrors.filter((e) => !/401|Failed to load resource/.test(e))).toEqual([]);
});

test('PRF-15: mã gia đình sai thì báo lỗi, không hiện hồ sơ', async ({ page }) => {
  await mockApi(page);
  await page.goto('/');
  await page.getByLabel('Family code').fill('wrong-code');
  await page.getByRole('button', { name: 'Continue' }).click();
  // Next.js có sẵn một vùng role=alert rỗng (route announcer): chỉ xét thông báo có chữ.
  await expect(page.getByRole('alert').filter({ hasText: /\S/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /Ken/ })).toHaveCount(0);
});

test('HUB-01: sảnh chào bé, số dạng cần ôn, Math Dojo mở, Science Quiz và Daily Challenge Coming soon', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Hi, Ken!' })).toBeVisible();
  await expect(page.getByText('2 to review today')).toBeVisible();
  await expect(page.getByRole('link', { name: /Math Dojo/ })).toHaveAttribute('href', '/math');
  await expect(page.getByText('Science Quiz')).toBeVisible();
  await expect(page.getByText('Daily Challenge')).toBeVisible();
  await expect(page.getByRole('link', { name: /Science Quiz|Daily Challenge/ })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Science Quiz|Daily Challenge/ })).toHaveCount(0);
  await expect(page.getByText('Coming soon')).toHaveCount(2);
});

test('HUB-04: thẻ Memory Match là liên kết /memory, không Coming soon, mở được bằng bàn phím', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Hi, Ken!' })).toBeVisible();
  const card = page.getByRole('link', { name: /Memory Match/ });
  await expect(card).toHaveCount(1);
  await expect(card).toHaveAttribute('href', '/memory');
  await expect(card).not.toContainText('Coming soon');
  await expect(card).not.toHaveAttribute('aria-disabled', 'true');
  // Tới được bằng Tab rồi Enter.
  for (let i = 0; i < 30 && !(await card.evaluate((el) => el === document.activeElement)); i++) await page.keyboard.press('Tab');
  await expect(card).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/memory$/);
});

test('HUB-05: trang bố mẹ nói rõ Memory Match ghi gì và tầng chỉ lưu trên máy', async ({ page }) => {
  await page.goto('/parents');
  const blocks = await page.locator('main p, main li').filter({ hasText: 'Memory Match' }).allInnerTexts();
  expect(blocks.length).toBeGreaterThan(0);
  const text = blocks.join('\n');
  for (const s of ['chủ đề', 'tầng', 'số lượt', 'số sao', 'thời gian']) expect(text, s).toContain(s);
  expect(text).toMatch(/không ghi (chữ|từ)/);
  expect(text).toMatch(/tầng[^.]*chỉ lưu trên máy/);
});

test('HUB-02: trang bố mẹ nói rõ dữ liệu; trang của bé không có liên kết ra ngoài', async ({ page }) => {
  await page.goto('/parents');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('bố mẹ');
  const text = await page.locator('main').innerText();
  for (const s of ['không ghi IP', 'Xóa', 'kết quả']) expect(text).toContain(s);
  await mockApi(page, { loggedIn: true });
  for (const path of ['/', '/math']) {
    await page.goto(path);
    await page.waitForLoadState('networkidle');
    const hrefs = await page.locator('a[href]').evaluateAll((as) => as.map((a) => a.getAttribute('href')));
    expect(hrefs.filter((h) => !/^\/(?!\/)|^#/.test(h)), path).toEqual([]);
  }
});

test('HUB-03: Đổi bé thì đăng xuất và quay về chọn hồ sơ', async ({ page }) => {
  const state = await mockApi(page, { loggedIn: true });
  await page.goto('/');
  await page.getByRole('button', { name: 'Switch player' }).click();
  await expect(page.getByRole('button', { name: /Aya/ })).toBeVisible();
  expect(state.logout).toBe(1);
});

test('MTH-10: sai bước 1 thì hiện giải thích kèm tiếng Nhật; Delete trong ô trả lời; kết quả gửi đi không có mã hồ sơ', async ({ page, external }) => {
  const state = await mockApi(page, { loggedIn: true });
  await page.goto('/math?skill=eq.both&seed=1');
  await page.getByRole('button', { name: 'Skip warm-up' }).click();
  await expect(page.getByText('例題')).toBeVisible();
  await page.getByRole('button', { name: 'Got it' }).click();

  const answer = page.getByTestId('answer-box');
  const del = answer.getByRole('button', { name: 'Delete' });
  await expect(del).toBeVisible();
  const check = page.getByRole('button', { name: 'Check this step' });
  const keypad = page.getByTestId('keypad');
  expect((await box(check)).y).toBeGreaterThan((await box(keypad)).y + (await box(keypad)).height);
  await expect(keypad.getByRole('button', { name: 'Delete' })).toHaveCount(0);

  await page.getByRole('textbox', { name: 'Coefficient of x' }).click();
  await keypad.getByRole('button', { name: '5', exact: true }).click();
  await del.click();
  await keypad.getByRole('button', { name: '0', exact: true }).click();
  await page.getByRole('textbox', { name: 'Number on the right' }).click();
  await keypad.getByRole('button', { name: '1', exact: true }).click();
  await check.click();
  const feedback = page.getByRole('status');
  await expect(feedback).toContainText(/[぀-ヿ一-龯]/);

  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByRole('textbox', { name: 'Value of x' }).click();
  await keypad.getByRole('button', { name: '1', exact: true }).click();
  await check.click();
  await expect.poll(() => state.attempts.length).toBeGreaterThan(0);
  const sent = JSON.stringify(state.attempts);
  expect(sent).not.toMatch(/profile/i);
  const first = state.attempts[0].attempts[0];
  expect(first).toMatchObject({ game: 'math', skill: 'eq.both', correct: false, step: 1 });
  expect(external).toEqual([]);
});

test('MTH-11: gõ bằng bàn phím máy tính; không lỗi trợ năng nghiêm trọng', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Hi, Ken!' })).toBeVisible();
  const a11y = async (where) => {
    const r = await new AxeBuilder({ page }).analyze();
    expect(r.violations.filter((v) => ['serious', 'critical'].includes(v.impact)).map((v) => `${where}: ${v.id}`)).toEqual([]);
  };
  await a11y('/');
  await page.goto('/math?skill=eq.both&seed=2');
  await a11y('/math warm-up');
  await page.getByRole('button', { name: 'Skip warm-up' }).click();
  await page.getByRole('button', { name: 'Got it' }).click();
  await page.getByRole('textbox', { name: 'Coefficient of x' }).click();
  await page.keyboard.press('2');
  await page.keyboard.press('Backspace');
  await page.keyboard.press('-');
  await page.keyboard.press('3');
  await expect(page.getByRole('textbox', { name: 'Coefficient of x' })).toHaveValue('-3');
  await page.getByRole('textbox', { name: 'Number on the right' }).click();
  await page.keyboard.press('1');
  await page.keyboard.press('/');
  await page.keyboard.press('2');
  await expect(page.getByRole('textbox', { name: 'Number on the right' })).toHaveValue('1/2');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('status')).toBeVisible();
  await a11y('/math problem');
});
