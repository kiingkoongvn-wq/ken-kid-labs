// Bé bấm loạn (specs/pha-thu.md, PHA-01..04): chọn nút ngẫu nhiên theo hạt giống ở mọi trang, sau mỗi bước kiểm các luật chung
// rút từ sổ bài học: không cuộn ngang, không lỗi JavaScript, nút đi tiếp nằm trong màn hình, bé không bị kẹt.
// Một hạt giống luôn cho đúng một chuỗi bấm. Đổi hạt giống: PHA_SEED=7 PHA_STEPS=80 npm run test:e2e:local -- tests/e2e/pha-thu.spec.js
import { test, expect } from './fixtures.js';
import { mockApi, KEN, AYA } from './api-mock.js';
import { PAGES } from './pages.js';

const SEED = Number(process.env.PHA_SEED || 1);
const STEPS = Number(process.env.PHA_STEPS || 25);

// mulberry32: số ngẫu nhiên lặp lại được.
function dice(seed) {
  let a = seed >>> 0;
  return (n) => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return Math.floor((((t ^ (t >>> 14)) >>> 0) / 4294967296) * n);
  };
}

// Đọc trạng thái trang một lần cho mọi luật.
const look = (page) =>
  page.evaluate(() => {
    const shown = (e) => {
      const r = e.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden';
    };
    const name = (e) => (e.getAttribute('aria-label') || e.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 50);
    const dialog = [...document.querySelectorAll('dialog[open], [role="dialog"]')].filter(shown).pop();
    const buttons = [...(dialog ?? document).querySelectorAll('button')].filter((b) => shown(b) && !b.disabled && b.getAttribute('aria-disabled') !== 'true');
    const next = buttons.filter((b) => /^(next|continue|keep going|finish|play again|câu tiếp)(?![\p{L}])/iu.test(name(b)));
    const d = document.documentElement;
    return {
      names: buttons.map(name),
      ways: buttons.length + [...document.querySelectorAll('a[href]')].filter(shown).length,
      wide: d.scrollWidth - d.clientWidth,
      hidden: next.filter((b) => {
        const r = b.getBoundingClientRect();
        return r.top < -1 || r.left < -1 || r.bottom > innerHeight + 1 || r.right > innerWidth + 1;
      }).map((b) => `${name(b)} (${Math.round(b.getBoundingClientRect().top)}..${Math.round(b.getBoundingClientRect().bottom)} / ${innerHeight})`),
    };
  });

for (const game of PAGES)
  test(`PHA-01/02/03: bấm loạn ở ${game} không tràn ngang, không lỗi, không giấu nút đi tiếp, không kẹt`, async ({ page, external }, info) => {
    test.setTimeout(30_000 + STEPS * 2_000);
    if (info.project.name === 'mobile') await page.setViewportSize({ width: 360, height: 640 });
    const crashes = [];
    page.on('pageerror', (e) => crashes.push(String(e)));
    await mockApi(page, { loggedIn: true });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(game);
    await expect(page.locator('main button, main a').first()).toBeVisible();
    const home = new URL(page.url()).pathname;
    const roll = dice(SEED);
    const trail = [];
    const say = (what) => `${what}\nHạt giống ${SEED}, đã bấm: ${trail.join(' > ')}`;
    for (let i = 0; i < STEPS; i++) {
      const now = await look(page);
      if (now.names.length) {
        const k = roll(now.names.length);
        const twice = roll(4) === 0; // bé hay bấm đúp
        trail.push(now.names[k] + (twice ? ' ×2' : ''));
        // Nút có thể vừa mất vì hoạt ảnh: bỏ qua lượt này.
        await page.evaluate(([n, twice]) => {
          const list = [...document.querySelectorAll('button')].filter((b) => !b.disabled && b.getBoundingClientRect().width > 0 && (b.getAttribute('aria-label') || b.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 50) === n);
          list[0]?.click();
          if (twice) list[0]?.click();
        }, [now.names[k], twice]);
      }
      await expect.poll(async () => (await look(page).catch(() => ({ ways: 0 }))).ways, { message: say('PHA-03: bé bị kẹt, không còn nút hay liên kết nào'), timeout: 8_000 }).toBeGreaterThan(0);
      // Rời trò chơi thì quay lại chơi tiếp.
      if (new URL(page.url()).pathname !== home) {
        await page.goto(game);
        await expect(page.locator('main button, main a').first()).toBeVisible();
        continue;
      }
      await expect.poll(async () => (await look(page)).wide, { message: say('PHA-01: trang cuộn ngang') }).toBeLessThanOrEqual(0);
      await expect.poll(async () => (await look(page)).hidden, { message: say('PHA-02: nút đi tiếp nằm ngoài màn hình') }).toEqual([]);
      expect(crashes, say('PHA-01: lỗi JavaScript')).toEqual([]);
    }
    expect(crashes, say('PHA-01: lỗi JavaScript')).toEqual([]); // cả khi bước cuối rời trang
    expect(external, 'PHA-01: không gọi ra ngoài').toEqual([]);
  });

// Chữ dài nhất được phép (BH-33, BH-35): biệt danh và tên nhân vật 20 ký tự, tên anh hùng 12 ký tự.
const LONG = 'W'.repeat(20);
const ICONS = { icons: [], names: ['Aquo', 'Fuwa', 'Mebu', 'Pip'].flatMap((name) => [1, 2, 3].map((stage) => ({ name, stage, label: LONG }))) };

test('PHA-04: tên dài nhất không làm trang nào cuộn ngang', async ({ page }, info) => {
  test.setTimeout(120_000);
  if (info.project.name === 'mobile') await page.setViewportSize({ width: 360, height: 640 });
  const long = { ...KEN, name: LONG };
  await mockApi(page, {
    loggedIn: true, me: long, profiles: [long, { ...AYA, name: LONG }], icons: ICONS, stickers: { 'Pip-1': 999, 'Aquo-1': 999, 'Mebu-3': 999 },
    spelling: { hero: { name: LONG.slice(0, 12), scarf: '#E5484D' }, story: true, stars: { 'nong-noc': 3 }, coins: 99999, cards: ['nong-noc'], potions: 0, potionsUsed: 0, missed: [] },
  });
  await page.route('**/api/duel**', (r) => r.fulfill({ json: { rooms: [{ id: 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee', name: LONG, subject: 'vietnamese', fighter: 'ren' }], board: [{ name: LONG, wins: 999, me: true }], wins: 999 } }));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  let shown = 0;
  for (const path of PAGES) {
    // Đợi trang nhận xong hồ sơ rồi mới đo, nếu không thì tên dài chưa hiện.
    await page.goto(path, { waitUntil: 'networkidle' });
    await expect(page.locator('main button, main a').first()).toBeVisible();
    await expect.poll(async () => (await look(page)).wide, { message: `${path} cuộn ngang` }).toBeLessThanOrEqual(0);
    if ((await page.locator('main').innerText()).includes(LONG.slice(0, 12))) shown++;
  }
  expect(shown, 'tên dài phải thật sự hiện ở vài trang').toBeGreaterThanOrEqual(2);
  // Màn chọn người chơi và màn nhập PIN nằm sau nút ở trang đầu.
  await page.goto('/');
  await page.getByRole('button', { name: 'Switch player' }).click();
  await page.getByRole('button', { name: LONG }).last().click();
  await expect(page.getByRole('heading', { name: `Hi ${LONG}, enter your PIN` })).toBeVisible();
  expect((await look(page)).wide).toBeLessThanOrEqual(0);
});

// BH-47: phông chữ mỗi máy rộng hẹp khác nhau. Tên dài phải tự xuống dòng, không trông vào phông vừa khít.
test('PHA-06: tên phòng và bảng xếp hạng đấu 2 người vẫn nằm trong màn khi phông rộng hơn', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await mockApi(page, { loggedIn: true, me: { ...KEN, name: LONG } });
  await page.route('**/api/duel**', (r) => r.fulfill({ json: { rooms: [{ id: 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee', name: LONG, subject: 'vietnamese', fighter: 'ren' }], board: [{ name: LONG, wins: 999, me: true }], wins: 999 } }));
  await page.goto('/battle/duel', { waitUntil: 'networkidle' });
  await expect(page.getByRole('button', { name: /^Join W/ })).toBeVisible();
  await page.addStyleTag({ content: '*{font-family:DejaVu Sans,Verdana,sans-serif !important;letter-spacing:1px !important}' });
  await expect.poll(async () => (await look(page)).wide).toBeLessThanOrEqual(0);
});

test('PRF-24: PIN 6 chữ số không làm trang cuộn ngang ở 360 px', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await mockApi(page, { loggedIn: true });
  await page.goto('/');
  await page.getByRole('button', { name: 'Switch player' }).click();
  await page.getByRole('button', { name: AYA.name }).click();
  await page.keyboard.type('123456');
  await expect(page.getByRole('img', { name: '6 digits entered' })).toBeVisible();
  expect((await look(page)).wide).toBeLessThanOrEqual(0);
  const box = await page.getByRole('button', { name: 'Delete' }).boundingBox();
  expect(box.x + box.width).toBeLessThanOrEqual(360);
});
