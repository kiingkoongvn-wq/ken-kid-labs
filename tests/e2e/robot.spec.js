// RBT-14..22 (specs/robot-kho-bau.md): Code Quest mới trên bản build, /api/* được giả lập.
import AxeBuilder from '@axe-core/playwright';
import { test, expect } from './fixtures.js';
import { mockApi, KEN } from './api-mock.js';
import { smallButtons, hasHScroll } from './science-helpers.js';

const KEY = `kl_robot_${KEN.id}`;
const btn = (page, name) => page.getByRole('button', { name, exact: true });
const stageBtn = (page, id) => page.getByRole('button', { name: new RegExp(`^Stage ${id},`) });
const message = (page) => page.getByTestId('robot-message');
const result = (page) => page.getByTestId('robot-result');
const board = (page) => page.getByTestId('robot-board');
const blocks = (page) => page.getByTestId('robot-block');
const stored = (page) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? 'null'), KEY);
const starsOf = (o) => Array.from({ length: 32 }, (_, i) => o[i] ?? 0);
const seed = (page, robot) => page.addInitScript(([k, v]) => { if (!localStorage.getItem(k)) localStorage.setItem(k, v); }, [KEY, JSON.stringify(robot)]);

async function open(page, url = '/code', robot = null) {
  const api = await mockApi(page, { loggedIn: true });
  if (robot) await seed(page, robot);
  await page.goto(url);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  return api;
}
const add = async (page, names) => { for (const n of names) await btn(page, `Add ${n}`).click(); };
const M = 'move';
const L = 'turn left';
const R = 'turn right';
async function a11y(page, where) {
  const r = await new AxeBuilder({ page }).analyze();
  expect(r.violations.filter((v) => ['serious', 'critical'].includes(v.impact)).map((v) => `${where}: ${v.id} ${v.nodes[0].html}`)).toEqual([]);
}

test('RBT-14: /code hiện 4 vùng × 8 màn kèm sao, tổng sao, màn chơi tiếp và 4 màn thưởng', async ({ page }) => {
  await open(page, '/code', { stars: starsOf({ 0: 3, 1: 1 }), skin: 0 });
  await expect(page.getByRole('button', { name: /^Stage / })).toHaveCount(32);
  await expect(page.getByRole('heading', { level: 2, name: /^[1-4]\. / })).toHaveCount(4);
  await expect(page.getByTestId('robot-total')).toContainText('4 of 96 stars');
  await expect(btn(page, 'Stage 1-1, First steps, 3 stars')).toBeEnabled();
  await expect(btn(page, 'Stage 1-3, Up the hill, 0 stars, play this next')).toBeEnabled();
  await expect(stageBtn(page, '4-8')).toBeEnabled();
  await expect(page.getByRole('button', { name: /^Tier [1-4] · / })).toHaveCount(4);
  await btn(page, 'Play 1-3').click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('1-3 Up the hill');
  await btn(page, 'All stages').click();
  await stageBtn(page, '4-8').click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('4-8 The last treasure');
});

test('RBT-15: ?stage= vào thẳng màn; mã sai thì hiện bản đồ vùng', async ({ page }) => {
  await open(page, '/code?stage=2-3');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('2-3 Giant stairs');
  for (const id of ['9-9', '%3Cscript%3E', '']) {
    await page.goto(`/code?stage=${id}`);
    await expect(stageBtn(page, '1-1'), id).toBeVisible();
  }
});

test('RBT-16: ghép khối, Run, robot chạy tới rương, hiện 3 mục tiêu, lưu sao, gửi một kết quả, sang màn kế', async ({ page }) => {
  const api = await open(page, '/code?stage=1-1');
  await expect(btn(page, 'Run')).toBeDisabled();
  await expect(btn(page, 'Add repeat')).toHaveCount(0);
  await add(page, [M, M, M, M]);
  await expect(page.getByTestId('robot-goals')).toContainText('4/4');
  await btn(page, 'Run').click();
  await expect(btn(page, 'Stop')).toBeVisible();
  await expect(page.locator('[data-testid="robot-block"].ring-4')).toHaveCount(1); // khối đang chạy sáng lên
  await expect(result(page)).toContainText('Treasure found!');
  await expect(result(page)).toContainText('Reach the chest ✓');
  await expect(result(page)).toContainText('Collect every gem ✓');
  await expect(result(page)).toContainText('Use 4 blocks or fewer (you used 4) ✓');
  expect(await stored(page)).toEqual({ stars: starsOf({ 0: 3 }), skin: 0 });
  await expect.poll(() => api.attempts.flatMap((b) => b.attempts).length).toBe(1);
  expect(api.attempts[0].attempts[0]).toMatchObject({ game: 'code', skill: 'code.basic', template: 'code.q1', tier: 1, params: { s: 1, stars: 3, runs: 1, blocks: 4 }, correct: true, hint_used: false });
  await btn(page, 'Next stage').click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('1-2 Turn the corner');
  await expect(blocks(page)).toHaveCount(0);
  await btn(page, 'All stages').click();
  await expect(btn(page, 'Stage 1-1, First steps, 3 stars')).toBeVisible();
});

test('RBT-16: Repeat bằng bàn phím; chèn vào giữa, xóa khối', async ({ page }) => {
  await open(page, '/code?stage=2-1');
  const press = async (name, times = 1) => { for (let i = 0; i < times; i++) { await btn(page, name).focus(); await page.keyboard.press('Enter'); } };
  await press('Add repeat');
  await press('Add move');
  await press('Add turn left');
  await press('More times, block 1', 3);
  await expect(btn(page, 'Repeat 5 times, block 1')).toBeVisible();
  await press('Delete block');
  await expect(blocks(page)).toHaveCount(2);
  await btn(page, 'Move, block 2').click();
  await expect(btn(page, 'Add here: repeat 5')).toHaveAttribute('aria-pressed', 'true');
  await btn(page, 'Add here: my program').click();
  await add(page, [R]);
  await expect(btn(page, 'Turn right, block 3')).toBeVisible();
  await press('Delete block');
  await press('Run');
  await expect(result(page)).toContainText('you used 2) ✓');
});

test('RBT-17: chưa tới rương thì báo chỗ dừng, giữ chương trình để sửa; Stop dừng được', async ({ page }) => {
  const api = await open(page, '/code?stage=1-1');
  await add(page, [M, M]);
  await btn(page, 'Run').click();
  await expect(message(page)).toHaveText('The robot stopped at row 2, column 3. Change your blocks and run again!');
  await expect(blocks(page)).toHaveCount(2);
  expect(api.attempts).toHaveLength(0);
  await add(page, [M]);
  await expect(board(page)).toHaveAttribute('aria-label', /Robot at row 2, column 1,/); // sửa thì robot về chỗ cũ
  await btn(page, 'Run').click();
  await btn(page, 'Stop').click();
  await expect(btn(page, 'Run')).toBeEnabled();
  await add(page, [M]);
  await btn(page, 'Run').click();
  await expect(result(page)).toBeVisible();
  await expect.poll(() => api.attempts[0]?.attempts[0].params.runs).toBe(3);
});

test('RBT-18: Hint hiện sau 2 lần chưa tới và không mất sao', async ({ page }) => {
  const api = await open(page, '/code?stage=1-1');
  await add(page, [M]);
  for (const n of [1, 2]) {
    await expect(btn(page, 'Hint'), `trước lần ${n}`).toHaveCount(0);
    await btn(page, 'Run').click();
    await expect(message(page)).toContainText('The robot stopped');
  }
  await btn(page, 'Hint').click();
  await expect(message(page)).toContainText('Count the squares');
  await add(page, [M, M, M]);
  await btn(page, 'Run').click();
  await expect(result(page)).toContainText('you used 4) ✓');
  await expect.poll(() => api.attempts[0]?.attempts[0].hint_used).toBe(true);
  expect((await stored(page)).stars[0]).toBe(3);
});

test('RBT-19: bản đồ có mô tả chữ, kết quả ở aria-live, axe sạch ở ba màn', async ({ page }) => {
  await open(page);
  await a11y(page, 'bản đồ vùng');
  await page.goto('/code?stage=3-2');
  await expect(board(page)).toHaveAttribute('aria-label', 'Map with 3 rows and 6 columns. Robot at row 3, column 1, looking right. Chest at row 3, column 6. Gems left at row 3, column 5.');
  await expect(message(page)).toHaveAttribute('aria-live', 'polite');
  await add(page, ['repeat', M]);
  await btn(page, 'Add here: my program').click();
  await add(page, ['if wall', L]);
  await a11y(page, 'màn chơi');
  // Lúc chạy mọi khối bị khóa: khung lệnh dài vẫn phải vào được bằng bàn phím.
  await page.setViewportSize({ width: 390, height: 664 });
  await add(page, ['repeat', M, 'repeat', L, L, L]);
  for (let i = 0; i < 4; i++) await btn(page, 'More times, block 7').click();
  await btn(page, 'Run').click();
  await expect(btn(page, 'Stop')).toBeVisible();
  await a11y(page, 'đang chạy');
  await page.goto('/code?stage=1-1');
  await add(page, [M, M, M, M]);
  await btn(page, 'Run').click();
  await expect(result(page)).toBeVisible();
  await expect(message(page)).toHaveText('Treasure found! 3 of 3 stars.');
  await expect(btn(page, 'Next stage')).toBeFocused();
  await a11y(page, 'màn thắng');
});

for (const [width, height] of [[1280, 800], [844, 390], [390, 844], [360, 640]])
  test(`RBT-20: ${width}×${height} không cuộn ngang, nút đủ to, thấy trọn bản đồ và nút Run`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await open(page);
    await expect(stageBtn(page, '1-1')).toBeVisible();
    expect(await hasHScroll(page)).toBe(false);
    expect(await smallButtons(page)).toEqual([]);
    for (const id of ['1-1', '2-3', '3-4', '4-6']) {
      await page.goto(`/code?stage=${id}`);
      await expect(board(page)).toBeVisible();
      for (const loc of [board(page), btn(page, 'Run')]) {
        const b = await loc.boundingBox();
        expect(b.y, id).toBeGreaterThanOrEqual(0);
        expect(b.y + b.height, id).toBeLessThanOrEqual(height + 1);
      }
      if (id === '1-1') continue;
      await add(page, ['repeat', 'repeat', M, L, 'repeat', R]);
      if (id[0] > '2') await add(page, ['if wall', M]);
      expect(await hasHScroll(page), id).toBe(false);
      expect(await smallButtons(page), id).toEqual([]);
      const run = await btn(page, 'Run').boundingBox();
      expect(run.y + run.height, `${id} sau khi ghép`).toBeLessThanOrEqual(height + 1);
      // Hàng nút dính ở đáy không che khung lệnh; khối đang chạy luôn nằm trong khung.
      const area = await page.getByTestId('robot-program').boundingBox();
      const pad = await page.getByRole('group', { name: 'Blocks' }).boundingBox();
      expect(area.y + area.height, `${id}: khung lệnh bị che`).toBeLessThanOrEqual(pad.y + 1);
      await btn(page, 'Run').click();
      const lit = page.locator('[data-lit="true"]');
      await expect(lit).toHaveCount(1);
      const b = await lit.boundingBox();
      expect(b.y, `${id}: khối đang chạy`).toBeGreaterThanOrEqual(area.y - 1);
      expect(b.y + b.height, `${id}: khối đang chạy`).toBeLessThanOrEqual(area.y + area.height + 1);
      await btn(page, 'Stop').click();
    }
  });

test('RBT-21: mặc trang phục đã mở, trang phục chưa mở ghi số sao cần có, robot trong màn mặc đúng bộ', async ({ page }) => {
  await open(page, '/code', { stars: starsOf({ 0: 3, 1: 3, 2: 2 }), skin: 0 });
  await expect(page.getByRole('button', { name: /^Pirate/ })).toBeDisabled();
  await expect(page.getByRole('button', { name: /^Pirate/ })).toContainText('20 stars');
  await btn(page, 'Minty').click();
  await expect(btn(page, 'Minty')).toHaveAttribute('aria-pressed', 'true');
  expect((await stored(page)).skin).toBe(1);
  await stageBtn(page, '1-1').click();
  await expect(board(page).locator('rect[fill="#3ee0b0"]')).toHaveCount(1);
});

test('RBT-22: lần đầu được 3 sao thì có rương sticker, chơi lại thì không và không gửi thêm kết quả (RBT-13)', async ({ page }) => {
  const api = await open(page, '/code?stage=1-1');
  await add(page, [L, R, M, M, M, M]);
  await btn(page, 'Run').click();
  await expect(result(page)).toContainText('(you used 6) (not yet)');
  await expect(page.getByTestId('chest')).toHaveCount(0);
  await btn(page, 'Improve my program').click();
  await btn(page, 'Turn right, block 2').click();
  await btn(page, 'Delete block').click();
  await btn(page, 'Delete block').click();
  await btn(page, 'Run').click();
  await expect(page.getByTestId('chest')).toBeVisible();
  await btn(page, 'Chest 1').click();
  await expect(page.getByTestId('sticker-reveal')).toBeVisible();
  await btn(page, 'Play again').click();
  await btn(page, 'Run').click();
  await expect(result(page)).toBeVisible();
  await expect(page.getByTestId('chest')).toHaveCount(0);
  expect(api.attempts.flatMap((b) => b.attempts).map((a) => a.params.stars)).toEqual([2, 3]);
});
