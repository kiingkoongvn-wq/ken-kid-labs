// STK-05..11: rương bí mật sau câu khó và Sổ sticker (specs/stickers.md), trên bản build, /api/* giả lập.
import { test, expect } from './fixtures.js';
import AxeBuilder from '@axe-core/playwright';
import { mockApi, KEN, AYA } from './api-mock.js';
import { openSession, cellAt, checkBtn, btn, waitQuestion } from './code-helpers.js';
import { stationUrl, findIn, choicesOf, questionOf, liveFeedback, choiceByText, header } from './science-helpers.js';
import { openPuzzle, fill, checkBtn as logicCheck, resultOf as logicResult } from './logic-helpers.js';
import { openReading, startQuestions, currentQuestion, choiceByText as readChoice, liveFeedback as readFeedback } from './reading-helpers.js';
import { hasHScroll } from './science-helpers.js';

const KEY = (id = KEN.id) => `kl_stickers_${id}`;
const stored = (page, id) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? 'null'), KEY(id));
const chest = (page) => page.getByTestId('chest');
const reveal = (page) => page.getByTestId('sticker-reveal');
// Math.random cố định: 0.5 → Mebu (thường), 0.05 → Tsunamo (hiếm, đầu bảng hiếm).
const fixRandom = (page, v) => page.addInitScript((x) => { Math.random = () => x; }, v);
async function a11y(page, where) {
  const r = await new AxeBuilder({ page }).analyze();
  expect(r.violations.filter((v) => ['serious', 'critical'].includes(v.impact)).map((v) => `${where}: ${v.id}`)).toEqual([]);
}

async function answerCode(page, s, i, right = true) {
  await waitQuestion(page, i + 1);
  const c = right ? s[i].result.final : s[i].puzzle.start;
  await cellAt(page, c.x, c.y).click();
  await checkBtn(page).click();
  await expect(page.getByText(right ? 'Correct ✓' : 'Not quite ✗')).toBeVisible();
}

test('STK-05: Code Quest tầng 3 đúng thì có rương ba nút; chưa trả lời, sai, hay tầng thấp thì không', async ({ page }) => {
  await fixRandom(page, 0.5);
  await mockApi(page, { loggedIn: true });
  const s = await openSession(page, 3, 11);
  await expect(chest(page)).toHaveCount(0); // chưa trả lời
  await answerCode(page, s, 0, false);
  await expect(chest(page)).toHaveCount(0); // sai
  await btn(page, 'Next').click();
  await answerCode(page, s, 1, true);
  await expect(chest(page)).toBeVisible();
  await expect(chest(page)).toContainText('Pick a chest!');
  const boxes = chest(page).getByRole('button');
  await expect(boxes).toHaveCount(3);
  for (let i = 0; i < 3; i++) {
    await expect(boxes.nth(i)).toHaveAccessibleName(`Chest ${i + 1}`);
    const b = await boxes.nth(i).boundingBox();
    expect(b.width, `rương ${i + 1} rộng`).toBeGreaterThanOrEqual(56);
    expect(b.height, `rương ${i + 1} cao`).toBeGreaterThanOrEqual(56);
  }
  await a11y(page, 'rương chưa mở');
  expect(await stored(page)).toBeNull();
  await boxes.nth(1).click();
  await expect(reveal(page)).toBeVisible();
  await expect(reveal(page)).toContainText('Mebu');
  await expect(reveal(page)).toContainText('Common');
  await expect(reveal(page)).toContainText('New sticker!');
  await expect(chest(page).locator('[role="status"]')).toContainText('Mebu');
  for (let i = 0; i < 3; i++) await expect(boxes.nth(i)).toBeDisabled();
  await expect.poll(() => stored(page)).toEqual({ 'Mebu-1': 1 });
  // Sửa 12/2026: đợi hiệu ứng mở rương (0,6 giây) chạy xong rồi mới đo tương phản, trước đây đo giữa chừng nên lúc đỏ lúc xanh.
  await chest(page).evaluate((el) => Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished)));
  await a11y(page, 'rương đã mở');
  // Mở xong không mở lần hai, bộ sưu tập không đổi.
  await boxes.nth(0).click({ force: true }).catch(() => {});
  expect(await stored(page)).toEqual({ 'Mebu-1': 1 });
  // Sang câu kế: rương cũ biến mất; câu đúng tiếp theo có rương mới và nhận trùng thì ×2.
  await btn(page, 'Next').click();
  await waitQuestion(page, 3);
  await expect(chest(page)).toHaveCount(0);
  await answerCode(page, s, 2, true);
  await chest(page).getByRole('button', { name: 'Chest 3' }).click();
  await expect(reveal(page)).toContainText('×2');
  await expect(reveal(page)).not.toContainText('New sticker!');
  await expect.poll(() => stored(page)).toEqual({ 'Mebu-1': 2 });
});

test('STK-05: bỏ qua rương vẫn bấm Next được và không ghi gì', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  const s = await openSession(page, 3, 11);
  await answerCode(page, s, 0, true);
  await expect(chest(page)).toBeVisible();
  await btn(page, 'Next').click();
  await waitQuestion(page, 2);
  expect(await stored(page)).toBeNull();
});

test('STK-05: rương hiếm ghi "Rare" và dạng 3', async ({ page }) => {
  await fixRandom(page, 0.05);
  await mockApi(page, { loggedIn: true });
  const s = await openSession(page, 4, 5);
  await answerCode(page, s, 0, true);
  await chest(page).getByRole('button', { name: 'Chest 1' }).click();
  await expect(reveal(page)).toContainText('Tsunamo');
  await expect(reveal(page)).toContainText('Rare');
  await expect.poll(() => stored(page)).toEqual({ 'Aquo-3': 1 });
});

test('STK-05: tầng 2 trả lời đúng thì không có rương', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  const s = await openSession(page, 2, 11);
  await answerCode(page, s, 0, true);
  await expect(chest(page)).toHaveCount(0);
});

test('STK-07: Science tầng 3 đúng có rương, tầng 2 thì không', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  for (const [tier, want] of [[2, 0], [3, 1]]) {
    await page.goto(stationUrl('life', tier, 7));
    await expect(header(page, 1)).toBeVisible();
    await expect(choicesOf(page).first()).toBeVisible();
    const { item } = findIn('life', tier, (await questionOf(page).innerText()).trim());
    await choiceByText(page, item.choices[item.answer]).click();
    await expect(liveFeedback(page)).toContainText('Correct ✓');
    await expect(chest(page)).toHaveCount(want);
  }
});

test('STK-07: Logic Lab giải đúng ở tầng 3 có rương, tầng 2 thì không', async ({ page }) => {
  test.setTimeout(120_000);
  await mockApi(page, { loggedIn: true });
  let pz = await openPuzzle(page, 2, 3);
  await fill(page, pz, pz.solution);
  await logicCheck(page).click();
  await expect(logicResult(page)).toContainText('Solved ✓');
  await expect(chest(page)).toHaveCount(0);
  pz = await openPuzzle(page, 3, 4);
  await expect(chest(page)).toHaveCount(0);
  await fill(page, pz, pz.solution);
  await logicCheck(page).click();
  await expect(logicResult(page)).toContainText('Solved ✓');
  await expect(chest(page)).toBeVisible();
  await chest(page).getByRole('button', { name: 'Chest 2' }).click();
  await expect(reveal(page)).toBeVisible();
});

test('STK-07: STEM Reading B2 đúng có rương, B1 thì không', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  for (const [level, want] of [[1, 0], [2, 1]]) {
    const { passage } = await openReading(page, 'space', level, 7);
    await startQuestions(page);
    const item = await currentQuestion(page, passage, 0);
    await readChoice(page, item.choices[item.answer]).click();
    await expect(readFeedback(page)).toContainText('Correct ✓');
    await expect(chest(page)).toHaveCount(want);
  }
});

test('STK-08: Sổ sticker: chưa đăng nhập thì nhắc chọn người chơi', async ({ page }) => {
  await mockApi(page);
  await page.goto('/stickers');
  await expect(page.getByText('Please choose your player first.')).toBeVisible();
  await expect(page.locator('a[href="/"]').first()).toBeVisible();
  await expect(page.getByTestId('sticker-slot')).toHaveCount(0);
});

test('STK-08: Sổ sticker: 12 ô, ô có sticker hiện hình tên loại và số đếm, ô chưa có là "?" xám, không lộ sticker của bé khác', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  await page.addInitScript(([a, b, ka, kb]) => {
    if (!localStorage.getItem(ka)) {
      localStorage.setItem(ka, JSON.stringify({ 'Aquo-1': 1, 'Mebu-2': 3, 'Pip-3': 2 }));
      localStorage.setItem(kb, JSON.stringify({ 'Fuwa-3': 9 }));
    }
  }, [KEN.id, AYA.id, KEY(KEN.id), KEY(AYA.id)]);
  await page.goto('/stickers');
  await expect(page.getByRole('heading', { name: 'Sticker book' })).toBeVisible();
  await expect(page.getByText('3 of 12 collected')).toBeVisible();
  const slots = page.getByTestId('sticker-slot');
  await expect(slots).toHaveCount(12);
  const order = ['Aquo', 'Rippo', 'Tsunamo', 'Fuwa', 'Yurei', 'Phantomo', 'Mebu', 'Leafy', 'Sylvagon', 'Pip', 'Voltowl', 'Thundra'];
  const have = new Set(['Aquo', 'Leafy', 'Thundra']);
  for (let i = 0; i < 12; i++) {
    const slot = slots.nth(i);
    if (have.has(order[i])) {
      await expect(slot).toContainText(order[i]);
      await expect(slot.locator('svg').first()).toBeVisible();
    } else {
      await expect(slot).toHaveAttribute('aria-label', 'Not collected yet');
      await expect(slot).not.toContainText(order[i]);
      await expect(slot).toContainText('?');
    }
  }
  await expect(slots.nth(7)).toContainText('×3');
  await expect(slots.nth(11)).toContainText('×2');
  await expect(slots.nth(11)).toContainText('Rare');
  await expect(slots.nth(0)).toContainText('Common');
  await expect(slots.nth(0)).not.toContainText('×');
  await expect(page.getByText('Phantomo')).toHaveCount(0); // sticker của Aya
  await expect(page.locator('a[href="/"]').first()).toBeVisible();
  await a11y(page, 'sổ sticker');
});

test('STK-08: Sổ sticker: dữ liệu hỏng thì coi như trống, không lỗi', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await mockApi(page, { loggedIn: true });
  await page.addInitScript((k) => localStorage.setItem(k, '{not json'), KEY());
  await page.goto('/stickers');
  await expect(page.getByText('0 of 12 collected')).toBeVisible();
  await expect(page.getByTestId('sticker-slot')).toHaveCount(12);
  expect(errors).toEqual([]);
});

test('STK-09: trang chủ có thẻ Sticker book dẫn tới /stickers', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  await page.goto('/');
  const link = page.getByRole('link', { name: /Sticker book/ });
  await expect(link).toBeVisible();
  await expect(link).toHaveAttribute('href', '/stickers');
});

test('STK-10: điện thoại 360 px: rương và sổ không cuộn ngang, nút đủ lớn', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await mockApi(page, { loggedIn: true });
  const s = await openSession(page, 3, 11);
  await answerCode(page, s, 0, true);
  await expect(chest(page)).toBeVisible();
  expect(await hasHScroll(page)).toBe(false);
  await chest(page).getByRole('button', { name: 'Chest 2' }).click();
  await expect(reveal(page)).toBeVisible();
  expect(await hasHScroll(page)).toBe(false);
  await page.goto('/stickers');
  await expect(page.getByTestId('sticker-slot')).toHaveCount(12);
  expect(await hasHScroll(page)).toBe(false);
  for (const b of await page.getByTestId('sticker-slot').all()) {
    const bb = await b.boundingBox();
    expect(bb.width).toBeGreaterThanOrEqual(44);
    expect(bb.height).toBeGreaterThanOrEqual(44);
  }
});

test('STK-11: chỉ khóa kl_stickers_<mã hồ sơ> mới, không request lạ, không ngoài, không âm thanh tải về', async ({ page, external }) => {
  const seen = [];
  page.on('request', (r) => seen.push({ method: r.method(), url: new URL(r.url()), type: r.resourceType() }));
  await mockApi(page, { loggedIn: true });
  const s = await openSession(page, 3, 11);
  await answerCode(page, s, 0, true);
  await chest(page).getByRole('button', { name: 'Chest 1' }).click();
  await expect(reveal(page)).toBeVisible();
  const keys = await page.evaluate(() => Object.keys(localStorage));
  expect(keys.filter((k) => k.includes('sticker'))).toEqual([KEY()]);
  const dump = await page.evaluate((k) => localStorage.getItem(k), KEY());
  expect(dump).not.toMatch(/Ken|PIN|family/i);
  expect(external).toEqual([]);
  expect(seen.filter((r) => r.url.hostname !== '127.0.0.1')).toEqual([]);
  expect(seen.filter((r) => r.type === 'media')).toEqual([]);
  const api = seen.filter((r) => r.type === 'fetch' || r.type === 'xhr').map((r) => r.url.pathname);
  // Sửa 12/2026 (SAV-11): mở game thì đọc /api/save; (STK-16, STK-17): mở rương thì gửi POST /api/stickers { add } để lưu cả trên máy chủ.
  for (const p of api) expect(p, p).toMatch(/^\/api\/(me|attempts|reviews|companion-icons|stickers|save)\b/);
  expect(seen.filter((r) => r.method !== 'GET' && !['/api/attempts', '/api/stickers', '/api/save'].includes(r.url.pathname))).toEqual([]);
});
