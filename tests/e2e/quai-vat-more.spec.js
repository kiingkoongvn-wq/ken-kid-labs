// QVT-23, QVT-27, QVT-30 (specs/quai-vat.md, mục "Sửa 12/2026"): rương theo chuỗi đúng trong trận, dạng Ghép chữ / Ghép câu,
// tiến độ và kết quả gửi lên /api/spelling, /api/attempts. /api/* giả lập (api-mock.js).
import { readFileSync } from 'node:fs';
import { test, expect } from './fixtures.js';
import AxeBuilder from '@axe-core/playwright';
import { mockApi, KEN } from './api-mock.js';

const bank = JSON.parse(readFileSync(new URL('../../content/spelling.json', import.meta.url), 'utf8'));
const Q = new Map(bank.questions.map((q) => [q.id, q]));
const KEY = `kl_spelling_${KEN.id}`;
const strip = (w) => w.replace(/[.,!?;:"]/g, '');
const HERO = { hero: { name: 'Bin', scarf: '#E5484D' }, story: true, stars: {}, coins: 0, cards: [], potions: 0, missed: [] };
const seed = (page, value) => page.addInitScript(([k, v]) => localStorage.setItem(k, JSON.stringify(v)), [KEY, value]);
const qid = (page) => page.getByTestId('qvt-question').getAttribute('data-qid');
const opts = (page) => page.getByTestId('qvt-options');

async function a11y(page, where) {
  const r = await new AxeBuilder({ page }).analyze();
  expect(r.violations.filter((v) => ['serious', 'critical'].includes(v.impact)).map((v) => `${where}: ${v.id}`)).toEqual([]);
}

async function playRight(page) {
  const q = Q.get(await qid(page));
  if (q.type === 'build' || q.type === 'order') {
    for (const p of q.type === 'build' ? q.parts : q.words) await opts(page).getByRole('button', { name: p, exact: true }).click();
  } else {
    const target = q.type === 'find' ? q.wrong : q.answer;
    await opts(page).getByRole('button').filter({ hasText: new RegExp(`^\\s*${target.replace(/[.?!]/g, '\\$&')}[.,!?]?\\s*$`) }).first().click();
  }
  return q;
}

// Tìm seed mà câu đầu của quái là dạng `type`.
async function findSeed(page, monster, type) {
  for (let s = 1; s <= 80; s++) {
    await page.goto(`/quai-vat?monster=${monster}&seed=${s}`);
    const id = await qid(page);
    if (Q.get(id).type === type) return s;
  }
  throw new Error(`không có seed cho ${type}`);
}

test('QVT-30: Ghép chữ: chạm mảnh theo thứ tự, mảnh đã chạm bị khóa, "Xóa mảnh cuối", đủ mảnh thì chấm', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  await seed(page, HERO);
  await findSeed(page, 'tre-chanh', 'build');
  const q = Q.get(await qid(page));
  await expect(page.getByText('Ghép các mảnh thành chữ đúng')).toBeVisible();
  const tiles = opts(page).getByRole('button');
  await expect(tiles).toHaveCount(q.parts.length + q.extra.length);
  for (const b of await tiles.all()) {
    expect((await b.boundingBox()).height).toBeGreaterThanOrEqual(48);
    expect(parseFloat(await b.evaluate((e) => getComputedStyle(e).fontSize))).toBeGreaterThanOrEqual(28);
  }
  await a11y(page, 'ghép chữ');
  // Chạm một mảnh nhiễu rồi xóa.
  await opts(page).getByRole('button', { name: q.extra[0], exact: true }).click();
  await expect(page.getByTestId('qvt-build')).toContainText(q.extra[0]);
  await expect(opts(page).getByRole('button', { name: q.extra[0], exact: true })).toBeDisabled();
  await page.getByRole('button', { name: 'Xóa mảnh cuối' }).click();
  await expect(page.getByTestId('qvt-build')).not.toContainText(q.extra[0]);
  await expect(opts(page).getByRole('button', { name: q.extra[0], exact: true })).toBeEnabled();
  for (const p of q.parts) await opts(page).getByRole('button', { name: p, exact: true }).click();
  await expect(page.locator('[aria-live="polite"]').getByText('Chính xác!')).toBeVisible();
  await expect(page.getByTestId('qvt-build')).toContainText(q.answer);
});

test('QVT-30: Ghép chữ sai thì "Suýt nữa thôi!", hiện chữ đúng và lời giải thích', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  await seed(page, HERO);
  await findSeed(page, 'sau-xu', 'build');
  const q = Q.get(await qid(page));
  for (const p of [q.extra[0], ...q.parts.slice(1)]) await opts(page).getByRole('button', { name: p, exact: true }).click();
  const live = page.locator('[aria-live="polite"]');
  await expect(live.getByText('Suýt nữa thôi!')).toBeVisible();
  await expect(live).toContainText(q.answer);
  await expect(live).toContainText(q.why);
  await expect(page.getByText('Tim: 4/5')).toBeVisible();
});

test('QVT-30: Ghép câu: ghép đúng các từ thành câu thì "Chính xác!"', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  await seed(page, HERO);
  await findSeed(page, 'huou-cuu', 'order');
  const q = Q.get(await qid(page));
  await expect(page.getByText('Ghép các từ thành câu đúng chính tả')).toBeVisible();
  await expect(opts(page).getByRole('button')).toHaveCount(q.words.length + q.extra.length);
  await a11y(page, 'ghép câu');
  for (const w of q.words) await opts(page).getByRole('button', { name: w, exact: true }).click();
  await expect(page.locator('[aria-live="polite"]').getByText('Chính xác!')).toBeVisible();
});

test('QVT-23: đúng 5 câu liền thì có rương tiếng Việt, không tự sang câu, mở rương nhận sticker', async ({ page }) => {
  const state = await mockApi(page, { loggedIn: true });
  await seed(page, HERO);
  await page.addInitScript(() => { Math.random = () => 0.5; });
  await page.goto('/quai-vat?monster=phu-thuy&seed=4');
  for (let i = 1; i <= 4; i++) {
    const id = await qid(page);
    await playRight(page);
    await expect(page.locator('[aria-live="polite"]').getByText('Chính xác!')).toBeVisible();
    await expect(page.getByTestId('chest'), `câu ${i}`).toHaveCount(0);
    await expect(page.getByTestId('qvt-question')).not.toHaveAttribute('data-qid', id, { timeout: 4000 });
  }
  const id5 = await qid(page);
  await playRight(page);
  const chest = page.getByTestId('chest');
  await expect(chest).toBeVisible();
  await expect(chest).toContainText('Chọn một rương!');
  await expect(chest.getByRole('button')).toHaveCount(3);
  await expect(chest.getByRole('button', { name: 'Rương 1' })).toBeVisible();
  await page.waitForTimeout(600); // chờ hiệu ứng bật chữ "Combo" (qvt-pop, 0,45 giây) chạy xong rồi mới đo độ tương phản
  await a11y(page, 'rương Quái Vật');
  await page.waitForTimeout(1500); // không tự sang câu
  await expect(page.getByTestId('qvt-question')).toHaveAttribute('data-qid', id5);
  await chest.getByRole('button', { name: 'Rương 3' }).click();
  await expect(page.getByTestId('sticker-reveal')).toContainText('Bé nhận được Mebu!');
  await expect(page.getByTestId('sticker-reveal')).toContainText('Thường');
  await expect(page.getByTestId('sticker-reveal')).toContainText('Sticker mới!');
  await expect.poll(() => page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? 'null'), `kl_stickers_${KEN.id}`)).toEqual({ 'Mebu-1': 1 });
  await expect.poll(() => state.stickerPosts).toEqual([{ id: KEN.id, add: 'Mebu-1' }]);
  await page.getByRole('button', { name: 'Câu tiếp' }).click();
  await expect(page.getByTestId('qvt-question')).not.toHaveAttribute('data-qid', id5);
  await expect(page.getByTestId('chest')).toHaveCount(0);
});

test('QVT-27: thắng thì gửi từng câu lên /api/attempts và lưu tiến độ lên /api/spelling', async ({ page }) => {
  const state = await mockApi(page, { loggedIn: true });
  await seed(page, HERO);
  await page.goto('/quai-vat?monster=nong-noc&seed=3');
  let n = 0;
  // Sửa 12/2026 (QVT-33): quái 13 máu nên cần ≥ 10 câu; chuỗi 5 có rương thì bấm "Câu tiếp".
  while (!(await page.getByRole('heading', { name: 'Chiến thắng!' }).isVisible()) && n++ < 16) {
    const id = await qid(page);
    await playRight(page);
    const next = page.getByRole('button', { name: 'Câu tiếp' });
    await expect(page.getByRole('heading', { name: 'Chiến thắng!' }).or(next).or(page.getByTestId('qvt-question').and(page.locator(`:not([data-qid="${id}"])`)))).toBeVisible({ timeout: 4000 });
    if (await next.isVisible()) await next.click();
  }
  await expect(page.getByRole('heading', { name: 'Chiến thắng!' })).toBeVisible();
  await expect.poll(() => state.attempts.flatMap((b) => b.attempts).length).toBeGreaterThanOrEqual(10);
  const rows = state.attempts.flatMap((b) => b.attempts);
  for (const r of rows) {
    expect(r).toMatchObject({ game: 'spelling', skill: 'spelling.nong_noc', tier: 1, correct: true, error_code: null });
    expect(Q.has(r.answer)).toBe(true);
    expect(r.template).toMatch(/^spelling\.(pick|find|build|order)$/);
  }
  await expect.poll(() => state.spellingPuts.at(-1)?.stars?.['nong-noc']).toBe(3);
  expect(JSON.stringify(state.spellingPuts)).not.toContain(KEN.id);
});

test('QVT-27: máy mới không có gì vẫn thấy sao và tên dũng sĩ đã lưu trên máy chủ', async ({ page }) => {
  await mockApi(page, { loggedIn: true, spelling: { ...HERO, hero: { name: 'Ken', scarf: '#30A46C' }, stars: { 'nong-noc': 3 }, coins: 30, cards: ['nong-noc'] } });
  await page.goto('/quai-vat');
  await expect(page.locator('ol > li').nth(0)).toContainText('3 sao');
  await expect(page.locator('ol > li').nth(1).getByRole('button')).toBeEnabled();
  await expect(page.getByText('Trang sách 1/10')).toBeVisible();
  await expect.poll(() => page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? 'null')?.stars, KEY)).toEqual({ 'nong-noc': 3 });
});
