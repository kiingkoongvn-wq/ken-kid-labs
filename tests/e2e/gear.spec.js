// MAP-30..34 (specs/ban-do.md): vật phẩm, trang bị và trang My Gear trên bản build, /api/* giả lập, đồng hồ do test điều khiển.
import { test, expect } from './fixtures.js';
import AxeBuilder from '@axe-core/playwright';
import { mockApi, KEN } from './api-mock.js';

const KEY = `kl_map_${KEN.id}`;
const BARE = { weapon: null, shield: null, clothes: null, hat: null, charm: null };
const BEST = { weapon: 'dragon-sword', shield: 'dragon-shield', clothes: 'dragon-armor', hat: 'thunder-helmet', charm: 'bolt-charm' };
const FULL = [3, 3, 3, 3, 3];
const stars = (over = {}) => Array.from({ length: 55 }, (_, i) => over[i + 1] ?? 0);
const read = (page) => page.evaluate((k) => JSON.parse(localStorage.getItem(k)), KEY);
const item = (page, id) => page.getByTestId(`gear-item-${id}`);
const sideways = (page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

async function open(page, path, { map = {}, items = [0, 0, 0, 0, 0], worn = BARE, ...api } = {}) {
  await page.clock.install({ time: new Date('2026-12-26T18:00:00+09:00') });
  const state = await mockApi(page, { loggedIn: true, save: null, ...api });
  await page.addInitScript(([k, v]) => localStorage.getItem(k) ?? localStorage.setItem(k, v), [KEY, JSON.stringify({ stars: stars(map), losses: {}, items, worn })]);
  await page.goto(path);
  return state;
}
async function a11y(page, where) {
  const r = await new AxeBuilder({ page }).analyze();
  expect(r.violations.filter((v) => ['serious', 'critical'].includes(v.impact)).map((v) => `${where}: ${v.id} ${v.nodes[0].target}`)).toEqual([]);
}
// Đấu hết trận: luôn chọn đáp án đã biết, câu lạ thì chọn ô đầu và nhớ đáp án hiện ra.
async function fight(page, known) {
  const buttons = page.locator('[data-testid=btl-choices] button');
  for (let i = 0; i < 30; i++) {
    await page.clock.runFor(400);
    const q = await page.getByTestId('btl-question').innerText();
    await buttons.nth(known.get(q) ?? 0).click();
    known.set(q, await buttons.evaluateAll((bs) => bs.findIndex((b) => b.textContent.includes('✓'))));
    await page.clock.runFor(3500);
    const next = page.getByRole('button', { name: /^(Next|See result)$/ });
    if (await next.isVisible()) await next.click();
    if (await page.getByTestId('btl-result').isVisible()) return;
  }
  throw new Error('trận không kết thúc');
}
const BOSS = '/battle/map?stage=11&fighter=ren&seed=5&view=2d';
async function winBoss(page) {
  const known = new Map();
  for (let i = 0; i < 6; i++) {
    await page.goto(BOSS);
    await fight(page, known);
    if (await page.getByRole('heading', { name: 'You win!' }).isVisible()) return;
  }
  throw new Error('không thắng được boss');
}

test('MAP-32, MAP-34: My Gear có đủ 15 món, nói rõ boss nào giữ món thiếu; đeo và tháo được', async ({ page, external, consoleErrors }) => {
  const api = await open(page, '/battle/gear?fighter=yuki&view=2d', { items: [3, 1, 0, 0, 0] });
  await expect(page.getByRole('heading', { level: 1, name: /My Gear/ })).toBeVisible();
  await expect(page.locator('[data-testid^=gear-item-]')).toHaveCount(15);
  await expect(page.getByText('4 of 15 treasures')).toBeVisible();
  await expect(page.getByTestId('gear-bonus')).toHaveText('No gear on yet');
  await expect(item(page, 'wood-shield')).toHaveAttribute('data-state', 'owned');
  await expect(item(page, 'feather-hat')).toHaveAttribute('data-state', 'missing');
  await expect(item(page, 'feather-hat')).toContainText('Beat Tengu');
  await expect(item(page, 'dragon-sword')).toContainText('Beat Ryuo');
  await expect(item(page, 'dragon-sword').getByRole('button')).toHaveCount(0);
  await page.getByRole('button', { name: 'Put on Maple Leaf Sword' }).click();
  await page.getByRole('button', { name: 'Put on Sacred Wood Shield' }).click();
  await expect(page.getByTestId('gear-bonus')).toHaveText('Attack +3% · Block +5%');
  await expect(page.locator('[data-item=maple-sword]').first()).toBeAttached();
  await page.getByRole('button', { name: 'Put on Wind Bow' }).click();
  await expect(item(page, 'maple-sword')).toHaveAttribute('data-state', 'owned');
  await page.getByRole('button', { name: 'Take off Sacred Wood Shield' }).click();
  await expect(page.getByTestId('gear-bonus')).toHaveText('Attack +5%');
  expect((await read(page)).worn).toEqual({ ...BARE, weapon: 'wind-bow' });
  await expect.poll(() => api.save?.map.worn.weapon).toBe('wind-bow');
  // Đổi chiến binh thì vẫn cùng kho đồ.
  await page.getByRole('button', { name: 'Tora', exact: true }).click();
  await expect(item(page, 'wind-bow')).toHaveAttribute('data-state', 'worn');
  await expect(page.getByRole('link', { name: /Map/ })).toHaveAttribute('href', '/battle/map?fighter=tora');
  await a11y(page, 'My Gear');
  for (const width of [360, 390, 1280]) {
    await page.setViewportSize({ width, height: 844 });
    expect(await sideways(page), String(width)).toBeLessThanOrEqual(0);
    for (const b of await page.getByRole('button').or(page.getByRole('link')).all()) {
      const box = await b.boundingBox();
      if (box) expect(Math.min(box.width, box.height), await b.innerText()).toBeGreaterThanOrEqual(44);
    }
  }
  expect([external, consoleErrors]).toEqual([[], []]);
});

test('MAP-32: điện thoại: dải trang bị luôn trên màn khi cuộn, không che nút đang chọn kể cả khi tab lùi', async ({ page }) => {
  await open(page, '/battle/gear?view=2d', { items: FULL });
  await page.setViewportSize({ width: 390, height: 844 });
  const strip = page.getByTestId('gear-strip');
  await page.getByRole('button', { name: 'Put on Dragon Armor' }).click();
  await expect(strip).toBeInViewport({ ratio: 1 });
  await expect(strip).toContainText('HP +10');
  for (let i = 0; i < 14; i++) {
    await page.keyboard.press('Shift+Tab');
    const focus = await page.evaluate(() => document.activeElement.getBoundingClientRect().top);
    const bar = await strip.boundingBox();
    expect(focus, `lần ${i + 1}`).toBeGreaterThanOrEqual(bar.y + bar.height);
  }
  await page.setViewportSize({ width: 1280, height: 720 });
  await expect(strip).toBeHidden();
});

test('MAP-32: màn kết quả của chặng thường cũng có đường vào My Gear', async ({ page }) => {
  await open(page, '/battle/map?stage=1&fighter=tora&seed=5&view=2d');
  await fight(page, new Map());
  await expect(page.getByRole('link', { name: 'My Gear' })).toHaveAttribute('href', '/battle/gear?fighter=tora');
  await expect(page.getByTestId('map-item')).toHaveCount(0);
});

test('MAP-32: chưa đăng nhập thì mời về trang đầu; vào từ bản đồ', async ({ page }) => {
  const api = await open(page, '/battle/map?view=2d', { items: [2, 0, 0, 0, 0] });
  const link = page.getByRole('link', { name: /My Gear/ });
  await expect(link).toContainText('2 of 15 treasures');
  await expect(link).toHaveAttribute('href', '/battle/gear?fighter=ren');
  api.loggedIn = false;
  await page.goto('/battle/gear');
  await expect(page.getByRole('link', { name: 'Go to start' })).toBeVisible();
  await expect(page.locator('[data-testid^=gear-item-]')).toHaveCount(0);
});

test('MAP-31: thắng boss thì nhận vật phẩm, chỗ trống đeo luôn; lần sau nhận món khác', async ({ page }) => {
  test.slow();
  const api = await open(page, BOSS, { map: { 10: 2 } });
  await winBoss(page);
  await expect(page.getByTestId('map-item')).toContainText('Maple Leaf Sword');
  await expect(page.getByTestId('map-item')).toContainText('wearing it now');
  await expect(page.getByTestId('btl-result')).toContainText('1 of 3');
  // Trang không tự cuộn mất tên món (MAP-31).
  await page.clock.runFor(600);
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  await a11y(page, 'nhận vật phẩm');
  expect(await read(page)).toMatchObject({ items: [1, 0, 0, 0, 0], worn: { ...BARE, weapon: 'maple-sword' } });
  await expect.poll(() => api.save?.map.items).toEqual([1, 0, 0, 0, 0]);
  await winBoss(page);
  await expect(page.getByTestId('map-item')).toContainText('Sacred Wood Shield');
  await expect(page.getByRole('link', { name: 'My Gear' })).toBeVisible();
  await page.goto('/battle/map?view=2d');
  await page.getByTestId('map-stage-11').click();
  await expect(page.getByTestId('map-panel')).toContainText('Treasures: 2 of 3');
});

test('MAP-31: chỗ đeo đang có món khác thì bé tự chọn; đủ ba món thì không nhận thêm', async ({ page }) => {
  test.slow();
  await open(page, BOSS, { map: { 10: 2, 11: 2 }, items: [2, 3, 3, 0, 0], worn: { ...BARE, clothes: 'snow-cloak' } });
  await winBoss(page);
  await expect(page.getByTestId('map-item')).toContainText("Traveler's Coat");
  expect((await read(page)).worn.clothes).toBe('snow-cloak');
  await page.getByRole('button', { name: 'Put it on' }).click();
  expect((await read(page)).worn.clothes).toBe('travel-coat');
  await winBoss(page);
  await expect(page.getByTestId('map-item')).toHaveCount(0);
  await expect(page.getByTestId('btl-result')).toContainText('already have all 3');
});

test('MAP-28, MAP-30: trang bị hiện trong trận bản 2D và cộng máu ở bản đồ; Quick Fight không cộng', async ({ page }) => {
  await open(page, '/battle/map?stage=34&fighter=sora&seed=5&view=2d', { items: FULL, worn: BEST });
  const me = page.getByTestId('btl-me');
  await expect(me).toHaveAttribute('data-gear', Object.values(BEST).join(' '));
  for (const id of Object.values(BEST)) await expect(me.locator(`[data-item=${id}]`)).toBeVisible();
  await expect(page.getByTestId('btl-hp-me')).toHaveText('HP 115');
  await page.goto('/battle?subject=math&fighter=ren&level=1&seed=5&view=2d');
  await expect(me.locator('[data-item=dragon-sword]')).toBeVisible();
  await expect(page.getByTestId('btl-hp-me')).toHaveText('HP 100');
});

test('MAP-30: bản 3D vẽ được trang bị ở My Gear và trong trận, không lỗi, không request ra ngoài', async ({ page, external, consoleErrors }) => {
  await open(page, '/battle/gear', { items: FULL, worn: BEST });
  // fastForward chỉ vẽ một khung mỗi bước; runFor vẽ mọi khung ở giữa, máy CI vẽ 3D bằng CPU nên hết giờ (BH-17).
  const hero = page.getByRole('region', { name: 'Your fighter' }).locator('canvas');
  await expect(hero).toBeVisible();
  const ink = () => hero.evaluate((c) => c.getContext('2d').getImageData(0, 0, 320, 320).data.filter((v, i) => i % 4 === 3 && v > 0).length);
  await expect(async () => { await page.clock.fastForward(100); expect(await ink()).toBeGreaterThan(5000); }).toPass();
  // Lúc ăn mừng (ô đang chọn ở Quick Fight), mũ và vũ khí không chạm mép trên.
  await page.goto('/battle');
  const glad = page.getByRole('button', { name: /Ren/ }).locator('canvas');
  await expect(async () => { await page.clock.fastForward(100); expect(await glad.evaluate((c) => c.width)).toBe(320); }).toPass();
  let top = 0;
  for (let i = 0; i < 20; i++) {
    await page.clock.fastForward(100);
    const [edge, all] = await glad.evaluate((c) => [2, 320].map((h) => c.getContext('2d').getImageData(0, 0, 320, h).data.filter((v, k) => k % 4 === 3 && v > 0).length));
    expect(all).toBeGreaterThan(5000); // khung trống thì mép trên trống cũng không nói lên gì
    top += edge;
  }
  expect(top).toBe(0);
  await page.goto('/battle/map?stage=34&fighter=tora&seed=5');
  await expect(page.getByTestId('btl-3d')).toHaveAttribute('data-ready', 'true');
  await expect(page.getByTestId('btl-me')).toHaveAttribute('data-gear', /dragon-sword/);
  expect([external, consoleErrors]).toEqual([[], []]);
});
