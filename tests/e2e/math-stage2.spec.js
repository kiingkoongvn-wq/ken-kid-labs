// MTH-19: khung hai ô □x + □ của 文字の式 trên /math, /api/* được giả lập.
//
// Hợp đồng giao diện: đề của bài đang làm có `data-testid="prompt"`; khung linear có hai ô tên
// "Coefficient of x" và "Constant term" trong `data-testid="answer-box"`; nút gửi vẫn là "Check this step".
import { test, expect } from './fixtures.js';
import AxeBuilder from '@axe-core/playwright';
import { mockApi } from './api-mock.js';

// "3x + 4 − 5x + 2" → { a: 3, b: 4, c: −5, d: 2 } (ax + b + cx + d).
function parseSimplify(text) {
  const s = text.replace(/[−–]/g, '-').replace(/\s+/g, '');
  const m = /([+-]?\d*)x([+-]\d+)([+-]\d*)x([+-]\d+)/.exec(s);
  if (!m) throw new Error(`không đọc được đề: ${text}`);
  const k = (t) => (t === '' || t === '+' ? 1 : t === '-' ? -1 : Number(t));
  return { a: k(m[1]), b: Number(m[2]), c: k(m[3]), d: Number(m[4]) };
}
const typeNumber = async (page, n) => {
  for (const ch of String(n)) await page.keyboard.press(ch);
};

test('MTH-19: expr.simplify hiện khung hai ô; lỗi combine_like có giải thích 同類項をまとめる; kết quả step null', async ({ page, external }) => {
  const state = await mockApi(page, { loggedIn: true });
  await page.goto('/math?skill=expr.simplify&seed=1');
  await page.getByRole('button', { name: 'Skip warm-up' }).click();
  await expect(page.getByText('例題')).toBeVisible();
  await page.getByRole('button', { name: 'Got it' }).click();

  const box = page.getByTestId('answer-box');
  const coef = box.getByRole('textbox', { name: 'Coefficient of x' });
  const constant = box.getByRole('textbox', { name: 'Constant term' });
  await expect(coef).toBeVisible();
  await expect(constant).toBeVisible();
  await expect(box).toContainText(/x\s*\+/);

  // Trợ năng khi đang ở khung hai ô.
  const r = await new AxeBuilder({ page }).analyze();
  expect(r.violations.filter((v) => ['serious', 'critical'].includes(v.impact)).map((v) => v.id)).toEqual([]);

  const { a, b, c, d } = parseSimplify(await page.getByTestId('prompt').innerText());
  // Kiểu combine_like: giữ hệ số a, gộp c vào hằng số (a, b + c + d).
  const k = a;
  const n = b + c + d;
  await coef.click();
  await typeNumber(page, k);
  await expect(coef).toHaveValue(String(k));
  // Còn ô trống thì không gửi được.
  await page.getByRole('button', { name: 'Check this step' }).click();
  await expect(page.getByRole('status')).toHaveCount(0);

  await constant.click();
  await typeNumber(page, n);
  await page.getByRole('button', { name: 'Check this step' }).click();
  await expect(page.getByRole('status')).toContainText('同類項をまとめる');

  await expect.poll(() => state.attempts.flatMap((x) => x.attempts).filter((x) => x.template === 'expr.simplify').length).toBeGreaterThan(0);
  const sent = state.attempts.flatMap((x) => x.attempts).find((x) => x.template === 'expr.simplify');
  expect(sent).toMatchObject({
    game: 'math',
    skill: 'expr.simplify',
    template: 'expr.simplify',
    step: null,
    correct: false,
    error_code: 'combine_like',
    answer: `${k}x+${n}`,
  });
  expect(JSON.stringify(state.attempts)).not.toMatch(/profile/i);
  expect(external).toEqual([]);
});
