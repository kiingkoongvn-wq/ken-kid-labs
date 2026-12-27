// LVL-07..11 (specs/level.md): lớp và level bố mẹ đặt, nhìn từ các trò. /api/* giả lập.
import AxeBuilder from '@axe-core/playwright';
import { test, expect } from './fixtures.js';
import { mockApi, KEN } from './api-mock.js';
import { playAll } from './memory-helpers.js';

const kid = (grade, levels) => ({ loggedIn: true, me: { ...KEN, grade, ...(levels ? { levels } : {}) } });
const choices = (page) => page.getByTestId('math-choices').getByRole('button');
const sideways = (page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

test('LVL-07: bé lớp 3 vào thẳng bài lớp 3, bấm lựa chọn là chấm, kết quả được gửi', async ({ page }) => {
  const state = await mockApi(page, kid(3));
  await page.goto('/math?seed=4');
  await expect(page.getByText('例題')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Skip warm-up' })).toHaveCount(0);
  await expect(page.getByRole('heading', { level: 1 })).toContainText('たし算・ひき算の筆算');
  await page.getByRole('button', { name: 'Got it' }).click();
  await expect(choices(page)).toHaveCount(4);
  await expect(page.getByRole('button', { name: 'Check this step' })).toHaveCount(0);
  const [, a, sign, b] = (await page.getByTestId('prompt').innerText()).replace(/,/g, '').match(/^(\d+) ([+−]) (\d+)/);
  const right = sign === '+' ? Number(a) + Number(b) : Number(a) - Number(b);
  const texts = (await choices(page).allInnerTexts()).map((t) => Number(t.replace(/,/g, '')));
  await choices(page).nth(texts.indexOf(right)).click();
  await expect(page.getByText('Correct!')).toBeVisible();
  await expect(choices(page).nth(texts.indexOf(right))).toContainText('✓');
  await expect.poll(() => state.attempts.length).toBe(1);
  expect(state.attempts[0].attempts[0]).toMatchObject({ game: 'math', skill: 'g3_add', template: 'g3_add', tier: 1, params: {}, correct: true, error_code: null });
  // Câu sau trả lời sai: hiện đáp án đúng, cách giải và có bài làm lại.
  await page.getByRole('button', { name: 'Next' }).click();
  const [, c, , d] = (await page.getByTestId('prompt').innerText()).replace(/,/g, '').match(/^(\d+) ([+−]) (\d+)/);
  const wrong = (await choices(page).allInnerTexts()).findIndex((t) => Number(t.replace(/,/g, '')) !== Number(c) + Number(d));
  await choices(page).nth(wrong).click();
  await expect(page.getByRole('status').filter({ hasText: 'Not quite' })).toBeVisible();
  await expect(page.getByTestId('math-why')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Next' })).toBeInViewport({ ratio: 1 });
  await expect(choices(page).filter({ hasText: '✓' })).toHaveCount(1);
  expect(await sideways(page)).toBeLessThanOrEqual(0);
  const r = await new AxeBuilder({ page }).analyze();
  expect(r.violations.filter((v) => ['serious', 'critical'].includes(v.impact)).map((v) => v.id)).toEqual([]);
});

test('LVL-07: bé lớp 3 đặt toán lớp 6 thì học bài lớp 6; bé lớp 7 chưa đặt vẫn có khởi động', async ({ page }) => {
  await mockApi(page, kid(3, { math: 6 }));
  await page.goto('/math?seed=4');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('小6');
  await page.unrouteAll({ behavior: 'ignoreErrors' });
  await mockApi(page, kid(7));
  await page.goto('/math?seed=4');
  await expect(page.getByRole('button', { name: 'Skip warm-up' })).toBeVisible();
});

test('LVL-08: Science, Reading, Logic, Code đánh dấu đúng tầng bố mẹ đặt, tầng khác vẫn bấm được', async ({ page }) => {
  await mockApi(page, kid(7, { science: 3, reading: 2, logic: 2, code: 4 }));
  for (const [path, name, count] of [['/science', /^Hard/, 5], ['/reading', /^B2/, 5], ['/logic', /^2\. /, 1], ['/code', /^4\. /, 1]]) {
    await page.goto(path);
    // Code Quest và Logic Lab mới đánh dấu cả vùng, cả tập (số n là tầng n), các trò khác đánh dấu nút chọn tầng.
    const mine = page.getByRole(['/code', '/logic'].includes(path) ? 'region' : 'button', { name: /Your level/ });
    await expect(mine, path).toHaveCount(count);
    for (const t of await mine.allInnerTexts()) expect(t.trim(), path).toMatch(name);
    // Trang phục robot chưa mở (nút aria-pressed) không phải tầng.
    await expect(page.locator('main button:disabled:not([aria-pressed])'), path).toHaveCount(0);
    expect(await sideways(page), path).toBeLessThanOrEqual(0);
  }
});

test('LVL-08: chưa đặt level thì Reading, Logic, Code không có dấu', async ({ page }) => {
  await mockApi(page, kid(7));
  for (const path of ['/reading', '/logic', '/code']) {
    await page.goto(path);
    await expect(page.locator('main button').first()).toBeVisible();
    await expect(page.getByText('Your level')).toHaveCount(0);
  }
});

test('LVL-09: Memory Match chia bài đúng tầng đã đặt, tầng tự động đã lưu không đổi', async ({ page }) => {
  await mockApi(page, kid(7, { memory: 1 }));
  const key = `kl_memory_${KEN.id}`;
  await page.addInitScript((k) => localStorage.setItem(k, JSON.stringify({ planets: { tier: 2, ones: 0 } })), key);
  await page.goto('/memory');
  for (const name of [/Planets/, /Animals/]) await expect(page.getByRole('button', { name })).toContainText('Tier 1');
  await page.getByRole('button', { name: /Planets/ }).click();
  await expect(page.getByText('· Tier 1')).toBeVisible();
  // Chơi hết ván rồi chơi lại: vẫn tầng 1, tầng tự động đã lưu vẫn là 2.
  await playAll(page);
  await page.getByRole('button', { name: 'Play again' }).click();
  await expect(page.getByText('· Tier 1')).toBeVisible();
  expect(await page.evaluate((k) => JSON.parse(localStorage.getItem(k)).planets, key)).toEqual({ tier: 2, ones: 0 });
});

test('LVL-10: bản đồ mở ở vùng của level đã đặt; bé lớp 1 vẫn chơi được chặng đầu', async ({ page }) => {
  await mockApi(page, kid(3, { battle: 6 }));
  await page.goto('/battle/map?view=2d');
  await expect(page.getByTestId('map-stage-23')).toBeVisible();
  await page.unrouteAll({ behavior: 'ignoreErrors' });
  await mockApi(page, kid(1));
  await page.goto('/battle/map?view=2d');
  await expect(page.getByTestId('map-stage-1')).toBeEnabled();
});

test('LVL-11: thẻ Math Dojo ở sảnh ghi lớp của level toán', async ({ page }) => {
  for (const [me, text] of [[kid(3), '算数道場・小3'], [kid(3, { math: 6 }), '算数道場・小6'], [kid(9, { math: 8 }), '数学道場・中2'], [kid(9), '数学道場・中1']]) {
    await page.unrouteAll({ behavior: 'ignoreErrors' });
    await mockApi(page, me);
    await page.goto('/');
    await expect(page.locator('a[href="/math"]')).toContainText(text);
  }
});

test('LVL-06: sảnh chỉ đếm bài ôn mà level toán cho hiện', async ({ page }) => {
  for (const [me, text] of [[kid(7), '2 to review today'], [kid(7, { math: 3 }), 'Nothing to review today']]) {
    await page.unrouteAll({ behavior: 'ignoreErrors' });
    await mockApi(page, me);
    await page.goto('/');
    await expect(page.getByText(text)).toBeVisible();
  }
});

for (const [width, height] of [[360, 640], [390, 844]])
  test(`LVL-07: ${width}×${height}: đúng liên tiếp có khung động viên, nút Next vẫn thấy trọn`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await mockApi(page, kid(1));
    await page.goto('/math?seed=4');
    await page.getByRole('button', { name: 'Got it' }).click();
    const answer = async (right) => {
      const [a, b] = (await page.getByTestId('prompt').innerText()).match(/\d+/g).map(Number);
      const texts = (await choices(page).allInnerTexts()).map(Number);
      await choices(page).nth(texts.findIndex((n) => (n === a + b) === right)).click();
      await page.waitForTimeout(700); // khung động viên hiện sau một nhịp
      await expect(page.getByRole('button', { name: 'Next' })).toBeInViewport({ ratio: 1 });
      await page.getByRole('button', { name: 'Next' }).click();
    };
    for (const right of [false, true, true, true]) await answer(right);
  });
