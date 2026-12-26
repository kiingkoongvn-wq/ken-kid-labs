// EXP-33, 35..39 cho Code Quest tầng 4 "Tier 4 · Expert" (specs/expert-tier.md), trên bản build, /api/* giả lập.
// Hợp đồng giao diện: như code-helpers.js, thêm nút "Tier 4 · Expert", dòng khái niệm "Expert · 達人", lưới 7×7,
// thông báo "Tier 4 unlocked", khóa localStorage kl_code_<id> = { unlocked: 1–4, stars: [s1, s2, s3, s4] }.
import { test, expect } from './fixtures.js';
import AxeBuilder from '@axe-core/playwright';
import { mockApi, KEN } from './api-mock.js';
import { smallButtons, hasHScroll } from './science-helpers.js';
import {
  codeUrl, programOf, gridOf, traceOf, resultOf, btn, tierButton, checkBtn, feedbackLive,
  cellAt, waitQuestion, openSession, playSession, seedCode, storedCode,
} from './code-helpers.js';

async function a11y(page, where) {
  const r = await new AxeBuilder({ page }).analyze();
  expect(r.violations.filter((v) => ['serious', 'critical'].includes(v.impact)).map((v) => `${where}: ${v.id}`)).toEqual([]);
}
const KEY = `kl_code_${KEN.id}`;
const lowerLines = async (loc) => (await loc.innerText()).replace(/\r/g, '').split('\n').map((l) => l.trimEnd()).filter((l) => l !== '');
const STARS = /Stars: (\d)/;

test('EXP-33: /code hiện 4 nút Tier 1 · Basic, Tier 2 · Loop, Tier 3 · Condition, Tier 4 · Expert kèm sao; Tier 4 bấm được ngay, không Locked', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  await page.goto('/code');
  await expect(tierButton(page, 1)).toBeVisible();
  for (const n of [1, 2, 3, 4]) await expect(tierButton(page, n), `Tier ${n}`).toHaveCount(1);
  await expect(tierButton(page, 1)).toContainText('0 stars');
  for (const n of [2, 3, 4]) {
    await expect(tierButton(page, n)).toBeEnabled();
    await expect(tierButton(page, n)).not.toContainText('Locked');
  }
  await expect(tierButton(page, 4)).toContainText(/stars?/);
});

test('EXP-33: phiên tầng 3 đúng ≥ 3 câu khi tầng 3 là tầng cao nhất đã mở thì không hiện "unlocked", Tier 4 bấm được và bắt đầu phiên lưới 7×7 kèm "Expert · 達人"', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  await seedCode(page, KEN.id, { unlocked: 3, stars: [3, 2, 0, 0] });
  const s = await openSession(page, 3, 5);
  await playSession(page, s, { right: (i) => i < 3 });
  await expect(resultOf(page)).toContainText('3 of 5 correct');
  await expect(resultOf(page)).not.toContainText('unlocked');
  await expect.poll(() => storedCode(page, KEN.id)).toEqual({ unlocked: 4, stars: [3, 2, 1, 0] });
  await btn(page, 'Choose tier').click();
  await expect(tierButton(page, 4)).toBeEnabled();
  await expect(tierButton(page, 4)).not.toContainText('Locked');
  await expect(tierButton(page, 4)).toContainText('0 stars');
  await tierButton(page, 4).click();
  await waitQuestion(page, 1);
  await expect(gridOf(page).getByRole('button')).toHaveCount(49);
  await expect(page.getByText('Expert · 達人')).toBeVisible();
});

test('EXP-33: dưới 3 câu đúng ở tầng 3, hoặc chơi tầng thấp hơn tầng cao nhất đã mở, thì không mở Tier 4', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  await seedCode(page, KEN.id, { unlocked: 3, stars: [3, 2, 0, 0] });
  let s = await openSession(page, 3, 6);
  await playSession(page, s, { right: (i) => i < 2 });
  await expect(resultOf(page)).toContainText('2 of 5 correct');
  await expect(resultOf(page)).not.toContainText('unlocked');
  expect((await storedCode(page, KEN.id)).unlocked).toBe(3);
  s = await openSession(page, 2, 6);
  await playSession(page, s);
  await expect(resultOf(page)).toContainText('5 of 5 correct');
  await expect(resultOf(page)).not.toContainText('unlocked');
  expect((await storedCode(page, KEN.id)).unlocked).toBe(3);
});

test('EXP-33: /code?tier=4&seed=N chơi phiên tầng 4 kể cả khi chưa mở, cùng seed cùng chương trình; tier=5 hiện màn chọn tầng', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  const s = await openSession(page, 4, 7);
  await expect(tierButton(page, 1)).toHaveCount(0);
  await expect(gridOf(page).getByRole('button')).toHaveCount(49);
  const lines = await lowerLines(programOf(page));
  expect(lines).toEqual(s[0].lines);
  expect(lines.length).toBeGreaterThanOrEqual(5);
  expect(lines.some((l) => /^\s+\S/.test(l)), 'có dòng thụt lề').toBe(true);
  await page.goto(codeUrl(4, 7));
  await waitQuestion(page, 1);
  expect(await lowerLines(programOf(page))).toEqual(s[0].lines);
  for (const q of ['tier=5&seed=5', 'tier=0&seed=5', 'tier=04&seed=5']) {
    await page.goto(`/code?${q}`);
    await expect(tierButton(page, 1), q).toBeVisible();
    await expect(programOf(page), q).toHaveCount(0);
  }
  for (const q of ['tier=4', 'tier=4&seed=abc', 'tier=4&seed=0']) {
    await page.goto(`/code?${q}`);
    await waitQuestion(page, 1);
    await expect(gridOf(page).getByRole('button'), q).toHaveCount(49);
  }
});

test('EXP-33: màn câu hỏi tầng 4 có dòng khái niệm, chương trình đúng renderProgram (không nút bên trong), Check/Next/Trace hoạt động như CQ-19..CQ-22', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  const s = await openSession(page, 4, 9);
  await expect(page.getByText('Expert · 達人')).toBeVisible();
  await expect(page.getByText('Where does the robot end up?')).toBeVisible();
  expect(await lowerLines(programOf(page))).toEqual(s[0].lines);
  await expect(programOf(page).locator('button, input, textarea, select, a, [role="button"]')).toHaveCount(0);
  await expect(checkBtn(page)).toBeDisabled();
  const q = s[0];
  const start = q.puzzle.start;
  await cellAt(page, start.x, start.y).click();
  await expect(checkBtn(page)).toBeEnabled();
  await checkBtn(page).click();
  await expect(traceOf(page)).toBeVisible();
  const step = traceOf(page).getByRole('button', { name: 'Step', exact: true });
  const K = q.result.steps;
  expect(K).toBeGreaterThanOrEqual(5);
  for (let k = 1; k <= K; k++) {
    await step.click();
    await expect(traceOf(page), `bước ${k}`).toContainText(`Step ${k} of ${K}`);
  }
  await expect(step).toBeDisabled();
  await expect(traceOf(page)).toContainText('Done');
  await btn(page, 'Next').click();
  await waitQuestion(page, 2);
  await expect(traceOf(page)).toHaveCount(0);
});

test('EXP-35: hồ sơ cũ Code { unlocked: 3, stars: [3, 2, 1] } hiện đúng sao, Tier 1–3 mở như trước, Tier 4 mở sẵn; chơi lại tầng 3 đạt ngưỡng thì mở Tier 4 mà sao cũ không mất', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  await seedCode(page, KEN.id, { unlocked: 3, stars: [3, 2, 1] });
  await page.goto('/code');
  await expect(tierButton(page, 1)).toContainText('3 stars');
  await expect(tierButton(page, 2)).toContainText('2 stars');
  await expect(tierButton(page, 3)).toContainText(/(?<!\d)1 star(?!s)/);
  for (const n of [1, 2, 3]) await expect(tierButton(page, n)).toBeEnabled();
  await expect(tierButton(page, 4)).toBeEnabled();
  await expect(tierButton(page, 4)).not.toContainText('Locked');
  const s = await openSession(page, 3, 12);
  await playSession(page, s);
  await expect(resultOf(page)).not.toContainText('unlocked');
  await expect.poll(() => storedCode(page, KEN.id)).toEqual({ unlocked: 4, stars: [3, 2, 3, 0] });
});

test('EXP-35: dữ liệu bị sửa bậy (không phải JSON, unlocked 99, stars 5 phần tử, sao −1) thì /code vẫn hiện bình thường: chỉ Tier 1 mở, 0 sao, không lỗi console', async ({ page, consoleErrors }) => {
  await mockApi(page, { loggedIn: true });
  await page.goto('/code');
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
});

test('EXP-36: điện thoại 360 px: màn chọn tầng bốn nút (tầng cao nhất mở sẵn) không cuộn ngang, ≥ 44 px; phiên tầng 4 (lưới 7×7) không cuộn ngang, mọi ô, Check, Step, Next ≥ 44 px', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto('/code');
  await expect(tierButton(page, 4)).toBeVisible();
  expect(await hasHScroll(page), 'cuộn ngang ở màn chọn').toBe(false);
  expect(await smallButtons(page), 'nút nhỏ ở màn chọn').toEqual([]);
  const r4 = await tierButton(page, 4).boundingBox();
  expect(r4.width).toBeGreaterThanOrEqual(43.5);
  expect(r4.height).toBeGreaterThanOrEqual(43.5);
  expect(r4.x + r4.width).toBeLessThanOrEqual(360 + 0.5);
  const s = await openSession(page, 4, 9);
  const check = async (where) => {
    expect(await hasHScroll(page), `cuộn ngang ${where}`).toBe(false);
    expect(await smallButtons(page), `nút nhỏ ${where}`).toEqual([]);
  };
  await check('lúc mới vào');
  const f = s[0].puzzle.start;
  await cellAt(page, f.x, f.y).click();
  await check('khi đã chọn ô');
  await checkBtn(page).click();
  await expect(traceOf(page)).toBeVisible();
  await check('sau khi kiểm (có Step)');
  for (const b of [checkBtn(page), traceOf(page).getByRole('button', { name: 'Step', exact: true }), btn(page, 'Next')]) {
    if ((await b.count()) === 0) continue;
    const r = await b.first().boundingBox();
    expect(r.width, 'rộng').toBeGreaterThanOrEqual(43.5);
    expect(r.height, 'cao').toBeGreaterThanOrEqual(43.5);
  }
  await traceOf(page).getByRole('button', { name: 'Step', exact: true }).click();
  await check('sau một bước Step');
});

test('EXP-37: axe không có lỗi serious/critical ở màn chọn (Tier 4 mở sẵn và đã mở), màn câu hỏi tầng 4, sau khi kiểm, màn kết thúc; chỉ gọi /api/*, không liên kết ra ngoài', async ({ page, external, baseURL }) => {
  await mockApi(page, { loggedIn: true });
  const requests = [];
  page.on('request', (r) => requests.push(r.url()));
  await page.goto('/code');
  await expect(tierButton(page, 4)).toBeEnabled();
  await expect(tierButton(page, 4)).not.toContainText('Locked');
  await a11y(page, 'chọn tầng, Tier 4 khóa');
  await page.evaluate(([k, v]) => localStorage.setItem(k, v), [KEY, JSON.stringify({ unlocked: 4, stars: [3, 3, 3, 0] })]);
  await page.reload();
  await expect(tierButton(page, 4)).toBeEnabled();
  await a11y(page, 'chọn tầng, Tier 4 đã mở');
  const s = await openSession(page, 4, 3);
  await a11y(page, 'màn câu hỏi tầng 4');
  await playSession(page, s, {
    right: () => false,
    afterCheck: async ({ n }) => {
      if (n !== 1) return;
      await traceOf(page).getByRole('button', { name: 'Step', exact: true }).click();
      await a11y(page, 'sau khi kiểm có trace');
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

test('EXP-38: xong phiên Code tầng 4 thì có celebration (Pip cheer, 50 points, "Stars: 3"); code-result vẫn đủ chữ và nút; nhân vật Pip hiện ở màn câu hỏi tầng 4', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  const s = await openSession(page, 4, 11);
  await expect(page.getByTestId('companion')).toHaveCount(1);
  await expect(page.getByTestId('companion')).toHaveAttribute('data-companion', 'pip');
  await playSession(page, s);
  await expect(resultOf(page)).toContainText('5 of 5 correct');
  await expect(resultOf(page)).toContainText('3 stars');
  await expect(btn(page, 'Choose tier')).toBeVisible();
  await expect(btn(page, 'Play again')).toBeVisible();
  const cel = page.getByTestId('celebration');
  await expect(cel).toBeVisible();
  await expect(cel.getByTestId('companion')).toHaveAttribute('data-expression', 'cheer');
  await expect(cel.getByTestId('companion')).toHaveAttribute('data-companion', 'pip');
  await expect(page.getByTestId('celebration-score')).toHaveText(/^50 points$/);
  expect(Number(STARS.exec(await cel.innerText())[1])).toBe(3);
});

test('EXP-38: không hiện "unlocked" nhưng vẫn có code-result cùng màn chúc mừng khi đủ điều kiện mở Tier 4', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  await seedCode(page, KEN.id, { unlocked: 3, stars: [3, 3, 0, 0] });
  const s = await openSession(page, 3, 14);
  await playSession(page, s, { right: (i) => i < 4 });
  await expect(resultOf(page)).not.toContainText('unlocked');
  await expect(page.getByTestId('celebration')).toBeVisible();
  await expect(page.getByTestId('celebration-score')).toHaveText(/^40 points$/);
});

test('EXP-39: một phiên Code tầng 4 gửi đúng 5 kết quả: skill code.expert, template code.t4, tier 4, params { x, y, n }; không mã hồ sơ, không chữ chương trình', async ({ page }) => {
  const state = await mockApi(page, { loggedIn: true });
  const s = await openSession(page, 4, 31);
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
      skill: 'code.expert',
      template: 'code.t4',
      tier: 4,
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
  expect(typeof feedbackLive).toBe('function');
});
