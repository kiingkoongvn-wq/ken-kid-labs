// QVT-15..21: Quái Vật Tiếng Việt trên bản build, /api/* được giả lập.
// Hợp đồng giao diện (query string, data-testid, data-qid): xem mục "Quy ước cho test" trong specs/quai-vat.md.
import { readFileSync } from 'node:fs';
import { test, expect } from './fixtures.js';
import AxeBuilder from '@axe-core/playwright';
import { mockApi, KEN } from './api-mock.js';

const bank = JSON.parse(readFileSync(new URL('../../content/spelling.json', import.meta.url), 'utf8'));
const Q = new Map(bank.questions.map((q) => [q.id, q]));
const KEY = `kl_spelling_${KEN.id}`;
const strip = (w) => w.replace(/[.,!?;:"]/g, '');
const HERO = { hero: { name: 'Bin', scarf: '#E5484D' }, story: true, stars: {}, coins: 0, cards: [], potions: 0, missed: [] };

async function a11y(page, where) {
  const r = await new AxeBuilder({ page }).analyze();
  expect(r.violations.filter((v) => ['serious', 'critical'].includes(v.impact)).map((v) => `${where}: ${v.id}`)).toEqual([]);
}
const seed = (page, value) => page.addInitScript(([k, v]) => localStorage.setItem(k, JSON.stringify(v)), [KEY, value]);
const qid = (page) => page.getByTestId('qvt-question').getAttribute('data-qid');
const options = (page) => page.getByTestId('qvt-options').getByRole('button');

// Bấm đáp án đúng (hoặc một đáp án sai) của câu đang hỏi.
async function play(page, good) {
  const q = Q.get(await qid(page));
  let target;
  // Sửa 12/2026 (QVT-30): câu Ghép chữ / Ghép câu thì chạm lần lượt từng mảnh.
  if (q.type === 'build' || q.type === 'order') {
    const seq = q.type === 'build' ? (good ? q.parts : [q.extra[0], ...q.parts.slice(1)]) : good ? q.words : [...q.words.slice(0, -1), q.extra[0]];
    for (const p of seq) await page.getByTestId('qvt-options').getByRole('button', { name: p, exact: true }).click();
    return q;
  }
  if (q.type === 'find') {
    const words = q.text.split(' ').map(strip);
    target = good ? q.wrong : words.find((w) => w !== q.wrong);
  } else target = good ? q.answer : q.options.find((o) => o !== q.answer);
  await options(page).filter({ hasText: new RegExp(`^\\s*${target.replace(/[.?]/g, '\\$&')}[.,!?]?\\s*$`) }).first().click();
  return q;
}
// Sửa 12/2026 (QVT-33): quái 13 máu nên cần ≥ 10 câu đúng; ở chuỗi 5 có rương (QVT-23) thì bấm "Câu tiếp".
// Trả về số câu đã trả lời.
async function winAll(page) {
  const won = page.getByRole('heading', { name: 'Chiến thắng!' });
  let n = 0;
  while (!(await won.isVisible()) && n < 16) {
    const id = await qid(page);
    await play(page, true);
    n++;
    const next = page.getByRole('button', { name: 'Câu tiếp' });
    await expect(won.or(next).or(page.getByTestId('qvt-question').and(page.locator(`:not([data-qid="${id}"])`)))).toBeVisible({ timeout: 4000 });
    if (await next.isVisible()) await next.click();
  }
  return n;
}

async function nextQuestion(page, before) {
  await expect(page.getByTestId('qvt-question')).not.toHaveAttribute('data-qid', before, { timeout: 4000 });
}

test('QVT-15: chưa đăng nhập thì nhắc chọn người chơi và có liên kết về /', async ({ page }) => {
  await mockApi(page);
  await page.goto('/quai-vat');
  await expect(page.getByText('Hãy chọn người chơi trước.')).toBeVisible();
  await expect(page.locator('a[href="/"]').first()).toBeVisible();
});

test('QVT-15: lần đầu: màn bắt đầu, đặt tên, chọn khăn, 3 khung truyện rồi bản đồ; lần sau mở thẳng bản đồ', async ({ page, external }) => {
  await mockApi(page, { loggedIn: true });
  await page.goto('/quai-vat');
  await expect(page.getByRole('heading', { name: 'Quái Vật Tiếng Việt' })).toBeVisible();
  await expect(page.getByText('Đặt biệt danh, không cần tên thật.', { exact: false })).toBeVisible(); // QVT-22
  await page.getByLabel('Tên dũng sĩ của bé').fill('Bin');
  const scarves = page.getByRole('button', { name: /^Khăn quàng/ });
  await expect(scarves).toHaveCount(4);
  await expect(page.getByRole('button', { name: 'Khăn quàng đỏ' })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Khăn quàng tím' }).click();
  await expect(page.getByRole('button', { name: 'Khăn quàng tím' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('button', { name: 'Khăn quàng đỏ' })).toHaveAttribute('aria-pressed', 'false');
  await a11y(page, 'bắt đầu');
  await page.getByRole('button', { name: 'Chơi ngay' }).click();
  await expect(page.getByText('Khung 1/3')).toBeVisible();
  await page.getByRole('button', { name: 'Tiếp' }).click();
  await expect(page.getByText('Khung 2/3')).toBeVisible();
  await page.getByRole('button', { name: 'Tiếp' }).click();
  await expect(page.getByText(/Bút Thần cho Bin/)).toBeVisible();
  await page.getByRole('button', { name: 'Lên đường!' }).click();
  await expect(page.getByRole('heading', { name: 'Vương quốc Chữ Việt' })).toBeVisible();
  const saved = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)), KEY);
  expect(saved.hero).toEqual({ name: 'Bin', scarf: '#6B4EFF' });
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Vương quốc Chữ Việt' })).toBeVisible();
  expect(external).toEqual([]);
});

test('QVT-16: bản đồ có 10 vùng, vùng khóa có sương mù, sao của vùng đã thắng, trang sách, xu, Sổ Bí Kíp', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  await seed(page, { ...HERO, stars: { 'nong-noc': 3 }, coins: 30, cards: ['nong-noc'], potions: 1 });
  await page.goto('/quai-vat');
  // Sửa 12/2026 (MHA-24): bản đồ có thêm phần mùa 2; đây là phần mùa 1.
  const lands = page.getByTestId('qvt-season-1').locator('ol > li');
  await expect(lands).toHaveCount(10);
  await expect(lands.nth(0)).toContainText('Đầm Lá Sen');
  await expect(lands.nth(9)).toContainText('Lâu Đài Xáo Trộn');
  await expect(lands.nth(0).getByRole('button')).toBeEnabled();
  await expect(lands.nth(0)).toContainText('3 sao');
  await expect(lands.nth(1).getByRole('button')).toBeEnabled();
  await expect(lands.nth(2).getByRole('button')).toBeDisabled();
  await expect(lands.nth(2)).toContainText('sương mù');
  await expect(page.getByText('Trang sách 1/10')).toBeVisible();
  await expect(page.getByText('30 xu')).toBeVisible();
  await a11y(page, 'bản đồ');
  await page.getByRole('button', { name: 'Sổ Bí Kíp' }).click();
  await expect(page.getByRole('heading', { name: 'Sổ Bí Kíp' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Nòng Nọc Lém Lỉnh' })).toBeVisible();
  await expect(page.getByTestId('qvt-book-1').getByText(/Chưa có thẻ/)).toHaveCount(9);
  await page.getByRole('button', { name: 'Về bản đồ' }).click();
  await page.getByRole('button', { name: /Vườn Rau Xanh/ }).click();
  await expect(page.getByText(/Máu Sâu Xù: 13\/13/)).toBeVisible(); // Sửa 12/2026 (QVT-33)
});

test('QVT-17: chiến đấu: tim và máu bằng chữ, đúng thì "Chính xác!" và máu giảm, sai thì "Suýt nữa thôi!", chữ đúng và lời giải thích', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  await seed(page, HERO);
  await page.goto('/quai-vat?monster=rong-hai-dau&seed=7');
  await expect(page.getByRole('heading', { name: /Chương 9 · Núi Lửa Dấu Thanh/ })).toBeVisible();
  await expect(page.getByText('Tim: 5/5')).toBeVisible();
  await expect(page.getByText('Máu Rồng Hai Đầu: 13/13')).toBeVisible(); // Sửa 12/2026 (QVT-33): quái 13 máu
  await expect(page.getByRole('img', { name: /Dũng sĩ Bin/ })).toBeVisible();
  await expect(page.getByText(/Sẻ Dấu:/)).toBeVisible();
  // Câu pick đầu tiên: nút đủ to, chữ đủ lớn.
  const first = Q.get(await qid(page));
  if (first.type === 'pick') {
    for (const b of await options(page).all()) {
      const box = await b.boundingBox();
      expect(box.height).toBeGreaterThanOrEqual(48);
      expect(parseFloat(await b.evaluate((e) => getComputedStyle(e).fontSize))).toBeGreaterThanOrEqual(28);
    }
  }
  await a11y(page, 'chiến đấu');
  let id = await qid(page);
  await play(page, true);
  await expect(page.locator('[aria-live="polite"]').getByText('Chính xác!')).toBeVisible();
  await expect(page.getByText('Máu Rồng Hai Đầu: 12/13')).toBeVisible();
  await nextQuestion(page, id);
  id = await qid(page);
  const q = await play(page, false);
  await expect(page.locator('[aria-live="polite"]').getByText('Suýt nữa thôi!')).toBeVisible();
  await expect(page.locator('[aria-live="polite"]')).toContainText(q.answer);
  await expect(page.locator('[aria-live="polite"]')).toContainText(q.why);
  await expect(page.getByText('Tim: 4/5')).toBeVisible();
  await page.getByRole('button', { name: 'Câu tiếp' }).click();
  await nextQuestion(page, id);
  const all = await page.locator('main').innerText();
  expect(all).not.toMatch(/Sai rồi|Thua/);
});

test('QVT-33: quái thường hiện 13 máu và phải đúng ít nhất 10 câu mới hạ được', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  await seed(page, HERO);
  await page.goto('/quai-vat?monster=nong-noc&seed=3');
  await expect(page.getByText('Máu Nòng Nọc: 13/13')).toBeVisible();
  const n = await winAll(page);
  await expect(page.getByRole('heading', { name: 'Chiến thắng!' })).toBeVisible();
  expect(n).toBeGreaterThanOrEqual(10);
});

test('QVT-18: hạ quái thì "Chiến thắng!", sao, thẻ, xu; "Đi tiếp" về bản đồ và mở vùng sau', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  await seed(page, HERO);
  await page.goto('/quai-vat?monster=nong-noc&seed=3');
  await winAll(page);
  await expect(page.getByRole('heading', { name: 'Chiến thắng!' })).toBeVisible();
  await expect(page.getByText('3 sao').first()).toBeVisible();
  await expect(page.getByText(/Thẻ Quái Vật: Nòng Nọc Lém Lỉnh/)).toBeVisible();
  await expect(page.getByText('+30 xu')).toBeVisible();
  await expect(page.getByText(/Ôi, ta lặn xuống nước đây!/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Chơi lại' })).toBeVisible();
  await page.getByRole('button', { name: 'Đi tiếp' }).click();
  const lands = page.locator('ol > li');
  await expect(lands.nth(0)).toContainText('3 sao');
  await expect(lands.nth(1).getByRole('button')).toBeEnabled();
});

test('QVT-19: hết tim thì nghỉ, ôn chữ vừa trượt, "Chiến tiếp" quay lại với 5 tim, máu quái giữ nguyên', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  await seed(page, HERO);
  await page.goto('/quai-vat?monster=sau-xu&seed=5');
  let id = await qid(page);
  await play(page, true);
  await nextQuestion(page, id);
  const missed = [];
  for (let i = 0; i < 5; i++) {
    id = await qid(page);
    missed.push(await play(page, false));
    await page.getByRole('button', { name: 'Câu tiếp' }).click();
    if (i < 4) await nextQuestion(page, id);
  }
  await expect(page.getByRole('heading', { name: 'Dũng sĩ mệt rồi, nghỉ chút nhé!' })).toBeVisible();
  for (const q of missed) await expect(page.locator('li').filter({ hasText: q.why }).first()).toBeVisible();
  await page.getByRole('button', { name: 'Chiến tiếp' }).click();
  await expect(page.getByText('Tim: 5/5')).toBeVisible();
  await expect(page.getByText('Máu Sâu Xù: 12/13')).toBeVisible();
});

// Sửa 12/2026 (QVT-20 mới): kết quả giờ được gửi lên /api/attempts của Kids Lab (QVT-27); vẫn không request ra ngoài.
test('QVT-20: thẻ trên sảnh dẫn tới /quai-vat; không request ra ngoài; điện thoại không cuộn ngang', async ({ page, external }) => {
  const state = await mockApi(page, { loggedIn: true });
  await page.goto('/');
  const card = page.locator('a[href="/quai-vat"]');
  await expect(card).toContainText('Quái Vật Tiếng Việt');
  await seed(page, HERO);
  await card.click();
  await expect(page).toHaveURL(/\/quai-vat$/);
  await page.getByRole('button', { name: /Đầm Lá Sen/ }).click();
  const id = await qid(page);
  await play(page, true);
  await nextQuestion(page, id);
  await play(page, false);
  await expect(page.getByRole('button', { name: 'Câu tiếp' })).toBeVisible();
  const hrefs = await page.locator('a[href]').evaluateAll((as) => as.map((a) => a.getAttribute('href')));
  expect(hrefs.filter((h) => !/^\/(?!\/)|^#/.test(h))).toEqual([]);
  const scroll = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(scroll).toBeLessThanOrEqual(0);
  expect(external).toEqual([]);
});

// Sửa 12/2026 (QVT-21 mới): dữ liệu Quái Vật và sticker được lưu cả trên máy chủ, xóa theo hồ sơ.
test('QVT-21: trang bố mẹ nói Quái Vật Tiếng Việt lưu trên máy và trên máy chủ, xóa hồ sơ thì xóa theo', async ({ page }) => {
  await page.goto('/parents');
  const t = (await page.locator('main li').filter({ hasText: 'Quái Vật Tiếng Việt' }).allInnerTexts()).join('\n').toLowerCase();
  for (const s of ['tên dũng sĩ', 'màu khăn', 'số sao', 'xu', 'thẻ quái vật', 'máy chủ', 'từng câu trả lời', 'sticker']) expect(t, s).toContain(s);
  expect(t).not.toContain('không gửi lên máy chủ');
  const del = (await page.locator('main section').filter({ hasText: 'Giữ bao lâu và cách xóa' }).innerText()).toLowerCase();
  expect(del).toMatch(/quái vật tiếng việt/);
  expect(del).toMatch(/sticker/);
  expect(del).not.toMatch(/quái vật tiếng việt\)? không bị xóa theo hồ sơ/);
});
