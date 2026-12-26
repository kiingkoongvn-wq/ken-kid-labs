// EXP-30, 31, 35..39 cho Science Quiz tầng 4 "Expert" (specs/expert-tier.md), trên bản build, /api/* giả lập.
// Hợp đồng giao diện: như science-helpers.js, thêm nút "Expert" (tên bắt đầu bằng "Expert", có thể kèm chữ phụ 達人), thông báo "Expert unlocked",
// tiêu đề trạm (h1) ghi "Expert", khóa localStorage kl_science_<id> = { <topic>: { unlocked: 1–4, stars: [s1, s2, s3, s4] } }.
import { test, expect } from './fixtures.js';
import AxeBuilder from '@axe-core/playwright';
import { mockApi, KEN } from './api-mock.js';
import { recordSpeech, spoken, accName } from './memory-helpers.js';
import { TOPICS, content, choicesOf, questionOf, liveFeedback, nextButton, stationUrl, seedProgress, findIn, header, choiceByText, playStation, smallButtons, hasHScroll } from './science-helpers.js';

const TIER_BTN = { 1: /^Easy/, 2: /^Medium/, 3: /^Hard/, 4: /^Expert/ };
const KEY = `kl_science_${KEN.id}`;
const stored = (page) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? 'null'), KEY);
const tier4 = (topic) => content()[topic]['4'];
const resultBox = (page) => page.getByTestId('science-result');
const box = (page, t) => page.getByTestId(`topic-${t}`);
const btnOf = (page, t, tier) => box(page, t).getByRole('button', { name: TIER_BTN[tier] });

async function a11y(page, where) {
  const r = await new AxeBuilder({ page }).analyze();
  expect(r.violations.filter((v) => ['serious', 'critical'].includes(v.impact)).map((v) => `${where}: ${v.id}`)).toEqual([]);
}
async function open4(page, topic = 'life', seed = 7) {
  await page.goto(stationUrl(topic, 4, seed));
  await expect(header(page, 1)).toBeVisible();
  await expect(choicesOf(page).first()).toBeVisible();
  const text = (await questionOf(page).innerText()).trim();
  return { text, ...findIn(topic, 4, text) };
}

test('EXP-30: /science mỗi chủ đề hiện 4 nút Easy, Medium, Hard, Expert; Expert bấm được ngay, hiện sao, không Locked', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  await page.goto('/science');
  await expect(box(page, 'life')).toBeVisible();
  for (const t of TOPICS) {
    await expect(box(page, t).getByRole('button'), t).toHaveCount(4);
    for (const tier of [1, 2, 3, 4]) await expect(btnOf(page, t, tier), `${t} tầng ${tier}`).toHaveCount(1);
    await expect(btnOf(page, t, 1)).toBeEnabled();
    await expect(btnOf(page, t, 1)).toContainText(/(?<!\d)0 stars/);
    await expect(btnOf(page, t, 4)).toBeEnabled();
    await expect(btnOf(page, t, 4)).not.toContainText('Locked');
    await expect(btnOf(page, t, 4)).toContainText(/stars?/);
  }
});

test('EXP-30: đạt ≥ 6 đúng ở Hard khi Hard là tầng cao nhất đã mở thì không hiện "unlocked"; sau đó Expert bấm được và bắt đầu trạm tầng 4 có tiêu đề Expert', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  await seedProgress(page, KEN.id, { life: { unlocked: 3, stars: [3, 2, 0, 0] } });
  await page.goto('/science');
  await expect(btnOf(page, 'life', 4)).toBeEnabled();
  await expect(btnOf(page, 'matter', 4)).toBeEnabled();
  await btnOf(page, 'life', 3).click();
  await expect(header(page, 1)).toBeVisible();
  const log = await playStation(page, { topic: 'life', tier: 3, wrong: new Set([0, 1, 2, 3]) }); // 6 đúng là vừa đủ
  expect(log).toHaveLength(10);
  await expect(resultBox(page)).toContainText('6 of 10 correct');
  await expect(resultBox(page)).not.toContainText('unlocked');
  await expect.poll(() => stored(page)).toMatchObject({ life: { unlocked: 4, stars: [3, 2, 1, 0] } });
  await resultBox(page).getByRole('button', { name: 'Choose topic' }).click();
  await expect(btnOf(page, 'life', 4)).toBeEnabled();
  await expect(btnOf(page, 'life', 4)).not.toContainText('Locked');
  await expect(btnOf(page, 'life', 4)).toContainText(/(?<!\d)0 stars/);
  await expect(btnOf(page, 'matter', 4), 'chủ đề khác không đổi').toBeEnabled();
  await btnOf(page, 'life', 4).click();
  await expect(header(page, 1)).toBeVisible();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Expert');
  const text = (await questionOf(page).innerText()).trim();
  findIn('life', 4, text); // câu thuộc đúng chủ đề và tầng 4
});

test('EXP-30: trạm Expert có đủ SCI-15..SCI-20: Question N of 10, hỏi lại câu sai, 50:50, Read aloud, Next, "<C> of 10 correct" và "<S> stars"', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  await recordSpeech(page);
  const { item } = await open4(page, 'body', 5);
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Expert');
  const names = [];
  for (let i = 0; i < item.choices.length; i++) names.push(await accName(choicesOf(page).nth(i)));
  expect([...names].sort()).toEqual([...item.choices].sort());
  await expect(page.getByRole('button', { name: '50:50' })).toBeEnabled();
  await page.getByRole('button', { name: 'Read aloud' }).click();
  await expect.poll(async () => (await spoken(page)).map((s) => s.text).join('\n')).toContain(item.question);
  await choiceByText(page, item.choices[(item.answer + 1) % item.choices.length]).click();
  await expect(liveFeedback(page)).toContainText('Not quite ✗');
  await expect(liveFeedback(page)).toContainText(item.explanation);
  await nextButton(page).click();
  // Chơi tiếp: câu đầu đã sai nên có đúng 1 câu hỏi lại.
  for (let k = 1; k < 11; k++) {
    if (k < 10) await expect(header(page, k + 1)).toBeVisible();
    else await expect(page.getByText(/Try again: question 1 of 1\b/)).toBeVisible();
    await expect(choicesOf(page).first()).toBeVisible();
    const it = findIn('body', 4, (await questionOf(page).innerText()).trim()).item;
    await choiceByText(page, it.choices[it.answer]).click();
    await expect(liveFeedback(page)).toContainText('Correct ✓');
    await nextButton(page).click();
  }
  await expect(resultBox(page)).toContainText('9 of 10 correct');
  await expect(resultBox(page)).toContainText(/\b2 stars\b/);
  await expect(resultBox(page).getByRole('button', { name: 'Play again' })).toBeVisible();
  await expect(resultBox(page).getByRole('button', { name: 'Choose topic' })).toBeVisible();
});

test('EXP-31: /science?topic=life&tier=4&seed=7 bỏ qua màn chọn, kể cả khi tầng 4 chưa mở; cùng seed cùng câu 1; rồi cập nhật tiến độ (sao ở chỉ số 3, không nhảy tầng)', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  const a = await open4(page, 'life', 7);
  await expect(page.getByTestId('topic-life')).toHaveCount(0);
  const b = await open4(page, 'life', 7);
  expect(b.text).toBe(a.text);
  expect((await choicesOf(page).allInnerTexts()).sort()).toEqual([...b.item.choices].sort());
  await playStation(page, { topic: 'life', tier: 4, wrong: new Set([0]) });
  await expect(resultBox(page)).toContainText('9 of 10 correct');
  await expect(resultBox(page)).not.toContainText('unlocked');
  await expect.poll(() => stored(page)).toMatchObject({ life: { unlocked: 1, stars: [0, 0, 0, 2] } });
  const s = await stored(page);
  for (const t of TOPICS.filter((x) => x !== 'life')) expect(s[t] ?? { unlocked: 1, stars: [0, 0, 0, 0] }).toEqual({ unlocked: 1, stars: [0, 0, 0, 0] });
});

test('EXP-31: tier là 0, 5, abc, 04 hay để trống, hoặc topic không hợp lệ thì hiện màn chọn chủ đề; seed thiếu hay sai thì ngẫu nhiên vẫn chơi tầng 4', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  for (const q of ['topic=life&tier=0&seed=5', 'topic=life&tier=5&seed=5', 'topic=life&tier=abc&seed=5', 'topic=life&tier=04&seed=5', 'topic=life&tier=&seed=5', 'topic=cooking&tier=4&seed=5', 'tier=4&seed=5', 'topic=%3Cscript%3E&tier=4']) {
    await page.goto(`/science?${q}`);
    await expect(page.getByTestId('topic-life'), q).toBeVisible();
    await expect(choicesOf(page), q).toHaveCount(0);
  }
  for (const q of ['topic=life&tier=4', 'topic=life&tier=4&seed=abc', 'topic=life&tier=4&seed=0', 'topic=life&tier=4&seed=-3', 'topic=life&tier=4&seed=2.5']) {
    await page.goto(`/science?${q}`);
    await expect(header(page, 1), q).toBeVisible();
    await expect(choicesOf(page).first(), q).toBeVisible();
    findIn('life', 4, (await questionOf(page).innerText()).trim());
  }
});

test('EXP-35: hồ sơ cũ Science { life: { unlocked: 3, stars: [3, 2, 1] } } hiện đúng sao, tầng 1–3 mở như trước, Expert mở sẵn; chơi lại Hard đạt ngưỡng thì mở Expert mà sao cũ không mất', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  await seedProgress(page, KEN.id, { life: { unlocked: 3, stars: [3, 2, 1] } });
  await page.goto('/science');
  await expect(box(page, 'life')).toBeVisible();
  await expect(btnOf(page, 'life', 1)).toContainText(/(?<!\d)3 stars/);
  await expect(btnOf(page, 'life', 2)).toContainText(/(?<!\d)2 stars/);
  await expect(btnOf(page, 'life', 3)).toContainText(/(?<!\d)1 star(?!s)/);
  for (const tier of [1, 2, 3]) await expect(btnOf(page, 'life', tier)).toBeEnabled();
  await expect(btnOf(page, 'life', 4)).toBeEnabled();
  await expect(btnOf(page, 'life', 4)).not.toContainText('Locked');
  await expect(btnOf(page, 'matter', 2)).toBeEnabled(); // chủ đề khác vẫn mặc định
  await btnOf(page, 'life', 3).click();
  await expect(header(page, 1)).toBeVisible();
  await playStation(page, { topic: 'life', tier: 3, wrong: new Set([0, 1, 2]) }); // 7 đúng: 1 sao, đủ để mở
  await expect(resultBox(page)).not.toContainText('unlocked');
  await expect.poll(() => stored(page)).toMatchObject({ life: { unlocked: 4, stars: [3, 2, 1, 0] } });
});

test('EXP-35: dữ liệu bị sửa bậy (không phải JSON, unlocked 99, stars 5 phần tử, sao −1) thì trang vẫn hiện bình thường: chỉ tầng 1 mở, 0 sao, không lỗi console', async ({ page, consoleErrors }) => {
  await mockApi(page, { loggedIn: true });
  await page.goto('/science');
  await expect(box(page, 'life')).toBeVisible();
  const bads = [
    'not json{',
    JSON.stringify({ life: { unlocked: 99, stars: [0, 0, 0, 0] } }),
    JSON.stringify({ life: { unlocked: 2, stars: [0, 0, 0, 0, 0] } }),
    JSON.stringify({ life: { unlocked: 2, stars: [-1, 0, 0, 0] } }),
    JSON.stringify({ life: { unlocked: 4, stars: [3, 3, 3, 9] } }),
    JSON.stringify([1, 2, 3]),
  ];
  for (const raw of bads) {
    await page.evaluate(([k, v]) => localStorage.setItem(k, v), [KEY, raw]);
    await page.reload();
    await expect(box(page, 'life'), raw).toBeVisible();
    await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();
    await expect(btnOf(page, 'life', 1)).toBeEnabled();
    await expect(btnOf(page, 'life', 1)).toContainText(/(?<!\d)0 stars/);
    for (const tier of [2, 3, 4]) {
      await expect(btnOf(page, 'life', tier), `${raw} tầng ${tier}`).toBeEnabled();
      await expect(btnOf(page, 'life', tier), `${raw} tầng ${tier}`).not.toContainText('Locked');
    }
  }
  expect(consoleErrors.filter((e) => !/Failed to load resource/.test(e))).toEqual([]);
});

test('EXP-36: điện thoại 360 px: màn chọn chủ đề bốn nút tầng (tầng cao nhất mở sẵn) không cuộn ngang, cao rộng ≥ 44 px; màn câu hỏi tầng 4 lựa chọn, Next, 50:50 ≥ 44 px', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto('/science');
  await expect(box(page, 'life')).toBeVisible();
  await expect(btnOf(page, 'life', 4)).toBeVisible();
  expect(await hasHScroll(page), 'cuộn ngang ở màn chọn').toBe(false);
  expect(await smallButtons(page), 'nút nhỏ ở màn chọn').toEqual([]);
  for (const t of TOPICS) {
    const b = await btnOf(page, t, 4).boundingBox();
    expect(b.width, `${t} Expert rộng`).toBeGreaterThanOrEqual(43.5);
    expect(b.height, `${t} Expert cao`).toBeGreaterThanOrEqual(43.5);
    expect(b.x + b.width).toBeLessThanOrEqual(360 + 0.5);
  }
  const { item } = await open4(page, 'energy', 7);
  expect(await hasHScroll(page), 'cuộn ngang ở câu hỏi tầng 4').toBe(false);
  for (let i = 0; i < item.choices.length; i++) {
    const b = await choicesOf(page).nth(i).boundingBox();
    expect(b.width, `lựa chọn ${i}`).toBeGreaterThanOrEqual(43.5);
    expect(b.height, `lựa chọn ${i}`).toBeGreaterThanOrEqual(43.5);
    expect(b.x + b.width).toBeLessThanOrEqual(360 + 0.5);
  }
  const help = await page.getByRole('button', { name: '50:50' }).boundingBox();
  expect(help.width).toBeGreaterThanOrEqual(43.5);
  expect(help.height).toBeGreaterThanOrEqual(43.5);
  await choiceByText(page, item.choices[item.answer]).click();
  await expect(nextButton(page)).toBeVisible();
  const next = await nextButton(page).boundingBox();
  expect(next.width).toBeGreaterThanOrEqual(43.5);
  expect(next.height).toBeGreaterThanOrEqual(43.5);
  expect(await hasHScroll(page), 'cuộn ngang sau khi trả lời').toBe(false);
  expect(await smallButtons(page)).toEqual([]);
});

test('EXP-37: axe không có lỗi serious/critical ở màn chọn (Expert mở sẵn và đã mở), câu hỏi tầng 4, sau khi trả lời, kết thúc; chỉ gọi /api/*, không liên kết ra ngoài; Expert khóa có disabled và chữ Locked', async ({ page, external, baseURL }) => {
  await mockApi(page, { loggedIn: true });
  const requests = [];
  page.on('request', (r) => requests.push(r.url()));
  await page.goto('/science');
  await expect(box(page, 'life')).toBeVisible();
  await expect(btnOf(page, 'life', 4)).toBeEnabled();
  await expect(btnOf(page, 'life', 4)).not.toContainText('Locked');
  await a11y(page, 'chọn chủ đề, Expert khóa');
  await page.evaluate(([k, v]) => localStorage.setItem(k, v), [KEY, JSON.stringify({ life: { unlocked: 4, stars: [3, 3, 3, 0] } })]);
  await page.reload();
  await expect(btnOf(page, 'life', 4)).toBeEnabled();
  await a11y(page, 'chọn chủ đề, Expert đã mở');
  const { item } = await open4(page, 'life', 3);
  await a11y(page, 'câu hỏi tầng 4');
  await choiceByText(page, item.choices[(item.answer + 1) % item.choices.length]).click();
  await expect(liveFeedback(page)).toContainText('Not quite ✗');
  await a11y(page, 'sau khi trả lời');
  await nextButton(page).click();
  for (let k = 1; k < 11; k++) {
    if (k < 10) await expect(header(page, k + 1)).toBeVisible();
    else await expect(page.getByText(/Try again: question 1 of 1\b/)).toBeVisible();
    await expect(choicesOf(page).first()).toBeVisible();
    const it = findIn('life', 4, (await questionOf(page).innerText()).trim()).item;
    await choiceByText(page, it.choices[it.answer]).click();
    await expect(liveFeedback(page)).toContainText('Correct ✓');
    await nextButton(page).click();
  }
  await expect(resultBox(page)).toBeVisible();
  await a11y(page, 'kết thúc');
  const hrefs = await page.locator('a[href]').evaluateAll((as) => as.map((a) => a.getAttribute('href')));
  expect(hrefs.filter((h) => !/^\/(?!\/)|^#/.test(h))).toEqual([]);
  expect(external).toEqual([]);
  const origin = new URL(baseURL).origin;
  expect(requests.filter((u) => new URL(u).origin !== origin)).toEqual([]);
});

test('EXP-38: xong trạm Expert thì có celebration (nhân vật Mebu cheer, "<điểm> points" = correct × 10, "Stars: <S>"); science-result vẫn đủ chữ và nút; nhân vật hiện ở màn câu hỏi tầng 4; thì không hiện "unlocked" khi mở', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  await open4(page, 'earth_space', 4);
  await expect(page.getByTestId('companion')).toHaveCount(1);
  await expect(page.getByTestId('companion')).toHaveAttribute('data-companion', 'mebu');
  await playStation(page, { topic: 'earth_space', tier: 4, wrong: new Set([2, 6]) }); // 8 đúng → 2 sao
  await expect(resultBox(page)).toContainText('8 of 10 correct');
  await expect(resultBox(page)).toContainText(/\b2 stars\b/);
  const cel = page.getByTestId('celebration');
  await expect(cel).toBeVisible();
  await expect(cel.getByTestId('companion')).toHaveAttribute('data-expression', 'cheer');
  await expect(cel.getByTestId('companion')).toHaveAttribute('data-companion', 'mebu');
  await expect(page.getByTestId('celebration-score')).toHaveText('80 points');
  await expect(cel).toContainText('Stars: 2');
  await expect(resultBox(page).getByRole('button', { name: 'Play again' })).toBeVisible();
  await expect(resultBox(page).getByRole('button', { name: 'Choose topic' })).toBeVisible();
  // Mở Expert: dòng "Expert unlocked" vẫn nằm trong science-result cùng màn chúc mừng.
  await page.evaluate(([k, v]) => localStorage.setItem(k, v), [KEY, JSON.stringify({ matter: { unlocked: 3, stars: [3, 3, 0, 0] } })]);
  await page.goto(stationUrl('matter', 3, 6));
  await playStation(page, { topic: 'matter', tier: 3 });
  await expect(resultBox(page)).not.toContainText('unlocked');
  await expect(page.getByTestId('celebration')).toBeVisible();
  await expect(page.getByTestId('celebration-score')).toHaveText('100 points');
});

test('EXP-39: trạm Science tầng 4 gửi đúng 10 kết quả kể cả khi có lượt hỏi lại; chỉ các trường SCI-12, tier 4; không mã hồ sơ, question, choices hay explanation', async ({ page }) => {
  const state = await mockApi(page, { loggedIn: true });
  await page.goto(stationUrl('energy', 4, 13));
  const log = await playStation(page, {
    topic: 'energy',
    tier: 4,
    wrong: new Set([1, 5, 6]),
    onQuestion: async ({ k }) => {
      if (k === 2) await page.getByRole('button', { name: '50:50' }).click();
    },
  });
  await expect(page.getByText('7 of 10 correct')).toBeVisible();
  await expect.poll(() => state.attempts.flatMap((b) => b.attempts).length).toBeGreaterThanOrEqual(10);
  await page.waitForTimeout(500);
  const all = state.attempts.flatMap((b) => b.attempts);
  expect(all).toHaveLength(10);
  all.forEach((a, i) => {
    expect(Object.keys(a).sort(), `kết quả ${i}`).toEqual(['answer', 'correct', 'error_code', 'game', 'hint_used', 'params', 'skill', 'step', 'template', 'tier', 'time_ms']);
    expect(a).toMatchObject({ game: 'science', skill: 'science.energy', template: 'science.q', tier: 4, params: { q: log[i].q, pick: log[i].pick, ok: log[i].ok }, answer: String(log[i].pick), correct: log[i].ok === 1, error_code: null, step: null, hint_used: i === 2 });
    expect(Object.keys(a.params).sort()).toEqual(['ok', 'pick', 'q']);
    expect(a.params.q).toBeLessThan(tier4('energy').length);
  });
  // Sửa 12/2026 (SAV-12): id ngoài cùng chỉ để máy chủ nhận ra đã đổi bé; từng kết quả không chứa mã hồ sơ.
  for (const b of state.attempts) {
    expect(Object.keys(b).sort()).toEqual(['attempts', 'id', 'ids']);
    expect(b.id).toBe(KEN.id);
  }
  const sent = JSON.stringify(state.attempts.map((b) => b.attempts));
  expect(sent).not.toMatch(/profile/i);
  expect(sent).not.toContain(KEN.id);
  for (const q of tier4('energy')) for (const t of [q.question, q.explanation, ...q.choices]) expect(sent.includes(t), `body không được chứa chữ: ${t}`).toBe(false);
});
