// PRF-15, HUB-01..14, MTH-10, MTH-11, SEC-05: luồng chính trên bản build, /api/* được giả lập.
import { test, expect } from './fixtures.js';
import AxeBuilder from '@axe-core/playwright';
import { mockApi, KEN } from './api-mock.js';

const box = async (loc) => (await loc.boundingBox());

test('PRF-15: nhập mã gia đình, chọn hồ sơ, nhập PIN rồi vào sảnh', async ({ page, external, consoleErrors }) => {
  await mockApi(page);
  await page.goto('/');
  await page.getByLabel('Family code').fill('fake-family-code');
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByRole('button', { name: /Ken/ }).click();
  for (const d of ['2', '4', '6', '8']) await page.getByRole('button', { name: d, exact: true }).click();
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(page.getByRole('heading', { name: 'Hi, Ken!' })).toBeVisible();
  expect(external, 'SEC-05: không gọi ra ngoài').toEqual([]);
  expect(consoleErrors.filter((e) => !/401|Failed to load resource/.test(e))).toEqual([]);
});

test('PRF-15: mã gia đình sai thì báo lỗi, không hiện hồ sơ', async ({ page }) => {
  await mockApi(page);
  await page.goto('/');
  await page.getByLabel('Family code').fill('wrong-code');
  await page.getByRole('button', { name: 'Continue' }).click();
  // Next.js có sẵn một vùng role=alert rỗng (route announcer): chỉ xét thông báo có chữ.
  await expect(page.getByRole('alert').filter({ hasText: /\S/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /Ken/ })).toHaveCount(0);
});

test('HUB-01: sảnh chào bé, số dạng cần ôn, Math Dojo mở, các thẻ game khác là liên kết (không còn Coming soon)', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Hi, Ken!' })).toBeVisible();
  await expect(page.getByText('2 to review today')).toBeVisible();
  await expect(page.getByRole('link', { name: /Math Dojo/ })).toHaveAttribute('href', '/math');
  await expect(page.getByRole('link', { name: /Science Quiz/ })).toHaveAttribute('href', '/science');
  await expect(page.getByRole('link', { name: /Daily Challenge/ })).toHaveAttribute('href', '/daily');
  await expect(page.getByRole('link', { name: /Logic Lab/ })).toHaveAttribute('href', '/logic'); // giai đoạn 3b
  await expect(page.getByRole('link', { name: /Code Quest/ })).toHaveAttribute('href', '/code');
  await expect(page.getByRole('link', { name: /STEM Reading/ })).toHaveAttribute('href', '/reading'); // giai đoạn 3c
  await expect(page.getByText('Coming soon')).toHaveCount(0);
});

test('HUB-04: thẻ Memory Match là liên kết /memory, không Coming soon, mở được bằng bàn phím', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Hi, Ken!' })).toBeVisible();
  const card = page.getByRole('link', { name: /Memory Match/ });
  await expect(card).toHaveCount(1);
  await expect(card).toHaveAttribute('href', '/memory');
  await expect(card).not.toContainText('Coming soon');
  await expect(card).not.toHaveAttribute('aria-disabled', 'true');
  await expect(page.getByText('Coming soon')).toHaveCount(0); // giai đoạn 3a: sảnh không còn thẻ Coming soon nào
  // Tới được bằng Tab rồi Enter.
  for (let i = 0; i < 30 && !(await card.evaluate((el) => el === document.activeElement)); i++) await page.keyboard.press('Tab');
  await expect(card).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/memory$/);
});

test('HUB-05: trang bố mẹ nói rõ Memory Match ghi gì và tầng chỉ lưu trên máy', async ({ page }) => {
  await page.goto('/parents');
  const blocks = await page.locator('main p, main li').filter({ hasText: 'Memory Match' }).allInnerTexts();
  expect(blocks.length).toBeGreaterThan(0);
  const text = blocks.join('\n');
  for (const s of ['chủ đề', 'tầng', 'số lượt', 'số sao', 'thời gian']) expect(text, s).toContain(s);
  expect(text).toMatch(/không ghi (chữ|từ)/);
  expect(text).toMatch(/tầng[^.]*chỉ lưu trên máy/);
});

// Mở thẻ game trên sảnh bằng bàn phím: Tab tới thẻ rồi Enter.
async function openCardByKeyboard(page, name, href) {
  await mockApi(page, { loggedIn: true });
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Hi, Ken!' })).toBeVisible();
  const card = page.getByRole('link', { name });
  await expect(card).toHaveCount(1);
  await expect(card).toHaveAttribute('href', href);
  await expect(card).not.toContainText('Coming soon');
  await expect(card).not.toHaveAttribute('aria-disabled', 'true');
  for (let i = 0; i < 30 && !(await card.evaluate((el) => el === document.activeElement)); i++) await page.keyboard.press('Tab');
  await expect(card).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(new RegExp(`${href}$`));
}

test('HUB-06: thẻ Science Quiz là liên kết /science bấm được bằng bàn phím và tới /science', async ({ page }) => {
  await openCardByKeyboard(page, /Science Quiz/, '/science');
});

test('HUB-07: thẻ Daily Challenge là liên kết /daily bấm được bằng bàn phím và tới /daily', async ({ page }) => {
  await openCardByKeyboard(page, /Daily Challenge/, '/daily');
});

test('HUB-10: thẻ Logic Lab là liên kết /logic bấm được bằng bàn phím, tên có chữ Logic Lab, sảnh không có Coming soon', async ({ page }) => {
  await openCardByKeyboard(page, /Logic Lab/, '/logic');
});

test('HUB-10: trên sảnh thẻ Logic Lab có chữ "Logic Lab" và sảnh không còn chữ Coming soon', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Hi, Ken!' })).toBeVisible();
  await expect(page.getByRole('link', { name: /Logic Lab/ })).toHaveCount(1);
  await expect(page.getByRole('link', { name: /Logic Lab/ })).toContainText('Logic Lab');
  await expect(page.getByText('Coming soon')).toHaveCount(0);
});

test('HUB-11: thẻ Code Quest là liên kết /code bấm được bằng bàn phím, tên có chữ Code Quest, và tới /code', async ({ page }) => {
  await openCardByKeyboard(page, /Code Quest/, '/code');
});

test('HUB-12: trang bố mẹ nói rõ Logic Lab và Code Quest ghi gì, không ghi chữ bé nhập, tầng và sao chỉ lưu trên máy', async ({ page }) => {
  await page.goto('/parents');
  const blocksOf = async (name) => (await page.locator('main p, main li').filter({ hasText: name }).allInnerTexts()).join('\n');
  const lgl = (await blocksOf('Logic Lab')).toLowerCase();
  expect(lgl.length).toBeGreaterThan(0);
  for (const s of ['mỗi câu đố', 'tầng', 'số lần kiểm tra', 'gợi ý', 'đúng', 'xem đáp án', 'thời gian']) expect(lgl, `Logic Lab: ${s}`).toContain(s);
  expect(lgl).toMatch(/không ghi (chữ|từ)/);
  const cq = (await blocksOf('Code Quest')).toLowerCase();
  expect(cq.length).toBeGreaterThan(0);
  for (const s of ['mỗi câu', 'tầng', 'ô bé chọn', 'thứ tự câu', 'đúng', 'sai', 'thời gian']) expect(cq, `Code Quest: ${s}`).toContain(s);
  expect(cq).toMatch(/không ghi (chữ|từ)/);
  const both = lgl + '\n' + cq;
  expect(both).toMatch(/tầng đã mở[^.]*số sao[^.]*chỉ lưu trên máy/);
  const all = await page.locator('main').innerText();
  expect(all).toMatch(/xóa dữ liệu trình duyệt[^.]*mất/i);
  expect(all).toMatch(/không gửi lên máy chủ/);
  const hrefs = await page.locator('a[href]').evaluateAll((as) => as.map((a) => a.getAttribute('href')));
  expect(hrefs.filter((h) => !/^\/(?!\/)|^#/.test(h))).toEqual([]);
});

const tokyoDay = (off = 0) => new Date(Date.now() + 9 * 3600000 + off * 86400000).toISOString().slice(0, 10);

async function dailyCard(page, record) {
  await mockApi(page, { loggedIn: true });
  const requests = [];
  page.on('request', (r) => requests.push(new URL(r.url()).pathname));
  if (record !== undefined) await page.addInitScript(([k, v]) => localStorage.setItem(k, v), [`kl_daily_${KEN.id}`, typeof record === 'string' ? record : JSON.stringify(record)]);
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Hi, Ken!' })).toBeVisible();
  const card = page.getByRole('link', { name: /Daily Challenge/ });
  await expect(card).toBeVisible();
  return { card, requests };
}

test('HUB-08: đã chơi hôm nay thì thẻ Daily hiện "Done today ✓", không hiện chuỗi', async ({ page }) => {
  const { card } = await dailyCard(page, { lastDate: tokyoDay(0), streak: 4, best: 6, correct: 5, stars: 3 });
  await expect(card).toContainText('Done today ✓');
  await expect(card).not.toContainText('🔥');
});

test('HUB-08: hôm qua có chơi và chuỗi ≥ 1 thì hiện "🔥 N" kèm chữ ẩn "N day streak" cho trình đọc màn hình', async ({ page }) => {
  const { card } = await dailyCard(page, { lastDate: tokyoDay(-1), streak: 3, best: 8, correct: 4, stars: 2 });
  await expect(card).toContainText('🔥 3');
  await expect(card).not.toContainText('Done today');
  await expect(card).toContainText('3 day streak'); // chữ ẩn vẫn có trong cây trợ năng
  const hidden = card.getByText('3 day streak');
  await expect(hidden).toHaveCount(1);
  expect(await hidden.evaluate((el) => el.className + ' ' + getComputedStyle(el).position)).toMatch(/sr-only|absolute/); // ẩn bằng CSS, không dựa vào màu
  await expect(card).toHaveAccessibleName(/3 day streak/);
});

test('HUB-08: chưa chơi, chuỗi đã đứt, dữ liệu hỏng hoặc ngày tương lai thì không có huy hiệu', async ({ page }) => {
  const cases = [
    undefined,
    { lastDate: tokyoDay(-2), streak: 5, best: 5, correct: 5, stars: 3 },
    { lastDate: tokyoDay(-30), streak: 9, best: 9, correct: 5, stars: 3 },
    { lastDate: tokyoDay(-1), streak: 0, best: 3, correct: 5, stars: 3 },
    'not json{',
    { lastDate: tokyoDay(1), streak: 3, best: 3, correct: 5, stars: 3 },
    { lastDate: 'hôm qua', streak: 3, best: 3, correct: 5, stars: 3 },
    { lastDate: tokyoDay(-1), streak: -4, best: 3, correct: 5, stars: 3 },
    { lastDate: tokyoDay(-1), streak: 'abc', best: 3, correct: 5, stars: 3 },
  ];
  for (const rec of cases) {
    const p = await page.context().newPage();
    const { card } = await dailyCard(p, rec);
    const label = JSON.stringify(rec);
    await expect(card, label).not.toContainText('Done today');
    await expect(card, label).not.toContainText('🔥');
    await expect(card, label).not.toContainText('day streak');
    await p.close();
  }
});

test('HUB-08: huy hiệu không gọi request nào ngoài /api/*', async ({ page, external }) => {
  const { requests } = await dailyCard(page, { lastDate: tokyoDay(-1), streak: 3, best: 3, correct: 4, stars: 2 });
  await page.waitForLoadState('networkidle');
  expect(external).toEqual([]);
  expect(requests.filter((p) => /daily/i.test(p) && !p.startsWith('/api/') && p !== '/daily')).toEqual([]);
  expect(requests.filter((p) => p.startsWith('/api/') && !/^\/api\/(me|profiles|reviews|levels)$/.test(p))).toEqual([]); // levels: thông báo mở khóa (MHA-07); không gọi API mới cho huy hiệu
});

test('HUB-13: thẻ STEM Reading là liên kết /reading bấm được bằng bàn phím, tên có chữ STEM Reading, và tới /reading', async ({ page }) => {
  await openCardByKeyboard(page, /STEM Reading/, '/reading');
});

test('HUB-13: trên sảnh thẻ STEM Reading có chữ "STEM Reading" và sảnh không còn chữ Coming soon', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Hi, Ken!' })).toBeVisible();
  await expect(page.getByRole('link', { name: /STEM Reading/ })).toHaveCount(1);
  await expect(page.getByRole('link', { name: /STEM Reading/ })).toContainText('STEM Reading');
  await expect(page.getByText('Coming soon')).toHaveCount(0);
});

test('HUB-14: trang bố mẹ nói rõ STEM Reading ghi gì, không ghi chữ bé nhập hay nội dung đoạn văn, và mức đã mở, sao, đoạn đã đọc chỉ lưu trên máy', async ({ page }) => {
  await page.goto('/parents');
  const blocksOf = async (name) => (await page.locator('main p, main li').filter({ hasText: name }).allInnerTexts()).join('\n');
  const rd = (await blocksOf('STEM Reading')).toLowerCase();
  expect(rd.length).toBeGreaterThan(0);
  expect(rd).toMatch(/mỗi đoạn( văn)?[^.]*(bốn|4) kết quả/);
  for (const s of ['chủ đề', 'mức', 'b1', 'b2', 'loại câu', 'vị trí đoạn', 'lựa chọn', 'đúng', 'sai', 'thời gian']) expect(rd, `STEM Reading: ${s}`).toContain(s);
  expect(rd).toMatch(/không ghi (chữ|từ)/);
  expect(rd).toMatch(/không ghi[^.]*nội dung đoạn văn/);
  const all = (await page.locator('main').innerText()).toLowerCase();
  expect(all).toMatch(/mức đã mở[^.]*đoạn đã đọc[^.]*chỉ lưu trên máy/);
  expect(all).toMatch(/số sao/);
  expect(all).toMatch(/xóa dữ liệu trình duyệt[^.]*mất/);
  expect(all).toMatch(/gặp lại đoạn đã đọc/);
  expect(all).toMatch(/không gửi lên máy chủ/);
  const hrefs = await page.locator('a[href]').evaluateAll((as) => as.map((a) => a.getAttribute('href')));
  expect(hrefs.filter((h) => !/^\/(?!\/)|^#/.test(h))).toEqual([]);
});

test('HUB-09: trang bố mẹ nói rõ Science Quiz và Daily Challenge ghi gì, và tầng, chuỗi ngày, kỷ lục chỉ lưu trên máy', async ({ page }) => {
  await page.goto('/parents');
  const blocksOf = async (name) => (await page.locator('main p, main li').filter({ hasText: name }).allInnerTexts()).join('\n');
  const sci = await blocksOf('Science Quiz');
  expect(sci.length).toBeGreaterThan(0);
  for (const s of ['chủ đề', 'tầng', 'vị trí câu', 'lựa chọn', 'đúng', 'sai', 'thời gian']) expect(sci, `Science Quiz: ${s}`).toContain(s);
  expect(sci).toMatch(/không ghi (chữ|từ)/);
  const dly = await blocksOf('Daily Challenge');
  expect(dly.length).toBeGreaterThan(0);
  for (const s of ['5 kết quả', 'mỗi ngày', 'loại câu', 'đáp án', 'đúng', 'sai', 'thời gian']) expect(dly, `Daily Challenge: ${s}`).toContain(s);
  expect(dly).toMatch(/không ghi (chữ|từ)/);
  const all = sci + '\n' + dly + '\n' + (await page.locator('main').innerText());
  expect(all).toMatch(/tầng đã mở[^.]*chỉ lưu trên máy/);
  expect(all).toMatch(/chuỗi ngày[^.]*chỉ lưu trên máy/);
  expect(all).toContain('kỷ lục');
  expect(all).toMatch(/xóa dữ liệu trình duyệt[^.]*mất/i);
  expect(all).toMatch(/không gửi lên máy chủ/);
});

test('HUB-02: trang bố mẹ nói rõ dữ liệu; trang của bé không có liên kết ra ngoài', async ({ page }) => {
  await page.goto('/parents');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('bố mẹ');
  const text = await page.locator('main').innerText();
  for (const s of ['không ghi IP', 'Xóa', 'kết quả']) expect(text).toContain(s);
  await mockApi(page, { loggedIn: true });
  for (const path of ['/', '/math']) {
    await page.goto(path);
    await page.waitForLoadState('networkidle');
    const hrefs = await page.locator('a[href]').evaluateAll((as) => as.map((a) => a.getAttribute('href')));
    expect(hrefs.filter((h) => !/^\/(?!\/)|^#/.test(h)), path).toEqual([]);
  }
});

test('HUB-03: Đổi bé thì đăng xuất và quay về chọn hồ sơ', async ({ page }) => {
  const state = await mockApi(page, { loggedIn: true });
  await page.goto('/');
  await page.getByRole('button', { name: 'Switch player' }).click();
  await expect(page.getByRole('button', { name: /Aya/ })).toBeVisible();
  expect(state.logout).toBe(1);
});

test('MTH-10: sai bước 1 thì hiện giải thích kèm tiếng Nhật; Delete trong ô trả lời; kết quả gửi đi không có mã hồ sơ', async ({ page, external }) => {
  const state = await mockApi(page, { loggedIn: true });
  await page.goto('/math?skill=eq.both&seed=1');
  await page.getByRole('button', { name: 'Skip warm-up' }).click();
  await expect(page.getByText('例題')).toBeVisible();
  await page.getByRole('button', { name: 'Got it' }).click();

  const answer = page.getByTestId('answer-box');
  const del = answer.getByRole('button', { name: 'Delete' });
  await expect(del).toBeVisible();
  const check = page.getByRole('button', { name: 'Check this step' });
  const keypad = page.getByTestId('keypad');
  expect((await box(check)).y).toBeGreaterThan((await box(keypad)).y + (await box(keypad)).height);
  await expect(keypad.getByRole('button', { name: 'Delete' })).toHaveCount(0);

  await page.getByRole('textbox', { name: 'Coefficient of x' }).click();
  await keypad.getByRole('button', { name: '5', exact: true }).click();
  await del.click();
  await keypad.getByRole('button', { name: '0', exact: true }).click();
  await page.getByRole('textbox', { name: 'Number on the right' }).click();
  await keypad.getByRole('button', { name: '1', exact: true }).click();
  await check.click();
  const feedback = page.getByRole('status');
  await expect(feedback).toContainText(/[぀-ヿ一-龯]/);

  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByRole('textbox', { name: 'Value of x' }).click();
  await keypad.getByRole('button', { name: '1', exact: true }).click();
  await check.click();
  await expect.poll(() => state.attempts.length).toBeGreaterThan(0);
  const sent = JSON.stringify(state.attempts);
  expect(sent).not.toMatch(/profile/i);
  const first = state.attempts[0].attempts[0];
  expect(first).toMatchObject({ game: 'math', skill: 'eq.both', correct: false, step: 1 });
  expect(external).toEqual([]);
});

test('MTH-11: gõ bằng bàn phím máy tính; không lỗi trợ năng nghiêm trọng', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Hi, Ken!' })).toBeVisible();
  const a11y = async (where) => {
    const r = await new AxeBuilder({ page }).analyze();
    expect(r.violations.filter((v) => ['serious', 'critical'].includes(v.impact)).map((v) => `${where}: ${v.id}`)).toEqual([]);
  };
  await a11y('/');
  await page.goto('/math?skill=eq.both&seed=2');
  await a11y('/math warm-up');
  await page.getByRole('button', { name: 'Skip warm-up' }).click();
  await page.getByRole('button', { name: 'Got it' }).click();
  await page.getByRole('textbox', { name: 'Coefficient of x' }).click();
  await page.keyboard.press('2');
  await page.keyboard.press('Backspace');
  await page.keyboard.press('-');
  await page.keyboard.press('3');
  await expect(page.getByRole('textbox', { name: 'Coefficient of x' })).toHaveValue('-3');
  await page.getByRole('textbox', { name: 'Number on the right' }).click();
  await page.keyboard.press('1');
  await page.keyboard.press('/');
  await page.keyboard.press('2');
  await expect(page.getByRole('textbox', { name: 'Number on the right' })).toHaveValue('1/2');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('status')).toBeVisible();
  await a11y('/math problem');
});
