// ICO-12: game dùng icon bố mẹ tải lên theo đúng nhân vật và dạng; lỗi thì dùng SVG mặc định.
import { test, expect } from './fixtures.js';
import { mockApi } from './api-mock.js';
import { openSession, cellAt, checkBtn, btn, waitQuestion } from './code-helpers.js';

const companion = (page) => page.getByTestId('companion');
const V = 1765612800000;

async function answerRight(page, session, i) {
  await waitQuestion(page, i + 1);
  const f = session[i].result.final;
  await cellAt(page, f.x, f.y).click();
  await checkBtn(page).click();
  await expect(page.getByText('Correct ✓')).toBeVisible();
  await btn(page, 'Next').click();
}

test('ICO-12: vào màn chơi thì gọi danh sách icon một lần; ô nào có ảnh thì dùng ảnh, ô khác dùng SVG; tiến hóa lên dạng chưa có ảnh thì hiện SVG dạng đó', async ({ page }) => {
  const state = await mockApi(page, { loggedIn: true, icons: { icons: [{ name: 'Pip', stage: 1, v: V }, { name: 'Aquo', stage: 2, v: V }] } });
  const s = await openSession(page, 1, 5);
  const img = companion(page).locator('img');
  await expect(img).toHaveCount(1);
  await expect(img).toHaveAttribute('src', `/api/companion-icons/Pip/1?v=${V}`);
  await expect(img).toHaveAttribute('alt', '');
  await expect(img).toHaveAttribute('aria-hidden', 'true');
  await expect(companion(page).locator('svg')).toHaveCount(0);
  await expect(companion(page)).toHaveAttribute('data-stage', '1');
  await expect.poll(() => state.iconImages).toContain(`/api/companion-icons/Pip/1?v=${V}`);
  // Đúng 3 câu đúng liên tiếp thì Pip lên dạng 2: chưa có ảnh dạng 2 nên hiện SVG, không dùng lại ảnh dạng 1.
  for (let i = 0; i < 3; i++) await answerRight(page, s, i);
  await waitQuestion(page, 4);
  await expect(companion(page)).toHaveAttribute('data-stage', '2');
  await expect(companion(page).locator('img')).toHaveCount(0);
  await expect(companion(page).locator('svg')).toHaveCount(1);
  expect(state.iconLists, 'một lần cho mỗi lần tải trang').toBe(1);
});

test('ICO-12: chưa có icon nào thì mọi nhân vật dùng SVG và không có yêu cầu ảnh', async ({ page }) => {
  const state = await mockApi(page, { loggedIn: true });
  await openSession(page, 1, 5);
  await expect(companion(page).locator('svg')).toHaveCount(1);
  await expect(companion(page).locator('img')).toHaveCount(0);
  expect(state.iconImages).toEqual([]);
  expect(state.iconLists).toBe(1);
});

for (const [label, opts] of [
  ['API trả 401', { iconsStatus: 401 }],
  ['API trả 502', { iconsStatus: 502 }],
  ['dữ liệu sai dạng', { icons: { icons: [{ name: 'Pip', stage: 1, v: 'x' }, { name: 'Mochi', stage: 1, v: 5 }, { name: 'Pip', stage: 9, v: 5 }, 'rác', null] } }],
  ['danh sách không phải mảng', { icons: { icons: 'http://evil.example/a.png' } }],
]) {
  test(`ICO-12: ${label} thì dùng SVG mặc định, game vẫn chơi được, không lỗi JavaScript`, async ({ page }) => {
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    const state = await mockApi(page, { loggedIn: true, ...opts });
    const s = await openSession(page, 1, 5);
    await expect(companion(page).locator('svg')).toHaveCount(1);
    await expect(companion(page).locator('img')).toHaveCount(0);
    await answerRight(page, s, 0);
    await waitQuestion(page, 2);
    expect(state.iconImages).toEqual([]);
    expect(errors).toEqual([]);
  });
}
