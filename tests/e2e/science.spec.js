// SCI-13..22: Science Quiz trên bản build, /api/* được giả lập, speechSynthesis được giả lập.
// Hợp đồng giao diện (query string, data-testid, tên nút, khóa localStorage): xem đầu file science-helpers.js.
import { test, expect } from './fixtures.js';
import AxeBuilder from '@axe-core/playwright';
import { mockApi, KEN } from './api-mock.js';
import { recordSpeech, spoken, noSpeech, accName } from './memory-helpers.js';
import { TOPICS, content, choicesOf, questionOf, liveFeedback, nextButton, stationUrl, usable, seedProgress, findIn, header, choiceByText, playStation, smallButtons, hasHScroll } from './science-helpers.js';

const TIER_BTN = { 1: /^Easy/, 2: /^Medium/, 3: /^Hard/, 4: /^Expert/ }; // Expert thêm ở giai đoạn Expert (EXP-30)

async function a11y(page, where) {
  const r = await new AxeBuilder({ page }).analyze();
  expect(r.violations.filter((v) => ['serious', 'critical'].includes(v.impact)).map((v) => `${where}: ${v.id}`)).toEqual([]);
}
const stored = (page) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? 'null'), `kl_science_${KEN.id}`);
// Mở một trạm và chờ câu 1 hiện ra.
async function open(page, topic = 'life', tier = 1, seed = 7) {
  await page.goto(stationUrl(topic, tier, seed));
  await expect(header(page, 1)).toBeVisible();
  await expect(choicesOf(page).first()).toBeVisible();
  const text = (await questionOf(page).innerText()).trim();
  return { text, ...findIn(topic, tier, text) };
}

test('SCI-13: chưa đăng nhập thì /science nhắc chọn người chơi và có liên kết về /', async ({ page }) => {
  await mockApi(page);
  await page.goto('/science');
  await expect(page.getByText('Please choose your player first.')).toBeVisible();
  await expect(page.locator('a[href="/"]').first()).toBeVisible();
  await expect(choicesOf(page)).toHaveCount(0);
  await expect(page.getByTestId('topic-life')).toHaveCount(0);
});

test('SCI-13: đã đăng nhập thì hiện 5 chủ đề, mỗi chủ đề 4 nút tầng (Easy, Medium, Hard, Expert); mọi tầng bấm được, không còn Locked (OPN-02..03)', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  await page.goto('/science');
  await expect(page.getByTestId('topic-life')).toBeVisible();
  for (const t of TOPICS) {
    const box = page.getByTestId(`topic-${t}`);
    await expect(box, t).toHaveCount(1);
    for (const tier of [1, 2, 3, 4]) await expect(box.getByRole('button', { name: TIER_BTN[tier] }), `${t} tầng ${tier}`).toHaveCount(1);
    await expect(box.getByRole('button'), t).toHaveCount(4);
    await expect(box.getByRole('button', { name: TIER_BTN[1] })).toBeEnabled();
    await expect(box.getByRole('button', { name: TIER_BTN[1] })).not.toContainText('Locked');
    for (const tier of [2, 3, 4]) {
      await expect(box.getByRole('button', { name: TIER_BTN[tier] })).toBeEnabled();
      await expect(box.getByRole('button', { name: TIER_BTN[tier] })).not.toContainText('Locked');
    }
    await expect(box.getByRole('button', { name: TIER_BTN[1] })).toContainText(/\b0 stars\b/);
  }
});

test('SCI-13: tầng đã mở bấm được và kèm số sao tốt nhất; bấm một tầng thì bắt đầu trạm', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  await seedProgress(page, KEN.id, { life: { unlocked: 2, stars: [3, 1, 0] }, body: { unlocked: 1, stars: [2, 0, 0] } });
  await page.goto('/science');
  const life = page.getByTestId('topic-life');
  await expect(life).toBeVisible();
  await expect(life.getByRole('button', { name: TIER_BTN[1] })).toContainText(/\b3 stars\b/);
  await expect(life.getByRole('button', { name: TIER_BTN[2] })).toContainText(/\b1 star\b/);
  await expect(life.getByRole('button', { name: TIER_BTN[2] })).toBeEnabled();
  await expect(life.getByRole('button', { name: TIER_BTN[2] })).not.toContainText('Locked');
  await expect(life.getByRole('button', { name: TIER_BTN[3] })).toBeEnabled();
  await expect(life.getByRole('button', { name: TIER_BTN[3] })).not.toContainText('Locked');
  await expect(page.getByTestId('topic-body').getByRole('button', { name: TIER_BTN[1] })).toContainText(/\b2 stars\b/);
  await expect(page.getByTestId('topic-matter').getByRole('button', { name: TIER_BTN[2] })).toBeEnabled(); // chủ đề khác không đổi
  await life.getByRole('button', { name: TIER_BTN[2] }).click();
  await expect(header(page, 1)).toBeVisible();
  const text = (await questionOf(page).innerText()).trim();
  findIn('life', 2, text); // câu thuộc đúng chủ đề và tầng
});

test('SCI-14: URL có topic, tier, seed thì bỏ qua màn chọn, kể cả tầng chưa mở; cùng seed thì cùng câu 1', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  const a = await open(page, 'matter', 3, 5); // tầng 3 chưa mở
  await expect(page.getByTestId('topic-matter')).toHaveCount(0);
  const b = await open(page, 'matter', 3, 5);
  expect(b.text).toBe(a.text);
  expect((await choicesOf(page).allInnerTexts()).sort()).toEqual([...b.item.choices].sort());
});

test('SCI-14: topic hoặc tier không hợp lệ thì hiện màn chọn chủ đề; thiếu seed thì vẫn chơi', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  for (const q of ['topic=cooking&tier=1&seed=5', 'topic=life&tier=5&seed=5', 'topic=life&tier=0&seed=5', 'topic=life&tier=abc&seed=5', 'tier=1&seed=5', 'topic=%3Cscript%3E&tier=1']) {
    await page.goto(`/science?${q}`);
    await expect(page.getByTestId('topic-life'), q).toBeVisible();
    await expect(choicesOf(page), q).toHaveCount(0);
  }
  await page.goto('/science?topic=life&tier=1');
  await expect(header(page, 1)).toBeVisible();
  await expect(choicesOf(page).first()).toBeVisible();
});

test('SCI-14: chơi qua URL vẫn cập nhật tiến độ theo SCI-10 (đúng tầng cao nhất thì mở tầng, tầng khác chỉ cập nhật sao)', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  await page.goto(stationUrl('life', 1, 3));
  await playStation(page, { topic: 'life', tier: 1 });
  await expect(page.getByText('10 of 10 correct')).toBeVisible();
  await expect.poll(async () => (await stored(page))?.life).toEqual({ unlocked: 2, stars: [3, 0, 0, 0] });
  // Chơi tầng 3 khi mới mở tới tầng 2: sao tầng 3 tăng, tầng đã mở không nhảy.
  await page.goto(stationUrl('life', 3, 3));
  await playStation(page, { topic: 'life', tier: 3, wrong: new Set([0]) });
  await expect(page.getByText('9 of 10 correct')).toBeVisible();
  await expect.poll(async () => (await stored(page))?.life).toEqual({ unlocked: 2, stars: [3, 0, 2, 0] });
  const s = await stored(page);
  for (const t of TOPICS.filter((x) => x !== 'life')) expect(s[t] ?? { unlocked: 1, stars: [0, 0, 0, 0] }).toEqual({ unlocked: 1, stars: [0, 0, 0, 0] });
});

test('SCI-15: màn câu hỏi có "Question N of 10", câu hỏi và mỗi lựa chọn là button tên đúng chữ; chọn bằng Tab rồi Enter', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  const { item } = await open(page, 'body', 2, 11);
  const choices = choicesOf(page);
  await expect(choices).toHaveCount(item.choices.length);
  const names = [];
  for (let i = 0; i < item.choices.length; i++) names.push(await accName(choices.nth(i)));
  expect([...names].sort()).toEqual([...item.choices].sort());
  for (let k = 0; k < 40 && !(await choices.nth(0).evaluate((el) => el === document.activeElement)); k++) await page.keyboard.press('Tab');
  await expect(choices.nth(0)).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(liveFeedback(page)).toBeVisible();
  await expect(nextButton(page)).toBeVisible();
});

test('SCI-15: chọn bằng Space ở lựa chọn thứ hai; sau Next hiện "Question 2 of 10"', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  await open(page, 'body', 2, 11);
  const choices = choicesOf(page);
  for (let k = 0; k < 40 && !(await choices.nth(0).evaluate((el) => el === document.activeElement)); k++) await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await expect(choices.nth(1)).toBeFocused();
  await page.keyboard.press(' ');
  await expect(liveFeedback(page)).toBeVisible();
  await nextButton(page).click();
  await expect(header(page, 2)).toBeVisible();
});

test('SCI-16: chọn sai thì "Not quite ✗" kèm explanation, đáp án đúng có ✓, lựa chọn sai có ✗, các nút khác khóa, Next nhận focus', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  const { item } = await open(page, 'energy', 1, 4);
  const wrongIdx = (item.answer + 1) % item.choices.length;
  await choiceByText(page, item.choices[wrongIdx]).click();
  const live = liveFeedback(page);
  await expect(live).toContainText('Not quite ✗');
  await expect(live).toContainText(item.explanation);
  const choices = choicesOf(page);
  await expect(choices.filter({ hasText: '✓' })).toHaveCount(1);
  await expect(choices.filter({ hasText: '✓' })).toContainText(item.choices[item.answer]);
  await expect(choices.filter({ hasText: '✗' })).toHaveCount(1);
  await expect(choices.filter({ hasText: '✗' })).toContainText(item.choices[wrongIdx]);
  for (let i = 0; i < item.choices.length; i++) expect(await usable(choices.nth(i)), `lựa chọn ${i} phải bị khóa`).toBe(false);
  await expect(nextButton(page)).toBeVisible();
  await expect(nextButton(page)).toBeFocused();
});

test('SCI-16: chọn đúng thì "Correct ✓" kèm explanation, chỉ có dấu ✓, không có ✗', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  const { item } = await open(page, 'energy', 1, 4);
  await choiceByText(page, item.choices[item.answer]).click();
  await expect(liveFeedback(page)).toContainText('Correct ✓');
  await expect(liveFeedback(page)).toContainText(item.explanation);
  await expect(choicesOf(page).filter({ hasText: '✓' })).toHaveCount(1);
  await expect(choicesOf(page).filter({ hasText: '✗' })).toHaveCount(0);
  await expect(nextButton(page)).toBeFocused();
});

test('SCI-17: có speechSynthesis thì Read aloud đọc câu hỏi và lựa chọn, sau khi trả lời đọc explanation, lang en-US; không tự đọc', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  await recordSpeech(page);
  const { item } = await open(page, 'life', 1, 8);
  await expect(page.getByRole('button', { name: 'Mute' })).toHaveAttribute('aria-pressed', 'false');
  await page.waitForTimeout(400);
  expect(await spoken(page), 'không tự đọc khi chưa bấm').toEqual([]);
  await page.getByRole('button', { name: 'Read aloud' }).click();
  await expect.poll(async () => (await spoken(page)).length).toBeGreaterThan(0);
  let said = await spoken(page);
  const all = said.map((s) => s.text).join('\n');
  expect(all).toContain(item.question);
  for (const c of item.choices) expect(all, c).toContain(c);
  for (const s of said) expect(s.lang, s.text).toBe('en-US');
  await choiceByText(page, item.choices[item.answer]).click();
  await expect(liveFeedback(page)).toContainText('Correct ✓');
  await page.waitForTimeout(300);
  expect((await spoken(page)).map((s) => s.text).join('\n'), 'trả lời xong không tự đọc explanation').not.toContain(item.explanation);
  await page.getByRole('button', { name: 'Read aloud' }).click();
  await expect.poll(async () => (await spoken(page)).map((s) => s.text).join('\n')).toContain(item.explanation);
  said = await spoken(page);
  for (const s of said) expect(s.lang, s.text).toBe('en-US');
});

test('SCI-17: bật Mute (aria-pressed=true) thì Read aloud không đọc gì', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  await recordSpeech(page);
  const { item } = await open(page, 'life', 1, 8);
  const mute = page.getByRole('button', { name: 'Mute' });
  await mute.click();
  await expect(mute).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Read aloud' }).click();
  await choiceByText(page, item.choices[item.answer]).click();
  await expect(liveFeedback(page)).toContainText('Correct ✓');
  await page.getByRole('button', { name: 'Read aloud' }).click();
  await page.waitForTimeout(400);
  expect(await spoken(page)).toEqual([]);
});

test('SCI-17: không có speechSynthesis thì không hiện Read aloud, vẫn chơi hết trạm, không lỗi console, không request đọc chữ', async ({ page, external, consoleErrors }) => {
  await mockApi(page, { loggedIn: true });
  await noSpeech(page);
  const requests = [];
  page.on('request', (r) => requests.push({ url: r.url(), type: r.resourceType() }));
  await open(page, 'life', 1, 8);
  await expect(page.getByRole('button', { name: 'Read aloud' })).toHaveCount(0);
  await playStation(page, { topic: 'life', tier: 1, wrong: new Set([2]) });
  await expect(page.getByText(/\b9 of 10 correct\b/)).toBeVisible();
  expect(consoleErrors.filter((e) => !/Failed to load resource/.test(e))).toEqual([]);
  expect(external).toEqual([]);
  expect(requests.filter((r) => ['fetch', 'xhr', 'media', 'other'].includes(r.type) && !new URL(r.url).pathname.startsWith('/api/'))).toEqual([]);
});

test('SCI-18: 50:50 ẩn hoặc khóa lựa chọn sai (không bao giờ đáp án đúng) và tự khóa sau khi dùng, cả ở các câu sau', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  const { item } = await open(page, 'matter', 1, 6);
  const help = page.getByRole('button', { name: '50:50' });
  await expect(help).toBeEnabled();
  await help.click();
  const choices = choicesOf(page);
  const n = item.choices.length;
  await expect(choiceByText(page, item.choices[item.answer])).toBeEnabled(); // lưới khóa 0,3 giây đầu (SLP-08)
  const left = [];
  for (let i = 0; i < n; i++) if (await usable(choices.nth(i))) left.push(i);
  expect(left.length, `còn lại sau 50:50 (${n} lựa chọn)`).toBe(2); // 4 lựa chọn loại 2, 3 lựa chọn loại 1: đều còn 2
  await expect(choiceByText(page, item.choices[item.answer])).toBeEnabled();
  await expect(help).toBeDisabled();
  await choiceByText(page, item.choices[item.answer]).click();
  await expect(liveFeedback(page)).toContainText('Correct ✓');
  await nextButton(page).click();
  await expect(header(page, 2)).toBeVisible();
  await expect(choicesOf(page).first()).toBeVisible();
  await expect(help).toBeDisabled();
  const c2 = choicesOf(page);
  await expect(c2.first()).toBeEnabled();
  for (let i = 0; i < (await c2.count()); i++) expect(await usable(c2.nth(i)), `câu 2, lựa chọn ${i}`).toBe(true);
});

test('SCI-19: trạm 10/10 hiện "10 of 10 correct", "3 stars", không hiện "unlocked"; Play again chơi lại cùng tầng, Choose topic mở được tầng mới', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  await page.goto(stationUrl('life', 1, 9));
  await playStation(page, { topic: 'life', tier: 1 });
  const result = page.getByTestId('science-result');
  await expect(result).toContainText('10 of 10 correct');
  await expect(result).toContainText(/\b3 stars\b/);
  await expect(result).not.toContainText('unlocked');
  await page.getByRole('button', { name: 'Play again' }).click();
  await expect(header(page, 1)).toBeVisible();
  const text = (await questionOf(page).innerText()).trim();
  findIn('life', 1, text); // cùng tầng
  await page.goto(stationUrl('life', 1, 9));
  await playStation(page, { topic: 'life', tier: 1 });
  await expect(result).toContainText('10 of 10 correct');
  await expect(result).not.toContainText('unlocked'); // đã mở rồi, chơi lại tầng 1 không mở thêm
  await page.getByRole('button', { name: 'Choose topic' }).click();
  await expect(page.getByTestId('topic-life').getByRole('button', { name: TIER_BTN[2] })).toBeEnabled();
});

test('SCI-19: 7 đúng thì "7 of 10 correct", "1 star"; câu sai được hỏi lại nhưng không đổi kết quả', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  await page.goto(stationUrl('body', 1, 2));
  await playStation(page, { topic: 'body', tier: 1, wrong: new Set([0, 4, 8]) });
  const result = page.getByTestId('science-result');
  await expect(result).toContainText('7 of 10 correct');
  await expect(result).toContainText(/\b1 star\b/);
  await expect(result).not.toContainText('unlocked');
});

test('SCI-19: dưới 6 đúng thì 0 sao, có lời động viên, không có Failed hay Game over, không mở tầng, vẫn chơi lại được', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  await page.goto(stationUrl('body', 1, 2));
  await playStation(page, { topic: 'body', tier: 1, wrong: new Set([0, 1, 2, 3, 4, 5]) });
  const result = page.getByTestId('science-result');
  await expect(result).toContainText('4 of 10 correct');
  await expect(result).toContainText(/\b0 stars\b/);
  const text = await result.innerText();
  expect(text).not.toMatch(/Failed|Game over/i);
  expect(text).not.toContain('unlocked');
  const rest = text.replace(/\d+ of 10 correct|\d+ stars?|Play again|Choose topic/g, '').replace(/[^A-Za-z]/g, '');
  expect(rest.length, `lời động viên trong: ${text}`).toBeGreaterThanOrEqual(8);
  await expect(page.getByRole('button', { name: 'Play again' })).toBeEnabled();
  await page.getByRole('button', { name: 'Play again' }).click();
  await expect(header(page, 1)).toBeVisible();
});

test('SCI-20: một trạm có lượt hỏi lại vẫn chỉ gửi đúng 10 kết quả, đúng trường SCI-12, không mã hồ sơ, không chữ câu hỏi', async ({ page }) => {
  const state = await mockApi(page, { loggedIn: true });
  await page.goto(stationUrl('earth_space', 2, 13));
  const log = await playStation(page, { topic: 'earth_space', tier: 2, wrong: new Set([1, 5, 6]) });
  await expect(page.getByText('7 of 10 correct')).toBeVisible();
  await expect.poll(() => state.attempts.flatMap((b) => b.attempts).length).toBeGreaterThanOrEqual(10);
  await page.waitForTimeout(500);
  const all = state.attempts.flatMap((b) => b.attempts);
  expect(all).toHaveLength(10);
  for (const b of state.attempts) expect(b.attempts.length).toBeLessThanOrEqual(20);
  all.forEach((a, i) => {
    expect(Object.keys(a).sort(), `kết quả ${i}`).toEqual(['answer', 'correct', 'error_code', 'game', 'hint_used', 'params', 'skill', 'step', 'template', 'tier', 'time_ms']);
    expect(a).toMatchObject({
      game: 'science',
      skill: 'science.earth_space',
      template: 'science.q',
      tier: 2,
      params: { q: log[i].q, pick: log[i].pick, ok: log[i].ok },
      answer: String(log[i].pick),
      correct: log[i].ok === 1,
      error_code: null,
      step: null,
      hint_used: false,
    });
    expect(Object.keys(a.params).sort()).toEqual(['ok', 'pick', 'q']);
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
  const c = content().earth_space['2'];
  for (const q of c) for (const t of [q.question, q.explanation, ...q.choices]) expect(sent.includes(t), `body không được chứa chữ: ${t}`).toBe(false);
});

test('SCI-20: dùng 50:50 thì hint_used là true ở đúng câu đó', async ({ page }) => {
  const state = await mockApi(page, { loggedIn: true });
  await page.goto(stationUrl('life', 1, 4));
  await playStation(page, {
    topic: 'life',
    tier: 1,
    onQuestion: async ({ k }) => {
      if (k === 2) await page.getByRole('button', { name: '50:50' }).click();
    },
  });
  await expect.poll(() => state.attempts.flatMap((b) => b.attempts).length).toBe(10);
  const all = state.attempts.flatMap((b) => b.attempts);
  expect(all.map((a) => a.hint_used)).toEqual([false, false, true, false, false, false, false, false, false, false]);
});

test('SCI-21: /science chỉ gọi /api/* của Kids Lab, không liên kết ra ngoài, không lỗi trợ năng nghiêm trọng ở cả 4 màn', async ({ page, external, baseURL }) => {
  await mockApi(page, { loggedIn: true });
  const requests = [];
  page.on('request', (r) => requests.push(r.url()));
  await page.goto('/science');
  await expect(page.getByTestId('topic-life')).toBeVisible();
  await a11y(page, 'chọn chủ đề');
  await page.goto(stationUrl('life', 1, 3));
  await expect(header(page, 1)).toBeVisible();
  await expect(choicesOf(page).first()).toBeVisible();
  await a11y(page, 'câu hỏi');
  const { item } = findIn('life', 1, (await questionOf(page).innerText()).trim());
  await choiceByText(page, item.choices[(item.answer + 1) % item.choices.length]).click();
  await expect(liveFeedback(page)).toContainText('Not quite ✗');
  await a11y(page, 'sau khi trả lời');
  await nextButton(page).click();
  // chơi tới hết (câu 1 đã sai nên có 1 câu hỏi lại)
  for (let k = 1; k < 11; k++) {
    if (k < 10) await expect(header(page, k + 1)).toBeVisible();
    else await expect(page.getByText(/Try again: question 1 of 1\b/)).toBeVisible();
    await expect(choicesOf(page).first()).toBeVisible();
    const topicTier = { topic: 'life', tier: 1 };
    const it = findIn(topicTier.topic, topicTier.tier, (await questionOf(page).innerText()).trim()).item;
    await choiceByText(page, it.choices[it.answer]).click();
    await expect(liveFeedback(page)).toContainText('Correct ✓');
    await nextButton(page).click();
  }
  await expect(page.getByTestId('science-result')).toBeVisible();
  await a11y(page, 'kết thúc');
  const hrefs = await page.locator('a[href]').evaluateAll((as) => as.map((a) => a.getAttribute('href')));
  expect(hrefs.filter((h) => !/^\/(?!\/)|^#/.test(h))).toEqual([]);
  expect(external).toEqual([]);
  const origin = new URL(baseURL).origin;
  expect(requests.filter((u) => new URL(u).origin !== origin)).toEqual([]);
});

test('SCI-22: điện thoại 360 px, màn câu hỏi không cuộn ngang, lựa chọn, Next và 50:50 cao rộng ít nhất 44 px', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  await page.setViewportSize({ width: 360, height: 740 });
  const { item } = await open(page, 'body', 3, 7);
  expect(await hasHScroll(page), 'cuộn ngang ở màn câu hỏi').toBe(false);
  const choices = choicesOf(page);
  for (let i = 0; i < item.choices.length; i++) {
    const b = await choices.nth(i).boundingBox();
    expect(b.width, `lựa chọn ${i}`).toBeGreaterThanOrEqual(44);
    expect(b.height, `lựa chọn ${i}`).toBeGreaterThanOrEqual(44);
    expect(b.x).toBeGreaterThanOrEqual(0);
    expect(b.x + b.width).toBeLessThanOrEqual(360);
  }
  const help = await page.getByRole('button', { name: '50:50' }).boundingBox();
  expect(help.width).toBeGreaterThanOrEqual(44);
  expect(help.height).toBeGreaterThanOrEqual(44);
  await choiceByText(page, item.choices[item.answer]).click();
  await expect(nextButton(page)).toBeVisible();
  const next = await nextButton(page).boundingBox();
  expect(next.width).toBeGreaterThanOrEqual(44);
  expect(next.height).toBeGreaterThanOrEqual(44);
  expect(await hasHScroll(page), 'cuộn ngang sau khi trả lời').toBe(false);
  expect(await smallButtons(page)).toEqual([]);
});
