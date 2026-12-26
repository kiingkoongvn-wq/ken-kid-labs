// MEM-11..14, MEM-16..18: Memory Match trên bản build, /api/* được giả lập, speechSynthesis được giả lập.
// Hợp đồng giao diện (query string, data-testid, nút Mute, khóa localStorage): xem đầu file memory-helpers.js.
import { test, expect } from './fixtures.js';
import AxeBuilder from '@axe-core/playwright';
import { mockApi, KEN } from './api-mock.js';
import { content, cardsOf, accName, recordSpeech, spoken, noSpeech, playAll, starsFor } from './memory-helpers.js';

const GAME = '/memory?theme=planets&tier=1&seed=7';
const THEME_NAMES = [/Planets/i, /Animals/i, /Body/i, /Weather/i, /Plants/i];

async function a11y(page, where) {
  const r = await new AxeBuilder({ page }).analyze();
  expect(r.violations.filter((v) => ['serious', 'critical'].includes(v.impact)).map((v) => `${where}: ${v.id}`)).toEqual([]);
}

test('MEM-11: chưa đăng nhập thì /memory nhắc chọn người chơi và có liên kết về /', async ({ page }) => {
  await mockApi(page);
  await page.goto('/memory');
  await expect(page.getByText('Please choose your player first.')).toBeVisible();
  await expect(page.locator('a[href="/"]').first()).toBeVisible();
  await expect(cardsOf(page)).toHaveCount(0);
});

test('MEM-11: đã đăng nhập thì hiện 5 chủ đề kèm tầng đã lưu; chọn chủ đề thì bắt đầu ván', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  await page.addInitScript((id) => localStorage.setItem(`kl_memory_${id}`, JSON.stringify({ animals: { tier: 2, ones: 0 } })), KEN.id);
  await page.goto('/memory');
  for (const name of THEME_NAMES) await expect(page.getByRole('button', { name })).toHaveCount(1);
  await expect(page.getByRole('button', { name: /Animals/i })).toContainText(/Tier 2/);
  await expect(page.getByRole('button', { name: /Planets/i })).toContainText(/Tier 1/);
  await page.getByRole('button', { name: /Animals/i }).click();
  await expect(cardsOf(page)).toHaveCount(16); // tầng 2: lưới 4×4
});

test('MEM-12: thẻ là button, tên "Card N, hidden" khi úp, lật bằng Tab rồi Enter hoặc Space; thẻ đã ghép aria-disabled', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  await recordSpeech(page);
  await page.goto(GAME);
  const cards = cardsOf(page);
  await expect(cards).toHaveCount(12);
  for (let i = 0; i < 12; i++) await expect(cards.nth(i)).toHaveAccessibleName(`Card ${i + 1}, hidden`);

  for (let k = 0; k < 40 && !(await cards.nth(0).evaluate((el) => el === document.activeElement)); k++) await page.keyboard.press('Tab');
  await expect(cards.nth(0)).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(cards.nth(0)).not.toHaveAccessibleName(/hidden$/);
  await page.keyboard.press('Tab');
  await expect(cards.nth(1)).toBeFocused();
  await page.keyboard.press(' ');
  await expect(cards.nth(1)).not.toHaveAccessibleName(/hidden$/);

  const words = new Set(content().planets.map((p) => p.word));
  for (const i of [0, 1]) {
    const name = await accName(cards.nth(i));
    const word = name.replace(/^Picture: /, '');
    expect(words.has(word), name).toBe(true); // thẻ chữ: word; thẻ hình: "Picture: <word>"
  }
  const [n0, n1] = [await accName(cards.nth(0)), await accName(cards.nth(1))];
  if (n0.replace(/^Picture: /, '') !== n1.replace(/^Picture: /, '')) {
    for (const i of [0, 1]) await expect(cards.nth(i)).toHaveAccessibleName(/^Card \d+, hidden$/, { timeout: 5000 });
  }
  // Chơi hết: playAll kiểm aria-disabled="true" sau mỗi cặp ghép.
  await playAll(page);
});

test('MEM-12: tầng 3 thẻ chữ ngửa có tên là clue, thẻ hình vẫn là "Picture: <word>"', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  await page.goto('/memory?theme=planets&tier=3&seed=7');
  const cards = cardsOf(page);
  await expect(cards).toHaveCount(20);
  const planets = content().planets;
  const clues = new Set(planets.map((p) => p.clue));
  const words = new Set(planets.map((p) => p.word));
  let sawClue = false;
  let sawPicture = false;
  for (let i = 0; i + 1 < 20 && !(sawClue && sawPicture); i += 2) {
    await cards.nth(i).click();
    await cards.nth(i + 1).click();
    for (const j of [i, i + 1]) {
      await expect(cards.nth(j)).not.toHaveAccessibleName(/hidden$/);
      const name = await accName(cards.nth(j));
      if (name.startsWith('Picture: ')) {
        sawPicture = true;
        expect(words.has(name.slice('Picture: '.length)), name).toBe(true);
      } else {
        sawClue = true;
        expect(clues.has(name), name).toBe(true);
        expect(words.has(name), name).toBe(false);
      }
    }
    const same = (await cards.nth(i).getAttribute('aria-disabled')) === 'true';
    if (!same) for (const j of [i, i + 1]) await expect(cards.nth(j)).toHaveAccessibleName(/^Card \d+, hidden$/, { timeout: 5000 });
  }
  expect(sawClue && sawPicture).toBe(true);
});

test('MEM-13: ghép đúng thì fact hiện trong vùng aria-live; hết ván hiện số lượt và số sao', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  await page.goto(GAME);
  const facts = Object.fromEntries(content().planets.map((p) => [p.word, p.fact]));
  const live = page.locator('[aria-live]');
  let checked = 0;
  const { turns, pairs } = await playAll(page, {
    onMatch: async (word) => {
      await expect(live.filter({ hasText: facts[word] })).toHaveCount(1);
      checked++;
    },
  });
  expect(checked).toBeGreaterThan(0);
  await expect(page.getByText(new RegExp(`\\b${turns} turns\\b`))).toBeVisible();
  const stars = starsFor(turns, pairs);
  await expect(page.getByText(new RegExp(`\\b${stars} stars?\\b`))).toBeVisible();
});

test('MEM-14: có speechSynthesis thì đọc chữ khi lật thẻ chữ và đọc fact khi ghép, lang en-US', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  await recordSpeech(page);
  await page.goto(GAME);
  await expect(page.getByRole('button', { name: 'Mute' })).toHaveAttribute('aria-pressed', 'false');
  const planets = content().planets;
  const { keys } = await playAll(page);
  const said = await spoken(page);
  expect(said.length).toBeGreaterThan(0);
  for (const s of said) expect(s.lang, s.text).toBe('en-US');
  const texts = said.map((s) => s.text);
  for (const w of keys) expect(texts, `đọc chữ ${w}`).toContain(w);
  const matchedFacts = planets.filter((p) => keys.includes(p.word)).map((p) => p.fact);
  expect(matchedFacts.length).toBe(keys.length);
  for (const f of matchedFacts) expect(texts, 'đọc fact khi ghép').toContain(f);
});

test('MEM-14: bật Mute (aria-pressed=true) thì không đọc gì', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  await recordSpeech(page);
  await page.goto(GAME);
  const mute = page.getByRole('button', { name: 'Mute' });
  await mute.click();
  await expect(mute).toHaveAttribute('aria-pressed', 'true');
  await playAll(page);
  expect(await spoken(page)).toEqual([]);
});

test('MEM-14: không có speechSynthesis vẫn chơi hết ván, không lỗi console, không request đọc chữ', async ({ page, external, consoleErrors }) => {
  await mockApi(page, { loggedIn: true });
  await noSpeech(page);
  const requests = [];
  page.on('request', (r) => requests.push({ url: r.url(), type: r.resourceType() }));
  await page.goto(GAME);
  const { turns } = await playAll(page);
  await expect(page.getByText(new RegExp(`\\b${turns} turns\\b`))).toBeVisible();
  expect(consoleErrors.filter((e) => !/Failed to load resource/.test(e))).toEqual([]);
  expect(external).toEqual([]);
  const odd = requests.filter((r) => ['fetch', 'xhr', 'media', 'other'].includes(r.type) && !new URL(r.url).pathname.startsWith('/api/'));
  expect(odd).toEqual([]);
});

test('MEM-16: kết quả ván gửi tới /api/attempts chỉ có các trường MEM-15, không mã hồ sơ, không chữ của thẻ', async ({ page }) => {
  const state = await mockApi(page, { loggedIn: true });
  await page.goto(GAME);
  const { turns, pairs } = await playAll(page);
  await expect.poll(() => state.attempts.length).toBeGreaterThan(0);
  const all = state.attempts.flatMap((b) => b.attempts);
  expect(all).toHaveLength(1);
  const a = all[0];
  expect(Object.keys(a).sort()).toEqual(['answer', 'correct', 'error_code', 'game', 'params', 'skill', 'step', 'template', 'tier', 'time_ms']);
  const stars = starsFor(turns, pairs);
  expect(a).toMatchObject({
    game: 'memory',
    skill: 'memory.planets',
    template: 'memory.pairs',
    tier: 1,
    params: { pairs: 6, turns, stars },
    answer: String(turns),
    correct: stars >= 2,
    error_code: null,
    step: null,
  });
  expect(Number.isInteger(a.time_ms) && a.time_ms >= 0 && a.time_ms <= 3600000).toBe(true);
  // Sửa 12/2026 (SAV-12): id ngoài cùng chỉ để máy chủ nhận ra đã đổi bé; từng kết quả không chứa mã hồ sơ.
  for (const b of state.attempts) {
    expect(Object.keys(b).sort()).toEqual(['attempts', 'id', 'ids']);
    expect(b.id).toBe(KEN.id);
  }
  const sent = JSON.stringify(state.attempts.map((b) => b.attempts));
  expect(sent).not.toMatch(/profile/i);
  expect(sent).not.toContain(KEN.id);
  const texts = content().planets.flatMap((p) => [p.word, p.clue, p.fact, p.emoji]);
  expect(texts.filter((t) => sent.includes(t))).toEqual([]);
});

test('MEM-17: /memory chỉ gọi /api/* của Kids Lab, không liên kết ra ngoài, không lỗi trợ năng nghiêm trọng', async ({ page, external, baseURL }) => {
  await mockApi(page, { loggedIn: true });
  const requests = [];
  page.on('request', (r) => requests.push(r.url()));
  await page.goto('/memory');
  await expect(page.getByRole('button', { name: /Planets/i })).toBeVisible();
  await a11y(page, 'chọn chủ đề');
  await page.getByRole('button', { name: /Planets/i }).click();
  await expect(cardsOf(page).first()).toBeVisible();
  await cardsOf(page).nth(0).click();
  await a11y(page, 'đang chơi');
  const hrefs = await page.locator('a[href]').evaluateAll((as) => as.map((a) => a.getAttribute('href')));
  expect(hrefs.filter((h) => !/^\/(?!\/)|^#/.test(h))).toEqual([]);
  expect(external).toEqual([]);
  const origin = new URL(baseURL).origin;
  expect(requests.filter((u) => new URL(u).origin !== origin)).toEqual([]);
});

// Sửa 12/2026 (MHA-19): animals nay luôn là lưới 4×4 nên kiểm lưới 4×5 bằng planets.
test('MEM-18: điện thoại, tầng 3 lưới 4×5 vừa chiều ngang, mỗi thẻ ít nhất 44 px', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'mobile', 'chỉ kiểm trên khung nhìn điện thoại');
  await mockApi(page, { loggedIn: true });
  await page.goto('/memory?theme=planets&tier=3&seed=7');
  const cards = cardsOf(page);
  await expect(cards).toHaveCount(20);
  const vw = page.viewportSize().width;
  for (let i = 0; i < 20; i++) {
    const b = await cards.nth(i).boundingBox();
    expect(b.width, `Card ${i + 1}`).toBeGreaterThanOrEqual(44);
    expect(b.height, `Card ${i + 1}`).toBeGreaterThanOrEqual(44);
    expect(b.x).toBeGreaterThanOrEqual(0);
    expect(b.x + b.width, `Card ${i + 1}`).toBeLessThanOrEqual(vw);
  }
  const { sw, cw } = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
  expect(sw).toBeLessThanOrEqual(cw);
});
