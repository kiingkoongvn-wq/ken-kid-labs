// Bố cục trang đầu và sảnh trên máy tính, điện thoại (specs/hub.md, HUB-15..HUB-19).
import AxeBuilder from '@axe-core/playwright';
import { test, expect } from './fixtures.js';
import { mockApi, KEN, AYA } from './api-mock.js';

const PC = { width: 1280, height: 800 };
const LAPTOP = { width: 1366, height: 650 };
const TABLET = { width: 820, height: 1180 };
const PHONE = { width: 390, height: 844 };
const SMALL = { width: 360, height: 640 };
const TURNED = { width: 844, height: 390 };
const ALL = [PC, LAPTOP, TABLET, PHONE, SMALL, TURNED, { width: 320, height: 568 }, { width: 667, height: 375 }];
const label = (v) => `${v.width}×${v.height}`;
const LONG = { ...KEN, name: 'W'.repeat(20) };

const GAMES = ['/daily', '/math', '/battle', '/memory', '/science', '/logic', '/code', '/reading', '/quai-vat'];
const SHELF = ['/history', '/progress', '/stickers'];
const link = (page, href) => page.locator(`main a[href="${href}"]`);
const btn = (page, name) => page.getByRole('button', { name, exact: true });

async function hub(page, view, { long = false, levels = null } = {}) {
  await page.setViewportSize(view);
  await mockApi(page, { loggedIn: true, levels });
  if (long) await page.route('**/api/me', (r) => r.fulfill({ json: LONG }));
  await page.goto('/');
  await expect(page.getByText('2 to review today')).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}
const box = (loc) => loc.evaluate((e) => {
  const r = e.getBoundingClientRect();
  return { x: Math.round(r.x), y: Math.round(r.y), right: Math.round(r.right), bottom: Math.round(r.bottom), width: Math.round(r.width) };
});
const boxes = (page, hrefs) => Promise.all(hrefs.map((h) => box(link(page, h))));
async function onScreen(page, loc, what) {
  const { width, height } = page.viewportSize();
  const b = await box(loc);
  expect(b.x >= 0 && b.y >= 0 && b.right <= width && b.bottom <= height, `${what} phải nằm trọn trong màn hình: ${JSON.stringify(b)}`).toBe(true);
}
const overflow = (page) => page.evaluate(() => {
  const d = document.documentElement;
  return { x: d.scrollWidth - d.clientWidth, y: d.scrollHeight - d.clientHeight };
});

for (const view of [PC, LAPTOP, TURNED])
  test(`HUB-15: trên ${label(view)} sảnh là lưới 3 cột, thấy đủ 9 game không phải cuộn`, async ({ page }) => {
    await hub(page, view);
    const bs = await boxes(page, GAMES);
    expect(new Set(bs.map((b) => b.x)).size, 'số cột').toBe(3);
    expect(new Set(bs.map((b) => b.y)).size, 'số hàng').toBe(3);
    const wide = Math.max(...bs.map((b) => b.right)) - Math.min(...bs.map((b) => b.x));
    expect(wide).toBeGreaterThanOrEqual(view.width * 0.75);
    expect(wide).toBeLessThanOrEqual(1152);
    for (const h of GAMES) await onScreen(page, link(page, h), h);
    await onScreen(page, page.getByRole('heading', { name: 'Hi, Ken!' }), 'lời chào');
    await onScreen(page, btn(page, 'Switch player'), 'nút đổi bé');
    await onScreen(page, link(page, '/parents'), 'For parents');
    if (view === TURNED) return;
    for (const h of SHELF) await onScreen(page, link(page, h), h);
    expect((await overflow(page)).y).toBeLessThanOrEqual(0);
  });

for (const view of [PC, LAPTOP])
  test(`HUB-15: trên ${label(view)} có 3 thông báo mở khóa vẫn thấy đủ 9 game`, async ({ page }) => {
    const l = { level: 3, top: 3 };
    await hub(page, view, { levels: { life: l, matter: l, earth_space: l } });
    const toasts = page.getByTestId('level-toast');
    await expect(toasts).toHaveCount(3);
    expect(new Set(await Promise.all((await toasts.all()).map(async (t) => (await box(t)).y))).size, 'cùng một hàng').toBe(1);
    for (const h of [...GAMES, ...SHELF]) await onScreen(page, link(page, h), h);
    await check(page, 'sảnh có thông báo');
  });

test('HUB-16: điện thoại dọc có Daily rộng cả hàng ở đầu, 8 game còn lại 2 cột, thấy đủ không cuộn', async ({ page }) => {
  await hub(page, PHONE);
  const [daily, ...rest] = await boxes(page, GAMES);
  expect(new Set(rest.map((b) => b.x)).size).toBe(2);
  expect(new Set(rest.map((b) => b.y)).size).toBe(4);
  expect(daily.width).toBeGreaterThan(rest[0].width * 2);
  expect(daily.bottom).toBeLessThanOrEqual(Math.min(...rest.map((b) => b.y)));
  for (const h of GAMES) await onScreen(page, link(page, h), h);
  expect((await overflow(page)).y).toBeLessThanOrEqual(0);
});

test('HUB-16: máy tính bảng không phải cuộn; điện thoại nhỏ không quá 1,5 màn hình', async ({ page }) => {
  await hub(page, TABLET);
  expect((await overflow(page)).y).toBeLessThanOrEqual(0);
  await hub(page, SMALL);
  expect((await overflow(page)).y).toBeLessThanOrEqual(SMALL.height * 0.5);
});

async function check(page, what) {
  const r = await page.evaluate(() => ({
    over: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    small: [...document.querySelectorAll('button, a')]
      .filter((e) => e.getClientRects().length)
      .map((e) => [e.textContent, e.getBoundingClientRect()])
      .filter(([, b]) => b.width < 43.5 || b.height < 43.5)
      .map(([t, b]) => `${t} ${Math.round(b.width)}×${Math.round(b.height)}`),
    // Chữ tràn khỏi thẻ hay nút: đo khung của từng đoạn chữ, không đo khung của thẻ.
    cut: [...document.querySelectorAll('main a, main button')].flatMap((e) => {
      const b = e.getBoundingClientRect();
      const art = e.querySelector('svg')?.getBoundingClientRect();
      const texts = document.createTreeWalker(e, NodeFilter.SHOW_TEXT);
      const bad = [];
      for (let n = texts.nextNode(); n; n = texts.nextNode()) {
        if (n.parentElement.closest('.sr-only, svg') || !n.parentElement.getClientRects().length) continue;
        if (parseFloat(getComputedStyle(n.parentElement).fontSize) < 14) bad.push(`chữ nhỏ: ${n.data}`);
        const range = document.createRange();
        range.selectNodeContents(n);
        for (const t of range.getClientRects()) {
          if (t.x < b.x - 1 || t.right > b.right + 1 || t.y < b.y - 1 || t.bottom > b.bottom + 1) bad.push(`tràn: ${n.data}`);
          if (art && t.right > art.x + 1 && t.x < art.right - 1 && t.bottom > art.y + 4 && t.y < art.bottom - 4) bad.push(`đè hình: ${n.data}`);
        }
      }
      return bad;
    }),
  }));
  expect(r, what).toEqual({ over: 0, small: [], cut: [] });
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations.filter((v) => ['serious', 'critical'].includes(v.impact)).map((v) => v.id), what).toEqual([]);
}
const day = (off) => new Date(Date.now() + 9 * 3600000 + off * 86400000).toISOString().slice(0, 10);

for (const view of ALL)
  test(`HUB-17: ${label(view)} mọi màn của trang đầu không cuộn ngang, nút đủ to, chữ không bị cắt`, async ({ page }) => {
    test.setTimeout(60_000);
    await hub(page, view);
    await check(page, 'sảnh');
    // Có huy hiệu Daily (chuỗi ngày, rồi đã chơi hôm nay kèm tên dài nhất).
    const played = (off) => page.evaluate(([k, v]) => localStorage.setItem(k, v), [`kl_daily_${KEN.id}`, JSON.stringify({ lastDate: day(off), streak: 125, best: 125, correct: 5, stars: 3 })]);
    await played(-1);
    await hub(page, view);
    await expect(link(page, '/daily')).toContainText('🔥 125');
    await check(page, 'sảnh, có chuỗi ngày');
    await played(0);
    await hub(page, view, { long: true });
    await expect(link(page, '/daily')).toContainText('Done today ✓');
    await check(page, 'sảnh, tên dài, đã chơi Daily');
    await page.unrouteAll();
    await mockApi(page, { google: 'ready' });
    await page.goto('/');
    await expect(page.getByRole('link', { name: 'Sign in with Google' })).toBeVisible();
    await check(page, 'đăng nhập');
    await page.unrouteAll();
    await mockApi(page);
    await page.goto('/');
    await page.getByLabel('Family code').fill('sai');
    await btn(page, 'Continue').click();
    await expect(page.getByText('That code is not right. Ask Mom or Dad.')).toBeVisible();
    await check(page, 'mã gia đình sai');
    await page.unrouteAll();
    await mockApi(page, { google: 'in', profiles: [LONG, AYA] });
    await page.goto('/');
    await page.getByRole('button', { name: /Aya/ }).waitFor();
    await check(page, 'chọn hồ sơ');
    await page.getByRole('button', { name: /W{20}/ }).click();
    await expect(page.getByTestId('keypad')).toBeVisible();
    await check(page, 'PIN');
  });

for (const view of [PC, TURNED, PHONE])
  test(`HUB-18: ${label(view)} đăng nhập, chọn hồ sơ và PIN không phải cuộn`, async ({ page }) => {
    await page.setViewportSize(view);
    await mockApi(page, { google: 'ready' });
    await page.goto('/');
    await expect(page.getByRole('link', { name: 'Sign in with Google' })).toBeVisible();
    await onScreen(page, page.getByRole('link', { name: 'Sign in with Google' }), 'nút Google');
    await page.unrouteAll();
    await mockApi(page, { google: 'in' });
    await page.goto('/');
    for (const n of [/Ken/, /Aya/]) {
      await expect(page.getByRole('button', { name: n })).toBeVisible();
      await onScreen(page, page.getByRole('button', { name: n }), String(n));
    }
    await page.getByRole('button', { name: /Ken/ }).click();
    await expect(page.getByTestId('keypad')).toBeVisible();
    await onScreen(page, page.getByTestId('keypad'), 'bàn phím số');
    await onScreen(page, btn(page, 'Start'), 'nút Start');
  });

test('HUB-19: mỗi thẻ game có hình riêng, ẩn với trình đọc màn hình, không tải ảnh', async ({ page, external }) => {
  const images = [];
  page.on('request', (r) => r.resourceType() === 'image' && !r.url().endsWith('/favicon.ico') && images.push(r.url()));
  await hub(page, PC);
  const arts = [];
  for (const h of GAMES) {
    const art = link(page, h).locator('svg');
    await expect(art, h).toHaveCount(1);
    await expect(art).toHaveAttribute('aria-hidden', 'true');
    arts.push(await art.innerHTML());
  }
  expect(new Set(arts).size).toBe(GAMES.length);
  expect(images).toEqual([]);
  expect(external).toEqual([]);
});
