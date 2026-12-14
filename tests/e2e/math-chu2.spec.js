// CHU-08: hai dạng 中2 (式の値 hai chữ, 一次関数) trên /math, /api/* được giả lập.
// Hợp đồng giao diện như sqrt.spec.js: đề có `data-testid="prompt"`, nút gửi "Check this step", bàn phím số.
import { test, expect } from './fixtures.js';
import AxeBuilder from '@axe-core/playwright';
import { mockApi } from './api-mock.js';
import { hasHScroll } from './science-helpers.js';

const typeNumber = async (page, s) => {
  for (const ch of String(s)) await page.keyboard.press(ch);
};
const startLesson = async (page, skill) => {
  await page.goto(`/math?skill=${skill}&seed=1`);
  await page.getByRole('button', { name: 'Skip warm-up' }).click();
  await expect(page.getByText('例題')).toBeVisible();
  await page.getByRole('button', { name: 'Got it' }).click();
};
const prompt = async (page) => (await page.getByTestId('prompt').innerText()).replace(/−/g, '-').replace(/\s+/g, ' ').trim();
// Hệ số trước chữ: "" là 1, "-" là −1.
const coef = (s) => (s === '' ? 1 : s === '-' ? -1 : Number(s));

test('CHU-08: expr.xy hỏi giá trị khi x, y cho trước; quên ngoặc cho lời giải thích; kết quả gửi subst_sign, step null', async ({ page, external }) => {
  const state = await mockApi(page, { loggedIn: true });
  await startLesson(page, 'expr.xy');
  const text = await prompt(page);
  // Tầng 1 chỉ có dạng ax + by.
  const m = /^When x = (-?\d+), y = (-?\d+), find the value of (-?\d*)x ([+-]) (\d*)y$/.exec(text);
  expect(m, text).not.toBeNull();
  const [x, y, a] = [Number(m[1]), Number(m[2]), coef(m[3])];
  const b = (m[4] === '-' ? -1 : 1) * coef(m[5]);
  expect(x < 0 || y < 0).toBe(true);
  const r = await new AxeBuilder({ page }).analyze();
  expect(r.violations.filter((v) => ['serious', 'critical'].includes(v.impact)).map((v) => v.id)).toEqual([]);

  // Quên ngoặc: tính như thể x, y đều dương.
  await typeNumber(page, a * Math.abs(x) + b * Math.abs(y));
  await page.getByRole('button', { name: 'Check this step' }).click();
  await expect(page.getByRole('status')).toContainText('負の数を代入するときはかっこをつける');
  await expect.poll(() => state.attempts.flatMap((s) => s.attempts).filter((s) => s.template === 'expr.xy').length).toBeGreaterThan(0);
  const sent = state.attempts.flatMap((s) => s.attempts).find((s) => s.template === 'expr.xy');
  expect(sent).toMatchObject({ game: 'math', skill: 'expr.xy', template: 'expr.xy', step: null, correct: false, error_code: 'subst_sign' });
  expect(external).toEqual([]);
});

test('CHU-08: func.linear mở được trên điện thoại 360 px, không cuộn ngang, nhập đúng thì báo đúng', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await mockApi(page, { loggedIn: true });
  await startLesson(page, 'func.linear');
  expect(await hasHScroll(page)).toBe(false);
  const text = await prompt(page);
  let value;
  let m;
  if ((m = /^y = (-?\d*)x ([+-]) (\d+)\. Find y when x = (-?\d+)\.$/.exec(text))) {
    value = coef(m[1]) * Number(m[4]) + (m[2] === '-' ? -1 : 1) * Number(m[3]);
  } else if ((m = /\((-?\d+), (-?\d+)\) and \((-?\d+), (-?\d+)\)\. Find the rate of change\.$/.exec(text))) {
    value = (Number(m[4]) - Number(m[2])) / (Number(m[3]) - Number(m[1]));
  }
  expect(Number.isInteger(value), text).toBe(true);
  await typeNumber(page, value);
  await page.getByRole('button', { name: 'Check this step' }).click();
  await expect(page.getByRole('status')).toContainText('Correct!');
  expect(await hasHScroll(page)).toBe(false);
});
