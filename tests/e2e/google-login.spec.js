// GGL-xx: nút đăng nhập Google ở trang đầu; /api/* được giả lập, không gọi Google thật.
import AxeBuilder from '@axe-core/playwright';
import { test, expect } from './fixtures.js';
import { mockApi, KEN, AYA } from './api-mock.js';

const noScroll = (page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
const clean = async (page) => expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => v.id)).toEqual([]);

test('GGL-01: chưa cấu hình thì trang đầu không có nút Google', async ({ page }) => {
  await mockApi(page);
  await page.goto('/');
  await expect(page.getByLabel('Family code')).toBeVisible();
  await expect(page.getByText(/Google/)).toHaveCount(0);
});

test('GGL-20, GGL-32: đăng nhập Google rồi mới chơi: chỉ có nút Google, không có ô mã gia đình', async ({ page }) => {
  await mockApi(page, { google: 'ready' });
  await page.goto('/');
  const button = page.getByRole('link', { name: 'Sign in with Google' });
  await expect(button).toHaveAttribute('href', '/api/session/google');
  await expect(page.getByLabel('Family code')).toHaveCount(0);
  await expect(page.getByText('Ask Mom or Dad to sign in')).toBeVisible();
  expect((await button.boundingBox()).height).toBeGreaterThanOrEqual(44);
  expect(await noScroll(page)).toBe(true);
  await clean(page);
});

test('GGL-34: nhà chưa đặt mã PIN bố mẹ thì trang đầu chuyển sang /bo-me', async ({ page }) => {
  await mockApi(page, { google: 'in', setup: true });
  await page.route('**/bo-me', (r) => r.fulfill({ contentType: 'text/html', body: '<h1>Đặt mã PIN bố mẹ</h1>' }));
  await page.goto('/');
  await expect(page).toHaveURL(/\/bo-me$/);
});

test('GGL-20: vào bằng Google thì màn chọn hồ sơ có liên kết Bố mẹ; tên dài viết liền không làm cuộn ngang', async ({ page }) => {
  await mockApi(page, { google: 'in', profiles: [{ ...KEN, name: 'W'.repeat(20) }, AYA] });
  await page.goto('/');
  await expect(page.getByRole('link', { name: 'Parents · Bố mẹ' })).toHaveAttribute('href', '/bo-me');
  await expect(page.getByText(/Sign out/)).toHaveCount(0);
  for (const b of await page.getByRole('button').all()) expect(await b.evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(true);
  expect(await noScroll(page)).toBe(true);
  await clean(page);
  await page.getByRole('button', { name: /W{20}/ }).click();
  await expect(page.getByRole('heading', { name: /enter your PIN/ })).toBeVisible();
  expect(await noScroll(page)).toBe(true);
  await clean(page);
});

test('GGL-21: /parents nói rõ email không được lưu và ai xem được', async ({ page }) => {
  await page.goto('/parents');
  const text = await page.locator('main').innerText();
  for (const s of ['đăng nhập bằng Google', 'không lưu email', 'Mỗi nhà chỉ xem', 'Quên mã đó']) expect(text).toContain(s);
});

test('GGL-01, GGL-22: bản build không có Secret: /bo-me và /api/session/google trả 404, header chặt', async ({ request }) => {
  for (const path of ['/bo-me', '/api/session/google']) {
    const res = await request.get(path, { maxRedirects: 0 });
    expect(res.status(), path).toBe(404);
    expect(res.headers()['content-security-policy']).toMatch(/^default-src 'none'/);
    expect(res.headers()['cache-control']).toContain('no-store');
  }
});

test('AUD-10: /privacy và /parents nói có ghi IP, trình duyệt, để làm gì, ai xem, giữ bao lâu', async ({ page }) => {
  await page.goto('/privacy');
  const vi = await page.locator('section[lang=vi]').innerText();
  for (const s of ['địa chỉ IP', 'trình duyệt', '90 ngày', 'Chỉ người quản lý']) expect(vi).toContain(s);
  const en = await page.locator('section[lang=en]').innerText();
  for (const s of ['IP address', 'browser', '90 days', 'Only the site manager']) expect(en).toContain(s);
  expect(`${vi} ${en}`).not.toMatch(/không ghi:?[^.]*\bIP\b|do not record IP/i);
  await page.goto('/parents');
  const all = await page.locator('main').innerText();
  for (const s of ['địa chỉ IP', 'trình duyệt', '90 ngày', 'chỉ người quản lý']) expect(all).toContain(s);
  expect(all).not.toMatch(/không ghi IP/i);
});

test('GGL-27: /privacy nói rõ ghi gì, ai xem và cách xóa; trang đầu và /parents có liên kết', async ({ page }) => {
  await page.goto('/privacy');
  const text = await page.locator('main').innerText();
  for (const s of ['không lưu email', 'người quản lý', 'Xóa hồ sơ', 'Privacy', 'delete']) expect(text).toContain(s);
  expect(await noScroll(page)).toBe(true);
  await clean(page);
  await page.goto('/parents');
  await expect(page.locator('a[href="/privacy"]')).toBeVisible();
  await mockApi(page, { google: 'ready' });
  await page.goto('/');
  await expect(page.locator('a[href="/privacy"]')).toBeVisible();
});
