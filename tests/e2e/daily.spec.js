// DLY-13..19: Daily Challenge trên bản build, /api/* được giả lập.
// Hợp đồng giao diện (query string, data-testid, tên nút, khóa localStorage): xem đầu file daily-helpers.js.
// Đáp án đúng của câu toán và dãy số không tính lại ở test: lượt chơi thứ nhất trả lời sai để đọc "Answer: <số>",
// lượt thứ hai (xóa localStorage, cùng ngày nên cùng đề) nhập đúng các số đã đọc.
import { test, expect } from './fixtures.js';
import AxeBuilder from '@axe-core/playwright';
import { mockApi, KEN, AYA } from './api-mock.js';
import { content, choicesOf, liveFeedback, smallButtons, hasHScroll } from './science-helpers.js';
import { DATE, startButton, submitButton, dailyHeader, resultOf, tokyo, seedDaily, playDaily, findScience } from './daily-helpers.js';

const KEY = `kl_daily_${KEN.id}`;
const stored = (page) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? 'null'), KEY);
const clearAll = (page) => page.evaluate(() => localStorage.clear());

async function a11y(page, where) {
  const r = await new AxeBuilder({ page }).analyze();
  expect(r.violations.filter((v) => ['serious', 'critical'].includes(v.impact)).map((v) => `${where}: ${v.id}`)).toEqual([]);
}
// Chơi một lượt sai để học đáp số, rồi xóa dữ liệu máy và mở lại: trả về đáp số đúng cho câu 1, 3, 5.
async function learnAnswers(page, date = DATE) {
  await page.goto(`/daily?date=${date}`);
  const first = await playDaily(page);
  await expect(resultOf(page)).toBeVisible();
  expect(Object.keys(first.learned).map(Number).sort()).toEqual([1, 3, 5]);
  await clearAll(page);
  await page.goto(`/daily?date=${date}`);
  return first;
}

test('DLY-13: chưa đăng nhập thì /daily nhắc chọn người chơi và có liên kết về /', async ({ page }) => {
  await mockApi(page);
  await page.goto('/daily');
  await expect(page.getByText('Please choose your player first.')).toBeVisible();
  await expect(page.locator('a[href="/"]').first()).toBeVisible();
  await expect(startButton(page)).toHaveCount(0);
});

test('DLY-13: đã đăng nhập, chưa chơi hôm nay thì hiện Start và "5 questions"; bấm thì hiện từng câu "Question N of 5"', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  await page.goto(`/daily?date=${DATE}`);
  await expect(startButton(page)).toBeVisible();
  await expect(page.getByText('5 questions')).toBeVisible();
  await expect(dailyHeader(page, 1)).toHaveCount(0);
  await startButton(page).click();
  await expect(dailyHeader(page, 1)).toBeVisible();
  await expect(page.getByText(/\bQuestion 2 of 5\b/)).toHaveCount(0); // từng câu một
  await expect(page.getByTestId('keypad').or(choicesOf(page).first()).first()).toBeVisible();
});

test('DLY-14: thứ tự câu toán, khoa học, toán, khoa học, dãy số; câu số dùng Keypad và Submit, câu khoa học dùng nút lựa chọn', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  await page.goto(`/daily?date=${DATE}`);
  const seen = [];
  const out = await playDaily(page, {
    hooks: {
      before: async ({ n, type }) => {
        seen.push(type);
        if (type === 'number') {
          await expect(page.getByTestId('keypad')).toBeVisible();
          await expect(submitButton(page)).toBeVisible();
          await expect(page.getByTestId('science-choices')).toHaveCount(0);
          await expect(page.getByTestId('keypad').getByRole('button', { name: /negative/ })).toBeVisible(); // số nguyên có dấu âm
        } else {
          await expect(page.getByTestId('keypad')).toHaveCount(0);
          expect(await choicesOf(page).count()).toBeGreaterThanOrEqual(3);
        }
      },
    },
  });
  expect(seen).toEqual(['number', 'science', 'number', 'science', 'number']);
  expect(out.picks.map((p) => p.n)).toEqual([2, 4]);
  expect(out.picks[0].topic).not.toBe(out.picks[1].topic); // hai chủ đề khác nhau (DLY-05)
});

test('DLY-14: sai thì "Not quite ✗" kèm đáp án đúng; câu dãy số có thêm giải thích; câu khoa học có explanation và dấu ✓; có Next, câu 5 là Finish; không làm lại', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  await page.goto(`/daily?date=${DATE}`);
  await playDaily(page, {
    hooks: {
      after: async ({ n, type, feedback }) => {
        expect(feedback, `câu ${n}`).toContain('Not quite ✗');
        if (type === 'number') {
          expect(feedback).toMatch(/Answer:\s*[-−]?\d+/);
          if (n === 5) {
            const rest = feedback.replace('Not quite ✗', '').replace(/Answer:\s*[-−]?\d+/, '').replace(/[^A-Za-z]/g, '');
            expect(rest.length, `câu dãy số cần giải thích: ${feedback}`).toBeGreaterThanOrEqual(8);
          }
          // Không có lượt làm lại: không còn nút Submit dùng được.
          if (await submitButton(page).count()) await expect(submitButton(page)).toBeDisabled();
        } else {
          const { item } = findScience((await page.getByTestId('daily-question').innerText()).trim());
          expect(feedback).toContain(item.explanation);
          const choices = choicesOf(page);
          await expect(choices.filter({ hasText: '✓' })).toHaveCount(1);
          await expect(choices.filter({ hasText: '✓' })).toContainText(item.choices[item.answer]);
          await expect(choices.filter({ hasText: '✗' })).toHaveCount(1);
          for (let i = 0; i < (await choices.count()); i++) {
            const b = choices.nth(i);
            expect((await b.isEnabled()) && (await b.getAttribute('aria-disabled')) !== 'true', `lựa chọn ${i} phải khóa`).toBe(false);
          }
        }
        await expect(page.getByRole('button', { name: n === 5 ? 'Finish' : 'Next', exact: true })).toBeVisible();
        await expect(page.getByRole('button', { name: n === 5 ? 'Next' : 'Finish', exact: true })).toHaveCount(0);
      },
    },
  });
});

test('DLY-14: trả lời đúng thì "Correct ✓" ở cả ba loại câu', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  const first = await learnAnswers(page);
  await playDaily(page, { numbers: first.learned }); // playDaily đã kiểm "Correct ✓" ở từng câu
  await expect(resultOf(page)).toContainText('5 of 5 correct');
});

test('DLY-15: sai hết thì "0 of 5 correct", "0 stars" kèm lời động viên, Streak 1 day, Come back tomorrow, không có chơi lại; lưu theo DLY-09', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  await page.goto(`/daily?date=${DATE}`);
  await playDaily(page);
  const r = resultOf(page);
  await expect(r).toContainText('0 of 5 correct');
  await expect(r).toContainText(/\b0 stars\b/);
  await expect(r).toContainText(/Streak: 1 day\b/);
  await expect(r).toContainText('Come back tomorrow');
  const text = await r.innerText();
  expect(text).not.toMatch(/Failed|Game over/i);
  const rest = text.replace(/\d+ of 5 correct|\d+ stars?|Streak: \d+ days?|Come back tomorrow/g, '').replace(/[^A-Za-z]/g, '');
  expect(rest.length, `lời động viên trong: ${text}`).toBeGreaterThanOrEqual(8);
  await expect(page.getByRole('button', { name: /play again|try again|again/i })).toHaveCount(0);
  await expect(startButton(page)).toHaveCount(0);
  expect(await stored(page)).toEqual({ lastDate: DATE, streak: 1, best: 1, correct: 0, stars: 0 });
});

test('DLY-15: đúng hết thì "5 of 5 correct", "3 stars"; chơi ngày liền sau ngày trước thì chuỗi tăng và kỷ lục giữ', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  const first = await learnAnswers(page);
  await seedDaily(page, KEN.id, { lastDate: '2026-03-03', streak: 4, best: 7, correct: 3, stars: 1 });
  await page.reload();
  await playDaily(page, { numbers: first.learned });
  const r = resultOf(page);
  await expect(r).toContainText('5 of 5 correct');
  await expect(r).toContainText(/\b3 stars\b/);
  await expect(r).toContainText(/Streak: 5 days\b/);
  await expect(r).toContainText('Come back tomorrow');
  expect(await stored(page)).toEqual({ lastDate: DATE, streak: 5, best: 7, correct: 5, stars: 3 });
});

test('DLY-15: bỏ lỡ một ngày thì chuỗi về 1, kỷ lục giữ nguyên', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  await seedDaily(page, KEN.id, { lastDate: '2026-03-01', streak: 6, best: 9, correct: 5, stars: 3 });
  await page.goto(`/daily?date=${DATE}`);
  await playDaily(page);
  await expect(resultOf(page)).toContainText(/Streak: 1 day\b/);
  expect(await stored(page)).toMatchObject({ lastDate: DATE, streak: 1, best: 9 });
});

test('DLY-16: đã chơi hôm nay thì mở lại (kể cả tải lại) hiện ngay kết quả đã lưu, không có Start hay câu hỏi', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  await seedDaily(page, KEN.id, { lastDate: DATE, streak: 3, best: 5, correct: 4, stars: 2 });
  for (const go of [() => page.goto(`/daily?date=${DATE}`), () => page.reload()]) {
    await go();
    const r = resultOf(page);
    await expect(r).toBeVisible();
    await expect(r).toContainText('4 of 5 correct');
    await expect(r).toContainText(/\b2 stars\b/);
    await expect(r).toContainText(/Streak: 3 days\b/);
    await expect(r).toContainText('Come back tomorrow');
    await expect(startButton(page)).toHaveCount(0);
    await expect(page.getByText(/\bQuestion \d of 5\b/)).toHaveCount(0);
    await expect(page.getByTestId('keypad')).toHaveCount(0);
  }
});

test('DLY-16: không có ?date thì dùng ngày Nhật hôm nay; hôm nay đã chơi thì hiện kết quả, hôm qua thì chơi lại được', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  await seedDaily(page, KEN.id, { lastDate: tokyo(0), streak: 2, best: 2, correct: 5, stars: 3 });
  await page.goto('/daily');
  await expect(resultOf(page)).toContainText('5 of 5 correct');
  await expect(startButton(page)).toHaveCount(0);
  await clearAll(page);
  await page.evaluate(([k, v]) => localStorage.setItem(k, v), [KEY, JSON.stringify({ lastDate: tokyo(-1), streak: 2, best: 2, correct: 5, stars: 3 })]);
  await page.reload();
  await expect(startButton(page)).toBeVisible();
  await expect(resultOf(page)).toHaveCount(0);
});

test('DLY-16: dữ liệu lưu hỏng thì coi như chưa chơi (hiện Start)', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  await page.addInitScript((k) => localStorage.setItem(k, '{"lastDate":"2026-03-04","streak":-5,"best":"x","correct":9,"stars":7}'), KEY);
  await page.goto(`/daily?date=${DATE}`);
  await expect(startButton(page)).toBeVisible();
  await expect(resultOf(page)).toHaveCount(0);
});

test('DLY-17: ?date dùng ngày đó; cùng ngày thì cùng 5 câu giữa hai lần mở (như hai hồ sơ); ngày khác thì khác', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  await page.goto(`/daily?date=${DATE}`);
  const a = await playDaily(page);
  await clearAll(page); // hồ sơ khác trên cùng máy có bản ghi riêng; xóa để chơi lại cùng ngày
  await page.goto(`/daily?date=${DATE}`);
  const b = await playDaily(page);
  expect(b.prompts).toEqual(a.prompts);
  expect(b.types).toEqual(a.types);
  await clearAll(page);
  await page.goto('/daily?date=2026-09-17');
  const c = await playDaily(page);
  expect(c.prompts).not.toEqual(a.prompts);
});

test('DLY-17: ?date không hợp lệ thì dùng ngày hiện tại; ?date hợp lệ thay cho ngày hiện tại', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  await seedDaily(page, KEN.id, { lastDate: tokyo(0), streak: 1, best: 1, correct: 2, stars: 0 });
  for (const bad of ['2026-02-30', 'abc', '2026-3-4', '', '2026-13-01', '%3Cscript%3E']) {
    await page.goto(`/daily?date=${bad}`);
    await expect(resultOf(page), `date=${bad}`).toBeVisible(); // dùng hôm nay, mà hôm nay đã chơi
    await expect(startButton(page)).toHaveCount(0);
  }
  await page.goto('/daily?date=2020-01-01'); // ngày hợp lệ khác hôm nay: chơi được
  await expect(startButton(page)).toBeVisible();
});

test('DLY-18: kết quả gửi một lần với đúng 5 kết quả, chỉ sau khi trả lời câu 5, đúng trường DLY-12, không mã hồ sơ hay chữ câu hỏi', async ({ page }) => {
  const state = await mockApi(page, { loggedIn: true });
  await page.goto(`/daily?date=${DATE}`);
  const out = await playDaily(page, {
    hooks: {
      after: async ({ n }) => {
        if (n === 4) {
          await page.waitForTimeout(400);
          expect(state.attempts, 'chưa gửi gì trước khi trả lời câu 5').toHaveLength(0);
        }
      },
    },
  });
  await expect.poll(() => state.attempts.length).toBe(1);
  await page.waitForTimeout(500);
  expect(state.attempts).toHaveLength(1);
  const list = state.attempts[0].attempts;
  expect(list).toHaveLength(5);
  list.forEach((a) => expect(Object.keys(a).sort()).toEqual(['answer', 'correct', 'error_code', 'game', 'params', 'skill', 'step', 'template', 'tier', 'time_ms']));
  expect(list.map((a) => a.game)).toEqual(['daily', 'daily', 'daily', 'daily', 'daily']);
  expect(list.map((a) => a.skill)).toEqual(['daily.math', 'daily.science', 'daily.math', 'daily.science', 'daily.logic']);
  expect(list.map((a) => a.tier)).toEqual([1, 2, 1, 2, 1]);
  expect(list.map((a) => a.correct)).toEqual([false, false, false, false, false]);
  list.forEach((a) => expect(a).toMatchObject({ step: null, error_code: null }));
  list.forEach((a) => expect(Number.isInteger(a.time_ms) && a.time_ms >= 0 && a.time_ms <= 3600000).toBe(true));
  expect(list[0].params).toEqual({ n: 1 });
  expect(list[2].params).toEqual({ n: 3 });
  expect(list[0].template).toMatch(/^[a-z0-9_.]{1,40}$/);
  expect(list[0].template).not.toBe(list[2].template);
  expect([list[0].answer, list[2].answer, list[4].answer]).toEqual(['99999', '99999', '99999']);
  for (const [i, p] of [[1, out.picks[0]], [3, out.picks[1]]]) {
    expect(list[i]).toMatchObject({ template: 'science.q', params: { n: i + 1, q: p.q, pick: p.pick }, answer: String(p.pick) });
    expect(Object.keys(list[i].params).sort()).toEqual(['n', 'pick', 'q']);
  }
  expect(list[4]).toMatchObject({ template: 'daily.logic', answer: '99999' });
  expect(Object.keys(list[4].params).sort()).toEqual(['kind', 'n']);
  expect(list[4].params.n).toBe(5);
  expect(list[4].params.kind).toBeGreaterThanOrEqual(0);
  expect(list[4].params.kind).toBeLessThanOrEqual(4);
  // Sửa 12/2026 (SAV-12): id ngoài cùng chỉ để máy chủ nhận ra đã đổi bé; từng kết quả không chứa mã hồ sơ.
  for (const b of state.attempts) {
    expect(Object.keys(b).sort()).toEqual(['attempts', 'id', 'ids']);
    expect(b.id).toBe(KEN.id);
  }
  const sent = JSON.stringify(state.attempts.map((b) => b.attempts));
  expect(sent).not.toMatch(/profile/i);
  expect(sent).not.toContain(KEN.id);
  for (const p of out.prompts) expect(sent.includes(p), `body không được chứa chữ đề: ${p}`).toBe(false);
});

test('DLY-18: đáp số nhập đúng được gửi nguyên dạng chuỗi và correct true', async ({ page }) => {
  const state = await mockApi(page, { loggedIn: true });
  const first = await learnAnswers(page);
  state.attempts.length = 0;
  await playDaily(page, { numbers: first.learned });
  await expect.poll(() => state.attempts.length).toBe(1);
  const list = state.attempts[0].attempts;
  expect(list.map((a) => a.correct)).toEqual([true, true, true, true, true]);
  expect([list[0].answer, list[2].answer, list[4].answer]).toEqual([first.learned[1], first.learned[3], first.learned[5]]);
});

test('DLY-18: thoát giữa chừng thì không gửi gì và chưa tính là đã chơi', async ({ page }) => {
  const state = await mockApi(page, { loggedIn: true });
  await page.goto(`/daily?date=${DATE}`);
  await playDaily(page, { stopAfter: 3 });
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Hi, Ken!' })).toBeVisible();
  await page.waitForTimeout(400);
  expect(state.attempts).toHaveLength(0);
  expect(await stored(page)).toBeNull();
  await page.goto(`/daily?date=${DATE}`);
  await expect(startButton(page)).toBeVisible();
  await expect(resultOf(page)).toHaveCount(0);
  expect(state.attempts).toHaveLength(0);
});

test('DLY-19: /daily chỉ gọi /api/* của Kids Lab, không liên kết ra ngoài, không lỗi trợ năng nghiêm trọng ở màn bắt đầu, từng loại câu, màn kết quả', async ({ page, external, baseURL }) => {
  await mockApi(page, { loggedIn: true });
  const requests = [];
  page.on('request', (r) => requests.push(r.url()));
  await page.goto(`/daily?date=${DATE}`);
  await expect(startButton(page)).toBeVisible();
  await a11y(page, 'màn bắt đầu');
  const checked = new Set();
  await playDaily(page, {
    hooks: {
      before: async ({ n, type }) => {
        const kind = n === 5 ? 'dãy số' : type === 'science' ? 'khoa học' : 'toán';
        if (!checked.has(kind)) {
          checked.add(kind);
          await a11y(page, `câu ${kind}`);
        }
      },
    },
  });
  expect([...checked].sort()).toEqual(['dãy số', 'khoa học', 'toán']);
  await expect(resultOf(page)).toBeVisible();
  await a11y(page, 'màn kết quả');
  const hrefs = await page.locator('a[href]').evaluateAll((as) => as.map((a) => a.getAttribute('href')));
  expect(hrefs.filter((h) => !/^\/(?!\/)|^#/.test(h))).toEqual([]);
  expect(external).toEqual([]);
  const origin = new URL(baseURL).origin;
  expect(requests.filter((u) => new URL(u).origin !== origin)).toEqual([]);
});

test('DLY-19: điện thoại 360 px, mọi màn không cuộn ngang và mọi nút cao rộng ít nhất 44 px', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto(`/daily?date=${DATE}`);
  await expect(startButton(page)).toBeVisible();
  expect(await hasHScroll(page), 'màn bắt đầu').toBe(false);
  expect(await smallButtons(page), 'màn bắt đầu').toEqual([]);
  const check = async (where) => {
    expect(await hasHScroll(page), `cuộn ngang ${where}`).toBe(false);
    expect(await smallButtons(page), `nút nhỏ ${where}`).toEqual([]);
  };
  await playDaily(page, {
    hooks: {
      before: async ({ n }) => check(`câu ${n} trước khi trả lời`),
      after: async ({ n }) => check(`câu ${n} sau khi trả lời`),
    },
  });
  await expect(resultOf(page)).toBeVisible();
  await check('màn kết quả');
});
