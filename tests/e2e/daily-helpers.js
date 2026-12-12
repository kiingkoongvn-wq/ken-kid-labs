// Dùng chung cho e2e Daily Challenge (không phải file test). Xem thêm science-helpers.js.
//
// Hợp đồng giao diện mà các test dựa vào (ghi cả trong specs/daily-challenge.md, mục "Quy ước cho test"):
// - `/daily?date=YYYY-MM-DD` (DLY-17). Màn bắt đầu có nút "Start" và chữ "5 questions".
// - Mỗi câu: tiêu đề "Question N of 5"; chữ đề trong `data-testid="daily-question"` (câu toán: đề; câu khoa học: câu hỏi;
//   câu dãy số: dãy số). Câu toán và dãy số dùng `Keypad` (`data-testid="keypad"`, phím "−  negative" cho dấu âm) và nút
//   "Submit"; câu khoa học dùng lưới `data-testid="science-choices"` như Science Quiz.
// - Sau khi trả lời: vùng aria-live "Correct ✓" hoặc "Not quite ✗"; câu toán và dãy số trả lời sai thì có "Answer: <số>";
//   nút "Next" (câu 5: "Finish").
// - Màn kết quả `data-testid="daily-result"`: "<C> of 5 correct", "<S> stars", "Streak: N day(s)", "Come back tomorrow".
// - Bản ghi ở localStorage khóa `kl_daily_<profileId>`.
import { expect } from './fixtures.js';
import { content, choicesOf, choiceByText, liveFeedback } from './science-helpers.js';

export const DATE = '2026-03-04';
export const WRONG_NUMBER = '99999'; // không bao giờ là đáp số đúng (toán tầng 1 nhỏ, dãy số ≤ 10000)

export const startButton = (page) => page.getByRole('button', { name: 'Start', exact: true });
export const submitButton = (page) => page.getByRole('button', { name: 'Submit', exact: true });
export const dailyHeader = (page, n) => page.getByText(new RegExp(`\\bQuestion ${n} of 5\\b`));
export const resultOf = (page) => page.getByTestId('daily-result');

// Ngày giờ Nhật hôm nay và các ngày lân cận, tính ở phía test.
export const tokyo = (offsetDays = 0) => new Date(Date.now() + 9 * 3600000 + offsetDays * 86400000).toISOString().slice(0, 10);

export async function seedDaily(page, id, rec) {
  await page.addInitScript(([key, value]) => { if (!localStorage.getItem(key)) localStorage.setItem(key, value); }, [`kl_daily_${id}`, JSON.stringify(rec)]);
}

export async function typeNumber(page, s) {
  const pad = page.getByTestId('keypad');
  for (const ch of s) {
    if (ch === '-') await pad.getByRole('button', { name: /negative/ }).click();
    else await pad.getByRole('button', { name: ch, exact: true }).click();
  }
}

// Tìm câu khoa học của Daily (tầng 2) theo chữ câu hỏi.
export function findScience(text) {
  const c = content();
  for (const topic of Object.keys(c)) {
    const q = c[topic]['2'].findIndex((x) => x.question === text);
    if (q >= 0) return { topic, q, item: c[topic]['2'][q] };
  }
  throw new Error(`Không thấy câu khoa học tầng 2: ${text}`);
}

// Chơi một lượt Daily từ màn bắt đầu tới khi bấm xong câu 5.
// `numbers`: đáp số đúng cho câu 1, 3, 5 (null = trả lời sai ở mọi câu). Trả { types, prompts, learned, picks, texts }.
//   learned[n] là đáp số đọc từ "Answer: <số>" khi trả lời sai (dùng cho lượt chơi đúng sau đó).
// hooks.before({ n, type }): chạy khi câu hiện ra, chưa trả lời; hooks.after({ n, type, feedback }): chạy sau khi trả lời.
// stopAfter: dừng sau khi trả lời câu đó (không bấm Next).
export async function playDaily(page, { numbers = null, hooks = {}, stopAfter = 0 } = {}) {
  await expect(startButton(page)).toBeVisible();
  await startButton(page).click();
  const out = { types: [], prompts: [], learned: {}, picks: [], texts: [] };
  for (let n = 1; n <= 5; n++) {
    await expect(dailyHeader(page, n)).toBeVisible();
    const choices = page.getByTestId('science-choices');
    const keypad = page.getByTestId('keypad');
    await expect(choices.or(keypad).first()).toBeVisible();
    const type = (await choices.isVisible()) ? 'science' : 'number';
    const prompt = (await page.getByTestId('daily-question').innerText()).trim();
    out.types.push(type);
    out.prompts.push(prompt);
    if (hooks.before) await hooks.before({ n, type });
    let wantCorrect;
    if (type === 'science') {
      const { q, item, topic } = findScience(prompt);
      wantCorrect = numbers !== null;
      const pickOrig = wantCorrect ? item.answer : (item.answer + 1) % item.choices.length;
      out.picks.push({ n, topic, q, pick: pickOrig, item });
      await choiceByText(page, item.choices[pickOrig]).click();
    } else {
      wantCorrect = numbers !== null;
      await typeNumber(page, wantCorrect ? String(numbers[n]) : WRONG_NUMBER);
      out.texts.push({ n, typed: wantCorrect ? String(numbers[n]) : WRONG_NUMBER });
      await submitButton(page).click();
    }
    await expect(liveFeedback(page)).toContainText(wantCorrect ? 'Correct ✓' : 'Not quite ✗');
    const feedback = (await liveFeedback(page).first().innerText()).trim();
    if (type === 'number' && !wantCorrect) {
      const m = /Answer:\s*([-−]?\d+)/.exec(feedback);
      expect(m, `câu ${n} sai phải hiện "Answer: <số>": ${feedback}`).not.toBeNull();
      out.learned[n] = m[1].replace('−', '-');
    }
    if (hooks.after) await hooks.after({ n, type, feedback });
    if (n === stopAfter) return out;
    await page.getByRole('button', { name: n === 5 ? 'Finish' : 'Next', exact: true }).click();
  }
  return out;
}

export { choicesOf };
