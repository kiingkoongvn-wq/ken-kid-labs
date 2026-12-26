// LGL-16..23: Logic Lab trên bản build, /api/* được giả lập, đáp án lấy từ generatePuzzle chạy trong Node.
// Hợp đồng giao diện (query string, data-testid, tên nút, khóa localStorage): xem đầu file logic-helpers.js.
import { test, expect } from './fixtures.js';
import AxeBuilder from '@axe-core/playwright';
import { mockApi, KEN } from './api-mock.js';
import { smallButtons, hasHScroll } from './science-helpers.js';
import {
  logicUrl, cluesOf, gridOf, resultOf, tierButton, btn, checkBtn, hintBtn, showBtn, cellOf, valueBtn, notYet,
  isLocked, goneOrLocked, waitPuzzle, openPuzzle, fill, wrongGrid, gridWith, seedLogic, storedLogic,
} from './logic-helpers.js';

async function a11y(page, where) {
  const r = await new AxeBuilder({ page }).analyze();
  expect(r.violations.filter((v) => ['serious', 'critical'].includes(v.impact)).map((v) => `${where}: ${v.id}`)).toEqual([]);
}
const FULL = { 1: 3, 2: 6, 3: 8, 4: 12 }; // số ô (người × loại) mỗi tầng (tầng 4 thêm ở giai đoạn Expert)

test('LGL-16: chưa đăng nhập thì /logic nhắc chọn người chơi và có liên kết về /', async ({ page }) => {
  await mockApi(page);
  await page.goto('/logic');
  await expect(page.getByText('Please choose your player first.')).toBeVisible();
  await expect(page.locator('a[href="/"]').first()).toBeVisible();
  await expect(tierButton(page, 1)).toHaveCount(0);
  await expect(cluesOf(page)).toHaveCount(0);
});

test('LGL-16: đã đăng nhập thì hiện Tier 1, 2, 3, 4 kèm sao; mọi tầng bấm được, không còn Locked (OPN-02..03)', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  await page.goto('/logic');
  await expect(tierButton(page, 1)).toBeVisible();
  for (const n of [1, 2, 3, 4]) await expect(tierButton(page, n), `Tier ${n}`).toHaveCount(1);
  await expect(tierButton(page, 1)).toBeEnabled();
  await expect(tierButton(page, 1)).not.toContainText('Locked');
  await expect(tierButton(page, 1)).toContainText('0 stars');
  for (const n of [2, 3, 4]) {
    await expect(tierButton(page, n)).toBeEnabled();
    await expect(tierButton(page, n)).not.toContainText('Locked');
  }
});

test('LGL-16: tầng đã mở bấm được và kèm số sao tốt nhất; bấm tầng thì bắt đầu một câu đố của đúng tầng', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  await seedLogic(page, KEN.id, { unlocked: 2, stars: [3, 1, 0] });
  await page.goto('/logic');
  await expect(tierButton(page, 1)).toBeVisible();
  await expect(tierButton(page, 1)).toContainText('3 stars');
  await expect(tierButton(page, 2)).toContainText('1 star');
  await expect(tierButton(page, 2)).toBeEnabled();
  await expect(tierButton(page, 2)).not.toContainText('Locked');
  await expect(tierButton(page, 3)).toBeEnabled();
  await expect(tierButton(page, 3)).not.toContainText('Locked');
  await tierButton(page, 2).click();
  await waitPuzzle(page);
  await expect(gridOf(page).getByRole('group')).toHaveCount(FULL[2]); // 3 người × 2 loại
  await expect(tierButton(page, 1)).toHaveCount(0);
});

test('LGL-17: URL có tier và seed thì bỏ qua màn chọn, kể cả tầng chưa mở; cùng seed thì cùng manh mối', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  const pz = await openPuzzle(page, 3, 5); // tầng 3 chưa mở
  await expect(tierButton(page, 1)).toHaveCount(0);
  await expect(gridOf(page).getByRole('group')).toHaveCount(FULL[3]);
  const first = await cluesOf(page).locator('li').allInnerTexts();
  expect(first.map((t) => t.trim())).toEqual(pz.clues.map((c) => c.text));
  await page.goto(logicUrl(3, 5));
  await waitPuzzle(page);
  expect((await cluesOf(page).locator('li').allInnerTexts()).map((t) => t.trim())).toEqual(first.map((t) => t.trim()));
});

test('LGL-17: tier thiếu hay không hợp lệ thì hiện màn chọn tầng; seed thiếu hay sai thì vẫn chơi (ngẫu nhiên)', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  for (const q of ['seed=5', 'tier=0&seed=5', 'tier=5&seed=5', 'tier=abc&seed=5', 'tier=1.5&seed=5', 'tier=%3Cscript%3E&seed=5']) {
    await page.goto(`/logic?${q}`);
    await expect(tierButton(page, 1), q).toBeVisible();
    await expect(cluesOf(page), q).toHaveCount(0);
  }
  for (const q of ['tier=1', 'tier=1&seed=abc', 'tier=1&seed=0', 'tier=1&seed=-3', 'tier=1&seed=2.5', 'tier=1&seed=%3Cscript%3E']) {
    await page.goto(`/logic?${q}`);
    await waitPuzzle(page);
    await expect(gridOf(page).getByRole('group'), q).toHaveCount(FULL[1]);
  }
});

test('LGL-17: chơi qua URL vẫn cập nhật tiến độ theo LGL-13 (đúng tầng cao nhất thì mở tầng, tầng khác chỉ cập nhật sao)', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  let pz = await openPuzzle(page, 1, 3);
  await fill(page, pz, pz.solution);
  await checkBtn(page).click();
  await expect(resultOf(page)).toContainText('Solved ✓');
  await expect.poll(() => storedLogic(page, KEN.id)).toEqual({ unlocked: 2, stars: [3, 0, 0, 0] });
  // Tầng 3 qua URL khi mới mở tới tầng 2: sao tầng 3 tăng, tầng đã mở không nhảy.
  pz = await openPuzzle(page, 3, 4);
  await fill(page, pz, pz.solution);
  await checkBtn(page).click();
  await expect(resultOf(page)).toContainText('Solved ✓');
  await expect.poll(() => storedLogic(page, KEN.id)).toEqual({ unlocked: 2, stars: [3, 0, 3, 0] });
});

test('LGL-18: danh sách manh mối đúng chữ text, mỗi manh mối một li; lưới có group "<Tên>, <loại>" chứa nút giá trị với aria-pressed', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  const pz = await openPuzzle(page, 2, 11);
  const items = cluesOf(page).locator('li');
  await expect(items).toHaveCount(pz.clues.length);
  expect((await items.allInnerTexts()).map((t) => t.trim())).toEqual(pz.clues.map((c) => c.text));
  await expect(gridOf(page).getByRole('group')).toHaveCount(pz.people.length * pz.categories.length);
  for (let p = 0; p < pz.people.length; p++) {
    for (let c = 0; c < pz.categories.length; c++) {
      const cell = cellOf(page, pz, p, c);
      await expect(cell, `${pz.people[p]}, ${pz.categories[c].key}`).toHaveCount(1);
      const buttons = cell.getByRole('button');
      await expect(buttons).toHaveCount(pz.people.length);
      expect([...(await buttons.allInnerTexts()).map((t) => t.trim())].sort()).toEqual([...pz.categories[c].values].sort());
      for (const b of await buttons.all()) await expect(b).toHaveAttribute('aria-pressed', 'false');
    }
  }
});

test('LGL-18: chọn một giá trị thì aria-pressed true, đổi ý được; chọn bằng Tab rồi Enter hoặc Space', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  const pz = await openPuzzle(page, 1, 2);
  const cell = cellOf(page, pz, 0, 0);
  await valueBtn(page, pz, 0, 0, 1).click();
  await expect(valueBtn(page, pz, 0, 0, 1)).toHaveAttribute('aria-pressed', 'true');
  await valueBtn(page, pz, 0, 0, 2).click(); // đổi ý
  await expect(valueBtn(page, pz, 0, 0, 2)).toHaveAttribute('aria-pressed', 'true');
  await expect(cell.locator('button[aria-pressed="true"]')).toHaveCount(1);
  // Bàn phím: Tab tới nút của ô người 1 rồi Enter; ô người 2 rồi Space.
  for (const [p, key] of [[1, 'Enter'], [2, 'Space']]) {
    const target = valueBtn(page, pz, p, 0, 0);
    for (let i = 0; i < 60 && !(await target.evaluate((el) => el === document.activeElement)); i++) await page.keyboard.press('Tab');
    await expect(target).toBeFocused();
    await page.keyboard.press(key);
    await expect(target).toHaveAttribute('aria-pressed', 'true');
  }
});

test('LGL-18: nút giá trị cao rộng ít nhất 44 px', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  const pz = await openPuzzle(page, 3, 6);
  const small = [];
  for (let p = 0; p < pz.people.length; p++) {
    for (let c = 0; c < pz.categories.length; c++) {
      for (const b of await cellOf(page, pz, p, c).getByRole('button').all()) {
        const r = await b.boundingBox();
        if (r.width < 43.5 || r.height < 43.5) small.push(`${pz.people[p]}/${pz.categories[c].key}: ${Math.round(r.width)}x${Math.round(r.height)}`);
      }
    }
  }
  expect(small).toEqual([]);
});

test('LGL-19: "Check" bị disabled cho tới khi mọi ô có giá trị', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  const pz = await openPuzzle(page, 2, 8);
  await expect(checkBtn(page)).toBeDisabled();
  const last = [pz.people.length - 1, pz.categories.length - 1];
  await fill(page, pz, wrongGrid(pz), (p, c) => p !== last[0] || c !== last[1]);
  await expect(checkBtn(page)).toBeDisabled();
  await valueBtn(page, pz, last[0], last[1], 0).click();
  await expect(checkBtn(page)).toBeEnabled();
});

test('LGL-19: kiểm chưa đúng thì "Not yet — N of M correct" trong vùng aria-live, không có Wrong/Failed/Game over, không đánh dấu ô', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  const pz = await openPuzzle(page, 2, 8);
  await fill(page, pz, gridWith(pz, 2));
  await checkBtn(page).click();
  await expect(notYet(page)).toContainText('Not yet — 2 of 6 correct');
  const body = await page.locator('body').innerText();
  expect(body).not.toMatch(/Wrong|Failed|Game over/i);
  const grid = await gridOf(page).innerText();
  expect(grid).not.toMatch(/[✓✗✔✘]/);
  await expect(gridOf(page).locator('[aria-invalid="true"]')).toHaveCount(0);
  await expect(page.getByText('Solved ✓')).toHaveCount(0);
  // Kiểm lại với số ô đúng khác.
  await fill(page, pz, gridWith(pz, 5), (p, c) => p === 2); // đưa người thứ 3 về đúng
  await checkBtn(page).click();
  await expect(notYet(page)).toContainText('Not yet — 3 of 6 correct');
});

test('LGL-19: đúng hết ở lần kiểm đầu thì "Solved ✓" và "3 stars", các nút chọn bị khóa', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  const pz = await openPuzzle(page, 1, 4);
  await fill(page, pz, pz.solution);
  await checkBtn(page).click();
  await expect(resultOf(page)).toContainText('Solved ✓');
  await expect(resultOf(page)).toContainText('3 stars');
  for (let p = 0; p < pz.people.length; p++) for (const b of await cellOf(page, pz, p, 0).getByRole('button').all()) expect(await isLocked(b)).toBe(true);
  expect(await isLocked(checkBtn(page).first())).toBe(true);
});

test('LGL-19: giải xong ở lần kiểm thứ hai thì 2 stars, thứ ba thì 1 star', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  let pz = await openPuzzle(page, 1, 4);
  await fill(page, pz, wrongGrid(pz));
  await checkBtn(page).click();
  await expect(notYet(page)).toContainText('Not yet — 0 of 3 correct');
  await fill(page, pz, pz.solution);
  await checkBtn(page).click();
  await expect(resultOf(page)).toContainText('2 stars');
  pz = await openPuzzle(page, 1, 5);
  await fill(page, pz, wrongGrid(pz));
  await checkBtn(page).click();
  await checkBtn(page).click();
  await fill(page, pz, pz.solution);
  await checkBtn(page).click();
  await expect(resultOf(page)).toContainText('1 star');
});

test('LGL-20: "Hint" chỉ có sau lần Check đầu chưa đúng; bấm thì điền và khóa đúng ô đầu tiên đang sai, rồi nút tự khóa', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  const pz = await openPuzzle(page, 2, 6);
  await expect(hintBtn(page)).toHaveCount(0);
  await fill(page, pz, gridWith(pz, 1)); // ô (người 1, loại 1) đúng, các ô còn lại sai
  await expect(hintBtn(page)).toHaveCount(0);
  await checkBtn(page).click();
  await expect(notYet(page)).toContainText('Not yet — 1 of 6 correct');
  await expect(hintBtn(page)).toBeVisible();
  await expect(hintBtn(page)).toBeEnabled();
  await hintBtn(page).click();
  // Ô đầu tiên sai theo thứ tự người rồi loại là (người 1, loại 2).
  const hinted = cellOf(page, pz, 0, 1);
  await expect(hinted).toHaveAttribute('aria-disabled', 'true');
  await expect(valueBtn(page, pz, 0, 1, pz.solution[1][0])).toHaveAttribute('aria-pressed', 'true');
  await expect(cellOf(page, pz, 0, 0)).not.toHaveAttribute('aria-disabled', 'true');
  await expect(cellOf(page, pz, 1, 0)).not.toHaveAttribute('aria-disabled', 'true');
  expect(await goneOrLocked(hintBtn(page))).toBe(true);
  // Ô bị khóa không đổi được.
  await valueBtn(page, pz, 0, 1, (pz.solution[1][0] + 1) % 3).click({ force: true });
  await expect(valueBtn(page, pz, 0, 1, pz.solution[1][0])).toHaveAttribute('aria-pressed', 'true');
});

test('LGL-20: sau khi xem đáp án thì nút "Hint" ẩn hoặc khóa', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  const pz = await openPuzzle(page, 1, 9);
  await fill(page, pz, wrongGrid(pz));
  await checkBtn(page).click();
  await checkBtn(page).click();
  await giveUpAndExpect(page, pz);
  expect(await goneOrLocked(hintBtn(page))).toBe(true);
});

async function giveUpAndExpect(page, pz) {
  await showBtn(page).click();
  await expect(resultOf(page)).toContainText('Here is the answer.');
  await expect(btn(page, 'Next puzzle')).toBeVisible();
  for (let c = 0; c < pz.categories.length; c++) for (let p = 0; p < pz.people.length; p++) await expect(valueBtn(page, pz, p, c, pz.solution[c][p])).toHaveAttribute('aria-pressed', 'true');
}

test('LGL-20: "Show answer" chỉ có sau ít nhất 2 lần Check chưa đúng; bấm thì hiện đáp án, "Here is the answer." và "Next puzzle"', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  const pz = await openPuzzle(page, 2, 12);
  await expect(showBtn(page)).toHaveCount(0);
  await fill(page, pz, wrongGrid(pz));
  await expect(showBtn(page)).toHaveCount(0);
  await checkBtn(page).click();
  await expect(notYet(page)).toBeVisible();
  await expect(showBtn(page)).toHaveCount(0); // mới một lần kiểm
  await checkBtn(page).click();
  await expect(showBtn(page)).toBeVisible();
  await giveUpAndExpect(page, pz);
  await expect(resultOf(page)).not.toContainText('Solved');
  await expect(resultOf(page)).not.toContainText('stars');
});

test('LGL-21: kết thúc thì có "Next puzzle" và "Choose tier"; giải xong không gợi ý ở tầng cao nhất thì không hiện "unlocked" (tiến độ vẫn lưu)', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  const pz = await openPuzzle(page, 1, 13);
  await expect(btn(page, 'Next puzzle')).toHaveCount(0);
  await fill(page, pz, pz.solution);
  await checkBtn(page).click();
  await expect(resultOf(page)).toContainText('Solved ✓');
  await expect(page.getByText(/unlocked/i)).toHaveCount(0);
  await expect(btn(page, 'Next puzzle')).toBeVisible();
  await expect(btn(page, 'Choose tier')).toBeVisible();
  await expect.poll(() => storedLogic(page, KEN.id)).toEqual({ unlocked: 2, stars: [3, 0, 0, 0] });
  await btn(page, 'Choose tier').click();
  await expect(tierButton(page, 2)).toBeEnabled();
  await expect(tierButton(page, 1)).toContainText('3 stars');
});

test('LGL-21: xem đáp án hay giải có gợi ý thì không mở tầng mới', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  let pz = await openPuzzle(page, 1, 14);
  await fill(page, pz, wrongGrid(pz));
  await checkBtn(page).click();
  await hintBtn(page).click();
  await fill(page, pz, pz.solution, (p, c) => !(p === 0 && c === 0)); // ô (0, 0) đã bị gợi ý khóa
  await checkBtn(page).click();
  await expect(resultOf(page)).toContainText('Solved ✓');
  await expect(page.getByText(/Tier \d unlocked/)).toHaveCount(0);
  await expect.poll(() => storedLogic(page, KEN.id)).toEqual({ unlocked: 1, stars: [1, 0, 0, 0] });
  pz = await openPuzzle(page, 1, 15);
  await fill(page, pz, wrongGrid(pz));
  await checkBtn(page).click();
  await checkBtn(page).click();
  await showBtn(page).click();
  await expect(page.getByText(/Tier \d unlocked/)).toHaveCount(0);
  expect(await storedLogic(page, KEN.id)).toEqual({ unlocked: 1, stars: [1, 0, 0, 0] });
});

test('LGL-21: "Next puzzle" bắt đầu câu đố mới cùng tầng với lưới trống, Check bị khóa', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  await seedLogic(page, KEN.id, { unlocked: 3, stars: [0, 0, 0] });
  const pz = await openPuzzle(page, 2, 16);
  await fill(page, pz, pz.solution);
  await checkBtn(page).click();
  await expect(btn(page, 'Next puzzle')).toBeVisible();
  await btn(page, 'Next puzzle').click();
  await waitPuzzle(page);
  await expect(gridOf(page).getByRole('group')).toHaveCount(FULL[2]); // vẫn tầng 2
  await expect(gridOf(page).locator('button[aria-pressed="true"]')).toHaveCount(0);
  await expect(checkBtn(page)).toBeDisabled();
  await expect(page.getByText('Solved ✓')).toHaveCount(0);
});

test('LGL-21: mỗi câu đố đúng một kết quả gửi đi, đúng trường LGL-15, không mã hồ sơ, tên người, manh mối hay giá trị', async ({ page }) => {
  const state = await mockApi(page, { loggedIn: true });
  const pz = await openPuzzle(page, 2, 7);
  await fill(page, pz, wrongGrid(pz));
  await checkBtn(page).click();
  await checkBtn(page).click();
  await hintBtn(page).click();
  await page.waitForTimeout(400);
  expect(state.attempts.flatMap((b) => b.attempts), 'kiểm sai rồi chơi tiếp chưa tạo kết quả').toHaveLength(0);
  await fill(page, pz, pz.solution, (p, c) => !(p === 0 && c === 0)); // ô (0, 0) đã bị gợi ý khóa
  await checkBtn(page).click();
  await expect(resultOf(page)).toContainText('Solved ✓');
  await expect.poll(() => state.attempts.flatMap((b) => b.attempts).length).toBeGreaterThanOrEqual(1);
  await page.waitForTimeout(500);
  const all = state.attempts.flatMap((b) => b.attempts);
  expect(all).toHaveLength(1);
  const a = all[0];
  expect(Object.keys(a).sort()).toEqual(['answer', 'correct', 'error_code', 'game', 'hint_used', 'params', 'skill', 'step', 'template', 'tier', 'time_ms']);
  expect(a).toMatchObject({ game: 'logic', skill: 'logic.deduction', template: 'logic.t2', tier: 2, params: { s: 7, checks: 3, hint: 1 }, answer: '3', correct: true, error_code: null, step: null, hint_used: true });
  expect(Object.keys(a.params).sort()).toEqual(['checks', 'hint', 's']);
  expect(Number.isInteger(a.time_ms) && a.time_ms >= 0 && a.time_ms <= 3600000).toBe(true);
  // Sửa 12/2026 (SAV-12): id ngoài cùng chỉ để máy chủ nhận ra đã đổi bé; từng kết quả không chứa mã hồ sơ.
  for (const b of state.attempts) {
    expect(Object.keys(b).sort()).toEqual(['attempts', 'id', 'ids']);
    expect(b.id).toBe(KEN.id);
  }
  const sent = JSON.stringify(state.attempts.map((b) => b.attempts));
  expect(sent).not.toMatch(/profile/i);
  expect(sent).not.toContain(KEN.id);
  for (const name of pz.people) expect(sent.includes(name), name).toBe(false);
  for (const cl of pz.clues) expect(sent.includes(cl.text), cl.text).toBe(false);
  for (const cat of pz.categories) for (const v of cat.values) expect(sent.includes(`"${v}"`), v).toBe(false);
});

test('LGL-21: xem đáp án gửi đúng một kết quả correct false, không gợi ý, rồi "Next puzzle" thêm đúng một kết quả cho câu sau', async ({ page }) => {
  const state = await mockApi(page, { loggedIn: true });
  const pz = await openPuzzle(page, 1, 21);
  await fill(page, pz, wrongGrid(pz));
  await checkBtn(page).click();
  await checkBtn(page).click();
  await showBtn(page).click();
  await expect(resultOf(page)).toContainText('Here is the answer.');
  await expect.poll(() => state.attempts.flatMap((b) => b.attempts).length).toBe(1);
  expect(state.attempts.flatMap((b) => b.attempts)[0]).toMatchObject({ game: 'logic', template: 'logic.t1', tier: 1, params: { s: 21, checks: 2, hint: 0 }, answer: '2', correct: false, hint_used: false });
  await page.waitForTimeout(500);
  expect(state.attempts.flatMap((b) => b.attempts)).toHaveLength(1);
});

test('LGL-22: /logic không gọi ngoài /api/*, không liên kết ra ngoài, không lỗi trợ năng nghiêm trọng ở mọi màn', async ({ page, external, baseURL }) => {
  await mockApi(page, { loggedIn: true });
  const requests = [];
  page.on('request', (r) => requests.push(r.url()));
  await page.goto('/logic');
  await expect(tierButton(page, 1)).toBeVisible();
  await a11y(page, 'màn chọn tầng');
  const pz = await openPuzzle(page, 2, 3);
  await a11y(page, 'màn câu đố');
  await fill(page, pz, gridWith(pz, 3));
  await checkBtn(page).click();
  await expect(notYet(page)).toBeVisible();
  await a11y(page, 'sau khi kiểm chưa đúng');
  await fill(page, pz, pz.solution);
  await checkBtn(page).click();
  await expect(resultOf(page)).toContainText('Solved ✓');
  await a11y(page, 'màn giải xong');
  const hrefs = await page.locator('a[href]').evaluateAll((as) => as.map((a) => a.getAttribute('href')));
  expect(hrefs.filter((h) => !/^\/(?!\/)|^#/.test(h))).toEqual([]);
  expect(external).toEqual([]);
  const origin = new URL(baseURL).origin;
  expect(requests.filter((u) => new URL(u).origin !== origin)).toEqual([]);
});

test('LGL-23: điện thoại 360 px, câu đố tầng 3 không cuộn ngang, mọi nút cao rộng ít nhất 44 px', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  await page.setViewportSize({ width: 360, height: 740 });
  const pz = await openPuzzle(page, 3, 9);
  const check = async (where) => {
    expect(await hasHScroll(page), `cuộn ngang ${where}`).toBe(false);
    expect(await smallButtons(page), `nút nhỏ ${where}`).toEqual([]);
  };
  await check('lúc mới vào');
  await fill(page, pz, wrongGrid(pz));
  await check('khi đã điền đủ');
  await checkBtn(page).click();
  await expect(hintBtn(page)).toBeVisible();
  await check('sau lần kiểm đầu (có Hint)');
  await checkBtn(page).click();
  await expect(showBtn(page)).toBeVisible();
  for (const b of [checkBtn(page), hintBtn(page), showBtn(page)]) {
    const r = await b.boundingBox();
    expect(r.width, 'rộng').toBeGreaterThanOrEqual(43.5);
    expect(r.height, 'cao').toBeGreaterThanOrEqual(43.5);
  }
  await check('sau lần kiểm thứ hai (có Show answer)');
  await showBtn(page).click();
  await expect(resultOf(page)).toContainText('Here is the answer.');
  await check('sau khi xem đáp án');
});
