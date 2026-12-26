// EXP-34..39 cho STEM Reading mức B3 (specs/expert-tier.md), trên bản build, /api/* và speechSynthesis giả lập.
// Hợp đồng giao diện: như reading-helpers.js, thêm nút "B3" mỗi chủ đề, thông báo "B3 unlocked",
// khóa localStorage kl_reading_<id> = { topics: { <topic>: { unlocked: 1–3, stars: [s1, s2, s3] } }, read: [id…] }.
import { test, expect } from './fixtures.js';
import AxeBuilder from '@axe-core/playwright';
import { mockApi, KEN } from './api-mock.js';
import { recordSpeech } from './memory-helpers.js';
import {
  TOPICS, TOPIC_NAME, LEVEL_BTN, passagesOf, wordCount, passageBox, paragraphs, choicesOf, questionOf, liveFeedback, nextButton, seeResultButton,
  startButton, resultBox, choiceByText, readScreen, openReading, startQuestions, currentQuestion, playPassage, seedProgress, stored, minFontSize, expectTouchSize, hasHScroll,
} from './reading-helpers.js';

async function a11y(page, where) {
  const r = await new AxeBuilder({ page }).analyze();
  expect(r.violations.filter((v) => ['serious', 'critical'].includes(v.impact)).map((v) => `${where}: ${v.id}`)).toEqual([]);
}
const KEY = `kl_reading_${KEN.id}`;
const storedKen = (page) => stored(page, KEN.id);
const b3 = (topic) => passagesOf(topic, 3) ?? [];
const titlesOf = (topic, level) => (passagesOf(topic, level) ?? []).map((p) => p.title);
const STARS = /Stars: (\d)/;
const B2_DONE = { topics: { space: { unlocked: 2, stars: [3, 1] } }, read: [] };

test('EXP-34: /reading mỗi chủ đề hiện 3 nút B1, B2, B3 kèm sao; B3 bấm được ngay, không Locked (cả 5 chủ đề)', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  await page.goto('/reading');
  await expect(page.getByTestId('topic-space')).toBeVisible();
  for (const t of TOPICS) {
    const box = page.getByTestId(`topic-${t}`);
    await expect(box, t).toContainText(TOPIC_NAME[t]);
    await expect(box.getByRole('button'), t).toHaveCount(3);
    await expect(box.getByRole('button', { name: LEVEL_BTN[3] }), t).toBeEnabled();
    await expect(box.getByRole('button', { name: LEVEL_BTN[3] }), t).not.toContainText('Locked');
    await expect(box.getByRole('button', { name: LEVEL_BTN[3] }), t).toContainText(/stars?/);
  }
});

test('EXP-34: đoạn B2 đạt ≥ 3 câu đúng khi B2 là mức cao nhất đã mở thì không hiện "unlocked" (không hiện "unlocked"), B3 bấm được rồi mở màn đọc đoạn B3 của đúng chủ đề', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  await seedProgress(page, KEN.id, B2_DONE);
  const { passage } = await openReading(page, 'space', 2, 4);
  await playPassage(page, { passage, wrong: new Set([2]) });
  await expect(resultBox(page)).toContainText('3 of 4 correct');
  await expect(resultBox(page)).not.toContainText('unlocked');
  await expect(resultBox(page)).not.toContainText('unlocked');
  await expect.poll(async () => (await storedKen(page))?.topics?.space).toEqual({ unlocked: 3, stars: [3, 2, 0] });
  await resultBox(page).getByRole('button', { name: 'Choose topic', exact: true }).click();
  const b3btn = page.getByTestId('topic-space').getByRole('button', { name: LEVEL_BTN[3] });
  await expect(b3btn).toBeEnabled();
  await expect(b3btn).not.toContainText('Locked');
  await expect(b3btn).toContainText(/(?<!\d)0 stars/);
  await expect(page.getByTestId('topic-body').getByRole('button', { name: LEVEL_BTN[3] })).toBeEnabled();
  await b3btn.click();
  const shown = await readScreen(page, 'space', 3);
  expect(titlesOf('space', 3)).toContain(shown.title);
});

test('EXP-34: B2 đạt dưới 3 câu đúng, hoặc chơi mức thấp hơn mức cao nhất đã mở, thì không mở B3; đoạn B1 mở B2 vẫn hiện thì không hiện "unlocked"', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  await seedProgress(page, KEN.id, B2_DONE);
  let r = await openReading(page, 'space', 2, 5);
  await playPassage(page, { passage: r.passage, wrong: new Set([0, 1]) });
  await expect(resultBox(page)).toContainText('2 of 4 correct');
  await expect(resultBox(page)).not.toContainText('unlocked');
  expect((await storedKen(page)).topics.space.unlocked).toBe(2);
  r = await openReading(page, 'space', 1, 5);
  await playPassage(page, { passage: r.passage });
  await expect(resultBox(page)).toContainText('4 of 4 correct');
  await expect(resultBox(page)).not.toContainText('unlocked');
  expect((await storedKen(page)).topics.space.unlocked).toBe(2);
  // Chủ đề khác mới ở B1: 3 câu đúng mở B2 như cũ, không phải B3.
  r = await openReading(page, 'body', 1, 5);
  await playPassage(page, { passage: r.passage, wrong: new Set([0]) });
  await expect(resultBox(page)).toContainText('3 of 4 correct');
  await expect(resultBox(page)).not.toContainText('unlocked');
  await expect(resultBox(page)).not.toContainText('unlocked');
});

test('EXP-34: URL ?topic&level=3&seed chơi đoạn B3 kể cả khi chưa mở, cùng seed cùng đoạn; &passage=<id> chỉ nhận id thuộc (chủ đề, mức 3); level=4 hay level=0 hiện màn chọn chủ đề', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  for (const t of TOPICS) expect(b3(t).length, `content/reading.json[${t}]["3"] cần ít nhất 4 đoạn`).toBeGreaterThanOrEqual(4);
  const a = await openReading(page, 'technology', 3, 5);
  await expect(page.getByTestId('topic-technology')).toHaveCount(0);
  const again = await openReading(page, 'technology', 3, 5);
  expect(again.title).toBe(a.title);
  expect(titlesOf('technology', 3)).toContain(a.title);
  expect(titlesOf('technology', 2)).not.toContain(a.title);
  for (const p of b3('math_logic')) {
    const shown = await openReading(page, 'math_logic', 3, 3, p.id);
    expect(shown.title, p.id).toBe(p.title);
  }
  const base = await openReading(page, 'environment', 3, 6);
  for (const id of ['no_such_passage', '%3Cscript%3E', passagesOf('environment', 2)[0].id, passagesOf('space', 3)[0].id]) {
    const shown = await openReading(page, 'environment', 3, 6, id);
    expect(shown.title, `passage=${id}`).toBe(base.title);
  }
  for (const q of ['topic=space&level=4&seed=5', 'topic=space&level=0&seed=5', 'topic=space&level=03&seed=5', 'topic=space&level=3.5&seed=5']) {
    await page.goto(`/reading?${q}`);
    await expect(page.getByTestId('topic-space'), q).toBeVisible();
    await expect(passageBox(page), q).toHaveCount(0);
  }
});

test('EXP-34: màn đọc B3 hiện tên mức "B3", heading là title, mỗi đoạn văn là một <p>, mục Words và nút Start questions; chơi hết thì "Next passage" mở đoạn B3 kế (không lặp lại khi còn đoạn chưa đọc)', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  const first = await openReading(page, 'body', 3, 9);
  await expect(page.getByText('B3', { exact: true }).first()).toBeVisible();
  await expect(paragraphs(page)).toHaveCount(first.passage.text.length);
  await expect(startButton(page)).toBeVisible();
  if (first.passage.glossary.length) {
    await expect(page.getByRole('heading', { name: 'Words', exact: true })).toBeVisible();
    await expect(page.getByTestId('reading-words').locator('li')).toHaveCount(first.passage.glossary.length);
  }
  await expect(choicesOf(page)).toHaveCount(0);
  await playPassage(page, { passage: first.passage });
  await expect(resultBox(page)).toContainText('4 of 4 correct');
  await resultBox(page).getByRole('button', { name: 'Next passage', exact: true }).click();
  const second = await readScreen(page, 'body', 3);
  expect(second.title).not.toBe(first.title);
  await expect(resultBox(page)).toHaveCount(0);
  await expect.poll(async () => (await storedKen(page))?.read).toEqual([first.passage.id]);
});

test('EXP-35: hồ sơ cũ Reading { space: { unlocked: 2, stars: [3, 1] }, read: [] } hiện đúng sao, B1–B2 mở như trước, B3 mở sẵn; chơi lại B2 đạt ngưỡng thì mở B3 mà sao cũ không mất', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  await seedProgress(page, KEN.id, B2_DONE);
  await page.goto('/reading');
  const box = page.getByTestId('topic-space');
  await expect(box.getByRole('button', { name: LEVEL_BTN[1] })).toContainText('3 stars');
  await expect(box.getByRole('button', { name: LEVEL_BTN[2] })).toContainText(/(?<!\d)1 star(?!s)/);
  await expect(box.getByRole('button', { name: LEVEL_BTN[1] })).toBeEnabled();
  await expect(box.getByRole('button', { name: LEVEL_BTN[2] })).toBeEnabled();
  await expect(box.getByRole('button', { name: LEVEL_BTN[3] })).toBeEnabled();
  await expect(box.getByRole('button', { name: LEVEL_BTN[3] })).not.toContainText('Locked');
  for (const t of TOPICS.filter((x) => x !== 'space')) await expect(page.getByTestId(`topic-${t}`).getByRole('button', { name: LEVEL_BTN[2] }), t).toBeEnabled();
  const { passage } = await openReading(page, 'space', 2, 8);
  await playPassage(page, { passage });
  await expect(resultBox(page)).not.toContainText('unlocked');
  await expect.poll(async () => (await storedKen(page))?.topics?.space).toEqual({ unlocked: 3, stars: [3, 3, 0] });
  expect((await storedKen(page)).read).toEqual([passage.id]);
});

test('EXP-35: dữ liệu bị sửa bậy (không phải JSON, unlocked 99, stars 5 phần tử, sao −1) thì /reading vẫn hiện bình thường: chỉ B1 mở, 0 sao, không lỗi console', async ({ page, consoleErrors }) => {
  await mockApi(page, { loggedIn: true });
  await page.goto('/reading');
  await expect(page.getByTestId('topic-space')).toBeVisible();
  const bads = [
    'not json{',
    JSON.stringify({ topics: { space: { unlocked: 99, stars: [0, 0, 0] } }, read: [] }),
    JSON.stringify({ topics: { space: { unlocked: 2, stars: [0, 0, 0, 0, 0] } }, read: [] }),
    JSON.stringify({ topics: { space: { unlocked: 2, stars: [-1, 0, 0] } }, read: [] }),
    JSON.stringify({ topics: { space: { unlocked: 3, stars: [3, 3, 9] } }, read: [] }),
    JSON.stringify('x'),
  ];
  for (const raw of bads) {
    await page.evaluate(([k, v]) => localStorage.setItem(k, v), [KEY, raw]);
    await page.reload();
    const box = page.getByTestId('topic-space');
    await expect(box, raw).toBeVisible();
    await expect(box.getByRole('button', { name: LEVEL_BTN[1] }), raw).toBeEnabled();
    await expect(box.getByRole('button', { name: LEVEL_BTN[1] }), raw).toContainText('0 stars');
    for (const level of [2, 3]) {
      await expect(box.getByRole('button', { name: LEVEL_BTN[level] }), `${raw} B${level}`).toBeEnabled();
      await expect(box.getByRole('button', { name: LEVEL_BTN[level] }), `${raw} B${level}`).not.toContainText('Locked');
    }
  }
  expect(consoleErrors.filter((e) => !/Failed to load resource/.test(e))).toEqual([]);
});

test('EXP-36: điện thoại 360 px: màn chọn chủ đề với ba nút B1–B3 (tầng cao nhất mở sẵn) không cuộn ngang, mọi nút ≥ 44 px', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto('/reading');
  await expect(page.getByTestId('topic-space')).toBeVisible();
  expect(await hasHScroll(page), 'cuộn ngang ở màn chọn').toBe(false);
  for (const t of TOPICS) {
    const buttons = page.getByTestId(`topic-${t}`).getByRole('button');
    await expect(buttons, t).toHaveCount(3);
    for (let i = 0; i < 3; i++) {
      await expectTouchSize(buttons.nth(i), `${t} nút ${i + 1}`);
      const b = await buttons.nth(i).boundingBox();
      expect(b.x).toBeGreaterThanOrEqual(0);
      expect(b.x + b.width, `${t} nút ${i + 1} vượt khung`).toBeLessThanOrEqual(360 + 0.5);
    }
  }
});

test('EXP-36: điện thoại 360 px, đoạn B3 dài nhất không cuộn ngang ở màn đọc và màn câu hỏi; Start questions, Read aloud, Mute, Hide text, Next, lựa chọn ≥ 44 px; chữ ≥ 18 px', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  await recordSpeech(page);
  await page.setViewportSize({ width: 360, height: 740 });
  const all = TOPICS.flatMap((t) => b3(t).map((p) => ({ topic: t, passage: p, words: wordCount(p) })));
  expect(all.length, 'có đoạn B3').toBeGreaterThanOrEqual(20);
  const longest = all.reduce((a, b) => (b.words > a.words ? b : a));
  await openReading(page, longest.topic, 3, 7, longest.passage.id);
  expect(await hasHScroll(page), 'cuộn ngang ở màn đọc').toBe(false);
  expect(await minFontSize(paragraphs(page)), 'cỡ chữ đoạn văn').toBeGreaterThanOrEqual(18);
  await expectTouchSize(startButton(page), 'Start questions');
  const reads = page.getByRole('button', { name: /^Read aloud/ });
  await expect(reads).toHaveCount(longest.passage.text.length);
  for (let i = 0; i < longest.passage.text.length; i++) await expectTouchSize(reads.nth(i), `Read aloud ${i + 1}`);
  await expectTouchSize(page.getByRole('button', { name: 'Mute', exact: true }), 'Mute');
  for (let i = 0; i < longest.passage.text.length; i++) {
    const b = await paragraphs(page).nth(i).boundingBox();
    expect(b.x).toBeGreaterThanOrEqual(0);
    expect(b.x + b.width).toBeLessThanOrEqual(360);
  }
  await startQuestions(page);
  const item = await currentQuestion(page, longest.passage, 0);
  expect(await hasHScroll(page), 'cuộn ngang ở màn câu hỏi').toBe(false);
  expect(await minFontSize(paragraphs(page)), 'cỡ chữ đoạn văn ở màn câu hỏi').toBeGreaterThanOrEqual(18);
  expect(await minFontSize(questionOf(page)), 'cỡ chữ câu hỏi').toBeGreaterThanOrEqual(18);
  expect(await minFontSize(choicesOf(page)), 'cỡ chữ lựa chọn').toBeGreaterThanOrEqual(18);
  const choices = choicesOf(page);
  const n = await choices.count();
  expect(n).toBeGreaterThanOrEqual(3);
  for (let i = 0; i < n; i++) {
    await expectTouchSize(choices.nth(i), `lựa chọn ${i}`);
    const b = await choices.nth(i).boundingBox();
    expect(b.x).toBeGreaterThanOrEqual(0);
    expect(b.x + b.width).toBeLessThanOrEqual(360);
  }
  await expectTouchSize(page.getByRole('button', { name: 'Hide text', exact: true }), 'Hide text');
  await choiceByText(page, item.choices[item.answer]).click();
  await expect(liveFeedback(page)).toContainText('Correct ✓');
  await expectTouchSize(nextButton(page), 'Next');
  expect(await hasHScroll(page), 'cuộn ngang sau khi trả lời').toBe(false);
});

test('EXP-37: axe không có lỗi serious/critical ở màn chọn (B3 mở sẵn và đã mở), màn đọc B3, màn câu hỏi, sau khi trả lời, màn kết thúc; chỉ gọi /api/*, không liên kết ra ngoài', async ({ page, external, baseURL }) => {
  await mockApi(page, { loggedIn: true });
  const requests = [];
  page.on('request', (r) => requests.push(r.url()));
  await page.goto('/reading');
  await expect(page.getByTestId('topic-space').getByRole('button', { name: LEVEL_BTN[3] })).toBeEnabled();
  await expect(page.getByTestId('topic-space').getByRole('button', { name: LEVEL_BTN[3] })).not.toContainText('Locked');
  await a11y(page, 'chọn chủ đề, B3 khóa');
  await page.evaluate(([k, v]) => localStorage.setItem(k, v), [KEY, JSON.stringify({ topics: { space: { unlocked: 3, stars: [3, 3, 0] } }, read: [] })]);
  await page.reload();
  await expect(page.getByTestId('topic-space').getByRole('button', { name: LEVEL_BTN[3] })).toBeEnabled();
  await a11y(page, 'chọn chủ đề, B3 đã mở');
  const { passage } = await openReading(page, 'space', 3, 3);
  await a11y(page, 'màn đọc B3');
  await startQuestions(page);
  await a11y(page, 'câu hỏi B3');
  const it = await currentQuestion(page, passage, 0);
  await choiceByText(page, it.choices[(it.answer + 1) % it.choices.length]).click();
  await expect(liveFeedback(page)).toContainText('Not quite ✗');
  await a11y(page, 'sau khi trả lời');
  await nextButton(page).click();
  for (let k = 1; k < 4; k++) {
    const q = await currentQuestion(page, passage, k);
    await choiceByText(page, q.choices[q.answer]).click();
    await expect(liveFeedback(page)).toContainText('Correct ✓');
    await (k < 3 ? nextButton(page) : seeResultButton(page)).click();
  }
  await expect(resultBox(page)).toBeVisible();
  await a11y(page, 'kết thúc');
  const hrefs = await page.locator('a[href]').evaluateAll((as) => as.map((a) => a.getAttribute('href')));
  expect(hrefs.filter((h) => !/^\/(?!\/)|^#/.test(h))).toEqual([]);
  expect(external).toEqual([]);
  const origin = new URL(baseURL).origin;
  expect(requests.filter((u) => new URL(u).origin !== origin)).toEqual([]);
});

test('EXP-38: xong đoạn B3 thì có celebration (Mebu cheer, "40 points", "Stars: 3"); reading-result vẫn đủ chữ và nút kể cả thì không hiện "unlocked"', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  await seedProgress(page, KEN.id, B2_DONE);
  const { passage } = await openReading(page, 'space', 2, 4);
  await playPassage(page, { passage });
  await expect(resultBox(page)).toContainText('4 of 4 correct');
  await expect(resultBox(page)).not.toContainText('unlocked');
  await expect(resultBox(page).getByRole('button', { name: 'Next passage', exact: true })).toBeVisible();
  await expect(resultBox(page).getByRole('button', { name: 'Choose topic', exact: true })).toBeVisible();
  const cel = page.getByTestId('celebration');
  await expect(cel).toBeVisible();
  await expect(cel.getByTestId('companion')).toHaveAttribute('data-expression', 'cheer');
  await expect(cel.getByTestId('companion')).toHaveAttribute('data-companion', 'mebu');
  await expect(page.getByTestId('celebration-score')).toHaveText(/^40 points$/);
  expect(Number(STARS.exec(await cel.innerText())[1])).toBe(3);
});

test('EXP-38: xong đoạn B3 (4 đúng) cũng có celebration "40 points" và "Stars: 3"; nhân vật Mebu hiện ở màn câu hỏi B3', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  const { passage } = await openReading(page, 'technology', 3, 5);
  await startQuestions(page);
  await expect(page.getByTestId('companion')).toHaveCount(1);
  await expect(page.getByTestId('companion')).toHaveAttribute('data-companion', 'mebu');
  await playPassage(page, { passage, skipStart: true });
  await expect(resultBox(page)).toContainText('4 of 4 correct');
  await expect(resultBox(page)).not.toContainText('unlocked');
  await expect(page.getByTestId('celebration-score')).toHaveText(/^40 points$/);
  expect(Number(STARS.exec(await page.getByTestId('celebration').innerText())[1])).toBe(3);
});

test('EXP-39: một đoạn Reading B3 gửi đúng một lần 4 kết quả: tier 3, skill reading.<chủ đề>, params { p, q, pick, ok }; không mã hồ sơ, không chữ đoạn văn', async ({ page }) => {
  const state = await mockApi(page, { loggedIn: true });
  const list = b3('environment');
  expect(list.length).toBeGreaterThanOrEqual(2);
  const { passage, p } = await openReading(page, 'environment', 3, 13, list[1].id);
  expect(p).toBe(1);
  const log = await playPassage(page, {
    passage,
    wrong: new Set([1, 3]),
    onAnswered: async ({ k }) => {
      if (k < 3) {
        await page.waitForTimeout(150);
        expect(state.attempts, `chưa gửi sau câu ${k + 1}`).toHaveLength(0);
      }
    },
  });
  await expect.poll(() => state.attempts.flatMap((b) => b.attempts).length).toBeGreaterThanOrEqual(4);
  await page.waitForTimeout(500);
  expect(state.attempts, 'đúng một lần gửi').toHaveLength(1);
  const all = state.attempts.flatMap((b) => b.attempts);
  expect(all).toHaveLength(4);
  all.forEach((a, i) => {
    expect(Object.keys(a).sort(), `kết quả ${i}`).toEqual(['answer', 'correct', 'error_code', 'game', 'hint_used', 'params', 'skill', 'step', 'template', 'tier', 'time_ms']);
    expect(a).toMatchObject({
      game: 'reading',
      skill: 'reading.environment',
      template: `reading.${passage.questions[i].type}`,
      tier: 3,
      params: { p, q: i + 1, pick: log[i].pick, ok: log[i].ok },
      answer: String(log[i].pick),
      correct: log[i].ok === 1,
      error_code: null,
      step: null,
      hint_used: false,
    });
    expect(Object.keys(a.params).sort()).toEqual(['ok', 'p', 'pick', 'q']);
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
  expect(sent).not.toContain(KEN.name);
  const texts = [passage.title, passage.id, ...passage.text, ...passage.glossary.flatMap((g) => [g.word, g.meaning]), ...passage.questions.flatMap((q) => [q.question, q.explanation, ...q.choices])];
  for (const t of texts.filter((x) => x.length >= 8)) expect(sent.includes(t), `body không được chứa chữ: ${t}`).toBe(false);
});
