// Dùng chung cho e2e Science Quiz và Daily Challenge (không phải file test).
//
// Hợp đồng giao diện mà các test dựa vào (ghi cả trong specs/science-quiz.md, mục "Quy ước cho test"):
// - `/science?topic=<topic>&tier=<1-3>&seed=<số nguyên dương>`: bỏ qua màn chọn chủ đề (SCI-14).
// - Màn chọn chủ đề: mỗi chủ đề là một khối `data-testid="topic-<id>"` (id: life, matter, earth_space, body, energy) chứa 3 nút
//   tên bắt đầu bằng "Easy", "Medium", "Hard"; nút kèm chữ "<S> star(s)"; tầng chưa mở có `disabled` và chữ "Locked".
// - Màn câu hỏi: tiêu đề "Question N of 10" (hỏi lại: "Try again: question M of K"); câu hỏi trong `data-testid="science-question"`;
//   lưới lựa chọn `data-testid="science-choices"` chứa các `<button>` tên truy cập đúng chữ lựa chọn (trước khi trả lời);
//   nút "Next", "50:50", "Read aloud", "Mute" (`aria-pressed`).
// - Vùng `aria-live` hiện "Correct ✓" hoặc "Not quite ✗" kèm explanation sau khi chọn.
// - Màn kết thúc: khối `data-testid="science-result"` có "<C> of 10 correct", "<S> stars", "<Tier> unlocked" (nếu mở tầng),
//   nút "Choose topic" và "Play again".
// - Tiến độ lưu ở localStorage khóa `kl_science_<profileId>`, JSON { <topic>: { unlocked, stars: [s1, s2, s3] } }.
// - Daily Challenge dùng lại lưới `science-choices` cho câu khoa học (xem daily-helpers.js).
import { readFileSync } from 'node:fs';
import { expect } from './fixtures.js';

export const TOPICS = ['life', 'matter', 'earth_space', 'body', 'energy'];
export const content = () => JSON.parse(readFileSync(new URL('../../content/science.json', import.meta.url), 'utf8'));

export const choicesOf = (page) => page.getByTestId('science-choices').getByRole('button');
export const questionOf = (page) => page.getByTestId('science-question');
export const liveFeedback = (page) => page.locator('[aria-live]').filter({ hasText: /Correct ✓|Not quite ✗/ });
export const nextButton = (page) => page.getByRole('button', { name: 'Next', exact: true });
export const stationUrl = (topic, tier, seed) => `/science?topic=${topic}&tier=${tier}&seed=${seed}`;

// Một lựa chọn dùng được: hiện ra, không disabled, không aria-disabled.
export async function usable(btn) {
  return (await btn.isVisible()) && (await btn.isEnabled()) && (await btn.getAttribute('aria-disabled')) !== 'true';
}

// Đặt tiến độ Science Quiz trước khi mở trang (chỉ đặt nếu chưa có, để tải lại trang không ghi đè).
export async function seedProgress(page, id, progress) {
  await page.addInitScript(([key, value]) => { if (!localStorage.getItem(key)) localStorage.setItem(key, value); }, [`kl_science_${id}`, JSON.stringify(progress)]);
}

// Tìm câu theo chữ câu hỏi trong (chủ đề, tầng): { q: vị trí, item }.
export function findIn(topic, tier, text) {
  const list = content()[topic][String(tier)];
  const q = list.findIndex((x) => x.question === text);
  expect(q, `câu "${text}" phải có trong content/science.json[${topic}][${tier}]`).toBeGreaterThanOrEqual(0);
  return { q, item: list[q] };
}

export const header = (page, n, of = 10) => page.getByText(new RegExp(`\\bQuestion ${n} of ${of}\\b`));
export const retryHeader = (page, m, k) => page.getByText(new RegExp(`Try again: question ${m} of ${k}\\b`));

// Chọn lựa chọn theo chữ (tên truy cập đúng chữ khi chưa trả lời).
export const choiceByText = (page, text) => page.getByTestId('science-choices').getByRole('button', { name: text, exact: true });

// Chơi hết một trạm. `wrong`: tập vị trí (từ 0) của các câu ở lượt đầu cố ý chọn sai; còn lại chọn đúng; lượt hỏi lại chọn đúng.
// Luôn chờ tiêu đề câu hiện ra trước khi đếm hay bấm. Trả log các câu ở lượt đầu.
export async function playStation(page, { topic, tier, wrong = new Set(), onQuestion } = {}) {
  const log = [];
  const total = 10 + wrong.size;
  for (let k = 0; k < total; k++) {
    if (k < 10) await expect(header(page, k + 1)).toBeVisible();
    else await expect(retryHeader(page, k - 9, wrong.size)).toBeVisible();
    await expect(choicesOf(page).first()).toBeVisible();
    const text = (await questionOf(page).innerText()).trim();
    const { q, item } = findIn(topic, tier, text);
    const wantWrong = k < 10 && wrong.has(k);
    const pickOrig = wantWrong ? (item.answer + 1) % item.choices.length : item.answer;
    if (onQuestion) await onQuestion({ k, q, item, text });
    await choiceByText(page, item.choices[pickOrig]).click();
    await expect(liveFeedback(page)).toContainText(wantWrong ? 'Not quite ✗' : 'Correct ✓');
    if (k < 10) log.push({ q, pick: pickOrig, ok: wantWrong ? 0 : 1, text });
    await nextButton(page).click();
  }
  return log;
}

// Nút đang hiện mà nhỏ hơn 44 px (rộng hoặc cao): dùng cho SCI-22, DLY-19.
export const smallButtons = (page) =>
  page.evaluate(() =>
    [...document.querySelectorAll('button')]
      .map((b) => ({ name: (b.getAttribute('aria-label') || b.textContent || '').trim().slice(0, 30), r: b.getBoundingClientRect() }))
      .filter(({ r }) => r.width > 0 && r.height > 0 && (r.width < 43.5 || r.height < 43.5))
      .map(({ name, r }) => `${name} ${Math.round(r.width)}x${Math.round(r.height)}`),
  );
export const hasHScroll = (page) => page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
