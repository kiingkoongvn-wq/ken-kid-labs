// specs/duel.md: DAU-12.
import { test, expect } from './fixtures.js';
import { mockApi } from './api-mock.js';

const noScroll = (page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
const tall = async (locator) => expect((await locator.boundingBox()).height).toBeGreaterThanOrEqual(44);

test('DAU-12: từ Brain Battle vào phòng chờ, vào phòng, trả lời và xem kết quả', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  let state = { phase: 'ask', side: 'guest', you: { name: 'Ken', fighter: 'ren' }, foe: { name: 'Swift Tiger 42', fighter: 'ren' }, round: 0, left: 12000, hp: { host: 100, guest: 100 }, answered: { you: false, foe: true }, question: { subject: 'math', prompt: '(−2) + 5 = ?', choices: ['3', '−3', '7', '−7'] }, last: null, result: null, left_early: false };
  const sent = [];
  let joined = false;
  await page.route('**/api/duel**', (route) => {
    const req = route.request();
    if (req.method() === 'POST') {
      const body = req.postDataJSON();
      sent.push(body);
      if (body.action === 'join') joined = true;
      if (body.action === 'answer') state = { ...state, phase: 'over', hp: { host: 0, guest: 100 }, question: { ...state.question, answer: 0, why: ['5 − 2 = 3'] }, result: 'won', answered: { you: false, foe: false } };
      return route.fulfill({ json: body.action !== 'answer' && body.action !== 'leave' ? { room: 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee' } : { ok: true } });
    }
    if (req.url().includes('room=')) return route.fulfill({ json: joined ? state : { phase: 'waiting', side: 'host' } });
    return route.fulfill({ json: { rooms: [{ id: 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee', name: 'Swift Tiger 42', subject: 'math', fighter: 'ren' }], board: [{ name: 'Một biệt danh dài hai mươi', wins: 12, me: true }], wins: 12 } });
  });
  await page.goto('/battle?view=2d');
  await page.getByRole('link', { name: /2 Players/ }).click();
  await expect(page).toHaveURL(/\/battle\/duel$/);
  await expect(page.getByText('1. Một biệt danh dài hai mươi')).toBeVisible();
  const join = page.getByRole('button', { name: /Join Swift Tiger 42/ });
  await tall(join);
  await tall(page.getByRole('button', { name: 'Make a room' }));
  expect(await noScroll(page)).toBe(true);
  await page.getByRole('button', { name: 'Make a room' }).click();
  await expect(page.getByRole('heading', { name: /Waiting for a friend/ })).toBeVisible();
  await tall(page.getByRole('button', { name: 'Cancel' }));
  await page.getByRole('button', { name: 'Cancel' }).click();
  await join.click();
  const choice = page.getByRole('button', { name: '3', exact: true });
  await tall(choice);
  expect(await noScroll(page)).toBe(true);
  await choice.click();
  await expect(page.getByRole('heading', { name: 'You win!' })).toBeVisible();
  expect(sent.map((b) => b.action)).toEqual(['create', 'leave', 'join', 'answer']);
  await page.getByRole('button', { name: 'Back to waiting room' }).click();
  await expect(page.getByRole('button', { name: 'Make a room' })).toBeVisible();
});
