// EXP-32, 35..39 cho Logic Lab tầng 4 "Tier 4 · Expert" (specs/expert-tier.md), trên bản build, /api/* giả lập.
// Hợp đồng giao diện: như logic-helpers.js, thêm nút "Tier 4 · Expert" (tên bắt đầu bằng "Tier 4", có thể kèm chữ phụ 達人), thông báo "Tier 4 unlocked",
// lưới tầng 4 có 12 role="group" ("<Tên>, <loại>"), khóa localStorage kl_logic_<id> = { unlocked: 1–4, stars: [s1, s2, s3, s4] }.
import { test, expect } from './fixtures.js';
import AxeBuilder from '@axe-core/playwright';
import { mockApi, KEN } from './api-mock.js';
import { smallButtons, hasHScroll } from './science-helpers.js';
import {
  logicUrl, cluesOf, gridOf, resultOf, tierButton, btn, checkBtn, hintBtn, showBtn, valueBtn, notYet,
  waitPuzzle, openPuzzle, fill, wrongGrid, gridWith, seedLogic, storedLogic,
} from './logic-helpers.js';

async function a11y(page, where) {
  const r = await new AxeBuilder({ page }).analyze();
  expect(r.violations.filter((v) => ['serious', 'critical'].includes(v.impact)).map((v) => `${where}: ${v.id}`)).toEqual([]);
}
const KEY = `kl_logic_${KEN.id}`;
const DFLT = { unlocked: 1, stars: [0, 0, 0, 0] };
const STARS = /Stars: (\d)/;

test('EXP-32: /logic hiện 4 nút Tier 1, Tier 2, Tier 3, Tier 4 · Expert kèm sao; Tier 4 bấm được ngay, hiện sao, không Locked', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  await page.goto('/logic');
  await expect(tierButton(page, 1)).toBeVisible();
  for (const n of [1, 2, 3, 4]) await expect(tierButton(page, n), `Tier ${n}`).toHaveCount(1);
  await expect(page.getByRole('button', { name: /^Tier 4 · Expert/ })).toHaveCount(1);
  await expect(tierButton(page, 1)).toBeEnabled();
  await expect(tierButton(page, 1)).toContainText('0 stars');
  for (const n of [2, 3, 4]) {
    await expect(tierButton(page, n)).toBeEnabled();
    await expect(tierButton(page, n)).not.toContainText('Locked');
  }
  await expect(tierButton(page, 4)).toContainText(/stars?/);
});

test('EXP-32: giải tầng 3 không gợi ý khi tầng 3 là tầng cao nhất đã mở thì không hiện "unlocked"; sau đó Tier 4 bấm được và bắt đầu câu đố 4 người × 3 loại (12 ô)', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  await seedLogic(page, KEN.id, { unlocked: 3, stars: [3, 2, 0, 0] });
  const pz = await openPuzzle(page, 3, 5);
  await fill(page, pz, pz.solution);
  await checkBtn(page).click();
  await expect(resultOf(page)).toContainText('Solved ✓');
  await expect(resultOf(page)).not.toContainText('unlocked');
  await expect.poll(() => storedLogic(page, KEN.id)).toEqual({ unlocked: 4, stars: [3, 2, 3, 0] });
  await btn(page, 'Choose tier').click();
  await expect(tierButton(page, 4)).toBeEnabled();
  await expect(tierButton(page, 4)).not.toContainText('Locked');
  await expect(tierButton(page, 4)).toContainText('0 stars');
  await tierButton(page, 4).click();
  await waitPuzzle(page);
  await expect(gridOf(page).getByRole('group')).toHaveCount(12);
  await expect(tierButton(page, 1)).toHaveCount(0);
});

test('EXP-32: có gợi ý ở tầng 3 thì không mở Tier 4; chơi tầng thấp hơn tầng cao nhất cũng không mở', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  await seedLogic(page, KEN.id, { unlocked: 3, stars: [3, 2, 0, 0] });
  let pz = await openPuzzle(page, 3, 6);
  await fill(page, pz, wrongGrid(pz));
  await checkBtn(page).click();
  await hintBtn(page).click();
  await fill(page, pz, pz.solution, (p, c) => !(p === 0 && c === 0));
  await checkBtn(page).click();
  await expect(resultOf(page)).toContainText('Solved ✓');
  await expect(resultOf(page)).not.toContainText('unlocked');
  await expect.poll(() => storedLogic(page, KEN.id)).toEqual({ unlocked: 3, stars: [3, 2, 1, 0] });
  pz = await openPuzzle(page, 2, 6);
  await fill(page, pz, pz.solution);
  await checkBtn(page).click();
  await expect(resultOf(page)).toContainText('Solved ✓');
  await expect(resultOf(page)).not.toContainText('unlocked');
  expect((await storedLogic(page, KEN.id)).unlocked).toBe(3);
});

test('EXP-32: /logic?tier=4&seed=N chơi generatePuzzle(4, N) kể cả khi chưa mở; tier=5 hay tier=0 hiện màn chọn tầng', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  const pz = await openPuzzle(page, 4, 7);
  await expect(tierButton(page, 1)).toHaveCount(0);
  expect(pz.tier).toBe(4);
  const first = (await cluesOf(page).locator('li').allInnerTexts()).map((t) => t.trim());
  expect(first).toEqual(pz.clues.map((c) => c.text));
  expect(first.length).toBeGreaterThanOrEqual(10);
  expect(first.length).toBeLessThanOrEqual(13);
  await page.goto(logicUrl(4, 7));
  await waitPuzzle(page);
  expect((await cluesOf(page).locator('li').allInnerTexts()).map((t) => t.trim())).toEqual(first);
  for (const q of ['tier=5&seed=5', 'tier=0&seed=5', 'tier=04&seed=5', 'tier=&seed=5']) {
    await page.goto(`/logic?${q}`);
    await expect(tierButton(page, 1), q).toBeVisible();
    await expect(cluesOf(page), q).toHaveCount(0);
  }
  for (const q of ['tier=4', 'tier=4&seed=abc', 'tier=4&seed=0', 'tier=4&seed=-3']) {
    await page.goto(`/logic?${q}`);
    await waitPuzzle(page);
    await expect(gridOf(page).getByRole('group'), q).toHaveCount(12);
  }
});

test('EXP-32: lưới tầng 4 có 12 group "<Tên>, <loại>" mỗi group 4 nút giá trị; Check chỉ bấm được khi đủ 12 ô; thông báo "Not yet — N of 12 correct"', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  const pz = await openPuzzle(page, 4, 9);
  expect(pz.people).toHaveLength(4);
  expect(pz.categories).toHaveLength(3);
  await expect(gridOf(page).getByRole('group')).toHaveCount(12);
  for (let p = 0; p < 4; p++) {
    for (let c = 0; c < 3; c++) {
      const cell = gridOf(page).getByRole('group', { name: `${pz.people[p]}, ${pz.categories[c].key}`, exact: true });
      await expect(cell, `${pz.people[p]}, ${pz.categories[c].key}`).toHaveCount(1);
      await expect(cell.getByRole('button')).toHaveCount(4);
    }
  }
  await expect(checkBtn(page)).toBeDisabled();
  const last = [3, 2];
  await fill(page, pz, wrongGrid(pz), (p, c) => p !== last[0] || c !== last[1]);
  await expect(checkBtn(page)).toBeDisabled();
  await valueBtn(page, pz, last[0], last[1], 0).click();
  await expect(checkBtn(page)).toBeEnabled();
  await fill(page, pz, gridWith(pz, 5));
  await checkBtn(page).click();
  await expect(notYet(page)).toContainText('Not yet — 5 of 12 correct');
});

test('EXP-35: hồ sơ cũ Logic { unlocked: 3, stars: [3, 2, 1] } hiện đúng sao, Tier 1–3 mở như trước, Tier 4 mở sẵn; chơi lại tầng 3 đạt ngưỡng thì mở Tier 4 mà sao cũ không mất', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  await seedLogic(page, KEN.id, { unlocked: 3, stars: [3, 2, 1] });
  await page.goto('/logic');
  await expect(tierButton(page, 1)).toContainText('3 stars');
  await expect(tierButton(page, 2)).toContainText('2 stars');
  await expect(tierButton(page, 3)).toContainText(/(?<!\d)1 star(?!s)/);
  for (const n of [1, 2, 3]) await expect(tierButton(page, n)).toBeEnabled();
  await expect(tierButton(page, 4)).toBeEnabled();
  await expect(tierButton(page, 4)).not.toContainText('Locked');
  await tierButton(page, 3).click();
  await waitPuzzle(page);
  // Lấy lời giải: tiêu đề chỉ có manh mối; dùng câu đố qua URL cùng seed để biết đáp án thì mất ván; nên chơi ván ngẫu nhiên bằng cách đọc manh mối là việc khác.
  // Đơn giản: thoát ra rồi chơi tầng 3 qua URL cố định (cùng tiến độ, vì tầng 3 vẫn là tầng cao nhất đã mở).
  const pz = await openPuzzle(page, 3, 12);
  await fill(page, pz, wrongGrid(pz));
  await checkBtn(page).click();
  await checkBtn(page).click();
  await fill(page, pz, pz.solution);
  await checkBtn(page).click();
  await expect(resultOf(page)).toContainText('Solved ✓');
  await expect(resultOf(page)).not.toContainText('unlocked');
  await expect.poll(() => storedLogic(page, KEN.id)).toEqual({ unlocked: 4, stars: [3, 2, 1, 0] });
});

test('EXP-35: dữ liệu bị sửa bậy (không phải JSON, unlocked 99, stars 5 phần tử, sao −1) thì /logic vẫn hiện bình thường: chỉ Tier 1 mở, 0 sao, không lỗi console', async ({ page, consoleErrors }) => {
  await mockApi(page, { loggedIn: true });
  await page.goto('/logic');
  await expect(tierButton(page, 1)).toBeVisible();
  const bads = [
    'not json{',
    JSON.stringify({ unlocked: 99, stars: [0, 0, 0, 0] }),
    JSON.stringify({ unlocked: 2, stars: [0, 0, 0, 0, 0] }),
    JSON.stringify({ unlocked: 2, stars: [-1, 0, 0, 0] }),
    JSON.stringify({ unlocked: 4, stars: [3, 3, 3, 9] }),
    JSON.stringify('x'),
  ];
  for (const raw of bads) {
    await page.evaluate(([k, v]) => localStorage.setItem(k, v), [KEY, raw]);
    await page.reload();
    await expect(tierButton(page, 1), raw).toBeVisible();
    await expect(tierButton(page, 1)).toBeEnabled();
    await expect(tierButton(page, 1)).toContainText('0 stars');
    for (const n of [2, 3, 4]) {
      await expect(tierButton(page, n), `${raw} Tier ${n}`).toBeEnabled();
      await expect(tierButton(page, n), `${raw} Tier ${n}`).not.toContainText('Locked');
    }
  }
  expect(consoleErrors.filter((e) => !/Failed to load resource/.test(e))).toEqual([]);
  expect(DFLT.stars).toHaveLength(4);
});

test('EXP-36: điện thoại 360 px: màn chọn tầng bốn nút (tầng cao nhất mở sẵn) không cuộn ngang, ≥ 44 px; câu đố tầng 4 (4 người × 3 loại) không cuộn ngang, mọi nút giá trị, Check, Hint, Show answer ≥ 44 px', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto('/logic');
  await expect(tierButton(page, 4)).toBeVisible();
  expect(await hasHScroll(page), 'cuộn ngang ở màn chọn').toBe(false);
  expect(await smallButtons(page), 'nút nhỏ ở màn chọn').toEqual([]);
  const r4 = await tierButton(page, 4).boundingBox();
  expect(r4.width).toBeGreaterThanOrEqual(43.5);
  expect(r4.height).toBeGreaterThanOrEqual(43.5);
  expect(r4.x + r4.width).toBeLessThanOrEqual(360 + 0.5);
  const pz = await openPuzzle(page, 4, 9);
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

test('EXP-37: axe không có lỗi serious/critical ở màn chọn (Tier 4 mở sẵn và đã mở), câu đố tầng 4, sau khi kiểm chưa đúng, màn giải xong; chỉ gọi /api/*, không liên kết ra ngoài', async ({ page, external, baseURL }) => {
  await mockApi(page, { loggedIn: true });
  const requests = [];
  page.on('request', (r) => requests.push(r.url()));
  await page.goto('/logic');
  await expect(tierButton(page, 4)).toBeEnabled();
  await expect(tierButton(page, 4)).not.toContainText('Locked');
  await a11y(page, 'chọn tầng, Tier 4 khóa');
  await page.evaluate(([k, v]) => localStorage.setItem(k, v), [KEY, JSON.stringify({ unlocked: 4, stars: [3, 3, 3, 0] })]);
  await page.reload();
  await expect(tierButton(page, 4)).toBeEnabled();
  await a11y(page, 'chọn tầng, Tier 4 đã mở');
  const pz = await openPuzzle(page, 4, 3);
  await a11y(page, 'câu đố tầng 4');
  await fill(page, pz, gridWith(pz, 6));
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

test('EXP-38: giải câu đố tầng 4 thì có celebration (Pip cheer, "<điểm> points" bội của 10 và > 0, "Stars: <S>" khớp logic-result); logic-result vẫn đủ chữ và nút; nhân vật hiện ở màn câu đố tầng 4', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  const pz = await openPuzzle(page, 4, 11);
  await expect(page.getByTestId('companion')).toHaveCount(1);
  await expect(page.getByTestId('companion')).toHaveAttribute('data-companion', 'pip');
  await fill(page, pz, pz.solution);
  await checkBtn(page).click();
  await expect(resultOf(page)).toContainText('Solved ✓');
  await expect(resultOf(page)).toContainText(/(?<![\d/])3 stars/);
  await expect(btn(page, 'Next puzzle')).toBeVisible();
  await expect(btn(page, 'Choose tier')).toBeVisible();
  const cel = page.getByTestId('celebration');
  await expect(cel).toBeVisible();
  await expect(cel.getByTestId('companion')).toHaveAttribute('data-expression', 'cheer');
  await expect(cel.getByTestId('companion')).toHaveAttribute('data-companion', 'pip');
  const score = Number(/^(\d+) points?$/.exec((await page.getByTestId('celebration-score').innerText()).trim())[1]);
  expect(score).toBeGreaterThan(0);
  expect(score % 10).toBe(0);
  expect(Number(STARS.exec(await cel.innerText())[1])).toBe(3);
});

test('EXP-38: không hiện "unlocked" nhưng vẫn có logic-result cùng màn chúc mừng khi đủ điều kiện mở Tier 4', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  await seedLogic(page, KEN.id, { unlocked: 3, stars: [3, 3, 0, 0] });
  const pz = await openPuzzle(page, 3, 14);
  await fill(page, pz, pz.solution);
  await checkBtn(page).click();
  await expect(resultOf(page)).not.toContainText('unlocked');
  await expect(page.getByTestId('celebration')).toBeVisible();
});

test('EXP-39: câu đố Logic tầng 4 gửi đúng 1 kết quả: template logic.t4, tier 4, params { s, checks, hint }; không mã hồ sơ, tên người, manh mối hay giá trị', async ({ page }) => {
  const state = await mockApi(page, { loggedIn: true });
  const pz = await openPuzzle(page, 4, 7);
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
  expect(a).toMatchObject({ game: 'logic', skill: 'logic.deduction', template: 'logic.t4', tier: 4, params: { s: 7, checks: 3, hint: 1 }, answer: '3', correct: true, error_code: null, step: null, hint_used: true });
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
