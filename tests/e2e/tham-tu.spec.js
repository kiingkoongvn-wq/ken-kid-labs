// DET-06..09, DET-13..19 (specs/tham-tu.md): Logic Lab thám tử trên bản build, /api/* được giả lập, lời giải lấy từ caseById trong Node.
import AxeBuilder from '@axe-core/playwright';
import { test, expect } from './fixtures.js';
import { mockApi, KEN } from './api-mock.js';
import { smallButtons, hasHScroll } from './science-helpers.js';

const KEY = `kl_cases_${KEN.id}`;
const btn = (page, name) => page.getByRole('button', { name, exact: true });
const caseBtn = (page, id) => page.getByRole('button', { name: new RegExp(`^Case ${id}, `) });
const cards = (page) => page.getByTestId('case-card');
const board = (page) => page.getByTestId('case-board');
const result = (page) => page.getByTestId('case-result');
const alibi = (page) => page.getByTestId('case-alibi');
const spots = (page) => page.getByRole('button', { name: /, look here$/ });
const caseOf = async (id) => (await import('../../lib/game/cases.ts')).caseById(id);
const stored = (page) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? 'null'), KEY);
const starsOf = (o) => Array.from({ length: 32 }, (_, i) => o[i] ?? 0);
const cell = (page, k, c, p, v) => page.getByRole('button', { name: new RegExp(`^${k.people[p].name}, ${k.facts[c].values[v].name}: `) });

async function open(page, url = '/logic', save = null) {
  const api = await mockApi(page, { loggedIn: true });
  if (save) await page.addInitScript(([k, v]) => { if (!localStorage.getItem(k)) localStorage.setItem(k, v); }, [KEY, JSON.stringify(save)]);
  await page.goto(url);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  return api;
}
async function search(page, k) {
  for (let i = 0; i < k.cards.length; i++) await spots(page).first().click();
  await btn(page, 'Open the case board').click();
  await expect(board(page)).toBeVisible();
}
async function enter(page, id) {
  const k = await caseOf(id);
  const api = await open(page, `/logic?case=${id}`);
  await search(page, k);
  return { k, api };
}
const yes = async (page, k, c, p, v) => {
  const at = cell(page, k, c, p, v);
  for (let i = 0; i < 3 && !/: yes$/.test(await at.getAttribute('aria-label')); i++) await at.click();
};
const markCulprit = async (page, k) => { for (let c = 0; c < k.facts.length; c++) await yes(page, k, c, k.culprit, k.solution[c][k.culprit]); };
const accuse = async (page, k, p) => {
  await btn(page, k.people[p].name).click();
  await btn(page, `It was ${k.people[p].name}!`).click();
};
async function a11y(page, where) {
  const r = await new AxeBuilder({ page }).analyze();
  expect(r.violations.filter((v) => ['serious', 'critical'].includes(v.impact)).map((v) => `${where}: ${v.id} ${v.nodes[0].html}`)).toEqual([]);
}

test('DET-14: /logic là sổ tay 32 vụ kèm sao, cấp bậc, vụ nên phá tiếp và 4 nút Tier', async ({ page }) => {
  await open(page, '/logic', { stars: starsOf({ 0: 3, 1: 1, 2: 3, 3: 3 }) });
  await expect(page.getByRole('button', { name: /^Case \d-\d, / })).toHaveCount(32);
  await expect(page.getByRole('heading', { level: 2, name: /^[1-4]\. / })).toHaveCount(4);
  await expect(page.getByTestId('case-rank')).toContainText(/Helper.*10 of 96 stars/);
  await expect(page.getByText('14 stars to Detective')).toBeVisible();
  await expect(btn(page, 'Case 1-1, Who ate the cake? 3 stars')).toContainText('🍰');
  await expect(btn(page, 'Case 1-5, Who hid the car keys? Not solved yet, solve this next')).toBeEnabled();
  await expect(page.getByRole('button', { name: /^Tier [1-4]\b/ })).toHaveCount(4);
  await btn(page, 'Case 1-5').click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Case 1-5: Who hid the car keys?');
  await btn(page, 'Case book').click();
  await caseBtn(page, '4-8').click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Case 4-8');
});

test('DET-15: ?case= vào thẳng vụ; mã sai thì hiện sổ tay; ?tier= vẫn là câu đố cũ', async ({ page }) => {
  await open(page, '/logic?case=2-3');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Case 2-3: Who painted the robot?');
  for (const id of ['9-9', '%3Cscript%3E', '']) {
    await page.goto(`/logic?case=${id}`);
    await expect(caseBtn(page, '1-1'), id).toBeVisible();
  }
  await page.goto('/logic?tier=1&seed=4');
  await expect(page.getByTestId('logic-grid')).toBeVisible();
});

test('DET-16, DET-17: lục phòng tìm đủ thẻ, đánh dấu bảng, chỉ đúng người: 3 sao, lời nhận lỗi, rương, lưu sao, gửi một kết quả, sang vụ kế', async ({ page }) => {
  const k = await caseOf('1-1');
  const api = await open(page, '/logic?case=1-1');
  await expect(spots(page)).toHaveCount(3);
  await expect(page.getByTestId('case-rule')).toBeInViewport(); // DET-20
  await expect(btn(page, 'Open the case board')).toHaveCount(0);
  for (let i = 0; i < 3; i++) {
    await spots(page).first().click();
    await expect(cards(page).first()).toContainText(k.cards[i].text);
  }
  await expect(page.getByText('find clues: 3 of 3')).toBeVisible();
  await btn(page, 'Open the case board').click();
  await expect(spots(page)).toHaveCount(0);
  await expect(cards(page)).toHaveCount(3);
  await markCulprit(page, k);
  await accuse(page, k, k.culprit);
  await expect(result(page)).toContainText(`It was ${k.people[k.culprit].name}.`);
  await expect(result(page)).toContainText(k.story.end);
  await expect(result(page).getByText('✓')).toHaveCount(3);
  await expect(result(page).getByTestId('chest')).toBeVisible();
  await expect(btn(page, 'Next case')).toBeFocused();
  expect(await stored(page)).toEqual({ stars: starsOf({ 0: 3 }) });
  await expect.poll(() => api.attempts.flatMap((b) => b.attempts)).toHaveLength(1);
  const [a] = api.attempts.flatMap((b) => b.attempts);
  expect(a).toMatchObject({ game: 'logic', skill: 'logic.deduction', template: 'logic.t1', tier: 1, params: { s: 1, stars: 3, checks: 1, hint: 0 }, answer: '1-1', correct: true });
  expect(JSON.stringify(a)).not.toMatch(/Mia|Leo|Zoe|Sam|Ava|Ben|Kai|Lily|cake/);
  await btn(page, 'Play again').click();
  await expect(cell(page, k, 0, 0, 0)).toHaveAttribute('aria-label', /empty$/);
  await markCulprit(page, k);
  await accuse(page, k, k.culprit);
  await expect(result(page)).toBeVisible();
  await expect(result(page).getByTestId('chest')).toHaveCount(0);
  await btn(page, 'Next case').click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Case 1-2');
  await expect(spots(page)).toHaveCount(3);
  expect(api.attempts.flatMap((b) => b.attempts), 'chơi lại không thêm sao thì không gửi').toHaveLength(1);
});

test('DET-06: chạm ô đổi dấu, ✗ tự hiện quanh ✓ rồi tự mất', async ({ page }) => {
  const { k } = await enter(page, '3-1');
  const at = cell(page, k, 0, 1, 2);
  for (const want of ['empty', 'no', 'yes']) {
    await expect(at).toHaveAttribute('aria-label', new RegExp(`: ${want}$`));
    if (want !== 'yes') await at.click();
  }
  await expect(board(page).getByRole('button', { name: /: no$/ })).toHaveCount(6);
  await at.click();
  await expect(board(page).getByRole('button', { name: /: empty$/ })).toHaveCount(32);
});

test('DET-07, DET-08: chỉ nhầm thì người đó đưa thẻ chứng minh, không bị chỉ lại; phá xong được 1 sao và nói rõ thiếu gì', async ({ page }) => {
  const { k, api } = await enter(page, '3-1');
  const { proofFor } = await import('../../lib/game/cases.ts');
  await expect(btn(page, 'Choose someone')).toBeDisabled();
  const innocent = k.people.map((_, p) => p).filter((p) => p !== k.culprit);
  for (const p of innocent) {
    await accuse(page, k, p);
    await expect(alibi(page)).toContainText(`${k.people[p].name}: “It was not me!`);
    await expect(alibi(page).getByTestId('case-card')).toHaveText(proofFor(k, p).map((i) => k.cards[i].icons + k.cards[i].text));
    await expect(btn(page, `Not me! (${k.people[p].name})`)).toBeDisabled();
  }
  expect(await page.locator('body').innerText()).not.toMatch(/Wrong|Failed|Game over/i);
  expect(api.attempts).toHaveLength(0);
  await accuse(page, k, k.culprit);
  await expect(result(page).getByText('(not yet)')).toHaveCount(2);
  await expect(result(page).getByTestId('chest')).toHaveCount(0);
  expect((await stored(page)).stars[16]).toBe(1);
  await expect.poll(() => api.attempts.flatMap((b) => b.attempts)[0]).toMatchObject({ tier: 3, correct: false, params: { s: 17, stars: 1, checks: 4, hint: 0 } });
});

test('DET-09: làm theo Hint tới khi đầy bảng; dấu sai được chỉ ra trước; không mất sao', async ({ page }) => {
  const { k } = await enter(page, '2-1');
  const message = page.getByTestId('case-message');
  const wrong = (k.solution[0][0] + 1) % 3;
  await yes(page, k, 0, 0, wrong);
  await btn(page, 'Hint').click();
  await expect(message).toContainText(`A mark for ${k.people[0].name}`);
  await cell(page, k, 0, 0, wrong).click();
  for (let i = 0; i < 40; i++) {
    await btn(page, 'Hint').click();
    if ((await message.innerText()).startsWith('Your board is full')) break;
    const pink = board(page).locator('.case-cell.ring-pink');
    await expect(pink).toHaveCount(1);
    const name = await pink.getAttribute('aria-label');
    const p = k.people.findIndex((x) => name.startsWith(`${x.name}, `));
    const c = k.facts.findIndex((f) => f.values.some((x) => name.includes(`, ${x.name}: `)));
    const v = k.facts[c].values.findIndex((x) => name.includes(`, ${x.name}: `));
    if (k.solution[c][p] === v) await yes(page, k, c, p, v);
    else await cell(page, k, c, p, v).click();
  }
  await expect(message).toContainText(`Now find the one who ${k.story.did}`);
  await expect(page.locator('[data-testid="case-card"][data-lit="true"]')).toContainText(`The one who ${k.story.did}`);
  await accuse(page, k, k.culprit);
  await expect(result(page).getByText('(not yet)')).toHaveCount(0);
  expect((await stored(page)).stars[8]).toBe(3);
});

test('DET-20: luật "Everyone is different" có ở màn tìm thẻ và màn bảng, còn nguyên khi bấm Hint', async ({ page }) => {
  const k = await caseOf('4-4');
  await open(page, '/logic?case=4-4');
  await expect(page.getByTestId('case-rule')).toHaveText('Everyone is different: no two friends have the same answer.');
  await search(page, k);
  await btn(page, 'Hint').click();
  await expect(page.getByTestId('case-rule')).toBeVisible();
});

test('DET-13, DET-17: tab khác vừa được 3 sao thì tab này không gửi thêm kết quả, không thêm rương', async ({ page }) => {
  const { k, api } = await enter(page, '1-1');
  await page.evaluate(([key, v]) => localStorage.setItem(key, v), [KEY, JSON.stringify({ stars: starsOf({ 0: 3, 5: 2 }) })]);
  await markCulprit(page, k);
  await accuse(page, k, k.culprit);
  await expect(result(page).getByText('(not yet)')).toHaveCount(0);
  await expect(result(page).getByTestId('chest')).toHaveCount(0);
  await page.waitForTimeout(400);
  expect(api.attempts).toHaveLength(0);
  expect(await stored(page)).toEqual({ stars: starsOf({ 0: 3, 5: 2 }) });
});

test('DET-17: đủ sao thì báo cấp bậc mới', async ({ page }) => {
  const k = await caseOf('1-4');
  await open(page, '/logic?case=1-4', { stars: starsOf({ 0: 3, 1: 3, 2: 3 }) });
  await search(page, k);
  await accuse(page, k, k.culprit);
  await expect(result(page)).toContainText('New rank: Helper!');
});

test('DET-18: chơi trọn vụ bằng bàn phím; axe sạch ở sổ tay, lúc tìm thẻ, điền bảng, chỉ nhầm và lúc xong', async ({ page }) => {
  const k = await caseOf('4-1');
  await open(page);
  await a11y(page, 'sổ tay');
  await caseBtn(page, '4-1').focus();
  await page.keyboard.press('Enter');
  await expect(spots(page).first()).toBeVisible();
  await a11y(page, 'căn phòng');
  for (let i = 0; i < k.cards.length; i++) {
    await spots(page).first().focus();
    await page.keyboard.press(i % 2 ? 'Enter' : 'Space');
  }
  await a11y(page, 'đủ thẻ');
  await btn(page, 'Open the case board').focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
  const at = cell(page, k, 0, 0, 0);
  await at.focus();
  await page.keyboard.press('Space');
  await page.keyboard.press('Space');
  await expect(at).toBeFocused();
  await expect(at).toHaveAttribute('aria-label', /: yes$/);
  await btn(page, 'Hint').click();
  await a11y(page, 'điền bảng');
  const p = (k.culprit + 1) % 4;
  await btn(page, k.people[p].name).focus();
  await page.keyboard.press('Enter');
  await btn(page, `It was ${k.people[p].name}!`).focus();
  await page.keyboard.press('Enter');
  await expect(alibi(page).getByTestId('case-card').first()).toBeVisible();
  await expect(alibi(page)).toBeFocused();
  await a11y(page, 'chỉ nhầm');
  await accuse(page, k, k.culprit);
  await expect(btn(page, 'Next case')).toBeFocused();
  await a11y(page, 'phá án xong');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter'); // Play again
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
  await accuse(page, k, k.culprit);
  await expect(btn(page, 'Next case')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Case 4-2');
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
});

for (const [width, height] of [[1280, 800], [844, 390], [390, 844], [360, 640]])
  test(`DET-19: ${width}×${height} không cuộn ngang, nút đủ to, thẻ manh mối không che ô đang điền`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await open(page);
    const check = async (where) => {
      expect(await hasHScroll(page), `cuộn ngang ${where}`).toBe(false);
      expect(await smallButtons(page), `nút nhỏ ${where}`).toEqual([]);
    };
    await check('sổ tay');
    for (const id of ['1-1', '4-2']) {
      const k = await caseOf(id);
      await page.goto(`/logic?case=${id}`);
      await expect(spots(page).first()).toBeVisible();
      await check(`${id} tìm thẻ`);
      for (let i = 1; i < k.cards.length; i++) await spots(page).first().click();
      await spots(page).first().click();
      const go = await btn(page, 'Open the case board').boundingBox();
      expect(go.y + go.height, `${id}: nút mở bảng`).toBeLessThanOrEqual(height);
      await btn(page, 'Open the case board').click();
      await check(`${id} bảng`);
      const c = k.facts.length - 1;
      const n = k.people.length - 1;
      const at = cell(page, k, c, n, n);
      await at.click();
      const box = await at.boundingBox();
      const top = await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.closest('button')?.getAttribute('aria-label') ?? '', [box.x + box.width / 2, box.y + box.height / 2]);
      expect(top, `${id}: ô bị che`).toMatch(new RegExp(`^${k.people[n].name}, `));
      // Bấm Hint: lời gợi ý, thẻ và ô được chỉ cùng nằm trong màn hình.
      await btn(page, 'Hint').click();
      await expect(page.getByTestId('case-message')).toBeInViewport();
      await expect(page.locator('[data-focus="true"]')).toBeInViewport({ ratio: 1 });
      await expect(page.locator('section:has([data-focus="true"])').last(), `${id}: thấy cả lưới`).toBeInViewport({ ratio: 0.98 });
      const card = await cards(page).first().boundingBox();
      expect(card.y + card.height, `${id}: thẻ còn trong màn hình`).toBeGreaterThan(0);
      expect(card.y, `${id}: thẻ còn trong màn hình`).toBeLessThan(height);
      await accuse(page, k, (k.culprit + 1) % (n + 1));
      await check(`${id} chỉ nhầm`);
      await accuse(page, k, k.culprit);
      await expect(btn(page, 'Next case')).toBeInViewport();
      await check(`${id} xong`);
    }
  });
