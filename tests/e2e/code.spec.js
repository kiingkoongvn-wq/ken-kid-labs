// CQ-16..25: Code Quest trên bản build, /api/* được giả lập, ô đúng lấy từ generateProgram/run chạy trong Node.
// Hợp đồng giao diện (query string, data-testid, tên nút, khóa localStorage): xem đầu file code-helpers.js.
import { test, expect } from './fixtures.js';
import AxeBuilder from '@axe-core/playwright';
import { mockApi, KEN } from './api-mock.js';
import { accName } from './memory-helpers.js';
import { smallButtons, hasHScroll } from './science-helpers.js';
import {
  codeUrl, DIR_WORD, DIR_ARROW, programOf, gridOf, traceOf, resultOf, btn, tierButton, checkBtn, feedbackLive,
  cellAt, isLocked, waitQuestion, openSession, playSession, seedCode, storedCode,
} from './code-helpers.js';

async function a11y(page, where) {
  const r = await new AxeBuilder({ page }).analyze();
  expect(r.violations.filter((v) => ['serious', 'critical'].includes(v.impact)).map((v) => `${where}: ${v.id}`)).toEqual([]);
}
const SIZE = { 1: 5, 2: 6, 3: 7 };
const lowerLines = async (loc) => (await loc.innerText()).replace(/\r/g, '').split('\n').map((l) => l.trimEnd()).filter((l) => l !== '');
const posText = (p) => `row ${p.y + 1}, column ${p.x + 1}, facing ${DIR_WORD[p.dir]}`;
const OP_TEXT = { move: 'move', left: 'turn left', right: 'turn right' };

test('CQ-16: chưa đăng nhập thì /code nhắc chọn người chơi và có liên kết về /', async ({ page }) => {
  await mockApi(page);
  await page.goto('/code');
  await expect(page.getByText('Please choose your player first.')).toBeVisible();
  await expect(page.locator('a[href="/"]').first()).toBeVisible();
  await expect(tierButton(page, 1)).toHaveCount(0);
  await expect(programOf(page)).toHaveCount(0);
});

test('CQ-16: đã đăng nhập thì hiện 4 nút tầng kèm sao; mọi tầng bấm được, không còn Locked (OPN-02..03)', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  await page.goto('/code');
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

test('CQ-16: tầng đã mở kèm sao tốt nhất; bấm tầng thì bắt đầu phiên 5 câu của đúng tầng', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  await seedCode(page, KEN.id, { unlocked: 2, stars: [3, 1, 0] });
  await page.goto('/code');
  await expect(tierButton(page, 1)).toBeVisible();
  await expect(tierButton(page, 1)).toContainText('3 stars');
  await expect(tierButton(page, 2)).toContainText('1 star');
  await expect(tierButton(page, 2)).toBeEnabled();
  await expect(tierButton(page, 3)).toBeEnabled();
  await expect(tierButton(page, 3)).not.toContainText('Locked');
  await tierButton(page, 2).click();
  await waitQuestion(page, 1);
  await expect(gridOf(page).getByRole('button')).toHaveCount(SIZE[2] * SIZE[2]);
  await expect(page.getByText('Loop · 繰り返し')).toBeVisible();
});

test('CQ-17: URL có tier và seed thì bỏ qua màn chọn, kể cả tầng chưa mở; cùng seed thì cùng chương trình', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  const s = await openSession(page, 3, 5); // tầng 3 chưa mở
  await expect(tierButton(page, 1)).toHaveCount(0);
  await expect(gridOf(page).getByRole('button')).toHaveCount(49);
  expect(await lowerLines(programOf(page))).toEqual(s[0].lines);
  await page.goto(codeUrl(3, 5));
  await waitQuestion(page, 1);
  expect(await lowerLines(programOf(page))).toEqual(s[0].lines);
});

test('CQ-17: tier thiếu hay không hợp lệ thì hiện màn chọn tầng; seed thiếu hay sai thì vẫn chơi (ngẫu nhiên)', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  for (const q of ['seed=5', 'tier=0&seed=5', 'tier=5&seed=5', 'tier=abc&seed=5', 'tier=%3Cscript%3E&seed=5']) {
    await page.goto(`/code?${q}`);
    await expect(tierButton(page, 1), q).toBeVisible();
    await expect(programOf(page), q).toHaveCount(0);
  }
  for (const q of ['tier=1', 'tier=1&seed=abc', 'tier=1&seed=0', 'tier=1&seed=-3', 'tier=1&seed=2.5']) {
    await page.goto(`/code?${q}`);
    await waitQuestion(page, 1);
    await expect(gridOf(page).getByRole('button'), q).toHaveCount(25);
  }
});

test('CQ-17: chơi qua URL vẫn cập nhật tiến độ theo CQ-13 (đúng tầng cao nhất thì mở tầng, tầng khác chỉ cập nhật sao)', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  let s = await openSession(page, 1, 3);
  await playSession(page, s);
  await expect(resultOf(page)).toContainText('5 of 5 correct');
  await expect.poll(() => storedCode(page, KEN.id)).toEqual({ unlocked: 2, stars: [3, 0, 0, 0] });
  s = await openSession(page, 3, 4); // tầng 3 khi mới mở tới tầng 2: sao tăng, tầng đã mở không nhảy
  await playSession(page, s, { right: (i) => i !== 2 });
  await expect(resultOf(page)).toContainText('4 of 5 correct');
  await expect.poll(() => storedCode(page, KEN.id)).toEqual({ unlocked: 2, stars: [3, 0, 2, 0] });
});

test('CQ-18: màn câu hỏi có "Question N of 5", câu hỏi, chương trình đúng các dòng renderProgram và không có nút hay ô nhập bên trong', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  for (const tier of [1, 2, 3]) {
    const s = await openSession(page, tier, 7);
    await expect(page.getByText('Where does the robot end up?')).toBeVisible();
    expect(await lowerLines(programOf(page)), `tầng ${tier}`).toEqual(s[0].lines);
    await expect(programOf(page).locator('button, input, textarea, select, a, [role="button"]')).toHaveCount(0);
    expect(await programOf(page).evaluate((el) => getComputedStyle(el).fontFamily + ' ' + getComputedStyle(el).whiteSpace)).toMatch(/mono|pre/i);
  }
});

test('CQ-18: tầng 2 có dòng "Loop · 繰り返し", tầng 3 có "Condition · 条件分岐", tầng 1 không có dòng khái niệm', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  await openSession(page, 1, 7);
  await expect(page.getByText(/繰り返し|条件分岐|Loop ·|Condition ·/)).toHaveCount(0);
  await openSession(page, 2, 7);
  await expect(page.getByText('Loop · 繰り返し')).toBeVisible();
  await expect(page.getByText('条件分岐')).toHaveCount(0);
  await openSession(page, 3, 7);
  await expect(page.getByText('Condition · 条件分岐')).toBeVisible();
  await expect(page.getByText('繰り返し')).toHaveCount(0);
});

test('CQ-19: lưới size × size nút "Row R, column C"; ô xuất phát có robot start và mũi tên theo hướng; ô tường có ■ và aria-disabled', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  for (const tier of [1, 2, 3]) {
    const s = await openSession(page, tier, 9);
    const { puzzle } = s[0];
    const n = puzzle.size;
    await expect(gridOf(page).getByRole('button')).toHaveCount(n * n);
    const walls = new Set(puzzle.walls.map((w) => `${w.x},${w.y}`));
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        const cell = cellAt(page, x, y);
        await expect(cell, `tầng ${tier} (${x},${y})`).toHaveCount(1);
        const name = await accName(cell);
        const base = `Row ${y + 1}, column ${x + 1}`;
        const isStart = x === puzzle.start.x && y === puzzle.start.y;
        const isWall = walls.has(`${x},${y}`);
        if (isStart) {
          expect(name, `tầng ${tier} ô xuất phát`).toContain(`${base}, robot start, facing ${DIR_WORD[puzzle.start.dir]}`);
          expect(await cell.innerText()).toContain(DIR_ARROW[puzzle.start.dir]);
        } else if (isWall) {
          expect(name, `tầng ${tier} tường (${x},${y})`).toContain(`${base}, wall`);
          expect(await cell.innerText()).toContain('■');
          await expect(cell).toHaveAttribute('aria-disabled', 'true');
        } else {
          expect(name, `tầng ${tier} (${x},${y})`).toBe(base);
          await expect(cell).not.toHaveAttribute('aria-disabled', 'true');
        }
      }
    }
    if (puzzle.walls.length) {
      const w = puzzle.walls[0];
      await cellAt(page, w.x, w.y).click({ force: true });
      await expect(gridOf(page).locator('button[aria-pressed="true"]')).toHaveCount(0);
      await expect(checkBtn(page)).toBeDisabled();
    } else expect(tier).toBe(1);
  }
});

test('CQ-19: chọn một ô bằng chạm thì aria-pressed true, chỉ một ô được chọn, chọn ô khác thì đổi', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  const [q] = await openSession(page, 2, 9);
  const free = [];
  for (let y = 0; y < q.puzzle.size && free.length < 3; y++) for (let x = 0; x < q.puzzle.size && free.length < 3; x++) if (!q.puzzle.walls.some((w) => w.x === x && w.y === y)) free.push({ x, y });
  await expect(gridOf(page).locator('button[aria-pressed="true"]')).toHaveCount(0);
  await cellAt(page, free[0].x, free[0].y).click();
  await expect(cellAt(page, free[0].x, free[0].y)).toHaveAttribute('aria-pressed', 'true');
  await cellAt(page, free[1].x, free[1].y).click();
  await expect(cellAt(page, free[1].x, free[1].y)).toHaveAttribute('aria-pressed', 'true');
  await expect(cellAt(page, free[0].x, free[0].y)).not.toHaveAttribute('aria-pressed', 'true');
  await expect(gridOf(page).locator('button[aria-pressed="true"]')).toHaveCount(1);
});

test('CQ-19: chọn ô bằng Tab rồi Enter hoặc Space', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  const [q] = await openSession(page, 1, 9);
  const free = [];
  for (let y = 0; y < q.puzzle.size; y++) for (let x = 0; x < q.puzzle.size; x++) free.push({ x, y });
  for (const [cellPos, key] of [[free[1], 'Enter'], [free[2], 'Space']]) {
    const target = cellAt(page, cellPos.x, cellPos.y);
    for (let i = 0; i < 80 && !(await target.evaluate((el) => el === document.activeElement)); i++) await page.keyboard.press('Tab');
    await expect(target).toBeFocused();
    await page.keyboard.press(key);
    await expect(target).toHaveAttribute('aria-pressed', 'true');
  }
  await expect(gridOf(page).locator('button[aria-pressed="true"]')).toHaveCount(1);
});

test('CQ-20: "Check" bị disabled cho tới khi chọn ô; trả lời đúng thì "Correct ✓", giải thích, ô đúng có ✓, lưới khóa, hiện "Next"', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  const [q] = await openSession(page, 1, 12);
  await expect(checkBtn(page)).toBeDisabled();
  const f = q.result.final;
  await cellAt(page, f.x, f.y).click();
  await expect(checkBtn(page)).toBeEnabled();
  await checkBtn(page).click();
  await expect(feedbackLive(page)).toContainText('Correct ✓');
  await expect(feedbackLive(page)).toContainText(`The robot ends at row ${f.y + 1}, column ${f.x + 1}, facing ${DIR_WORD[f.dir]}.`);
  expect((await cellAt(page, f.x, f.y).innerText()) + (await accName(cellAt(page, f.x, f.y)))).toContain('✓');
  for (const b of await gridOf(page).getByRole('button').all()) expect(await isLocked(b)).toBe(true);
  await expect(btn(page, 'Next')).toBeVisible();
  expect(await page.locator('body').innerText()).not.toMatch(/Failed|Game over/i);
});

test('CQ-20: trả lời sai thì "Not quite ✗", ô đã chọn có ✗ và ô đúng có ✓ (không chỉ dựa vào màu); chỉ kiểm được một lần mỗi câu', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  const [q] = await openSession(page, 2, 12);
  const f = q.result.final;
  const s = q.puzzle.start;
  await cellAt(page, s.x, s.y).click();
  await checkBtn(page).click();
  await expect(feedbackLive(page)).toContainText('Not quite ✗');
  await expect(feedbackLive(page)).toContainText(`The robot ends at row ${f.y + 1}, column ${f.x + 1}, facing ${DIR_WORD[f.dir]}.`);
  expect((await cellAt(page, s.x, s.y).innerText()) + (await accName(cellAt(page, s.x, s.y)))).toContain('✗');
  expect((await cellAt(page, f.x, f.y).innerText()) + (await accName(cellAt(page, f.x, f.y)))).toContain('✓');
  for (const b of await gridOf(page).getByRole('button').all()) expect(await isLocked(b)).toBe(true);
  // Không đổi ý được: bấm ô đúng không đổi lựa chọn và không có lần kiểm thứ hai.
  await cellAt(page, f.x, f.y).click({ force: true });
  await expect(cellAt(page, s.x, s.y)).toHaveAttribute('aria-pressed', 'true');
  await expect(feedbackLive(page)).toContainText('Not quite ✗');
  const check = checkBtn(page);
  if ((await check.count()) > 0) expect(await isLocked(check.first())).toBe(true);
  await btn(page, 'Next').click();
  await waitQuestion(page, 2);
  await expect(feedbackLive(page)).toHaveCount(0);
  await expect(checkBtn(page)).toBeDisabled();
});

test('CQ-20: câu cuối có nút "Finish" thay cho "Next"', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  const s = await openSession(page, 1, 12);
  await playSession(page, s.slice(0), { right: () => true, afterCheck: async ({ n }) => { if (n === 5) await expect(btn(page, 'Finish')).toBeVisible(); } });
  await expect(resultOf(page)).toBeVisible();
});

test('CQ-21: trước khi kiểm chưa có trace; sau khi kiểm "Step" hiện từng bước khớp path: "Step k of K", dòng lệnh, vị trí, robot trên lưới; bước cuối disabled và "Done"', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  const [q] = await openSession(page, 3, 15);
  await expect(traceOf(page)).toHaveCount(0);
  await cellAt(page, q.puzzle.start.x, q.puzzle.start.y).click();
  await checkBtn(page).click();
  await expect(traceOf(page)).toBeVisible();
  const step = traceOf(page).getByRole('button', { name: 'Step', exact: true });
  await expect(step).toBeEnabled();
  const K = q.result.steps;
  expect(K).toBeGreaterThanOrEqual(2);
  const { path } = q.result;
  for (let k = 1; k <= K; k++) {
    await step.click();
    const trace = traceOf(page);
    await expect(trace, `bước ${k}`).toContainText(`Step ${k} of ${K}`);
    await expect(trace, `bước ${k}`).toContainText(posText(path[k]));
    const text = await trace.innerText();
    const op = OP_TEXT[path[k].op];
    expect(text, `bước ${k}: dòng lệnh ${op}`).toContain(op);
    for (const other of ['turn left', 'turn right'].filter((o) => o !== op)) expect(text, `bước ${k}: không phải ${other}`).not.toContain(other);
    expect(await cellAt(page, path[k].x, path[k].y).innerText(), `bước ${k}: robot ở ô`).toContain(DIR_ARROW[path[k].dir]);
    if (k < K) {
      await expect(step).toBeEnabled();
      await expect(trace).not.toContainText('Done');
    }
  }
  await expect(step).toBeDisabled();
  await expect(traceOf(page)).toContainText('Done');
  await expect(traceOf(page)).toContainText(`Step ${K} of ${K}`);
});

test('CQ-21: bỏ qua trace (không bấm Step) vẫn sang câu kế bằng "Next"', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  const [q] = await openSession(page, 1, 15);
  await cellAt(page, q.result.final.x, q.result.final.y).click();
  await checkBtn(page).click();
  await expect(traceOf(page)).toBeVisible();
  await btn(page, 'Next').click();
  await waitQuestion(page, 2);
  await expect(traceOf(page)).toHaveCount(0);
});

test('CQ-22: 5 đúng thì "5 of 5 correct", "3 stars", không hiện "unlocked", có "Choose tier" và "Play again"', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  const s = await openSession(page, 1, 20);
  await playSession(page, s);
  const r = resultOf(page);
  await expect(r).toContainText('5 of 5 correct');
  await expect(r).toContainText('3 stars');
  await expect(page.getByText(/unlocked/i)).toHaveCount(0);
  await expect(btn(page, 'Choose tier')).toBeVisible();
  await expect(btn(page, 'Play again')).toBeVisible();
  await expect.poll(() => storedCode(page, KEN.id)).toEqual({ unlocked: 2, stars: [3, 0, 0, 0] });
  await btn(page, 'Choose tier').click();
  await expect(tierButton(page, 2)).toBeEnabled();
  await expect(tierButton(page, 1)).toContainText('3 stars');
});

test('CQ-22: 4 câu đúng thì "4 of 5 correct", "2 stars" và mở tầng', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  const s = await openSession(page, 1, 21);
  await playSession(page, s, { right: (i) => i !== 1 });
  await expect(resultOf(page)).toContainText('4 of 5 correct');
  await expect(resultOf(page)).toContainText('2 stars');
  await expect(page.getByText(/unlocked/i)).toHaveCount(0);
  await expect.poll(() => storedCode(page, KEN.id)).toEqual({ unlocked: 2, stars: [2, 0, 0, 0] });
});

test('CQ-22: đúng 3 câu thì "3 of 5 correct", "1 star" và mở tầng; chơi lại tầng đã mở thì không mở thêm', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  let s = await openSession(page, 1, 22);
  await playSession(page, s, { right: (i) => i < 3 });
  await expect(resultOf(page)).toContainText('3 of 5 correct');
  await expect(resultOf(page)).toContainText('1 star');
  await expect(page.getByText(/unlocked/i)).toHaveCount(0);
  s = await openSession(page, 1, 23);
  await playSession(page, s);
  await expect(resultOf(page)).toContainText('5 of 5 correct');
  await expect(resultOf(page)).not.toContainText('unlocked'); // tầng 1 không còn là tầng cao nhất đã mở
  await expect.poll(() => storedCode(page, KEN.id)).toEqual({ unlocked: 2, stars: [3, 0, 0, 0] });
});

test('CQ-22: dưới 3 câu đúng thì 0 sao, có lời động viên, không có Failed hay Game over, không mở tầng, chơi lại được', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  const s = await openSession(page, 2, 23);
  await playSession(page, s, { right: (i) => i < 2 });
  const r = resultOf(page);
  await expect(r).toContainText('2 of 5 correct');
  await expect(r).toContainText('0 stars');
  const text = await r.innerText();
  expect(text).not.toMatch(/Failed|Game over/i);
  expect(text).not.toContain('unlocked');
  const rest = text.replace(/\d+ of 5 correct|\d+ stars?|Play again|Choose tier/g, '').replace(/[^A-Za-z]/g, '');
  expect(rest.length, `lời động viên trong: ${text}`).toBeGreaterThanOrEqual(8);
  expect([null, { unlocked: 1, stars: [0, 0, 0, 0] }]).toContainEqual(await storedCode(page, KEN.id));
  await btn(page, 'Play again').click();
  await waitQuestion(page, 1);
  await expect(page.getByText('Loop · 繰り返し')).toBeVisible(); // vẫn cùng tầng
});

test('CQ-23: một phiên gửi đúng 5 kết quả, đúng trường CQ-15, không mã hồ sơ, không chữ của chương trình', async ({ page }) => {
  const state = await mockApi(page, { loggedIn: true });
  const s = await openSession(page, 3, 31);
  const log = await playSession(page, s, { right: (i) => i % 2 === 0 });
  await expect(resultOf(page)).toContainText('3 of 5 correct');
  await expect.poll(() => state.attempts.flatMap((b) => b.attempts).length).toBeGreaterThanOrEqual(5);
  await page.waitForTimeout(500);
  const all = state.attempts.flatMap((b) => b.attempts);
  expect(all).toHaveLength(5);
  for (const b of state.attempts) expect(b.attempts.length).toBeLessThanOrEqual(20);
  all.forEach((a, i) => {
    expect(Object.keys(a).sort(), `kết quả ${i}`).toEqual(['answer', 'correct', 'error_code', 'game', 'hint_used', 'params', 'skill', 'step', 'template', 'tier', 'time_ms']);
    expect(a).toMatchObject({
      game: 'code',
      skill: 'code.cond',
      template: 'code.t3',
      tier: 3,
      params: { x: log[i].x, y: log[i].y, n: i + 1 },
      answer: `${log[i].x},${log[i].y}`,
      correct: log[i].ok,
      error_code: null,
      step: null,
      hint_used: false,
    });
    expect(Object.keys(a.params).sort()).toEqual(['n', 'x', 'y']);
    expect(Number.isInteger(a.time_ms) && a.time_ms >= 0 && a.time_ms <= 3600000).toBe(true);
  });
  // Sửa 12/2026 (SAV-12): id ngoài cùng chỉ để máy chủ nhận ra đã đổi bé; từng kết quả không chứa mã hồ sơ.
  for (const b of state.attempts) {
    expect(Object.keys(b).sort()).toEqual(['attempts', 'id', 'ids']);
    expect(b.id).toBe(KEN.id);
  }
  const sent = JSON.stringify(state.attempts.map((b) => b.attempts));
  expect(sent).not.toMatch(/profile/i);
  expect(sent).not.toContain(KEN.id);
  for (const q of s) for (const line of q.lines.filter((l) => /[a-z]/.test(l))) expect(sent.includes(line.trim()), line).toBe(false);
});

test('CQ-23: skill theo tầng: tầng 1 là code.basic, tầng 2 là code.loop', async ({ page }) => {
  const state = await mockApi(page, { loggedIn: true });
  for (const [tier, skill] of [[1, 'code.basic'], [2, 'code.loop']]) {
    const s = await openSession(page, tier, 40 + tier);
    await playSession(page, s);
    await expect(resultOf(page)).toBeVisible();
    await expect.poll(() => state.attempts.flatMap((b) => b.attempts).filter((a) => a.skill === skill).length).toBe(5);
  }
  expect(state.attempts.flatMap((b) => b.attempts)).toHaveLength(10);
});

test('CQ-24: /code không gọi ngoài /api/*, không liên kết ra ngoài, không lỗi trợ năng nghiêm trọng ở mọi màn', async ({ page, external, baseURL }) => {
  await mockApi(page, { loggedIn: true });
  const requests = [];
  page.on('request', (r) => requests.push(r.url()));
  await page.goto('/code');
  await expect(tierButton(page, 1)).toBeVisible();
  await a11y(page, 'màn chọn tầng');
  const s = await openSession(page, 3, 3);
  await a11y(page, 'màn câu hỏi');
  await playSession(page, s, {
    right: () => false,
    afterCheck: async ({ n }) => {
      if (n !== 1) return;
      await traceOf(page).getByRole('button', { name: 'Step', exact: true }).click();
      await a11y(page, 'sau khi kiểm tra có trace');
    },
  });
  await expect(resultOf(page)).toBeVisible();
  await a11y(page, 'màn kết thúc');
  const hrefs = await page.locator('a[href]').evaluateAll((as) => as.map((a) => a.getAttribute('href')));
  expect(hrefs.filter((h) => !/^\/(?!\/)|^#/.test(h))).toEqual([]);
  expect(external).toEqual([]);
  const origin = new URL(baseURL).origin;
  expect(requests.filter((u) => new URL(u).origin !== origin)).toEqual([]);
});

test('CQ-25: điện thoại 360 px, lưới 7×7 tầng 3 vừa chiều ngang, ô và các nút Check, Step, Next cao rộng ít nhất 44 px', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  await page.setViewportSize({ width: 360, height: 740 });
  const [q] = await openSession(page, 3, 6);
  await expect(gridOf(page).getByRole('button')).toHaveCount(49);
  const check = async (where) => {
    expect(await hasHScroll(page), `cuộn ngang ${where}`).toBe(false);
    expect(await smallButtons(page), `nút nhỏ ${where}`).toEqual([]);
  };
  await check('lúc mới vào');
  const g = await gridOf(page).boundingBox();
  expect(g.x).toBeGreaterThanOrEqual(0);
  expect(g.x + g.width).toBeLessThanOrEqual(360 + 0.5);
  await cellAt(page, q.puzzle.start.x, q.puzzle.start.y).click();
  const big = async (b, name) => {
    const r = await b.boundingBox();
    expect(r.width, `${name} rộng`).toBeGreaterThanOrEqual(43.5);
    expect(r.height, `${name} cao`).toBeGreaterThanOrEqual(43.5);
  };
  await check('sau khi chọn ô');
  await big(checkBtn(page), 'Check');
  await checkBtn(page).click();
  await expect(traceOf(page)).toBeVisible();
  await check('sau khi kiểm tra');
  await big(traceOf(page).getByRole('button', { name: 'Step', exact: true }), 'Step');
  await big(btn(page, 'Next'), 'Next');
  await traceOf(page).getByRole('button', { name: 'Step', exact: true }).click();
  await check('sau khi bấm Step');
});

test('CQ-26: sau khi kiểm hiện khối Walkthrough liệt kê đủ mọi bước (không cần bấm Step), ở cả câu đúng lẫn sai; trước khi kiểm thì chưa có', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  const s = await openSession(page, 3, 777);
  const steps = page.getByTestId('code-steps');
  await expect(steps).toHaveCount(0);
  const q = s[0];
  await cellAt(page, q.puzzle.start.x, q.puzzle.start.y).click(); // chọn sai (ô xuất phát)
  await checkBtn(page).click();
  await expect(feedbackLive(page)).toContainText(/Correct ✓|Not quite ✗/);
  await expect(steps).toBeVisible();
  const items = steps.getByRole('listitem');
  const { path, final } = q.result;
  await expect(items).toHaveCount(path.length - 1);
  await expect(steps).toContainText(`Start: ${posText(q.puzzle.start)}`);
  await expect(steps).toContainText(`Ends at ${posText(final)}`);
  for (let k = 1; k < path.length; k++) {
    const a = path[k - 1];
    const b = path[k];
    const blocked = b.op === 'move' && a.x === b.x && a.y === b.y;
    await expect(items.nth(k - 1)).toHaveText(blocked ? `move: blocked, stays at ${posText(b)}` : `${OP_TEXT[b.op]}: ${posText(b)}`);
  }
  // không nằm trong vùng aria-live của kết quả
  await expect(feedbackLive(page).getByTestId('code-steps')).toHaveCount(0);
  // câu đúng cũng có
  await btn(page, 'Next').click();
  await waitQuestion(page, 2);
  await cellAt(page, s[1].result.final.x, s[1].result.final.y).click();
  await checkBtn(page).click();
  await expect(feedbackLive(page)).toContainText('Correct ✓');
  await expect(page.getByTestId('code-steps').getByRole('listitem')).toHaveCount(s[1].result.path.length - 1);
});
