// SAV-11, SAV-13, SAV-15, SAV-17 (specs/luu-db.md): đồng bộ tiến độ giữa các máy, hàng đợi trận đấu, trang lịch sử.
import AxeBuilder from '@axe-core/playwright';
import { test, expect } from './fixtures.js';
import { mockApi, KEN } from './api-mock.js';

const local = (page, key) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? 'null'), `${key}_${KEN.id}`);
const put = (page, key, value) => page.addInitScript(([k, v]) => localStorage.getItem(k) ?? localStorage.setItem(k, v), [`${key}_${KEN.id}`, JSON.stringify(value)]);
const lobby = (page) => page.getByRole('link', { name: /My History/ });

test('SAV-11: máy mới: mở sảnh là có tiến độ từ máy chủ', async ({ page }) => {
  await mockApi(page, { loggedIn: true, save: { code: { unlocked: 3, stars: [3, 2, 0, 0] }, best: { math: 70 }, battle: { devices: { '0123abcd': { wins: 4, losses: 1, draws: 0 } }, streak: 2, best: 3 } } });
  await page.goto('/');
  await expect(lobby(page)).toBeVisible();
  expect(await local(page, 'kl_code')).toEqual({ unlocked: 3, stars: [3, 2, 0, 0] });
  expect(await local(page, 'kl_battle')).toEqual({ wins: 4, losses: 1, draws: 0, streak: 2, best: 3 });
});

test('SAV-11: máy đang có tiến độ cũ: mở game thì đưa lên máy chủ một lần, không cộng thêm khi mở lại', async ({ page }) => {
  const api = await mockApi(page, { loggedIn: true, save: null });
  await put(page, 'kl_code', { unlocked: 2, stars: [3, 0, 0, 0] });
  await put(page, 'kl_battle', { wins: 5, losses: 2, draws: 1, streak: 0, best: 4 });
  await page.goto('/code');
  await expect.poll(() => api.savePuts.length).toBe(1);
  expect(api.save.code).toEqual({ unlocked: 2, stars: [3, 0, 0, 0] });
  await page.goto('/battle?view=2d');
  await expect(page.getByRole('button', { name: 'Fight!' })).toBeVisible();
  expect(api.savePuts, 'không có gì mới thì không ghi').toHaveLength(1);
  expect(Object.values(api.save.battle.devices)).toEqual([{ wins: 5, losses: 2, draws: 1 }]);
  expect(await local(page, 'kl_battle')).toMatchObject({ wins: 5, losses: 2, draws: 1 });
});

test('SAV-11: máy chủ không trả lời thì sau 3 giây vẫn vào được bằng bản trên máy', async ({ page }) => {
  await mockApi(page, { loggedIn: true, save: null });
  await page.route('**/api/save', () => {});
  await put(page, 'kl_code', { unlocked: 2, stars: [3, 0, 0, 0] });
  await page.goto('/');
  await expect(lobby(page)).toBeVisible({ timeout: 8000 });
  expect(await local(page, 'kl_code')).toEqual({ unlocked: 2, stars: [3, 0, 0, 0] });
});

test('SAV-11: rời trang thì gửi bản mới nhất', async ({ page }) => {
  const api = await mockApi(page, { loggedIn: true, save: null });
  await page.goto('/');
  await expect(lobby(page)).toBeVisible();
  const before = api.savePuts.length;
  await page.evaluate((id) => {
    localStorage.setItem(`kl_logic_${id}`, JSON.stringify({ unlocked: 2, stars: [2, 0, 0, 0] }));
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  }, KEN.id);
  await expect.poll(() => api.savePuts.length).toBe(before + 1);
  expect(api.save.logic).toEqual({ unlocked: 2, stars: [2, 0, 0, 0] });
});

test('SAV-13: mất mạng lúc xong trận thì giữ lại, có mạng thì gửi, không gửi hai lần', async ({ page }) => {
  const api = await mockApi(page, { loggedIn: true, save: null });
  const row = { id: '11111111-1111-4111-8111-111111111111', subject: 'mix', level: 1, fighter: 'ren', foe: 'drago', result: 'won', hp: 50, foe_hp: 0, rounds: 9, correct: 9, best_streak: 9, played_at: '2026-12-26T03:00:00.000Z' };
  await put(page, 'kl_battles', [row]);
  let down = true;
  await page.route('**/api/battles', (r) => (down ? r.abort() : r.fallback()));
  await page.goto('/battle?view=2d');
  await expect(page.getByRole('button', { name: 'Fight!' })).toBeVisible();
  expect(await local(page, 'kl_battles')).toEqual([row]);
  down = false;
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await expect.poll(() => api.battles.length).toBe(1);
  expect(api.battles[0]).toEqual({ id: KEN.id, battles: [row] });
  await expect.poll(async () => (await local(page, 'kl_battles')) ?? []).toEqual([]);
});

const RECORDS = { battle: { wins: 0, losses: 0, draws: 0, best: 0 }, best: {}, daily: 0, warmup: null };
const DATA = {
  records: { battle: { wins: 7, losses: 2, draws: 1, best: 5 }, best: { math: 120, code: 60 }, daily: 4, warmup: 83000 },
  battles: [
    { subject: 'mix', level: 3, fighter: 'ren', foe: 'drago', result: 'won', hp: 40, foe_hp: 0, rounds: 11, correct: 9, best_streak: 6, played_at: '2026-12-26T03:10:00Z' },
    { subject: 'science', level: 1, fighter: 'yuki', foe: 'kongo', result: 'lost', hp: 0, foe_hp: 20, rounds: 12, correct: 6, best_streak: 2, played_at: '2026-12-25T09:00:00Z' },
    { subject: 'vietnamese', level: 1, fighter: 'yuki', foe: 'kongo', result: 'won', hp: 10, foe_hp: 0, rounds: 12, correct: 10, best_streak: 5, played_at: '2026-12-25T08:00:00Z' },
    { subject: 'english', level: 2, fighter: 'yuki', foe: 'gale', result: 'draw', hp: 10, foe_hp: 10, rounds: 15, correct: 8, best_streak: 2, played_at: '2026-12-25T07:00:00Z' },
  ],
  days: [
    { date: '2026-12-26', game: 'battle', questions: 11, correct: 9 },
    { date: '2026-12-26', game: 'math', questions: 10, correct: 8 },
    { date: '2026-12-24', game: 'spelling', questions: 13, correct: 12 },
  ],
};
async function quality(page) {
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations.map((v) => v.id)).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
}

test('SAV-15: trang lịch sử có kỷ lục, trận gần nhất và trò theo ngày; mở từ thẻ ở sảnh', async ({ page }) => {
  await mockApi(page, { loggedIn: true, history: DATA });
  await page.goto('/');
  await lobby(page).click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('My History');
  const rec = page.getByTestId('history-records');
  for (const s of ['Wins 7', 'Best streak 5', '120 points', '4 days', '83 seconds']) await expect(rec).toContainText(s);
  const b = page.getByTestId('history-battles');
  await expect(b.getByRole('listitem')).toHaveCount(4);
  for (const s of ['Vietnamese · Easy', 'English · Medium']) await expect(b).toContainText(s); // BTL-28
  await expect(b.getByRole('listitem').first()).toContainText(/Win.*Drago.*9 of 11 right/s);
  await expect(page.getByTestId('history-days')).toContainText('Quái Vật Tiếng Việt');
  await quality(page);
});

test('SAV-15: chưa có gì, chưa đăng nhập và lỗi đều có thông báo', async ({ page }) => {
  const api = await mockApi(page, { loggedIn: true, history: { records: RECORDS, battles: [], days: [] } });
  await page.goto('/history');
  for (const s of ['No records yet', 'No battles yet', 'No games in the last 14 days']) await expect(page.getByText(s)).toBeVisible();
  await quality(page);
  api.history = null;
  await page.reload();
  await expect(page.getByText('Cannot load your history right now')).toBeVisible();
  api.history = DATA;
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByTestId('history-battles')).toBeVisible();
  api.loggedIn = false;
  await page.reload();
  await expect(page.getByText('Please choose your player first.')).toBeVisible();
});
