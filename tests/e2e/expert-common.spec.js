// EXP-35, EXP-40, EXP-41 (đi qua nhiều game / nhiều trang) của specs/expert-tier.md, trên bản build, /api/* giả lập.
import { test, expect } from './fixtures.js';
import AxeBuilder from '@axe-core/playwright';
import { mockApi, KEN } from './api-mock.js';
import { hasHScroll } from './science-helpers.js';

async function a11y(page, where) {
  const r = await new AxeBuilder({ page }).analyze();
  expect(r.violations.filter((v) => ['serious', 'critical'].includes(v.impact)).map((v) => `${where}: ${v.id}`)).toEqual([]);
}
const quietConsole = (errors) => errors.filter((e) => !/401|Failed to load resource/.test(e));

// ---------- EXP-35: hồ sơ cũ của cả bốn game cùng lúc ----------
test('EXP-35: bé có hồ sơ cũ ở cả bốn game cùng lúc (Science 3 sao mỗi chủ đề, Logic/Code 3 sao, Reading 2 sao) thì cả bốn màn chọn hiện đúng, tầng/mức Expert (B3) đều Locked, không lỗi console', async ({ page, consoleErrors }) => {
  await mockApi(page, { loggedIn: true });
  await page.addInitScript(([id]) => {
    const put = (k, v) => { if (!localStorage.getItem(k)) localStorage.setItem(k, JSON.stringify(v)); };
    put(`kl_science_${id}`, { life: { unlocked: 3, stars: [3, 2, 1] } });
    put(`kl_logic_${id}`, { unlocked: 3, stars: [3, 2, 1] });
    put(`kl_code_${id}`, { unlocked: 3, stars: [3, 2, 1] });
    put(`kl_reading_${id}`, { topics: { space: { unlocked: 2, stars: [3, 1] } }, read: [] });
  }, [KEN.id]);
  await page.goto('/science');
  await expect(page.getByRole('button', { name: /^Expert/ }).first()).toBeVisible();
  await expect(page.getByRole('button', { name: /^Expert/ }).first()).toBeEnabled();
  await expect(page.getByRole('button', { name: /^Expert/ }).first()).not.toContainText('Locked');
  for (const [path, name] of [['/logic', /^Tier 4/], ['/code', /^Tier 4 · Expert/]]) {
    await page.goto(path);
    await expect(page.getByRole('button', { name: /^Tier 1/ })).toContainText('3 stars');
    await expect(page.getByRole('button', { name: /^Tier 3/ })).toBeEnabled();
    await expect(page.getByRole('button', { name }), path).toBeEnabled();
    await expect(page.getByRole('button', { name }), path).not.toContainText('Locked');
  }
  await page.goto('/reading');
  const space = page.getByTestId('topic-space');
  await expect(space.getByRole('button', { name: /^B2/ })).toBeEnabled();
  await expect(space.getByRole('button', { name: /^B3/ })).toBeEnabled();
  await expect(space.getByRole('button', { name: /^B3/ })).not.toContainText('Locked');
  expect(quietConsole(consoleErrors)).toEqual([]);
});

// ---------- EXP-40: My Progress ----------
const END = '2026-12-12';
const addDay = (d, n) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
const DATES = Array.from({ length: 14 }, (_, i) => addDay(END, i - 13));
const PER = [[0, 0], [0, 0], [0, 0], [0, 0], [0, 0], [0, 0], [0, 0], [0, 0], [10, 7], [5, 5], [4, 3], [5, 4], [4, 4], [5, 3]];
function expertStats() {
  const days = PER.map(([questions, correct], i) => ({
    date: DATES[i], questions, correct, accuracy: questions ? Math.round((correct * 100) / questions) : null, points: correct * 10, games: questions ? 1 : 0,
  }));
  return {
    days,
    streak: 6,
    totalPoints: days.reduce((s, d) => s + d.points, 0),
    totalQuestions: days.reduce((s, d) => s + d.questions, 0),
    byGame: { math: 0, memory: 0, science: 10, daily: 0, logic: 5, code: 10, reading: 8 },
    truncated: false,
  };
}
async function openProgress(page) {
  await mockApi(page, { loggedIn: true });
  await page.route('**/api/stats**', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(expertStats()) }));
  await page.goto('/progress');
  await expect(page.getByRole('heading', { name: 'My Progress' })).toBeVisible();
  await expect(page.getByTestId('stats-chart')).toBeVisible();
}

test('EXP-40: /progress với số liệu có ngày chơi science, logic, code, reading ở tầng 4/B3 thì hiện biểu đồ, bảng, số game, không lỗi console, không lỗi axe serious/critical', async ({ page, consoleErrors }) => {
  await openProgress(page);
  await expect(page.getByTestId('stats-chart').locator('[data-testid^="stats-day-"]')).toHaveCount(14);
  for (const [g, n] of [['science', 10], ['logic', 5], ['code', 10], ['reading', 8]]) {
    await expect(page.getByTestId(`stats-game-${g}`), g).toContainText(String(n));
  }
  await expect(page.getByTestId('stats-total')).toContainText(`${expertStats().totalPoints} points`);
  await expect(page.locator('table')).toHaveCount(1);
  await expect(page.locator('table tbody tr')).toHaveCount(14);
  await a11y(page, 'My Progress với số liệu Expert');
  expect(quietConsole(consoleErrors)).toEqual([]);
});

test('EXP-40: /progress trên điện thoại 360 px không cuộn ngang, liên kết và nút ≥ 44 px, không lỗi console', async ({ page, consoleErrors }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await openProgress(page);
  expect(await hasHScroll(page), 'trang không được cuộn ngang').toBe(false);
  const small = await page.evaluate(() =>
    [...document.querySelectorAll('a, button')]
      .map((el) => ({ el, r: el.getBoundingClientRect() }))
      .filter(({ r }) => r.width > 0 && r.height > 0)
      .filter(({ r }) => r.width < 44 || r.height < 44)
      .map(({ el, r }) => `${el.tagName} "${(el.textContent || '').trim().slice(0, 30)}" ${Math.round(r.width)}x${Math.round(r.height)}`),
  );
  expect(small).toEqual([]);
  await a11y(page, 'My Progress 360 px');
  expect(quietConsole(consoleErrors)).toEqual([]);
});

// ---------- EXP-41: trang bố mẹ ----------
test('EXP-41: /parents nói Science Quiz, Logic Lab, Code Quest có tầng Expert và STEM Reading có mức B3; mức ghi trong kết quả là 1–5; tầng/sao/đoạn đã đọc được lưu trên máy chủ (SAV-17); không ghi nội dung câu hỏi hay đoạn văn', async ({ page }) => {
  await page.goto('/parents');
  const main = page.locator('main');
  const all = (await main.innerText()).toLowerCase();
  expect(all).toContain('tầng expert');
  expect(all).toContain('b3');
  const blocksOf = async (name) => (await main.locator('p, li').filter({ hasText: name }).allInnerTexts()).join('\n').toLowerCase();
  for (const name of ['Science Quiz', 'Logic Lab', 'Code Quest']) {
    expect(await blocksOf(name), `${name} nhắc tầng Expert`).toContain('expert');
  }
  const rd = await blocksOf('STEM Reading');
  expect(rd, 'STEM Reading nhắc mức B3').toContain('b3');
  expect(rd).toMatch(/mức b1, b2 hoặc b3|b1, b2 hoặc b3/);
  expect(all, 'mức ghi trong kết quả là 1–5 (sửa 12/2026, MHA-11)').toMatch(/1\s*[–-]\s*5|từ 1 đến 5/);
  // Các dòng cũ giữ nguyên (HUB-02, HUB-09, HUB-14).
  expect(all).toMatch(/tầng đã mở[^.]*số sao[^.]*đoạn đã đọc/);
  expect(all).toMatch(/đổi máy vẫn chơi tiếp được/);
  expect(all).toMatch(/số sao/);
  expect(all).not.toMatch(/chỉ (lưu|nằm|ở) trên máy|không gửi lên máy chủ/);
  expect(all).toMatch(/không ghi[^.]*nội dung đoạn văn/);
  expect(all).toContain('nhật ký truy cập'); // Sửa 12/2026 (AUD-10)
  const hrefs = await page.locator('a[href]').evaluateAll((as) => as.map((a) => a.getAttribute('href')));
  expect(hrefs.filter((h) => !/^\/(?!\/)|^#/.test(h))).toEqual([]);
  await a11y(page, '/parents');
});
