// RDG-16..26: STEM Reading trên bản build, /api/* được giả lập, speechSynthesis được giả lập.
// Hợp đồng giao diện (query string, data-testid, tên nút, khóa localStorage): xem đầu file reading-helpers.js.
import { test, expect } from './fixtures.js';
import AxeBuilder from '@axe-core/playwright';
import { mockApi, KEN } from './api-mock.js';
import { recordSpeech, spoken, noSpeech, accName } from './memory-helpers.js';
import {
  TOPICS, TOPIC_NAME, LEVEL_BTN, content, passagesOf, wordCount, readingUrl, passageBox, paragraphs, choicesOf, questionOf, liveFeedback, nextButton, seeResultButton,
  startButton, header, resultBox, choiceByText, readScreen, openReading, startQuestions, currentQuestion, playPassage, seedProgress, stored, minFontSize, expectTouchSize, usable, hasHScroll,
} from './reading-helpers.js';

async function a11y(page, where) {
  const r = await new AxeBuilder({ page }).analyze();
  expect(r.violations.filter((v) => ['serious', 'critical'].includes(v.impact)).map((v) => `${where}: ${v.id}`)).toEqual([]);
}
const titlesOf = (topic, level) => passagesOf(topic, level).map((p) => p.title);
const storedKen = (page) => stored(page, KEN.id);
// Tên truy cập của lựa chọn khi chưa trả lời, theo thứ tự hiển thị.
async function choiceNames(page) {
  const choices = choicesOf(page);
  const n = await choices.count();
  const names = [];
  for (let i = 0; i < n; i++) names.push(await accName(choices.nth(i)));
  return names;
}

test('RDG-16: chưa đăng nhập thì /reading nhắc chọn người chơi và có liên kết về /', async ({ page }) => {
  await mockApi(page);
  await page.goto('/reading');
  await expect(page.getByText('Please choose your player first.')).toBeVisible();
  await expect(page.locator('a[href="/"]').first()).toBeVisible();
  await expect(page.getByTestId('topic-space')).toHaveCount(0);
  await expect(passageBox(page)).toHaveCount(0);
});

test('RDG-16: đã đăng nhập thì hiện 5 chủ đề kèm tên, mỗi chủ đề ba nút B1, B2, B3; B1 mở với 0 sao, B2 và B3 cũng bấm được, không còn Locked (OPN-03)', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  await page.goto('/reading');
  await expect(page.getByTestId('topic-space')).toBeVisible();
  for (const t of TOPICS) {
    const box = page.getByTestId(`topic-${t}`);
    await expect(box, t).toHaveCount(1);
    await expect(box, t).toContainText(TOPIC_NAME[t]);
    for (const level of [1, 2, 3]) await expect(box.getByRole('button', { name: LEVEL_BTN[level] }), `${t} mức ${level}`).toHaveCount(1);
    await expect(box.getByRole('button'), t).toHaveCount(3);
    await expect(box.getByRole('button', { name: LEVEL_BTN[1] })).toBeEnabled();
    await expect(box.getByRole('button', { name: LEVEL_BTN[1] })).not.toContainText('Locked');
    await expect(box.getByRole('button', { name: LEVEL_BTN[1] })).toContainText(/(?<!\d)0 stars/);
    for (const level of [2, 3]) {
      await expect(box.getByRole('button', { name: LEVEL_BTN[level] })).toBeEnabled();
      await expect(box.getByRole('button', { name: LEVEL_BTN[level] })).not.toContainText('Locked');
    }
  }
});

test('RDG-16: mức đã mở bấm được và kèm số sao tốt nhất; bấm một mức thì hiện màn đọc đoạn văn của đúng chủ đề và mức', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  await seedProgress(page, KEN.id, { topics: { space: { unlocked: 2, stars: [3, 1] }, body: { unlocked: 1, stars: [2, 0] } }, read: [] });
  await page.goto('/reading');
  const space = page.getByTestId('topic-space');
  await expect(space).toBeVisible();
  await expect(space.getByRole('button', { name: LEVEL_BTN[1] })).toContainText(/(?<!\d)3 stars/);
  await expect(space.getByRole('button', { name: LEVEL_BTN[2] })).toContainText(/(?<!\d)1 star/);
  await expect(space.getByRole('button', { name: LEVEL_BTN[2] })).toBeEnabled();
  await expect(space.getByRole('button', { name: LEVEL_BTN[2] })).not.toContainText('Locked');
  await expect(page.getByTestId('topic-body').getByRole('button', { name: LEVEL_BTN[1] })).toContainText(/(?<!\d)2 stars/);
  await expect(page.getByTestId('topic-body').getByRole('button', { name: LEVEL_BTN[2] })).toBeEnabled(); // chủ đề khác không đổi
  await expect(page.getByTestId('topic-technology').getByRole('button', { name: LEVEL_BTN[2] })).toBeEnabled();
  await space.getByRole('button', { name: LEVEL_BTN[2] }).click();
  const shown = await readScreen(page, 'space', 2);
  expect(titlesOf('space', 2)).toContain(shown.title);
  await expect(page.getByTestId('topic-space')).toHaveCount(0);
});

test('RDG-16: bấm B1 của một chủ đề khác thì hiện đoạn của chủ đề và mức đó', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  await page.goto('/reading');
  await expect(page.getByTestId('topic-math_logic')).toBeVisible();
  await page.getByTestId('topic-math_logic').getByRole('button', { name: LEVEL_BTN[1] }).click();
  const shown = await readScreen(page, 'math_logic', 1);
  expect(titlesOf('math_logic', 1)).toContain(shown.title);
});

test('RDG-17: URL có topic, level, seed thì bỏ qua màn chọn, kể cả mức chưa mở; cùng seed thì cùng đoạn; đoạn thuộc đúng (chủ đề, mức)', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  const a = await openReading(page, 'technology', 2, 5); // mức 2 chưa mở
  await expect(page.getByTestId('topic-technology')).toHaveCount(0);
  await expect(choicesOf(page)).toHaveCount(0);
  const b = await openReading(page, 'technology', 2, 5);
  expect(b.title).toBe(a.title);
  expect(titlesOf('technology', 2)).toContain(a.title);
  expect(titlesOf('technology', 1)).not.toContain(a.title);
});

test('RDG-17: nhiều seed cho ít nhất 2 đoạn khác nhau khi chưa đọc đoạn nào', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  const seen = new Set();
  for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) seen.add((await openReading(page, 'environment', 1, seed)).title);
  expect(seen.size).toBeGreaterThanOrEqual(2);
  for (const t of seen) expect(titlesOf('environment', 1)).toContain(t);
});

test('RDG-17: đoạn đã đọc (trong localStorage) được tránh khi còn đoạn chưa đọc; chỉ còn một đoạn chưa đọc thì mọi seed ra đúng đoạn đó', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  const list = passagesOf('body', 1);
  const keep = list.length - 1;
  await seedProgress(page, KEN.id, { topics: {}, read: list.filter((_, i) => i !== keep).map((p) => p.id) });
  for (const seed of [1, 2, 3, 11]) expect((await openReading(page, 'body', 1, seed)).title, `seed ${seed}`).toBe(list[keep].title);
});

test('RDG-17: tất cả đã đọc thì vẫn mở được một đoạn của (chủ đề, mức) đó; dữ liệu lưu hỏng thì vẫn chơi được', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  const list = passagesOf('space', 2);
  await seedProgress(page, KEN.id, { topics: {}, read: [...list.map((p) => p.id), 'old_deleted_id', 42] });
  const shown = await openReading(page, 'space', 2, 4);
  expect(titlesOf('space', 2)).toContain(shown.title);
  // Dữ liệu hỏng: không phải JSON.
  await page.evaluate((k) => localStorage.setItem(k, 'not json{'), `kl_reading_${KEN.id}`);
  const again = await openReading(page, 'space', 1, 4);
  expect(titlesOf('space', 1)).toContain(again.title);
  await page.goto('/reading');
  await expect(page.getByTestId('topic-space').getByRole('button', { name: LEVEL_BTN[2] })).toBeEnabled();
});

test('RDG-17: topic hoặc level không hợp lệ thì hiện màn chọn chủ đề; thiếu seed thì vẫn chơi', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  for (const q of ['topic=cooking&level=1&seed=5', 'topic=space&level=4&seed=5', 'topic=space&level=0&seed=5', 'topic=space&level=abc&seed=5', 'level=1&seed=5', 'topic=%3Cscript%3E&level=1', 'topic=space&level=1.5&seed=5']) {
    await page.goto(`/reading?${q}`);
    await expect(page.getByTestId('topic-space'), q).toBeVisible();
    await expect(passageBox(page), q).toHaveCount(0);
    await expect(choicesOf(page), q).toHaveCount(0);
  }
  await page.goto('/reading?topic=space&level=1');
  const shown = await readScreen(page, 'space', 1);
  expect(titlesOf('space', 1)).toContain(shown.title);
});

test('RDG-18: &passage=<id> ép chơi đúng đoạn đó nếu thuộc (chủ đề, mức) trong URL, kể cả mức chưa mở', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  for (const [topic, level] of [['space', 1], ['math_logic', 2]]) {
    for (const p of passagesOf(topic, level)) {
      const shown = await openReading(page, topic, level, 3, p.id);
      expect(shown.title, `${topic} mức ${level} ${p.id}`).toBe(p.title);
    }
  }
});

test('RDG-18: id lạ hay thuộc (chủ đề, mức) khác thì bị bỏ qua như không có tham số', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  const base = await openReading(page, 'environment', 1, 6);
  const others = [
    'no_such_passage',
    '%3Cscript%3E',
    passagesOf('environment', 2)[0].id, // cùng chủ đề, mức khác
    passagesOf('space', 1)[0].id, // chủ đề khác, cùng mức
    passagesOf('space', 2)[1].id,
  ];
  for (const id of others) {
    const shown = await openReading(page, 'environment', 1, 6, id);
    expect(shown.title, `passage=${id}`).toBe(base.title);
  }
});

test('RDG-18: seed vẫn quyết định thứ tự lựa chọn của đoạn bị ép: cùng seed cùng thứ tự, nhiều seed cho nhiều thứ tự', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  const passage = passagesOf('technology', 1)[0];
  const orderFor = async (seed) => {
    await openReading(page, 'technology', 1, seed, passage.id);
    await startQuestions(page);
    return (await choiceNames(page)).join('|');
  };
  const first = await orderFor(2);
  expect(await orderFor(2)).toBe(first);
  expect([...(await choiceNames(page))].sort()).toEqual([...passage.questions[0].choices].sort());
  const seen = new Set([first]);
  for (const seed of [3, 4, 5, 6, 7, 8, 9, 10]) seen.add(await orderFor(seed));
  expect(seen.size).toBeGreaterThan(1);
});

test('RDG-19: màn đọc hiện tên chủ đề và mức, title làm heading, mỗi đoạn văn là một <p> trong reading-passage, mục Words, nút Start questions; chưa có câu hỏi', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  for (const [topic, level] of [['space', 1], ['body', 2], ['math_logic', 1]]) {
    const { passage } = await openReading(page, topic, level, 9);
    const where = `${topic} mức ${level}: ${passage.title}`;
    const body = await page.locator('body').innerText();
    expect(body, where).toContain(TOPIC_NAME[topic]);
    expect(body, where).toMatch(level === 1 ? /\bB1\b/ : /\bB2\b/);
    const box = passageBox(page);
    await expect(box.getByRole('heading', { name: passage.title, exact: true }), where).toBeVisible();
    await expect(paragraphs(page), where).toHaveCount(passage.text.length);
    for (let i = 0; i < passage.text.length; i++) await expect(paragraphs(page).nth(i), `${where} đoạn ${i + 1}`).toHaveText(passage.text[i]);
    await expect(startButton(page), where).toBeVisible();
    await expect(questionOf(page), where).toHaveCount(0);
    await expect(page.getByTestId('reading-choices'), where).toHaveCount(0);
    await expect(header(page, 1), where).toHaveCount(0);
  }
});

test('RDG-19: mục Words liệt kê glossary dạng "word: meaning"; không có mục Words nếu glossary rỗng', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  const all = TOPICS.flatMap((t) => [1, 2].flatMap((l) => passagesOf(t, l).map((p) => ({ topic: t, level: l, passage: p }))));
  const withGlossary = all.find(({ passage }) => passage.glossary.length > 0);
  const without = all.find(({ passage }) => passage.glossary.length === 0); // có thể không có đoạn nào như vậy
  expect(withGlossary, 'phải có ít nhất một đoạn có từ vựng').toBeTruthy();
  for (const { topic, level, passage } of [withGlossary, ...(without ? [without] : [])]) {
    await openReading(page, topic, level, 2, passage.id);
    const words = page.getByTestId('reading-words');
    if (passage.glossary.length === 0) {
      await expect(page.getByRole('heading', { name: 'Words', exact: true })).toHaveCount(0);
      await expect(words).toHaveCount(0);
    } else {
      await expect(page.getByRole('heading', { name: 'Words', exact: true })).toHaveCount(1);
      await expect(words).toBeVisible();
      const items = words.locator('li');
      await expect(items).toHaveCount(passage.glossary.length);
      for (let i = 0; i < passage.glossary.length; i++) await expect(items.nth(i)).toHaveText(`${passage.glossary[i].word}: ${passage.glossary[i].meaning}`);
    }
  }
});

test('RDG-19: bấm Start questions thì sang câu 1', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  const { passage } = await openReading(page, 'space', 1, 9);
  await startQuestions(page);
  await expect(questionOf(page)).toContainText(passage.questions[0].question);
});

test('RDG-20: màn câu hỏi có "Question N of 4", câu hỏi, mỗi lựa chọn là button tên đúng chữ, đoạn văn vẫn hiện; chọn bằng Tab rồi Enter', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  const { passage } = await openReading(page, 'body', 2, 11);
  await startQuestions(page);
  const item = await currentQuestion(page, passage, 0);
  await expect(choicesOf(page)).toHaveCount(4);
  expect([...(await choiceNames(page))].sort()).toEqual([...item.choices].sort());
  await expect(paragraphs(page)).toHaveCount(passage.text.length);
  await expect(paragraphs(page).first()).toBeVisible();
  const choices = choicesOf(page);
  for (let k = 0; k < 60 && !(await choices.nth(0).evaluate((el) => el === document.activeElement)); k++) await page.keyboard.press('Tab');
  await expect(choices.nth(0)).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(liveFeedback(page)).toBeVisible();
  await expect(nextButton(page)).toBeVisible();
});

test('RDG-20: chọn bằng Space ở lựa chọn thứ hai; sau Next hiện "Question 2 of 4"', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  await openReading(page, 'body', 2, 11);
  await startQuestions(page);
  const choices = choicesOf(page);
  for (let k = 0; k < 60 && !(await choices.nth(0).evaluate((el) => el === document.activeElement)); k++) await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await expect(choices.nth(1)).toBeFocused();
  await page.keyboard.press(' ');
  await expect(liveFeedback(page)).toBeVisible();
  await nextButton(page).click();
  await expect(header(page, 2)).toBeVisible();
});

test('RDG-20: nút Hide text / Show text (aria-expanded) ẩn và hiện đoạn văn mà không mất câu đang làm', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  const { passage } = await openReading(page, 'environment', 2, 4);
  await startQuestions(page);
  const item = await currentQuestion(page, passage, 0);
  const hide = page.getByRole('button', { name: 'Hide text', exact: true });
  await expect(hide).toHaveAttribute('aria-expanded', 'true');
  await hide.click();
  const show = page.getByRole('button', { name: 'Show text', exact: true });
  await expect(show).toHaveAttribute('aria-expanded', 'false');
  await expect(paragraphs(page).first()).toBeHidden();
  await expect(page.getByRole('button', { name: 'Hide text', exact: true })).toHaveCount(0);
  // Câu đang làm vẫn còn nguyên và trả lời được khi đoạn văn đang ẩn.
  await expect(header(page, 1)).toBeVisible();
  await expect(questionOf(page)).toContainText(item.question);
  expect([...(await choiceNames(page))].sort()).toEqual([...item.choices].sort());
  await choiceByText(page, item.choices[item.answer]).click();
  await expect(liveFeedback(page)).toContainText('Correct ✓');
  await show.click();
  await expect(page.getByRole('button', { name: 'Hide text', exact: true })).toHaveAttribute('aria-expanded', 'true');
  await expect(paragraphs(page)).toHaveCount(passage.text.length);
  await expect(paragraphs(page).first()).toBeVisible();
  await expect(header(page, 1)).toBeVisible();
  await expect(liveFeedback(page)).toContainText('Correct ✓'); // phản hồi vẫn còn
  await expect(nextButton(page)).toBeVisible();
});

test('RDG-21: chọn sai thì "Not quite ✗" kèm explanation, đáp án đúng có ✓, lựa chọn sai có ✗, các nút khác khóa, Next nhận focus', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  const { passage } = await openReading(page, 'technology', 1, 4);
  await startQuestions(page);
  const item = await currentQuestion(page, passage, 0);
  const wrongIdx = (item.answer + 1) % 4;
  await choiceByText(page, item.choices[wrongIdx]).click();
  const live = liveFeedback(page);
  await expect(live).toContainText('Not quite ✗');
  await expect(live).toContainText(item.explanation);
  const choices = choicesOf(page);
  await expect(choices.filter({ hasText: '✓' })).toHaveCount(1);
  await expect(choices.filter({ hasText: '✓' })).toContainText(item.choices[item.answer]);
  await expect(choices.filter({ hasText: '✗' })).toHaveCount(1);
  await expect(choices.filter({ hasText: '✗' })).toContainText(item.choices[wrongIdx]);
  for (let i = 0; i < 4; i++) expect(await usable(choices.nth(i)), `lựa chọn ${i} phải bị khóa`).toBe(false);
  await expect(nextButton(page)).toBeVisible();
  await expect(nextButton(page)).toBeFocused();
});

test('RDG-21: chọn đúng thì "Correct ✓" kèm explanation, chỉ có dấu ✓, không có ✗', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  const { passage } = await openReading(page, 'technology', 1, 4);
  await startQuestions(page);
  const item = await currentQuestion(page, passage, 0);
  await choiceByText(page, item.choices[item.answer]).click();
  await expect(liveFeedback(page)).toContainText('Correct ✓');
  await expect(liveFeedback(page)).toContainText(item.explanation);
  await expect(choicesOf(page).filter({ hasText: '✓' })).toHaveCount(1);
  await expect(choicesOf(page).filter({ hasText: '✗' })).toHaveCount(0);
  await expect(nextButton(page)).toBeFocused();
});

test('RDG-21: ở câu cuối nút là "See result" và nhận focus; không còn nút Next', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  const { passage } = await openReading(page, 'technology', 1, 4);
  await startQuestions(page);
  for (let k = 0; k < 3; k++) {
    const it = await currentQuestion(page, passage, k);
    await choiceByText(page, it.choices[it.answer]).click();
    await expect(liveFeedback(page)).toContainText('Correct ✓');
    await nextButton(page).click();
  }
  const last = await currentQuestion(page, passage, 3);
  await choiceByText(page, last.choices[(last.answer + 2) % 4]).click();
  await expect(liveFeedback(page)).toContainText('Not quite ✗');
  await expect(liveFeedback(page)).toContainText(last.explanation);
  await expect(seeResultButton(page)).toBeVisible();
  await expect(seeResultButton(page)).toBeFocused();
  await expect(nextButton(page)).toHaveCount(0);
});

test('RDG-22: có speechSynthesis thì mỗi đoạn văn có nút Read aloud riêng (tên phân biệt), đọc đúng đoạn đó với lang en-US, không tự đọc', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  await recordSpeech(page);
  const { passage } = await openReading(page, 'space', 2, 8);
  const reads = page.getByRole('button', { name: /^Read aloud/ });
  await expect(reads).toHaveCount(passage.text.length);
  const names = [];
  for (let i = 0; i < passage.text.length; i++) names.push(await accName(reads.nth(i)));
  expect(new Set(names).size, `tên phải phân biệt: ${names}`).toBe(names.length);
  expect(names).toContain('Read aloud paragraph 2');
  await expect(page.getByRole('button', { name: 'Mute', exact: true })).toHaveAttribute('aria-pressed', 'false');
  await page.waitForTimeout(400);
  expect(await spoken(page), 'không tự đọc khi chưa bấm').toEqual([]);
  await page.getByRole('button', { name: 'Read aloud paragraph 2', exact: true }).click();
  await expect.poll(async () => (await spoken(page)).length).toBeGreaterThan(0);
  const said = await spoken(page);
  const all = said.map((s) => s.text).join('\n');
  expect(all).toContain(passage.text[1]);
  expect(all, 'chỉ đọc đoạn được bấm').not.toContain(passage.text[0]);
  for (const s of said) expect(s.lang, s.text).toBe('en-US');
  // Bấm đoạn đầu thì đọc đoạn đầu.
  await page.getByRole('button', { name: 'Read aloud paragraph 1', exact: true }).click();
  await expect.poll(async () => (await spoken(page)).map((s) => s.text).join('\n')).toContain(passage.text[0]);
});

test('RDG-22: ở màn câu hỏi không tự đọc khi chưa bấm; bật Mute (aria-pressed=true) thì Read aloud không đọc gì', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  await recordSpeech(page);
  await openReading(page, 'space', 1, 8);
  const mute = page.getByRole('button', { name: 'Mute', exact: true });
  await expect(mute).toHaveAttribute('aria-pressed', 'false');
  await mute.click();
  await expect(mute).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: /^Read aloud/ }).first().click();
  await startQuestions(page);
  await page.waitForTimeout(400);
  expect(await spoken(page)).toEqual([]);
  const reads = page.getByRole('button', { name: /^Read aloud/ });
  if ((await reads.count()) > 0) await reads.first().click();
  await page.waitForTimeout(300);
  expect(await spoken(page)).toEqual([]);
});

test('RDG-22: không có speechSynthesis thì không hiện Read aloud, vẫn chơi hết, không lỗi console, không request đọc chữ', async ({ page, external, consoleErrors }) => {
  await mockApi(page, { loggedIn: true });
  await noSpeech(page);
  const requests = [];
  page.on('request', (r) => requests.push({ url: r.url(), type: r.resourceType() }));
  const { passage } = await openReading(page, 'space', 1, 8);
  await expect(page.getByRole('button', { name: /^Read aloud/ })).toHaveCount(0);
  await startQuestions(page);
  await expect(page.getByRole('button', { name: /^Read aloud/ })).toHaveCount(0);
  await playPassage(page, { passage, wrong: new Set([2]), skipStart: true });
  await expect(resultBox(page)).toContainText('3 of 4 correct');
  expect(consoleErrors.filter((e) => !/Failed to load resource/.test(e))).toEqual([]);
  expect(external).toEqual([]);
  expect(requests.filter((r) => ['fetch', 'xhr', 'media', 'other'].includes(r.type) && !new URL(r.url).pathname.startsWith('/api/'))).toEqual([]);
});

test('RDG-23: 4 đúng thì "4 of 4 correct", "3 stars", không hiện "unlocked", có Next passage và Choose topic; tiến độ lưu theo RDG-13', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  const { passage } = await openReading(page, 'space', 1, 9);
  await playPassage(page, { passage });
  const result = resultBox(page);
  await expect(result).toContainText('4 of 4 correct');
  await expect(result).toContainText(/(?<!\d)3 stars/);
  await expect(result).not.toContainText('unlocked');
  await expect(result.getByRole('button', { name: 'Next passage', exact: true })).toBeVisible();
  await expect(result.getByRole('button', { name: 'Choose topic', exact: true })).toBeVisible();
  await expect.poll(async () => (await storedKen(page))?.topics?.space).toEqual({ unlocked: 2, stars: [3, 0, 0] });
  expect((await storedKen(page)).read).toEqual([passage.id]);
  await result.getByRole('button', { name: 'Choose topic', exact: true }).click();
  await expect(page.getByTestId('topic-space').getByRole('button', { name: LEVEL_BTN[2] })).toBeEnabled();
  await expect(page.getByTestId('topic-space').getByRole('button', { name: LEVEL_BTN[1] })).toContainText(/(?<!\d)3 stars/);
  await expect(page.getByTestId('topic-body').getByRole('button', { name: LEVEL_BTN[2] })).toBeEnabled();
});

test('RDG-23: 3 đúng thì "3 of 4 correct", "2 stars", không hiện "unlocked"', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  const { passage } = await openReading(page, 'body', 1, 2);
  await playPassage(page, { passage, wrong: new Set([1]) });
  await expect(resultBox(page)).toContainText('3 of 4 correct');
  await expect(resultBox(page)).toContainText(/(?<!\d)2 stars/);
  await expect(resultBox(page)).not.toContainText('unlocked');
});

test('RDG-23: 2 đúng thì "1 star", không mở B2, vẫn có Next passage; lưu 1 sao và chưa mở mức 2', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  const { passage } = await openReading(page, 'body', 1, 2);
  await playPassage(page, { passage, wrong: new Set([0, 3]) });
  const result = resultBox(page);
  await expect(result).toContainText('2 of 4 correct');
  await expect(result).toContainText(/(?<!\d)1 star/);
  await expect(result).not.toContainText('unlocked');
  await expect(result.getByRole('button', { name: 'Next passage', exact: true })).toBeEnabled();
  await expect.poll(async () => (await storedKen(page))?.topics?.body).toEqual({ unlocked: 1, stars: [1, 0, 0] });
});

test('RDG-23: dưới 2 đúng thì 0 sao, có lời động viên, không có Failed hay Game over, không mở B2, vẫn chơi tiếp được', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  const { passage } = await openReading(page, 'body', 1, 2);
  await playPassage(page, { passage, wrong: new Set([0, 1, 2]) });
  const result = resultBox(page);
  await expect(result).toContainText('1 of 4 correct');
  await expect(result).toContainText(/(?<!\d)0 stars/);
  const text = await result.innerText();
  expect(text).not.toMatch(/Failed|Game over/i);
  expect(text).not.toContain('unlocked');
  const rest = text.replace(/\d+ of 4 correct|\d+ stars?|Next passage|Choose topic/g, '').replace(/[^A-Za-z]/g, '');
  expect(rest.length, `lời động viên trong: ${text}`).toBeGreaterThanOrEqual(8);
  await result.getByRole('button', { name: 'Next passage', exact: true }).click();
  await expect(startButton(page)).toBeVisible();
});

test('RDG-23: làm xong đoạn B2 thì không có thì không hiện "unlocked"; B1 đã mở B2 từ trước thì chơi lại B1 4 đúng cũng không hiện thì không hiện "unlocked"', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  const { passage } = await openReading(page, 'environment', 2, 3); // mức 2 qua URL khi chưa mở
  await playPassage(page, { passage });
  await expect(resultBox(page)).toContainText('4 of 4 correct');
  await expect(resultBox(page)).not.toContainText('unlocked');
  await expect.poll(async () => (await storedKen(page))?.topics?.environment).toEqual({ unlocked: 1, stars: [0, 3, 0] });
  expect((await storedKen(page)).read).toEqual([passage.id]);
  // Chơi lại B1 khi mức 2 đã mở từ trước (đặt thẳng vào localStorage, rồi mở lại).
  await page.evaluate(([k, v]) => localStorage.setItem(k, v), [`kl_reading_${KEN.id}`, JSON.stringify({ topics: { environment: { unlocked: 2, stars: [1, 0] } }, read: [] })]);
  const b1 = await openReading(page, 'environment', 1, 3);
  await playPassage(page, { passage: b1.passage });
  await expect(resultBox(page)).toContainText('4 of 4 correct');
  await expect(resultBox(page)).not.toContainText('unlocked');
  await expect.poll(async () => (await storedKen(page))?.topics?.environment).toEqual({ unlocked: 2, stars: [3, 0, 0] });
});

test('RDG-23: Next passage mở đoạn kế cùng chủ đề và mức, ưu tiên đoạn chưa đọc (không lặp lại đoạn vừa làm)', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  const first = await openReading(page, 'math_logic', 1, 5);
  await playPassage(page, { passage: first.passage });
  await resultBox(page).getByRole('button', { name: 'Next passage', exact: true }).click();
  const second = await readScreen(page, 'math_logic', 1);
  expect(second.title, 'đoạn vừa đọc không được chọn lại khi còn đoạn chưa đọc').not.toBe(first.title);
  await expect(resultBox(page)).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Start questions', exact: true })).toBeVisible();
  await playPassage(page, { passage: second.passage, wrong: new Set([1]) });
  await expect(resultBox(page)).toContainText('3 of 4 correct');
  await resultBox(page).getByRole('button', { name: 'Next passage', exact: true }).click();
  const third = await readScreen(page, 'math_logic', 1);
  expect([first.title, second.title]).not.toContain(third.title);
  await expect.poll(async () => (await storedKen(page))?.read).toEqual([first.passage.id, second.passage.id]);
});

test('RDG-24: sau câu thứ 4 đúng 4 kết quả được gửi một lần, đúng trường RDG-15, không mã hồ sơ, không chữ đoạn văn; trước đó không gửi gì', async ({ page }) => {
  const state = await mockApi(page, { loggedIn: true });
  const { passage, p } = await openReading(page, 'environment', 2, 13, passagesOf('environment', 2)[1].id);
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
  expect(p).toBe(1);
  all.forEach((a, i) => {
    expect(Object.keys(a).sort(), `kết quả ${i}`).toEqual(['answer', 'correct', 'error_code', 'game', 'hint_used', 'params', 'skill', 'step', 'template', 'tier', 'time_ms']);
    expect(a).toMatchObject({
      game: 'reading',
      skill: 'reading.environment',
      template: `reading.${passage.questions[i].type}`,
      tier: 2,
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
  // Chữ ngắn (ví dụ lựa chọn "3") có thể trùng với số trong JSON, chỉ kiểm chữ đủ dài để không thể là số liệu.
  for (const t of texts.filter((x) => x.length >= 8)) expect(sent.includes(t), `body không được chứa chữ: ${t}`).toBe(false);
});

test('RDG-24: làm tiếp đoạn thứ hai thì gửi thêm một lần 4 kết quả; bỏ giữa chừng thì không ghi gì và đoạn chưa tính là đã đọc', async ({ page }) => {
  const state = await mockApi(page, { loggedIn: true });
  const first = await openReading(page, 'technology', 1, 5);
  await playPassage(page, { passage: first.passage });
  await expect.poll(() => state.attempts.length).toBe(1);
  await resultBox(page).getByRole('button', { name: 'Next passage', exact: true }).click();
  const second = await readScreen(page, 'technology', 1);
  await playPassage(page, { passage: second.passage, wrong: new Set([0]) });
  await expect.poll(() => state.attempts.length).toBe(2);
  expect(state.attempts.map((b) => b.attempts.length)).toEqual([4, 4]);
  expect(state.attempts[1].attempts[0]).toMatchObject({ correct: false, params: { q: 1, ok: 0 } });
  // Bỏ giữa chừng: trả lời hai câu rồi rời trang.
  const third = await openReading(page, 'space', 1, 21);
  await startQuestions(page);
  for (let k = 0; k < 2; k++) {
    const it = await currentQuestion(page, third.passage, k);
    await choiceByText(page, it.choices[it.answer]).click();
    await expect(liveFeedback(page)).toContainText('Correct ✓');
    await nextButton(page).click();
  }
  await page.goto('/');
  await page.waitForTimeout(500);
  expect(state.attempts).toHaveLength(2);
  expect((await storedKen(page)).read).not.toContain(third.passage.id);
});

test('RDG-25: /reading chỉ gọi /api/* của Kids Lab, không liên kết ra ngoài, không lỗi trợ năng nghiêm trọng ở cả 5 màn', async ({ page, external, baseURL }) => {
  await mockApi(page, { loggedIn: true });
  const requests = [];
  page.on('request', (r) => requests.push(r.url()));
  await page.goto('/reading');
  await expect(page.getByTestId('topic-space')).toBeVisible();
  await a11y(page, 'chọn chủ đề');
  const { passage } = await openReading(page, 'space', 1, 3);
  await a11y(page, 'màn đọc');
  await startQuestions(page);
  await a11y(page, 'câu hỏi');
  const it = await currentQuestion(page, passage, 0);
  await choiceByText(page, it.choices[(it.answer + 1) % 4]).click();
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
  expect(requests.filter((u) => new URL(u).pathname.startsWith('/api/') === false && /\.(png|jpe?g|gif|webp|mp3|wav|ogg)(\?|$)/i.test(u))).toEqual([]);
});

test('RDG-26: đoạn văn, câu hỏi và lựa chọn cỡ chữ ít nhất 18 px; đoạn văn rộng tối đa 44 rem trên desktop', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  await page.setViewportSize({ width: 1280, height: 900 });
  const { passage } = await openReading(page, 'technology', 2, 6);
  expect(await minFontSize(paragraphs(page)), 'cỡ chữ đoạn văn').toBeGreaterThanOrEqual(18);
  const rem = await page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).fontSize));
  const widths = [];
  for (let i = 0; i < passage.text.length; i++) widths.push((await paragraphs(page).nth(i).boundingBox()).width);
  for (const w of widths) {
    expect(w, 'đoạn văn có chỗ để hiện').toBeGreaterThan(200);
    expect(w, `đoạn văn rộng ${w}px, tối đa 44 rem = ${44 * rem}px`).toBeLessThanOrEqual(44 * rem + 0.5);
  }
  await startQuestions(page);
  expect(await minFontSize(paragraphs(page)), 'cỡ chữ đoạn văn ở màn câu hỏi').toBeGreaterThanOrEqual(18);
  expect(await minFontSize(questionOf(page)), 'cỡ chữ câu hỏi').toBeGreaterThanOrEqual(18);
  expect(await minFontSize(choicesOf(page)), 'cỡ chữ lựa chọn').toBeGreaterThanOrEqual(18);
  const w2 = (await paragraphs(page).first().boundingBox()).width;
  expect(w2).toBeLessThanOrEqual(44 * rem + 0.5);
});

test('RDG-26: điện thoại 360 px, đoạn dài nhất không cuộn ngang ở màn đọc và màn câu hỏi, các nút cao rộng ít nhất 44 px', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  await recordSpeech(page);
  await page.setViewportSize({ width: 360, height: 740 });
  // Đoạn dài nhất trong file.
  const all = TOPICS.flatMap((t) => [1, 2].flatMap((l) => passagesOf(t, l).map((p) => ({ topic: t, level: l, passage: p, words: wordCount(p) }))));
  const longest = all.reduce((a, b) => (b.words > a.words ? b : a));
  await openReading(page, longest.topic, longest.level, 7, longest.passage.id);
  expect(await hasHScroll(page), 'cuộn ngang ở màn đọc').toBe(false);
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
  const choices = choicesOf(page);
  for (let i = 0; i < 4; i++) {
    await expectTouchSize(choices.nth(i), `lựa chọn ${i}`);
    const b = await choices.nth(i).boundingBox();
    expect(b.x).toBeGreaterThanOrEqual(0);
    expect(b.x + b.width).toBeLessThanOrEqual(360);
  }
  await expectTouchSize(page.getByRole('button', { name: 'Hide text', exact: true }), 'Hide text');
  const muteQ = page.getByRole('button', { name: 'Mute', exact: true });
  if ((await muteQ.count()) > 0) await expectTouchSize(muteQ, 'Mute (câu hỏi)');
  const readsQ = page.getByRole('button', { name: /^Read aloud/ });
  for (let i = 0; i < (await readsQ.count()); i++) await expectTouchSize(readsQ.nth(i), `Read aloud ${i + 1} (câu hỏi)`);
  await choiceByText(page, item.choices[item.answer]).click();
  await expect(nextButton(page)).toBeVisible();
  await expectTouchSize(nextButton(page), 'Next');
  expect(await hasHScroll(page), 'cuộn ngang sau khi trả lời').toBe(false);
  await page.getByRole('button', { name: 'Hide text', exact: true }).click();
  await expectTouchSize(page.getByRole('button', { name: 'Show text', exact: true }), 'Show text');
  expect(await hasHScroll(page), 'cuộn ngang khi ẩn đoạn văn').toBe(false);
});
