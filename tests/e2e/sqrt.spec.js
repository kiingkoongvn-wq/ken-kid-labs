// SQR-07: bài tập căn bậc hai trên /math, /api/* được giả lập.
// Hợp đồng giao diện như math-stage2.spec.js: đề có `data-testid="prompt"`, nút gửi "Check this step", bàn phím số.
import { test, expect } from './fixtures.js';
import AxeBuilder from '@axe-core/playwright';
import { mockApi } from './api-mock.js';
import { hasHScroll } from './science-helpers.js';

const typeNumber = async (page, s) => {
  for (const ch of String(s)) await page.keyboard.press(ch === '-' ? '-' : ch);
};
const startLesson = async (page, skill) => {
  await page.goto(`/math?skill=${skill}&seed=1`);
  await page.getByRole('button', { name: 'Skip warm-up' }).click();
  await expect(page.getByText('例題')).toBeVisible();
  await page.getByRole('button', { name: 'Got it' }).click();
};
const prompt = (page) => page.getByTestId('prompt');

test('SQR-07: sqrt.basic hiện đề có √; nhập n² cho lời giải thích 平方根; kết quả gửi sqrt_mixup, step null', async ({ page, external }) => {
  const state = await mockApi(page, { loggedIn: true });
  await startLesson(page, 'sqrt.basic');
  await expect(prompt(page)).toContainText('√');
  const r = await new AxeBuilder({ page }).analyze();
  expect(r.violations.filter((v) => ['serious', 'critical'].includes(v.impact)).map((v) => v.id)).toEqual([]);
  expect(await hasHScroll(page)).toBe(false);

  // Đề dạng √n² (hay −√n²): nhập n² để rơi vào sqrt_mixup. Dạng (√a)² không có lỗi kiểu này, bỏ qua sang bài kế.
  for (let i = 0; i < 5; i++) {
    const text = (await prompt(page).innerText()).replace(/\s/g, '');
    const m = /^(−?)√(\d+)$/.exec(text);
    if (m) {
      await typeNumber(page, m[2]);
      await page.getByRole('button', { name: 'Check this step' }).click();
      await expect(page.getByRole('status')).toContainText('平方根');
      await expect.poll(() => state.attempts.flatMap((x) => x.attempts).filter((x) => x.template === 'sqrt.basic').length).toBeGreaterThan(0);
      const sent = state.attempts.flatMap((x) => x.attempts).find((x) => x.template === 'sqrt.basic');
      expect(sent).toMatchObject({ game: 'math', skill: 'sqrt.basic', template: 'sqrt.basic', step: null, correct: false, error_code: 'sqrt_mixup' });
      expect(external).toEqual([]);
      return;
    }
    // Bài (√a)²: trả lời đúng rồi qua bài kế.
    const a = /^\(√(\d+)\)²$/.exec(text);
    expect(a, text).not.toBeNull();
    await typeNumber(page, a[1]);
    await page.getByRole('button', { name: 'Check this step' }).click();
    await page.getByRole('button', { name: 'Next' }).click();
  }
  throw new Error('không gặp đề √n² trong 5 bài');
});

for (const skill of ['sqrt.calc', 'sqrt.mix']) {
  test(`SQR-07: ${skill} mở được, đề có √, nhập đúng thì báo đúng, trên điện thoại 360 px không cuộn ngang`, async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await mockApi(page, { loggedIn: true });
    await startLesson(page, skill);
    await expect(prompt(page)).toContainText('√');
    expect(await hasHScroll(page)).toBe(false);
    const text = (await prompt(page).innerText()).replace(/\s/g, '').replace(/−/g, '-');
    let value;
    let m;
    if ((m = /^√(\d+)×√(\d+)$/.exec(text))) value = Math.sqrt(+m[1] * +m[2]);
    else if ((m = /^√(\d+)÷√(\d+)$/.exec(text))) value = Math.sqrt(+m[1] / +m[2]);
    else if ((m = /^√(\d+)\+√(\d+)$/.exec(text))) value = Math.sqrt(+m[1]) + Math.sqrt(+m[2]);
    else if ((m = /^√(\d+)-√(\d+)$/.exec(text))) value = Math.sqrt(+m[1]) - Math.sqrt(+m[2]);
    else if ((m = /^(\d+)√(\d+)-(\d+)√(\d+)$/.exec(text))) value = +m[1] * Math.sqrt(+m[2]) - +m[3] * Math.sqrt(+m[4]);
    expect(Number.isInteger(value), text).toBe(true);
    await typeNumber(page, value);
    await page.getByRole('button', { name: 'Check this step' }).click();
    await expect(page.getByRole('status')).toContainText('Correct!');
  });
}
