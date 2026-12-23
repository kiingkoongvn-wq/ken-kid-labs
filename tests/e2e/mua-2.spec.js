// MHA: mùa 2 trên bản build, /api/* được giả lập (specs/mua-2.md).
// Hợp đồng giao diện: `level-toast` (sảnh), `daily-boss` và `boss-question` (Daily), `qvt-season-1/2`, `qvt-book-1/2`, `qvt-text` (Quái Vật).
import { readFileSync } from 'node:fs';
import { test, expect } from './fixtures.js';
import AxeBuilder from '@axe-core/playwright';
import { mockApi, KEN, AYA } from './api-mock.js';
import { choiceByText, choicesOf, content, hasHScroll, header, liveFeedback, nextButton, playStation, questionOf, seedProgress, smallButtons, stationUrl } from './science-helpers.js';
import { DATE, playDaily } from './daily-helpers.js';
import { cardsOf } from './memory-helpers.js';

const read = (f) => JSON.parse(readFileSync(new URL(`../../content/${f}`, import.meta.url), 'utf8'));
const SPELL = new Map(read('spelling-2.json').questions.map((q) => [q.id, q]));
const sentOf = (state) => state.attempts.flatMap((x) => x.attempts);
const toasts = (page) => page.getByTestId('level-toast');
const stored = (page, key) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? 'null'), key);
const put = (page, key, value) => page.addInitScript(([k, v]) => { if (!localStorage.getItem(k)) localStorage.setItem(k, v); }, [key, JSON.stringify(value)]);
async function a11y(page, where) {
  const r = await new AxeBuilder({ page }).analyze();
  expect(r.violations.filter((v) => ['serious', 'critical'].includes(v.impact)).map((v) => `${where}: ${v.id}`)).toEqual([]);
}
// Gõ trên bàn phím số của trang ("-" là phím dấu âm).
async function tapNumber(page, s) {
  const pad = page.getByTestId('keypad');
  for (const ch of String(s)) await pad.getByRole('button', ch === '-' ? { name: /negative/ } : { name: ch === '.' ? /decimal|^\.$/i : ch, exact: ch !== '.' }).click();
}
const startMath = async (page, skill, seed = 1) => {
  await page.goto(`/math?skill=${skill}&seed=${seed}`);
  await page.getByRole('button', { name: 'Skip warm-up' }).click();
  await page.getByRole('button', { name: 'Got it' }).click();
};
const mathPrompt = async (page) => (await page.getByTestId('prompt').innerText()).replace(/−/g, '-').replace(/\s/g, '');
const check = (page) => page.getByRole('button', { name: 'Check this step' }).click();

test('MHA-03: Science Quiz dùng thẻ Hint ở câu 1 thì chỉ câu 1 gửi hint_used true', async ({ page }) => {
  const state = await mockApi(page, { loggedIn: true });
  await page.goto(stationUrl('life', 1, 7));
  await expect(header(page, 1)).toBeVisible();
  await page.getByRole('button', { name: /^Hint, 3 left$/ }).click();
  await playStation(page, { topic: 'life', tier: 1 });
  await expect.poll(() => sentOf(state).length).toBe(10);
  expect(sentOf(state).map((a) => a.hint_used)).toEqual([true, ...Array(9).fill(false)]);
});

test('MHA-03: Math Dojo dùng thẻ Hint thì bài đó gửi hint_used true, bài sau là false', async ({ page }) => {
  const state = await mockApi(page, { loggedIn: true });
  await startMath(page, 'neg.add');
  await page.getByRole('button', { name: /^Hint, 3 left$/ }).click();
  for (let i = 0; i < 2; i++) {
    await tapNumber(page, 999);
    await check(page);
    await page.getByRole('button', { name: 'Next', exact: true }).click();
  }
  await expect.poll(() => sentOf(state).length).toBeGreaterThanOrEqual(2);
  expect(sentOf(state).slice(0, 2).map((a) => a.hint_used)).toEqual([true, false]);
});

test('MHA-03: dùng Hint rồi Skip thì câu thay thế gửi hint_used false', async ({ page }) => {
  const state = await mockApi(page, { loggedIn: true });
  await page.goto(stationUrl('life', 1, 7));
  await page.getByRole('button', { name: /^Hint, 3 left$/ }).click();
  await page.getByRole('button', { name: /^Skip, 1 left$/ }).click();
  await playStation(page, { topic: 'life', tier: 1 });
  await expect.poll(() => sentOf(state).length).toBe(10);
  expect(sentOf(state).map((a) => a.hint_used)).toEqual(Array(10).fill(false));
});

test('MHA-03: trang bố mẹ nói mỗi bài làm có ghi việc dùng gợi ý', async ({ page }) => {
  await page.goto('/parents');
  await expect(page.locator('main li').filter({ hasText: 'Mỗi bài làm' }).first()).toContainText('có dùng thẻ gợi ý');
});

test('MHA-06: màn chọn Science đánh dấu "Your level" đúng tầng từng chủ đề', async ({ page }) => {
  await mockApi(page, { loggedIn: true, levels: { life: { level: 3, top: 3 }, body: { level: 1, top: 2 } } });
  await page.goto('/science');
  const mine = (t) => page.getByTestId(`topic-${t}`).getByRole('button', { name: /Your level/ });
  await expect(mine('life')).toHaveCount(1);
  await expect(mine('life')).toContainText('Hard');
  await expect(mine('body')).toContainText('Easy');
  expect(await hasHScroll(page)).toBe(false);
  expect(await smallButtons(page)).toEqual([]);
  await a11y(page, 'màn chọn');
});

test('MHA-06: /api/levels lỗi thì không đánh dấu, vẫn chơi được tầng 4', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  await page.route('**/api/levels', (r) => r.fulfill({ status: 502, contentType: 'application/json', body: '{"error":"x"}' }));
  await page.goto('/science');
  await expect(page.getByTestId('topic-life')).toBeVisible();
  await page.waitForLoadState('networkidle');
  await expect(page.getByText('Your level')).toHaveCount(0);
  await page.getByTestId('topic-life').getByRole('button', { name: /^Expert/ }).click();
  await expect(header(page, 1)).toBeVisible();
});

test('MHA-07: sảnh báo "Mở khóa tầng 3: Sự sống", là liên kết vào đúng tầng; đóng rồi thì tải lại không hiện nữa', async ({ page }) => {
  await mockApi(page, { loggedIn: true, levels: { life: { level: 3, top: 3 }, matter: { level: 5, top: 5 } } });
  await page.goto('/');
  await expect(toasts(page)).toHaveCount(2);
  await expect(toasts(page).nth(0)).toContainText('Mở khóa tầng 5 (Chuyên gia): Vật chất');
  await expect(toasts(page).nth(1)).toContainText('Mở khóa tầng 3: Sự sống');
  await expect(toasts(page).nth(1).getByRole('link')).toHaveAttribute('href', '/science?topic=life&tier=3');
  expect(await hasHScroll(page)).toBe(false);
  await a11y(page, 'sảnh');
  await toasts(page).nth(0).getByRole('button', { name: /^Đóng thông báo/ }).click();
  await expect(toasts(page)).toHaveCount(1);
  await toasts(page).getByRole('link').click();
  await expect(header(page, 1)).toBeVisible();
  expect(await stored(page, `kl_levels_${KEN.id}`)).toEqual({ matter: 5, life: 3 });
  await page.goto('/');
  await expect(page.locator('a[href="/science"]').first()).toBeVisible();
  await page.waitForLoadState('networkidle');
  await expect(toasts(page)).toHaveCount(0);
});

test('MHA-07: dạng toán: lần đầu chỉ ghi nhớ, sau đó tầng tăng mới báo', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  await put(page, `kl_progress_${KEN.id}`, { learned: ['neg.mix'], tiers: { 'neg.mix': 3 }, history: {} });
  await page.goto('/');
  await expect.poll(() => stored(page, `kl_levels_${KEN.id}`)).toEqual({ 'neg.mix': 3 });
  await expect(toasts(page)).toHaveCount(0);
  await page.evaluate((k) => localStorage.setItem(k, JSON.stringify({ learned: ['neg.mix'], tiers: { 'neg.mix': 4 }, history: {} })), `kl_progress_${KEN.id}`);
  await page.reload();
  await expect(toasts(page)).toContainText('Mở khóa tầng 4: Số âm');
});

test('MHA-09: Master chỉ hiện ở Vật chất khi đã mở; link tới tầng 5 khi chưa mở về màn chọn', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  await page.goto('/science?topic=matter&tier=5&seed=3');
  await expect(page.getByTestId('topic-matter')).toBeVisible();
  await expect(page.getByRole('button', { name: /^Master/ })).toHaveCount(0);
});

test('MHA-09: API lỗi nhưng máy đã có sao tầng 5 thì vẫn hiện Master', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  await page.route('**/api/levels', (r) => r.fulfill({ status: 502, contentType: 'application/json', body: '{"error":"x"}' }));
  await seedProgress(page, KEN.id, { matter: { unlocked: 4, stars: [3, 3, 3, 3, 2] } });
  await page.goto('/science');
  const master = page.getByTestId('topic-matter').getByRole('button', { name: /^Master/ });
  await expect(master).toContainText('2 stars');
  await expect(master).toContainText('達人');
});

test('MHA-09: đã mở tầng 5 thì vào chơi được câu Chuyên gia', async ({ page }) => {
  await mockApi(page, { loggedIn: true, levels: { matter: { level: 5, top: 5 }, life: { level: 4, top: 4 } } });
  await page.goto('/science');
  await expect(page.getByRole('button', { name: /^Master/ })).toHaveCount(1);
  await page.getByTestId('topic-matter').getByRole('button', { name: /^Master/ }).click();
  await expect(header(page, 1)).toBeVisible();
  const text = (await questionOf(page).innerText()).trim();
  const item = read('science-5.json').matter.find((x) => x.question === text);
  expect(item, text).toBeTruthy();
  await choiceByText(page, item.choices[item.answer]).click();
  await expect(liveFeedback(page)).toContainText('Correct ✓');
  expect(await hasHScroll(page)).toBe(false);
});

test('MHA-16: neg.mix có phím dấu chấm, đáp số thập phân được chấm đúng; neg.add không có phím này', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  await startMath(page, 'neg.mix');
  // Chơi tới khi gặp đề số thập phân (tầng 2 xen kẽ số nguyên và số thập phân).
  let decimal = false;
  for (let i = 0; i < 5 && !decimal; i++) {
    const text = await mathPrompt(page);
    expect(text).toMatch(/^[-+().\d]+$/);
    const terms = text.replace(/--/g, '+').replace(/-\(-/g, '+(').replace(/\+\(-/g, '-(').replace(/[()]/g, '').match(/[-+]?[\d.]+/g).map(Number);
    const value = Math.round(terms.reduce((a, b) => a + b, 0) * 10) / 10;
    decimal = text.includes('.');
    await tapNumber(page, value);
    await check(page);
    await expect(page.getByRole('status')).toContainText('Correct!');
    await page.getByRole('button', { name: 'Next', exact: true }).click();
  }
  expect(decimal, 'gặp ít nhất một đề số thập phân').toBe(true);
  expect(await hasHScroll(page)).toBe(false);
});

test('MHA-16: dạng khác không có phím dấu chấm và không nhận dấu chấm từ bàn phím', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  await startMath(page, 'neg.add');
  await expect(page.getByTestId('keypad').getByRole('button', { name: /decimal|^\.$/i })).toHaveCount(0);
  for (const k of ['1', '.', '5']) await page.keyboard.press(k);
  await expect(page.getByTestId('answer-box').getByRole('textbox')).toHaveValue('15');
});

test('MHA-17: sqrt.simplify: chưa rút gọn thì nhắc riêng và gửi not_simplified; rút gọn đúng thì báo đúng', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  const state = await mockApi(page, { loggedIn: true });
  await startMath(page, 'sqrt.simplify');
  // Đề tầng 2: √a ± √b, hai căn đồng dạng. Giá trị là √n với n = a + b ± 2√(ab).
  const value = async () => {
    const m = /^√(\d+)([-+])√(\d+)$/.exec(await mathPrompt(page));
    expect(m).not.toBeNull();
    const [a, b] = [Number(m[1]), Number(m[3])];
    const n = Math.round(a + b + (m[2] === '+' ? 2 : -2) * Math.sqrt(a * b));
    let k = Math.floor(Math.sqrt(n));
    while (n % (k * k)) k--;
    return { n, k, r: n / (k * k) };
  };
  const fill = async (k, r) => {
    await page.getByRole('textbox', { name: 'Number in front of the root' }).click();
    await tapNumber(page, k);
    await page.getByRole('textbox', { name: 'Number inside the root' }).click();
    await tapNumber(page, r);
    await check(page);
  };
  await a11y(page, 'ô căn');
  expect(await hasHScroll(page)).toBe(false);
  let tried = false;
  for (let i = 0; i < 5 && !tried; i++) {
    const v = await value();
    tried = v.k > 1;
    if (tried) await fill(1, v.n);
    else await fill(v.k, v.r);
    await expect(page.getByRole('status')).toContainText(tried ? 'Same value, but not finished' : 'Correct!');
    await page.getByRole('button', { name: 'Next', exact: true }).click();
  }
  expect(tried).toBe(true);
  await expect.poll(() => sentOf(state).some((a) => a.template === 'sqrt.simplify' && a.error_code === 'not_simplified' && a.correct === false)).toBe(true);
  const v = await value();
  await fill(v.k, v.r);
  await expect(page.getByRole('status')).toContainText('Correct!');
});

test('MHA-17: ô hệ số để trống được hiểu là 1', async ({ page }) => {
  const state = await mockApi(page, { loggedIn: true });
  await startMath(page, 'sqrt.simplify');
  const [, a, op, b] = /^√(\d+)([-+])√(\d+)$/.exec(await mathPrompt(page));
  await expect(page.getByTestId('answer-box')).toContainText('√2 = 1√2');
  await page.getByRole('textbox', { name: 'Number inside the root' }).click();
  await tapNumber(page, Math.round(Number(a) + Number(b) + (op === '+' ? 2 : -2) * Math.sqrt(a * b)));
  await check(page);
  await expect(page.getByRole('status')).toBeVisible(); // đúng, hoặc nhắc chưa rút gọn: đều là có chấm
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await expect.poll(() => sentOf(state).length).toBeGreaterThan(0);
  expect(sentOf(state)[0].answer).toMatch(/^1√\d+/);
});

test('MHA-19: ghép cặp động vật là lưới 4×4, thẻ hình đọc tên con vật, không lộ khái niệm', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  const sets = read('memory-concepts.json');
  for (const tier of [1, 2, 3]) {
    await page.goto(`/memory?theme=animals&tier=${tier}&seed=7`);
    const cards = cardsOf(page);
    await expect(cards).toHaveCount(16);
    for (let i = 0; i < 16; i++) {
      await page.goto(`/memory?theme=animals&tier=${tier}&seed=7`);
      await cards.nth(i).click();
      const name = await cards.nth(i).getAttribute('aria-label');
      if (!name?.startsWith('Picture: ')) continue;
      expect(sets[tier].map((p) => `Picture: ${p.name}`)).toContain(name);
      break;
    }
    expect(await hasHScroll(page)).toBe(false);
  }
  await a11y(page, 'ghép cặp');
  // Chữ ở mọi thẻ nằm gọn trong thẻ trên điện thoại nhỏ.
  await page.setViewportSize({ width: 360, height: 740 });
  for (const tier of [1, 2, 3]) {
    await page.goto(`/memory?theme=animals&tier=${tier}&seed=7`);
    const cards = cardsOf(page);
    for (let i = 0; i < 16; i += 2) {
      await page.goto(`/memory?theme=animals&tier=${tier}&seed=7`);
      await cards.nth(i).click();
      await cards.nth(i + 1).click();
      const over = await cards.evaluateAll((els) => els.filter((e) => e.scrollWidth > e.clientWidth || e.scrollHeight > e.clientHeight).map((e) => e.textContent));
      expect(over, `tầng ${tier}`).toEqual([]);
    }
  }
});

const wallet = async (page) => (await stored(page, `kl_spelling_${KEN.id}`))?.coins ?? 0;
async function openBoss(page) {
  await page.goto(`/daily?date=${DATE}`);
  const { learned } = await playDaily(page);
  return learned;
}
const bossItem = async (page) => {
  const text = (await page.getByTestId('boss-question').innerText()).trim();
  return Object.values(content()).flatMap((t) => t['3']).find((x) => x.question === text);
};

test('MHA-21: đúng Câu Trùm thì xu nhân đôi, kết quả gửi riêng; tải lại không cộng nữa, không mời lại', async ({ page }) => {
  const learn = await mockApi(page, { loggedIn: true });
  const numbers = await openBoss(page); // lượt sai hết để biết đáp số
  await expect(page.getByTestId('daily-boss')).toContainText('sai không mất gì');
  expect(await wallet(page)).toBe(0);
  await page.evaluate(() => localStorage.clear());
  learn.attempts.length = 0;
  await page.goto(`/daily?date=${DATE}`);
  await playDaily(page, { numbers });
  await expect.poll(() => wallet(page)).toBe(25);
  const boss = page.getByTestId('daily-boss');
  await expect(boss).toContainText('25 xu');
  await a11y(page, 'mời Trùm');
  await boss.getByRole('button', { name: 'Đấu Trùm' }).click();
  const item = await bossItem(page);
  await choiceByText(page, item.choices[item.answer]).click();
  await expect(boss).toContainText('Bé được 50 xu!');
  await expect.poll(() => wallet(page)).toBe(50);
  await expect.poll(() => sentOf(learn).length).toBe(6);
  expect(sentOf(learn)[5]).toMatchObject({ game: 'daily', skill: 'daily.science', tier: 3, correct: true, params: { n: 6 } });
  expect(await hasHScroll(page)).toBe(false);
  await page.reload();
  await expect(page.getByTestId('daily-result')).toBeVisible();
  await expect(page.getByTestId('daily-boss')).toHaveCount(0);
  expect(await wallet(page)).toBe(50);
});

test('MHA-21: sai Câu Trùm thì giữ nguyên xu', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  const numbers = await openBoss(page);
  await page.evaluate(() => localStorage.clear());
  await page.goto(`/daily?date=${DATE}`);
  await playDaily(page, { numbers });
  await page.getByRole('button', { name: 'Đấu Trùm' }).click();
  const item = await bossItem(page);
  await choiceByText(page, item.choices[(item.answer + 1) % item.choices.length]).click();
  await expect(page.getByTestId('daily-boss')).toContainText('Bé vẫn giữ 25 xu');
  await expect(liveFeedback(page)).toBeInViewport();
  await a11y(page, 'sai Câu Trùm');
  await expect(choicesOf(page).first()).toBeVisible();
  expect(await wallet(page)).toBe(25);
});

test('MHA-21: đóng trang khi máy chủ chưa trả lời thì xu không mất, lần mở sau cộng đúng một lần vào ví của máy chủ', async ({ page }) => {
  const state = await mockApi(page, { loggedIn: true });
  const numbers = await openBoss(page);
  await page.evaluate(() => localStorage.clear());
  state.spelling = { ...HERO, coins: 100 }; // máy chủ có nhiều xu hơn máy này
  const hang = (r) => (r.request().method() === 'GET' ? undefined : r.fallback()); // GET không bao giờ trả lời
  await page.route('**/api/spelling', hang);
  await page.goto(`/daily?date=${DATE}`);
  await playDaily(page, { numbers });
  await expect(page.getByTestId('daily-boss')).toBeVisible();
  expect(await stored(page, `kl_coins_${KEN.id}`)).toBe(25);
  await page.goto('about:blank');
  await page.unroute('**/api/spelling', hang);
  for (let i = 0; i < 2; i++) {
    await page.goto(`/daily?date=${DATE}`);
    await expect.poll(() => wallet(page)).toBe(125);
    await page.waitForLoadState('networkidle');
  }
  expect(state.spelling.coins).toBe(125);
  expect(await stored(page, `kl_coins_${KEN.id}`)).toBeNull();
});

test('MHA-21: xu còn chờ được cộng khi mở Quái Vật Tiếng Việt', async ({ page }) => {
  const state = await mockApi(page, { loggedIn: true, spelling: { ...HERO, coins: 40 } });
  await page.goto('/parents');
  await page.evaluate((k) => localStorage.setItem(k, '25'), `kl_coins_${KEN.id}`);
  await page.goto('/quai-vat');
  await expect(page.getByText('65 xu')).toBeVisible();
  await expect.poll(() => state.spelling.coins).toBe(65);
  expect(await stored(page, `kl_coins_${KEN.id}`)).toBeNull();
});

test('MHA-21: trình duyệt đã đổi sang bé khác giữa chừng thì không đọc, không ghi tiến độ của bé kia', async ({ page }) => {
  const state = await mockApi(page, { loggedIn: true });
  const numbers = await openBoss(page);
  await page.evaluate(() => localStorage.clear());
  await page.goto(`/daily?date=${DATE}`);
  await expect(page.getByRole('button', { name: 'Start', exact: true })).toBeVisible();
  await page.waitForLoadState('networkidle');
  state.spelling = { ...HERO, hero: { name: 'Mai', scarf: '#E5484D' }, coins: 7 };
  state.spellingPuts.length = 0;
  await page.route('**/api/me', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(AYA) }));
  await playDaily(page, { numbers });
  await page.waitForLoadState('networkidle');
  expect(state.spellingPuts).toEqual([]);
  expect(await stored(page, `kl_spelling_${KEN.id}`)).toBeNull();
  expect(await stored(page, `kl_coins_${KEN.id}`)).toBe(25);
});

const HERO = { hero: { name: 'Bin', scarf: '#E5484D' }, story: true, stars: { 'nong-noc': 3 }, coins: 0, cards: ['nong-noc'], potions: 0, missed: [] };

test('MHA-23: câu điền vần: chọn đúng thì hiện cả chữ', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  await put(page, `kl_spelling_${KEN.id}`, HERO);
  const box = page.getByTestId('qvt-question');
  // Thử vài seed tới khi câu đầu là câu điền.
  let q;
  for (let seed = 1; seed <= 25 && q?.type !== 'fill'; seed++) {
    await page.goto(`/quai-vat?monster=doi-dao&seed=${seed}`);
    q = SPELL.get(await box.getAttribute('data-qid'));
  }
  expect(q.type).toBe('fill');
  await expect(page.getByTestId('qvt-text')).toContainText('?');
  await a11y(page, 'câu điền');
  await page.getByTestId('qvt-options').getByRole('button', { name: q.answer, exact: true }).click();
  await expect(page.getByTestId('qvt-text')).toContainText(q.full);
});

test('MHA-24: bản đồ và Sổ Bí Kíp chia hai mùa, chương 11 mở sẵn, chương 12 còn khóa', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  await put(page, `kl_spelling_${KEN.id}`, HERO);
  await page.goto('/quai-vat');
  await page.getByRole('button', { name: /Chơi tiếp|Vào trận|Tiếp tục|Bắt đầu/ }).first().click({ timeout: 2000 }).catch(() => {});
  const s2 = page.getByTestId('qvt-season-2');
  await expect(s2.locator('ol > li')).toHaveCount(10);
  await expect(page.getByTestId('qvt-season-1').locator('ol > li')).toHaveCount(10);
  await expect(page.getByText('Trang sách 1/10')).toBeVisible();
  await expect(page.getByText('Lâu đài 0/10')).toBeVisible();
  await expect(s2.locator('ol > li').nth(0).getByRole('button')).toBeEnabled();
  await expect(s2.locator('ol > li').nth(1).getByRole('button')).toBeDisabled();
  await a11y(page, 'bản đồ');
  // "Lâu đài N/10" nhảy xuống mùa 2, tiêu đề không bị đầu trang dính che (điện thoại nhỏ).
  const size = page.viewportSize();
  await page.setViewportSize({ width: 360, height: 740 });
  await page.getByRole('link', { name: 'Lâu đài 0/10' }).click();
  await expect.poll(async () => {
    const top = (await s2.getByRole('heading', { level: 2 }).boundingBox()).y;
    const bar = await page.locator('header').boundingBox();
    return top >= bar.y + bar.height && top < 740;
  }).toBe(true);
  await page.setViewportSize(size);
  expect(await hasHScroll(page)).toBe(false);
  await page.getByRole('button', { name: /Sổ Bí Kíp/ }).click();
  await expect(page.getByTestId('qvt-book-1')).toContainText('Đã có 1/10');
  await expect(page.getByTestId('qvt-book-2')).toContainText('Đã có 0/10');
});
