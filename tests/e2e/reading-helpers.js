// Dùng chung cho e2e STEM Reading (không phải file test).
//
// Hợp đồng giao diện mà các test dựa vào (ghi cả trong specs/reading.md, mục "Quy ước cho test"):
// - `/reading?topic=<topic>&level=<1-3>&seed=<số nguyên dương>[&passage=<id>]`: bỏ qua màn chọn chủ đề (RDG-17, RDG-18).
// - Màn chọn chủ đề: mỗi chủ đề là một khối `data-testid="topic-<id>"` (id: space, technology, body, environment, math_logic)
//   chứa tên chủ đề (Space, Technology, Human Body, Environment, Math & Logic) và ba nút tên bắt đầu bằng "B1", "B2", "B3"
//   kèm chữ "<S> star(s)"; mức chưa mở có `disabled` và chữ "Locked".
// - Màn đọc: hiện tên chủ đề và mức ("B1"/"B2"); khối `data-testid="reading-passage"` chứa heading `title` (heading đầu tiên) và
//   mỗi đoạn văn của `text` là một `<p>`; nếu `glossary` không rỗng thì có heading "Words" rồi danh sách `data-testid="reading-words"`
//   (mỗi mục một `<li>` dạng "word: meaning"); nút "Start questions". Chưa có `reading-question`/`reading-choices` trước khi bấm.
// - Màn câu hỏi: "Question N of 4"; câu hỏi trong `data-testid="reading-question"`; lưới lựa chọn `data-testid="reading-choices"`
//   chứa các `<button>` tên truy cập đúng chữ lựa chọn (trước khi trả lời); đoạn văn vẫn hiện (`reading-passage` với các `<p>`);
//   nút "Hide text" / "Show text" (`aria-expanded`); nút "Next" (câu cuối: "See result").
//   Vùng `aria-live` hiện "Correct ✓" hoặc "Not quite ✗" kèm explanation sau khi chọn.
// - Giọng đọc (khi có speechSynthesis): nút "Read aloud paragraph N" cho từng đoạn văn, nút "Mute" (`aria-pressed`).
// - Màn kết thúc: khối `data-testid="reading-result"` có "<C> of 4 correct", "<S> stars" (hoặc "1 star"), "B2 unlocked" (nếu mở B2),
//   nút "Next passage" và "Choose topic".
// - Tiến độ lưu ở localStorage khóa `kl_reading_<profileId>`: { topics: { <topic>: { unlocked, stars: [s1, s2, s3] } }, read: [id…] } (bản cũ 2 sao vẫn đọc được).
// - Test không phụ thuộc chữ cụ thể của đoạn nào: đoạn đang hiện được nhận ra bằng `title` (heading) rồi tra trong content/reading.json.
import { readFileSync } from 'node:fs';
import { expect } from './fixtures.js';
export { usable, hasHScroll } from './science-helpers.js';

export const TOPICS = ['space', 'technology', 'body', 'environment', 'math_logic'];
export const TOPIC_NAME = { space: 'Space', technology: 'Technology', body: 'Human Body', environment: 'Environment', math_logic: 'Math & Logic' };
export const LEVEL_BTN = { 1: /^B1/, 2: /^B2/, 3: /^B3/ }; // B3 thêm ở giai đoạn Expert (EXP-34)
export const content = () => JSON.parse(readFileSync(new URL('../../content/reading.json', import.meta.url), 'utf8'));
export const passagesOf = (topic, level) => content()[topic][String(level)];
export const wordCount = (p) => p.text.join(' ').split(/\s+/).filter(Boolean).length;
export const readingUrl = (topic, level, seed, passage) => `/reading?topic=${topic}&level=${level}&seed=${seed}${passage ? `&passage=${passage}` : ''}`;

export const passageBox = (page) => page.getByTestId('reading-passage');
export const paragraphs = (page) => passageBox(page).locator('p');
export const choicesOf = (page) => page.getByTestId('reading-choices').getByRole('button');
export const questionOf = (page) => page.getByTestId('reading-question');
export const liveFeedback = (page) => page.locator('[aria-live]').filter({ hasText: /Correct ✓|Not quite ✗/ });
export const nextButton = (page) => page.getByRole('button', { name: 'Next', exact: true });
export const seeResultButton = (page) => page.getByRole('button', { name: 'See result', exact: true });
export const startButton = (page) => page.getByRole('button', { name: 'Start questions', exact: true });
export const header = (page, n) => page.getByText(new RegExp(`\\bQuestion ${n} of 4\\b`));
export const resultBox = (page) => page.getByTestId('reading-result');
export const choiceByText = (page, text) => page.getByTestId('reading-choices').getByRole('button', { name: text, exact: true });

// Chờ màn đọc hiện ra (heading đầu tiên trong reading-passage) rồi trả { title, p, passage } tra từ content theo (chủ đề, mức).
export async function readScreen(page, topic, level) {
  const heading = passageBox(page).getByRole('heading').first();
  await expect(heading).toBeVisible();
  const title = (await heading.innerText()).trim();
  const list = passagesOf(topic, level);
  const p = list.findIndex((x) => x.title === title);
  expect(p, `đoạn "${title}" phải thuộc content/reading.json[${topic}][${level}]`).toBeGreaterThanOrEqual(0);
  return { title, p, passage: list[p] };
}

// Mở /reading?... và chờ màn đọc.
export async function openReading(page, topic = 'space', level = 1, seed = 7, passageId) {
  await page.goto(readingUrl(topic, level, seed, passageId));
  return readScreen(page, topic, level);
}

// Bấm "Start questions" và chờ câu 1 (chờ phần tử tương tác đầu tiên hiện ra trước khi làm gì khác).
export async function startQuestions(page) {
  await startButton(page).click();
  await expect(header(page, 1)).toBeVisible();
  await expect(choicesOf(page).first()).toBeVisible();
}

// Tìm câu đang hiện trong passage.questions theo chữ câu hỏi.
export async function currentQuestion(page, passage, k) {
  await expect(header(page, k + 1)).toBeVisible();
  await expect(choicesOf(page).first()).toBeVisible();
  const text = (await questionOf(page).innerText()).trim();
  expect(text, `câu ${k + 1} phải đúng thứ tự trong file`).toContain(passage.questions[k].question);
  return passage.questions[k];
}

// Chơi hết một đoạn đang ở màn đọc. `wrong`: tập số thứ tự câu (từ 0) cố ý chọn sai; còn lại chọn đúng.
// Luôn chờ tiêu đề câu và lựa chọn đầu tiên hiện ra trước khi đếm hay bấm. `onAnswered({ k, item })` chạy sau khi phản hồi hiện,
// trước khi bấm Next / See result. Trả log mỗi câu: { q (1–4), pick (chỉ số gốc), ok, type }.
export async function playPassage(page, { passage, wrong = new Set(), onAnswered, skipStart = false } = {}) {
  if (!skipStart) await startQuestions(page);
  const log = [];
  for (let k = 0; k < 4; k++) {
    const item = await currentQuestion(page, passage, k);
    const wantWrong = wrong.has(k);
    const pickOrig = wantWrong ? (item.answer + 1) % item.choices.length : item.answer;
    await choiceByText(page, item.choices[pickOrig]).click();
    await expect(liveFeedback(page)).toContainText(wantWrong ? 'Not quite ✗' : 'Correct ✓');
    log.push({ q: k + 1, pick: pickOrig, ok: wantWrong ? 0 : 1, type: item.type });
    if (onAnswered) await onAnswered({ k, item });
    await (k < 3 ? nextButton(page) : seeResultButton(page)).click();
  }
  await expect(resultBox(page)).toBeVisible();
  return log;
}

// Đặt tiến độ STEM Reading trước khi mở trang (chỉ đặt nếu chưa có, để tải lại trang không ghi đè).
export async function seedProgress(page, id, progress) {
  await page.addInitScript(([key, value]) => { if (!localStorage.getItem(key)) localStorage.setItem(key, value); }, [`kl_reading_${id}`, JSON.stringify(progress)]);
}
export const stored = (page, id) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? 'null'), `kl_reading_${id}`);

// Cỡ chữ nhỏ nhất (px) của mọi đoạn chữ trong các phần tử khớp locator.
export const minFontSize = (loc) =>
  loc.evaluateAll((els) => {
    const sizes = [];
    for (const el of els) {
      const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      for (let n = w.nextNode(); n; n = w.nextNode()) if (n.textContent.trim()) sizes.push(parseFloat(getComputedStyle(n.parentElement).fontSize));
    }
    return sizes.length ? Math.min(...sizes) : 0;
  });

// Hộp của một nút: kiểm cao rộng ít nhất 44 px (RDG-26).
export async function expectTouchSize(loc, label) {
  const b = await loc.boundingBox();
  expect(b, `${label}: phải hiện ra`).not.toBeNull();
  expect(b.width, `${label}: rộng`).toBeGreaterThanOrEqual(43.5);
  expect(b.height, `${label}: cao`).toBeGreaterThanOrEqual(43.5);
}
