// BTL-09..13, BTL-15, BTL-16 (specs/battle.md): Brain Battle trên bản build, /api/* giả lập, đồng hồ do test điều khiển.
import { readFileSync } from 'node:fs';
import { test, expect } from './fixtures.js';
import AxeBuilder from '@axe-core/playwright';
import { mockApi, KEN } from './api-mock.js';

const bank = JSON.parse(readFileSync(new URL('../../content/science.json', import.meta.url), 'utf8'));
const ITEMS = new Map(Object.values(bank).flatMap((t) => Object.values(t).flat()).map((q) => [q.question, q]));
const url = (level = 1, seed = 5) => `/battle?subject=science&level=${level}&fighter=Aquo&seed=${seed}`;
const choices = (page) => page.getByTestId('btl-choices').getByRole('button');
const hp = async (page, who) => Number((await page.getByTestId(`btl-hp-${who}`).innerText()).match(/\d+/)[0]);
const item = async (page) => ITEMS.get(await page.getByTestId('btl-question').innerText());

async function open(page, path = url()) {
  await page.clock.install({ time: new Date('2026-12-26T10:00:00+09:00') });
  const api = await mockApi(page, { loggedIn: true });
  await page.goto(path);
  return api;
}
async function pick(page, correct) {
  const q = await item(page);
  const texts = await choices(page).locator('[data-choice]').allInnerTexts();
  const i = texts.findIndex((t) => (t === q.choices[q.answer]) === correct);
  await choices(page).nth(i).click();
  return q;
}
async function a11y(page, where) {
  const r = await new AxeBuilder({ page }).analyze();
  expect(r.violations.filter((v) => ['serious', 'critical'].includes(v.impact)).map((v) => `${where}: ${v.id}`)).toEqual([]);
}
const sideways = (page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
// Đánh tới hết trận; correct: trả lời đúng hay sai mọi câu.
async function playOut(page, correct) {
  for (let i = 1; i <= 15; i++) {
    await expect(page.getByText(`Round ${i} of 15`)).toBeVisible();
    await pick(page, correct);
    if (correct) await page.clock.runFor(2500);
    else await page.getByRole('button', { name: /^(Next|See result)$/ }).click();
    if (await page.getByTestId('btl-result').isVisible()) return i;
  }
  await expect(page.getByTestId('btl-result')).toBeVisible();
  return 15;
}

test('BTL-09: thẻ Brain Battle trên sảnh tới /battle; chưa đăng nhập thì mời chọn người chơi', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  await page.goto('/');
  const card = page.getByRole('link', { name: /Brain Battle/ });
  await expect(card).toHaveAttribute('href', '/battle');
  await page.unrouteAll();
  await mockApi(page);
  await page.goto('/battle');
  await expect(page.getByText('Please choose your player first.')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Go to start' })).toHaveAttribute('href', '/');
});

test('BTL-10, BTL-15: chọn chiến binh, môn, mức rồi đếm ngược vào trận', async ({ page }) => {
  await open(page, '/battle');
  for (const [group, n] of [['Fighter', 4], ['Subject', 3], ['Level', 3]]) await expect(page.getByRole('group', { name: group }).getByRole('button')).toHaveCount(n);
  await page.getByRole('group', { name: 'Fighter' }).getByRole('button', { name: /Thundra/ }).click();
  await expect(page.getByRole('group', { name: 'Fighter' }).getByRole('button', { name: /Thundra/ })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('group', { name: 'Level' }).getByRole('button', { name: /Hard/ }).click();
  await a11y(page, 'chọn');
  expect(await sideways(page)).toBeLessThanOrEqual(0);
  await page.getByRole('button', { name: 'Fight!' }).click();
  await expect(page.getByTestId('btl-count')).toHaveText('3');
  await page.clock.runFor(3500);
  await expect(page.getByText('Round 1 of 15')).toBeVisible();
  await expect(page.getByTestId('btl-hp-me')).toContainText('100');
});

test('BTL-11, BTL-15: đúng thì đối thủ mất máu rồi tự sang câu; nút vừa màn hình', async ({ page }) => {
  await open(page);
  await expect(page.getByText('Round 1 of 15')).toBeVisible();
  const height = page.viewportSize().height;
  for (const b of await choices(page).all()) {
    const box = await b.boundingBox();
    expect(box.height).toBeGreaterThanOrEqual(48);
    expect(box.y + box.height).toBeLessThanOrEqual(height);
  }
  await a11y(page, 'trong trận');
  await pick(page, true);
  await expect(page.getByTestId('btl-feedback')).toContainText('Hit!');
  expect(await hp(page, 'foe')).toBeLessThan(100);
  for (let i = 0; i < 12; i++) {
    expect(await sideways(page)).toBeLessThanOrEqual(0);
    await page.clock.runFor(50);
  }
  await a11y(page, 'đúng');
  await page.clock.runFor(2000);
  await expect(page.getByText('Round 2 of 15')).toBeVisible();
  // Phím số chọn đáp án.
  await page.keyboard.press('1');
  await expect(page.getByTestId('btl-feedback')).not.toBeEmpty();
});

test('BTL-12, BTL-15: sai thì dừng lại giải thích và chờ Next; hết giờ cũng vậy', async ({ page }) => {
  await open(page);
  const q = await pick(page, false);
  const fb = page.getByTestId('btl-feedback');
  await expect(fb).toContainText(q.choices[q.answer]);
  await expect(fb).toContainText(q.explanation);
  await a11y(page, 'sai');
  await page.clock.runFor(30000);
  await expect(page.getByText('Round 1 of 15')).toBeVisible();
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await expect(page.getByText('Round 2 of 15')).toBeVisible();
  const q2 = await item(page);
  await page.clock.runFor(21000);
  await expect(fb).toContainText("Time's up");
  await expect(fb).toContainText(q2.explanation);
});

for (const level of [1, 2, 3])
  test(`BTL-13, BTL-16: mức ${level}: thắng thì có một rương, không gửi câu trả lời lên máy chủ`, async ({ page, external }) => {
    const api = await open(page, url(level));
    await playOut(page, true);
    const result = page.getByTestId('btl-result');
    await expect(result).toContainText('You win!');
    await expect(result).toContainText('K.O.!');
    await expect(page.getByTestId('chest')).toHaveCount(1);
    await a11y(page, 'thắng');
    await page.getByRole('button', { name: 'Chest 1' }).click();
    await expect(page.getByTestId('sticker-reveal')).toBeVisible();
    const saved = await page.evaluate(() => Object.fromEntries(Object.entries(localStorage)));
    expect(JSON.parse(saved[`kl_battle_${KEN.id}`])).toEqual({ wins: 1, losses: 0, draws: 0, streak: 1, best: 1 });
    expect(Object.keys(saved).sort()).toEqual([`kl_battle_${KEN.id}`, `kl_stickers_${KEN.id}`]);
    expect(api.attempts).toEqual([]);
    expect(external).toEqual([]);
    await page.getByRole('button', { name: 'Fight again' }).click();
    await page.clock.runFor(3500);
    await expect(page.getByText('Round 1 of 15')).toBeVisible();
  });

test('BTL-13: thua thì có lời động viên, xem lại câu sai, không có rương', async ({ page }) => {
  await open(page, url(3));
  const q = await item(page);
  await playOut(page, false);
  const result = page.getByTestId('btl-result');
  await expect(result).toContainText('So close!');
  await expect(result).toContainText(q.question);
  await expect(result).toContainText(q.choices[q.answer]);
  await expect(page.getByTestId('chest')).toHaveCount(0);
  await a11y(page, 'thua');
  await page.getByRole('button', { name: 'Change fighter' }).click();
  await expect(page.getByRole('button', { name: 'Fight!' })).toBeVisible();
});

test('BTL-15: giảm chuyển động thì không có hoạt ảnh trong trận', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page);
  await pick(page, true);
  const running = await page.evaluate(() => document.getAnimations().length);
  expect(running).toBe(0);
});

test('BTL-16: trang bố mẹ nói rõ Brain Battle chỉ lưu trên máy của bé', async ({ page }) => {
  await page.goto('/parents');
  const text = (await page.locator('main li').filter({ hasText: 'Brain Battle' }).allInnerTexts()).join('\n');
  for (const s of ['thắng', 'thua', 'hòa', 'chỉ lưu trên máy của bé', 'không gửi']) expect(text).toContain(s);
});
