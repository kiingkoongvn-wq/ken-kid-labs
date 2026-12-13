// HLP-05..09: chạm nhân vật và thẻ gợi ý trong game (specs/helps.md), trên bản build, /api/* giả lập.
import { test, expect } from './fixtures.js';
import AxeBuilder from '@axe-core/playwright';
import { mockApi } from './api-mock.js';
import { openSession, cellAt, checkBtn, btn, waitQuestion } from './code-helpers.js';
import { stationUrl, choicesOf, header, hasHScroll } from './science-helpers.js';
import { openPuzzle } from './logic-helpers.js';
import { openReading, startQuestions, choicesOf as readChoices } from './reading-helpers.js';

const cheers = () => import('../../lib/game/helps.ts');
const line = (page) => page.getByTestId('companion-line');
const tap = (page) => page.getByTestId('companion').getByRole('button', { name: /^Tap \w+ for a cheer$/ });
const hint = (page) => page.getByRole('button', { name: /^Hint, \d left$|^No hints left$/ });
const NAME = { aquo: 'Aquo', fuwa: 'Fuwa', mebu: 'Mebu', pip: 'Pip' };

async function a11y(page, where) {
  const r = await new AxeBuilder({ page }).analyze();
  expect(r.violations.filter((v) => ['serious', 'critical'].includes(v.impact)).map((v) => `${where}: ${v.id}`)).toEqual([]);
}
const keys = (page) => page.evaluate(() => Object.keys(localStorage).sort());
function watchApi(page) {
  const calls = [];
  page.on('request', (r) => {
    const u = new URL(r.url());
    // GET /api/companion-icons là lần tải icon của chính trang (một lần mỗi lần mở trang), không do gợi ý hay chạm nhân vật.
    if (u.pathname.startsWith('/api/') && u.pathname !== '/api/companion-icons') calls.push(`${r.method()} ${u.pathname}`);
  });
  return calls;
}

// Chạm nhân vật: lời cổ vũ đổi theo thứ tự, quay vòng sau 4 lần, không request, không khóa localStorage mới (HLP-05).
async function checkTap(page) {
  const { cheerLine } = await cheers();
  const name = NAME[await page.getByTestId('companion').getAttribute('data-companion')];
  const calls = watchApi(page);
  const before = await keys(page);
  const t = tap(page);
  await expect(t).toBeVisible();
  const box = await t.boundingBox();
  expect(box.width).toBeGreaterThanOrEqual(44);
  expect(box.height).toBeGreaterThanOrEqual(44);
  for (let i = 0; i < 6; i++) {
    await t.click();
    await expect(line(page)).toHaveText(cheerLine(name, i));
  }
  await page.waitForTimeout(200);
  expect(calls).toEqual([]);
  expect(await keys(page)).toEqual(before);
}

// Thẻ gợi ý: 3 lần, đúng thứ tự, nút đổi tên và khóa sau lần 3 (HLP-06, HLP-08, HLP-09).
async function checkHints(page, game) {
  const { hintAt } = await cheers();
  const calls = watchApi(page);
  const before = await keys(page);
  await expect(hint(page)).toHaveAccessibleName('Hint, 3 left');
  await expect(hint(page)).toContainText('Hint (3 left)');
  const b = await hint(page).boundingBox();
  expect(b.width).toBeGreaterThanOrEqual(44);
  expect(b.height).toBeGreaterThanOrEqual(44);
  for (let used = 0; used < 3; used++) {
    await hint(page).click();
    await expect(line(page)).toHaveText(hintAt(game, used));
    if (used === 0) await a11y(page, 'đang hiện gợi ý');
  }
  await expect(hint(page)).toBeDisabled();
  await expect(hint(page)).toContainText('No hints left');
  await page.waitForTimeout(200);
  expect(calls).toEqual([]);
  expect(await keys(page)).toEqual(before);
  expect(await hasHScroll(page)).toBe(false);
}

test('HLP-05..09: Science: chạm nhân vật, 3 gợi ý, khóa sau khi trả lời, giữ bộ đếm sang câu kế', async ({ page, external }) => {
  await mockApi(page, { loggedIn: true });
  await page.goto(stationUrl('life', 1, 7));
  await expect(header(page, 1)).toBeVisible();
  await checkTap(page);
  const { hintAt } = await cheers();
  await hint(page).click();
  await expect(line(page)).toHaveText(hintAt('science', 0));
  await expect(hint(page)).toHaveAccessibleName('Hint, 2 left');
  // Trả lời: gợi ý bị khóa, lời thoại thường thay lời gợi ý (HLP-07).
  await choicesOf(page).first().click();
  await expect(hint(page)).toBeDisabled();
  await expect(line(page)).not.toHaveText(hintAt('science', 0));
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await expect(header(page, 2)).toBeVisible();
  await expect(hint(page)).toBeEnabled();
  await expect(hint(page)).toHaveAccessibleName('Hint, 2 left'); // không hồi lại 3 lần
  await hint(page).click();
  await hint(page).click();
  await expect(hint(page)).toBeDisabled();
  await expect(line(page)).toHaveText(hintAt('science', 2));
  expect(external).toEqual([]);
});

test('HLP-05..09: Science đầy đủ 3 lượt gợi ý và không đổi tiến độ', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  await page.goto(stationUrl('earth_space', 2, 5));
  await expect(header(page, 1)).toBeVisible();
  await checkHints(page, 'science');
});

test('HLP-05..09: Reading', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  await openReading(page, 'space', 1, 7);
  await startQuestions(page);
  await expect(readChoices(page).first()).toBeVisible();
  await checkTap(page);
  await checkHints(page, 'reading');
});

test('HLP-05..09: Code Quest', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  const s = await openSession(page, 1, 11);
  await checkTap(page);
  await checkHints(page, 'code');
  // Trả lời xong thì nút khóa.
  await cellAt(page, s[0].result.final.x, s[0].result.final.y).click();
  await checkBtn(page).click();
  await expect(hint(page)).toBeDisabled();
  await btn(page, 'Next').click();
  await waitQuestion(page, 2);
  await expect(hint(page)).toBeDisabled(); // đã hết 3 lượt
  await expect(hint(page)).toContainText('No hints left');
});

test('HLP-05..09: Math Dojo', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  await page.goto('/math?skill=neg.add&seed=1');
  await page.getByRole('button', { name: 'Skip warm-up' }).click();
  await page.getByRole('button', { name: 'Got it' }).click();
  await expect(page.getByTestId('prompt')).toBeVisible();
  await checkTap(page);
  await checkHints(page, 'math');
});

test('HLP-05: Logic Lab chỉ có chạm nhân vật, không có thẻ Hint mới (nút Hint cũ vẫn chỉ hiện sau lần Check đầu)', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  await openPuzzle(page, 2, 3);
  await checkTap(page);
  await expect(hint(page)).toHaveCount(0);
});

test('HLP-09: điện thoại 360 px, Tab và Enter dùng được nút Hint và nhân vật', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await mockApi(page, { loggedIn: true });
  await page.goto(stationUrl('life', 1, 7));
  await expect(header(page, 1)).toBeVisible();
  const { hintAt, cheerLine } = await cheers();
  await tap(page).focus();
  await page.keyboard.press('Enter');
  await expect(line(page)).toHaveText(cheerLine('Mebu', 0));
  await page.keyboard.press('Space');
  await expect(line(page)).toHaveText(cheerLine('Mebu', 1));
  await hint(page).focus();
  await page.keyboard.press('Enter');
  await expect(line(page)).toHaveText(hintAt('science', 0));
  expect(await hasHScroll(page)).toBe(false);
  await a11y(page, '360px');
});
