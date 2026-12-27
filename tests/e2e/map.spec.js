// MAP-05, MAP-12..17 (specs/ban-do.md): bản đồ phiêu lưu trên bản build, /api/* giả lập, đồng hồ do test điều khiển.
import { readFileSync } from 'node:fs';
import { test, expect } from './fixtures.js';
import AxeBuilder from '@axe-core/playwright';
import { mockApi, KEN } from './api-mock.js';
import { fakeAudio } from '../helpers/audio.js';

const { beatsAt } = await import('../../lib/game/music.ts');

const KEY = `kl_map_${KEN.id}`;
const ALL = Array.from({ length: 55 }, (_, i) => i + 1);
const stars = (over) => ALL.map((n) => over[n] ?? 0);
const read = (page) => page.evaluate((k) => JSON.parse(localStorage.getItem(k)), KEY);
const node = (page, n) => page.getByTestId(`map-stage-${n}`);
const choices = (page) => page.getByTestId('btl-choices').getByRole('button');

async function open(page, { path = '/battle/map?view=2d', map = null, ...api } = {}) {
  await page.clock.install({ time: new Date('2026-12-26T18:00:00+09:00') });
  const state = await mockApi(page, { loggedIn: true, ...api });
  if (map) await page.addInitScript(([k, v]) => localStorage.getItem(k) ?? localStorage.setItem(k, v), [KEY, JSON.stringify({ stars: stars(map), losses: {} })]);
  await page.goto(path);
  return state;
}
async function a11y(page, where) {
  const r = await new AxeBuilder({ page }).analyze();
  expect(r.violations.filter((v) => ['serious', 'critical'].includes(v.impact)).map((v) => `${where}: ${v.id} ${v.nodes[0].target}`)).toEqual([]);
}
const sideways = (page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

// Đáp án: Toán 小4 và Khoa học tra từ kho; cách chung là thử đọc đáp án ở phần giải thích của lần sai trước, nên ở đây đọc thẳng từ trò:
// cùng seed thì cùng trận, chơi lần một sai hết để lấy đáp án, lần hai trả lời đúng.
async function learn(page, path) {
  const known = new Map();
  await page.goto(path);
  for (let i = 0; i < 30; i++) {
    await expect(page.getByTestId('btl-question')).toBeVisible();
    await page.clock.runFor(400);
    const q = await page.getByTestId('btl-question').innerText();
    await choices(page).first().click();
    await expect(page.getByTestId('btl-feedback')).not.toBeEmpty();
    known.set(q, await page.locator('[data-testid=btl-choices] button').evaluateAll((bs) => bs.findIndex((b) => b.textContent.includes('✓'))));
    await page.clock.runFor(3500);
    const next = page.getByRole('button', { name: /^(Next|See result)$/ });
    if (await next.isVisible()) await next.click();
    if (await page.getByTestId('btl-result').isVisible()) return known;
  }
  throw new Error('trận không kết thúc');
}
async function playOut(page, known, wrong = 0) {
  for (let i = 0; i < 30; i++) {
    await expect(page.getByTestId('btl-question')).toBeVisible();
    await page.clock.runFor(400);
    const right = known.get(await page.getByTestId('btl-question').innerText()) ?? 0;
    const n = await choices(page).count();
    await choices(page).nth(i < wrong ? (right + 1) % n : right).click();
    await page.clock.runFor(3500);
    const next = page.getByRole('button', { name: /^(Next|See result)$/ });
    if (await next.isVisible()) await next.click();
    if (await page.getByTestId('btl-result').isVisible()) return;
  }
  throw new Error('trận không kết thúc');
}

test('MAP-12, MAP-17: bản đồ hiện vùng, sao, chặng đang tới và chặng khóa; không cuộn ngang, đủ cỡ nút', async ({ page, external, consoleErrors }) => {
  await open(page, { map: { 1: 3, 2: 2, 3: 1 }, save: null });
  await expect(page.getByRole('heading', { level: 1, name: /Adventure Map/ })).toBeVisible();
  await expect(page.locator('[data-testid^=map-stage-]')).toHaveCount(11);
  await expect(node(page, 1)).toHaveAttribute('data-stars', '3');
  await expect(node(page, 1)).toHaveAttribute('data-state', 'done');
  await expect(node(page, 3)).toHaveAttribute('data-state', 'current');
  await expect(node(page, 4)).toHaveAttribute('data-state', 'locked');
  await expect(node(page, 4)).toBeDisabled();
  await expect(node(page, 1)).toHaveAccessibleName(/Stage 1.*3 of 3 stars/);
  await expect(node(page, 4)).toHaveAccessibleName(/Stage 4.*locked/i);
  await expect(node(page, 11)).toHaveAccessibleName(/Boss/);
  await expect(page.getByTestId('map-region-1')).toContainText('6');
  const panel = page.getByTestId('map-panel');
  await expect(panel).toContainText('Stage 3');
  await expect(panel).toContainText('8 questions');
  await node(page, 1).click();
  await expect(panel).toContainText('6 questions');
  for (const b of await page.getByRole('button').or(page.getByRole('link')).all()) {
    const box = await b.boundingBox();
    if (box) expect(Math.min(box.width, box.height), await b.innerText()).toBeGreaterThanOrEqual(44);
  }
  await a11y(page, 'bản đồ');
  for (const width of [360, 390, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    expect(await sideways(page), String(width)).toBeLessThanOrEqual(0);
    // Các điểm không đè lên nhau.
    const boxes = await Promise.all(ALL.slice(0, 11).map((n) => node(page, n).boundingBox()));
    boxes.forEach((a, i) => boxes.forEach((b, j) => i < j && expect(a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y, `${width}: ${i + 1} và ${j + 1}`).toBe(true)));
  }
  expect([external, consoleErrors]).toEqual([[], []]);
});

test('MAP-12: năm vùng, năm cảnh; vùng khóa nói cách mở', async ({ page }) => {
  await open(page);
  const scenes = new Set();
  for (let r = 1; r <= 5; r++) {
    await page.getByTestId(`map-region-${r}`).click();
    await expect(page.getByTestId('map-scene')).toHaveAttribute('data-region', String(r));
    scenes.add(await page.getByTestId('map-scene').innerHTML());
    await a11y(page, `vùng ${r}`);
  }
  expect(scenes.size).toBe(5);
  // KEN học 中1: vùng 中2 còn khóa.
  await expect(node(page, 45)).toBeDisabled();
  await expect(page.getByTestId('map-panel')).toContainText('Thunder Peak');
  await expect(page.getByRole('button', { name: /^Fight!/ })).toHaveCount(0);
  await page.getByTestId('map-region-4').click();
  await expect(node(page, 34)).toBeEnabled();
});

test('MAP-05: mở thẳng chặng còn khóa hay chặng lạ thì hiện bản đồ', async ({ page }) => {
  await open(page, { path: '/battle/map?stage=2&fighter=ren&seed=5&view=2d' });
  await expect(node(page, 1)).toBeVisible();
  for (const stage of ['45', '99', 'x']) {
    await page.goto(`/battle/map?stage=${stage}&fighter=ren&seed=5&view=2d`);
    await expect(page.getByRole('heading', { level: 1, name: /Adventure Map/ })).toBeVisible();
    await expect(page.getByTestId('btl-question')).toHaveCount(0);
  }
});

test('MAP-13, MAP-16: thua thì chưa mở, thắng đủ sao thì lưu ngay và sang chặng sau; gửi số chặng', async ({ page, external }) => {
  const path = '/battle/map?stage=1&fighter=yuki&seed=11&view=2d';
  const api = await open(page, { path, save: null });
  await expect(page.getByText('Round 1 of 6')).toBeVisible();
  const known = await learn(page, path);
  await expect(page.getByTestId('map-stars')).toHaveAttribute('data-stars', '0');
  await expect(page.getByTestId('btl-result')).toContainText('2 stars');
  await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible();
  await expect(page.getByRole('button', { name: /Next stage/ })).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Train these' })).toBeVisible();
  await a11y(page, 'kết quả thua');
  await page.goto(path);
  await playOut(page, known);
  await expect(page.getByTestId('map-stars')).toHaveAttribute('data-stars', '3');
  await expect(page.getByRole('button', { name: /Back to map/ })).toBeVisible();
  await a11y(page, 'kết quả thắng');
  expect(await sideways(page)).toBeLessThanOrEqual(0);
  expect((await read(page)).stars[0]).toBe(3);
  await expect.poll(() => api.battles.flatMap((b) => b.battles).map((b) => [b.stage, b.subject, b.result])).toEqual([[1, 'mix', 'lost'], [1, 'mix', 'won']]);
  await expect.poll(() => api.save?.map?.stars?.[0]).toBe(3);
  expect(JSON.stringify(await read(page))).not.toMatch(/Ken/);
  await page.getByRole('button', { name: /Next stage/ }).click();
  await page.clock.runFor(3500);
  await expect(page.getByText('Round 1 of 7')).toBeVisible();
  expect(external).toEqual([]);
});

test('MAP-13: đánh lại chặng đã qua mà thua thì vẫn giữ sao cũ và đi tiếp được', async ({ page }) => {
  const path = '/battle/map?stage=1&fighter=ren&seed=11&view=2d';
  await open(page, { path, map: { 1: 3 } });
  await learn(page, path);
  await expect(page.getByTestId('map-stars')).toHaveAttribute('data-stars', '0');
  await expect(page.getByText('You still have your 3 stars here, and the road is open.')).toBeVisible();
  await expect(page.getByRole('button', { name: /Next stage/ })).toBeVisible();
  expect((await read(page)).stars[0]).toBe(3);
});

test('MAP-12: bấm một chặng thì bảng chặng và nút Fight! vào tầm nhìn, cả màn thấp', async ({ page }) => {
  await open(page, { map: { 1: 3 } });
  await page.setViewportSize({ width: 360, height: 640 });
  await node(page, 1).click();
  await page.clock.runFor(1000);
  await expect(page.getByTestId('map-panel').getByRole('heading', { name: 'Stage 1 Lv. 1' })).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole('button', { name: /^Fight!/ })).toBeInViewport({ ratio: 1 });
});

test('MAP-13: K.O. xong đóng trang ngay thì sao vẫn được lưu', async ({ page }) => {
  const path = '/battle/map?stage=1&fighter=ren&seed=11&view=2d';
  await open(page, { path });
  const known = await learn(page, path);
  await page.goto(path);
  for (let i = 0; i < 10 && (await page.getByTestId('btl-hp-foe').innerText()) !== 'HP 0'; i++) {
    await expect(page.getByTestId('btl-question')).toBeVisible();
    await page.clock.runFor(400);
    await choices(page).nth(known.get(await page.getByTestId('btl-question').innerText()) ?? 0).click();
    if ((await page.getByTestId('btl-hp-foe').innerText()) === 'HP 0') break;
    await page.clock.runFor(3500);
  }
  await page.goto('/battle/map?view=2d');
  await expect(node(page, 1)).toHaveAttribute('data-stars', '3');
  await expect(node(page, 2)).toHaveAttribute('data-state', 'current');
});

test('MAP-14: hai thẻ Quick Fight và Adventure Map qua lại', async ({ page }) => {
  await open(page, { path: '/battle?view=2d' });
  await page.getByRole('link', { name: /Adventure Map/ }).click();
  await expect(page).toHaveURL(/\/battle\/map$/);
  await expect(page.getByRole('link', { name: /Adventure Map/ })).toHaveAttribute('aria-current', 'page');
  await page.getByRole('link', { name: /Quick Fight/ }).click();
  await expect(page.getByRole('group', { name: 'Subject' })).toBeVisible();
});

test('MAP-15, MAP-21: lịch sử và trang bố mẹ nói về bản đồ', async ({ page }) => {
  const battle = { subject: 'mix', level: 1, foe: 'drago', result: 'won', hp: 50, foe_hp: 0, rounds: 7, correct: 6, played_at: '2026-12-26T03:00:00Z', stage: 13 };
  await open(page, { path: '/history', history: { days: [], battles: [battle, { ...battle, stage: null }, { ...battle, foe: 'tengu', stage: 22 }], records: { battle: { wins: 2, losses: 0, draws: 0, streak: 2, best: 2 }, stars: 25, best: {}, daily: 0, warmup: null } } });
  await expect(page.getByText('Map 小5 Stage 2')).toBeVisible();
  await expect(page.getByText(/Tengu/)).toBeVisible(); // MAP-21
  await expect(page.getByText(/^Mix · Easy/)).toBeVisible();
  await expect(page.getByText('25 stars')).toBeVisible();
  await page.goto('/parents');
  await expect(page.getByText(/số sao từng chặng trên bản đồ/)).toBeVisible();
});

test('MAP-17: kho câu hỏi không nằm trong mã tải của sảnh', async ({ page }) => {
  const bodies = [];
  page.on('response', async (r) => r.url().endsWith('.js') && bodies.push(r.text().catch(() => '')));
  await open(page, { path: '/' });
  await page.waitForLoadState('networkidle');
  const js = (await Promise.all(bodies)).join('');
  const bank = JSON.parse(readFileSync(new URL('../../content/science-elementary.json', import.meta.url), 'utf8'));
  expect(js.length).toBeGreaterThan(10000);
  expect(js).not.toContain(bank.e4['1'][0].question);
});

test('MAP-18, MAP-21, MAP-23: bản 2D có đủ năm cấp quái vật và năm boss; Quick Fight giữ hình cũ', async ({ page }) => {
  await open(page, { path: '/battle?subject=mix&fighter=ren&level=1&seed=1&view=2d', save: null, map: Object.fromEntries(ALL.map((n) => [n, 2])) });
  await expect(page.getByTestId('btl-foe')).toHaveAttribute('data-rank', '0');
  if (page.viewportSize().width > 1000) await page.setViewportSize({ width: 1280, height: 720 });
  const seen = new Set();
  for (const [i, n] of [1, 12, 23, 34, 45].entries()) {
    for (const stage of [n, n + 10]) {
      await page.goto(`/battle/map?stage=${stage}&fighter=ren&seed=1&view=2d`);
      const foe = page.getByTestId('btl-foe');
      await expect(foe).toHaveAttribute('data-rank', String(i + 1));
      await expect(foe).toHaveAttribute('data-rage', 'false');
      seen.add(await foe.locator('svg').innerHTML());
      expect(await foe.locator('svg').evaluate((s) => getComputedStyle(s).scale), 'quay mặt về phía bé').toMatch(/^-/);
      // MAP-24: kể cả khi boss đổi dạng (to thêm 10%), đầu và lưng vẫn trong khung.
      const room = await foe.locator('svg').evaluate((s) => {
        const box = s.querySelector('g').getBoundingClientRect();
        const arena = s.closest('.btl-arena').getBoundingClientRect();
        const more = s.closest('[data-rank]').dataset.who.match(/kaede|tengu|setsuga|narukami|ryuo/) ? 0.1 : 0;
        return { top: box.top - box.height * more - arena.top, right: arena.right - box.right - (box.width * more) / 2 };
      });
      expect(room.top, `chặng ${stage} mép trên`).toBeGreaterThanOrEqual(0);
      expect(room.right, `chặng ${stage} mép phải`).toBeGreaterThanOrEqual(-4);
      if (stage !== n) expect(['drago', 'kongo', 'raiju', 'gale', 'golmo']).not.toContain(await foe.getAttribute('data-who'));
    }
  }
  expect(seen.size).toBe(10);
});

test('MAP-22, MAP-23, SND-13: boss còn nửa máu thì đổi dạng, báo cho bé và nhạc dồn dập hơn', async ({ page }) => {
  const path = '/battle/map?stage=11&fighter=ren&seed=2&view=2d';
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(`{ const { Ctx, log } = (${fakeAudio.toString()})(); window.AudioContext = Ctx; window.__audio = log; }`);
  await open(page, { path, map: Object.fromEntries(ALL.map((n) => [n, 2])) });
  const known = await learn(page, path);
  await page.goto(path);
  const foe = page.getByTestId('btl-foe');
  const states = [];
  for (let i = 0; i < 20; i++) {
    await expect(page.getByTestId('btl-question')).toBeVisible();
    await page.clock.runFor(400);
    const right = known.get(await page.getByTestId('btl-question').innerText());
    if (right === undefined) break; // lần học thua sớm nên chưa thấy câu này
    await choices(page).nth(right).click();
    states.push(await foe.getAttribute('data-rage'));
    if (states.at(-1) === 'true') break;
    await page.clock.runFor(3500);
  }
  expect(states[0]).toBe('false');
  expect(states.at(-1)).toBe('true');
  const banner = page.getByText('Boss power up!');
  // MAP-36: chờ đòn diễn xong mới hiện, và không đè lên dòng chữ nào của võ đài.
  await expect(banner).toHaveCount(0);
  await page.clock.runFor(1700);
  await expect(banner).toBeVisible();
  const opening = (name) => Array.from({ length: 8 }, (_, n) => beatsAt(name, n)).flat().map((b) => b.hz).join();
  const played = (await page.evaluate(() => window.__audio.music)).join();
  expect(played.startsWith(opening('battle'))).toBe(true);
  expect(played).toContain(opening('boss'));
  const clash = await banner.evaluate((el) => {
    const a = el.getBoundingClientRect();
    return [...document.querySelectorAll('.btl-top, .btl-cutin, .btl-head > *')].filter((x) => {
      const b = x.getBoundingClientRect();
      return b.height > 0 && a.top < b.bottom && b.top < a.bottom && a.left < b.right && b.left < a.right;
    }).map((x) => x.textContent);
  });
  expect(clash).toEqual([]);
  // BH-22: giảm chuyển động thì không có animation, chữ vẫn phải tự mất.
  await page.clock.runFor(2600);
  await expect(banner).toHaveCount(0);
});

test('MAP-20, MAP-25: bản 3D vẽ đúng cấp, không request ra ngoài', async ({ page, external, consoleErrors }) => {
  await open(page, { path: '/battle/map?stage=45&fighter=ren&seed=1', save: null, map: Object.fromEntries(ALL.map((n) => [n, 2])) });
  for (const [stage, look] of [[45, '5'], [55, '5'], [1, '1']]) {
    await page.goto(`/battle/map?stage=${stage}&fighter=ren&seed=1`);
    await page.clock.runFor(500);
    await expect(page.getByTestId('btl-3d')).toHaveAttribute('data-look', look);
  }
  expect([external, consoleErrors]).toEqual([[], []]);
});

test('MAP-37: bảng chặng 2D hiện trọn đầu của mọi cấp quái vật và năm boss', async ({ page }) => {
  await open(page, { path: '/battle/map?view=2d', map: Object.fromEntries(ALL.map((n) => [n, 2])) });
  for (const region of [1, 2, 3, 4, 5]) {
    await page.getByTestId(`map-region-${region}`).click();
    for (const step of [1, 2, 3, 4, 5, 10, 11]) {
      const n = (region - 1) * 11 + step;
      await node(page, n).click();
      await expect(page.getByTestId('map-panel')).toContainText(`Lv. ${n}`);
      const cut = await page.getByTestId('map-panel').locator('[data-monster]').evaluate((svg) => {
        const box = svg.closest('.overflow-hidden').getBoundingClientRect();
        const head = svg.querySelector('[data-part=head]').getBoundingClientRect();
        return Math.max(box.top - head.top, box.left - head.left, head.right - box.right, head.bottom - box.bottom);
      });
      expect.soft(cut, `chặng ${n}`).toBeLessThanOrEqual(0);
    }
  }
});

for (const [name, path] of [['bản đồ', '/battle/map?view=2d'], ['Quick Fight', '/battle?view=2d']])
  test(`MAP-38: Back giữa trận thì hỏi trước khi thoát (${name})`, async ({ page }) => {
    await open(page, { path });
    const url = page.url();
    const fight = page.getByRole('button', { name: /^Fight!/ });
    const question = page.getByTestId('btl-question');
    const ask = page.getByRole('dialog', { name: 'Leave this fight?' });
    const start = async () => {
      await fight.click();
      for (let i = 0; i < 3; i++) await page.clock.runFor(900);
      await expect(question).toBeVisible();
    };
    await start();
    await page.goBack();
    await expect(ask).toBeVisible();
    const left = Number(await page.getByRole('timer', { includeHidden: true }).innerText());
    await page.clock.runFor(3000);
    expect(Number(await page.getByRole('timer', { includeHidden: true }).innerText()), 'đồng hồ vẫn chạy').toBeLessThan(left);
    await a11y(page, 'hỏi thoát trận');
    await page.getByRole('button', { name: 'Keep fighting' }).click();
    await expect(ask).toHaveCount(0);
    await expect(question).toBeVisible();
    // Bấm Back lần nữa vẫn hỏi; chọn thoát thì về màn chọn, cùng trang.
    await page.goBack();
    await page.getByRole('button', { name: 'Leave', exact: true }).click();
    await expect(fight).toBeVisible();
    await expect(question).toHaveCount(0);
    expect(page.url()).toBe(url);
    // Đánh tới hết trận: ở màn kết quả, Back về màn chọn.
    await start();
    for (let i = 0; i < 30 && (await question.count()); i++) {
      await page.clock.runFor(400);
      await choices(page).first().click();
      await page.clock.runFor(3500);
      const next = page.getByRole('button', { name: /^(Next|See result)$/ });
      if (await next.count()) await next.click();
    }
    await expect(page.getByTestId('btl-result')).toBeVisible();
    await page.goBack();
    await expect(fight).toBeVisible();
    expect(page.url()).toBe(url);
  });

test('MAP-38: Back khi vừa K.O. vẫn tới màn kết quả; bấm Back hay "Back to map" dồn dập không rời trò', async ({ page }) => {
  // Cố định trận để câu cuối luôn là câu sai (màn K.O. chờ bé bấm "See result").
  await page.addInitScript(() => { Math.random = () => 0.5; });
  await open(page, { path: '/battle/map?view=2d' });
  const url = page.url();
  const fight = page.getByRole('button', { name: /^Fight!/ });
  const question = page.getByTestId('btl-question');
  const ask = page.getByRole('dialog', { name: 'Leave this fight?' });
  const start = async () => {
    await fight.click();
    for (let i = 0; i < 3; i++) await page.clock.runFor(900);
    await expect(question).toBeVisible();
  };
  await start();
  await page.goBack();
  await expect(ask).toBeVisible();
  // Phím Esc là "Keep fighting"; Back khi đang hỏi là "Leave".
  await page.keyboard.press('Escape');
  await expect(ask).toHaveCount(0);
  await page.goBack();
  await expect(ask).toBeVisible();
  await page.goBack();
  await expect(fight).toBeVisible();
  expect(page.url()).toBe(url);
  await start();
  const next = page.getByRole('button', { name: 'Next', exact: true });
  const end = page.getByRole('button', { name: 'See result' });
  for (let i = 0; i < 30 && !(await end.count()); i++) {
    await page.clock.runFor(400);
    await choices(page).first().click();
    await page.clock.runFor(3500);
    if (await next.count()) await next.click();
  }
  await page.goBack();
  await expect(ask).toHaveCount(0);
  await end.click();
  await expect(page.getByTestId('btl-result')).toBeVisible();
  await page.getByRole('button', { name: /Back to map/ }).evaluate((b) => { b.click(); b.click(); });
  await expect(fight).toBeVisible();
  expect(page.url()).toBe(url);
});

test('MAP-39: đang hỏi mà Esc rồi Back trong cùng một nhịp thì trận vẫn còn, trang hỏi lại', async ({ page }) => {
  await open(page, { path: '/battle/map?view=2d' });
  await page.getByRole('button', { name: /^Fight!/ }).click();
  for (let i = 0; i < 3; i++) await page.clock.runFor(900);
  const question = page.getByTestId('btl-question');
  const ask = page.getByRole('dialog', { name: 'Leave this fight?' });
  await expect(question).toBeVisible();
  await page.goBack();
  await expect(ask).toBeVisible();
  // requestClose() là việc trình duyệt làm khi bấm Esc; popstate tới ngay sau, trước mọi lần vẽ lại.
  await page.evaluate(() => {
    document.querySelector('dialog').requestClose();
    window.dispatchEvent(new PopStateEvent('popstate'));
  });
  await page.evaluate(() => new Promise((ok) => { const c = new MessageChannel(); c.port1.onmessage = ok; c.port2.postMessage(0); }));
  await page.clock.runFor(100);
  await expect(question).toBeVisible();
  await expect(ask).toBeVisible();
});
