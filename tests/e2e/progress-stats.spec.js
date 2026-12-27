// STA-18..30: trang My Progress (/progress), liên kết từ sảnh và mục "Ghi những gì" của /parents, trên bản build.
// /api/* được giả lập bằng page.route (không cần Supabase); /api/stats trả dữ liệu cố định theo dạng trong specs/progress-stats.md.
//
// Hợp đồng giao diện (implementer phải theo; ngoài các data-testid đã có trong spec):
// - Trang /progress: heading "My Progress"; chưa đăng nhập (GET /api/me 401) thì "Please choose your player first." + <a href="/">.
// - `stats-chart` chứa 14 phần tử `stats-day-<YYYY-MM-DD>` (cũ → mới), mỗi phần tử có chữ ngày ("Dec 12"), số câu, số điểm.
// - MỚI so với spec, cần chốt: mỗi cột của biểu đồ là phần tử `data-testid="stats-bar-<YYYY-MM-DD>"` (ngoài stats-day-*),
//   chiều cao theo `points`, và là hình trang trí (aria-hidden="true" hoặc có aria-label) theo STA-19/STA-20.
// - Bảng chữ: đúng một <table> với <caption>, tiêu đề cột (thead th[scope=col]) theo thứ tự Date, Questions, Correct, Accuracy, Points;
//   mỗi ngày một hàng trong tbody: th[scope=row] là chữ ngày, rồi bốn td: số câu, số đúng, "67%" hoặc "–", điểm. Bảng nằm ngoài stats-chart.
// - `stats-streak` "Streak: N day(s)", `stats-total` "<P> points" + "Last 14 days", `stats-game-<game>`, `stats-empty`,
//   thông báo lỗi role="alert" "Cannot load your progress right now. Try again soon." kèm liên kết/nút "Try again" hay liên kết về sảnh.
import { test, expect } from './fixtures.js';
import AxeBuilder from '@axe-core/playwright';
import { mockApi, KEN, AYA } from './api-mock.js';
import { hasHScroll } from './science-helpers.js';

const PHONE = { width: 360, height: 740 };
const FORBIDDEN = /Failed|\bFail\b|Game over|\bWrong\b|Incorrect|Loser|Stupid/i;
const GAMES = ['math', 'memory', 'science', 'daily', 'logic', 'code', 'reading'];
const GAME_NAME = { math: 'Math Dojo', memory: 'Memory Match', science: 'Science Quiz', daily: 'Daily Challenge', logic: 'Logic Lab', code: 'Code Quest', reading: 'STEM Reading' };
const END = '2026-12-12';
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const addDay = (d, n) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
const label = (d) => `${MON[Number(d.slice(5, 7)) - 1]} ${Number(d.slice(8))}`;
const DATES = Array.from({ length: 14 }, (_, i) => addDay(END, i - 13));

// [số câu, số đúng] của 14 ngày, cũ → mới.
const KEN_PER = [[0, 0], [3, 2], [5, 5], [0, 0], [4, 1], [6, 3], [2, 2], [0, 0], [7, 7], [8, 4], [5, 5], [3, 0], [10, 10], [4, 3]];
const KEN_BY_GAME = { math: 20, memory: 10, science: 12, daily: 5, logic: 0, code: 7, reading: 3 }; // tổng 57
const EMPTY_PER = Array.from({ length: 14 }, () => [0, 0]);
const ZERO_BY_GAME = Object.fromEntries(GAMES.map((g) => [g, 0]));

function makeStats({ per = KEN_PER, byGame, streak, truncated = false } = {}) {
  const days = per.map(([questions, correct], i) => ({
    date: DATES[i], questions, correct, accuracy: questions ? Math.round((correct * 100) / questions) : null, points: correct * 10, games: questions ? 1 : 0,
  }));
  const totalQuestions = days.reduce((s, d) => s + d.questions, 0);
  let k = 13;
  if (!days[k].questions) k--;
  let run = 0;
  while (k >= 0 && days[k].questions) { run++; k--; }
  return {
    days,
    streak: streak ?? run,
    totalPoints: days.reduce((s, d) => s + d.points, 0),
    totalQuestions,
    byGame: byGame ?? (per === KEN_PER ? KEN_BY_GAME : { ...ZERO_BY_GAME, math: totalQuestions }),
    truncated,
  };
}
const KEN_STATS = makeStats(); // totalPoints 420, streak 6, totalQuestions 57
const AYA_STATS = makeStats({ per: [...EMPTY_PER.slice(0, 13), [2, 2]], byGame: { ...ZERO_BY_GAME, reading: 2 } }); // 20 points, streak 1

// Mở /progress với /api/stats giả. reply(route) tùy biến phản hồi; calls ghi mọi lần gọi /api/stats.
async function setup(page, { loggedIn = true, stats = KEN_STATS, reply } = {}) {
  const state = await mockApi(page, { loggedIn });
  const calls = [];
  await page.route('**/api/stats**', (route) => {
    calls.push({ method: route.request().method(), url: route.request().url(), body: route.request().postData() });
    if (reply) return reply(route);
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(stats) });
  });
  return { state, calls };
}
async function open(page, opts) {
  const ctx = await setup(page, opts);
  await page.goto('/progress');
  return ctx;
}
const chart = (page) => page.getByTestId('stats-chart');
const dayEls = (page) => chart(page).locator('[data-testid^="stats-day-"]');
const barHeight = (page, date) => page.getByTestId(`stats-bar-${date}`).evaluate((el) => el.getBoundingClientRect().height);

async function a11y(page, where) {
  const r = await new AxeBuilder({ page }).analyze();
  expect(r.violations.filter((v) => ['serious', 'critical'].includes(v.impact)).map((v) => `${where}: ${v.id}`)).toEqual([]);
}
const quietConsole = (errors) => errors.filter((e) => !/401|Failed to load resource/.test(e));

// ---------- STA-18: chưa đăng nhập ----------
test('STA-18: chưa đăng nhập thì "Please choose your player first." kèm liên kết về /, không biểu đồ, không gọi /api/stats; HTML dựng sẵn không có dữ liệu của bé', async ({ page }) => {
  const { calls } = await open(page, { loggedIn: false });
  await expect(page.getByText('Please choose your player first.')).toBeVisible();
  await expect(page.locator('a[href="/"]').first()).toBeVisible();
  await expect(page.getByTestId('stats-chart')).toHaveCount(0);
  await page.waitForLoadState('networkidle');
  expect(calls).toEqual([]);
  const res = await page.request.get('/progress');
  expect(res.status()).toBe(200);
  const html = await res.text();
  expect(html).not.toContain('stats-day-');
  expect(html).not.toContain('Ken');
  expect(html).not.toContain('Dec 12');
});

// ---------- STA-19: biểu đồ ----------
test('STA-19: đã đăng nhập thì có heading My Progress và stats-chart với 14 stats-day theo thứ tự cũ → mới, mỗi ngày có chữ ngày, số câu, điểm; không canvas', async ({ page }) => {
  await open(page);
  await expect(page.getByRole('heading', { name: 'My Progress' })).toBeVisible();
  await expect(chart(page)).toBeVisible();
  await expect(dayEls(page)).toHaveCount(14);
  const ids = await dayEls(page).evaluateAll((els) => els.map((e) => e.getAttribute('data-testid')));
  expect(ids).toEqual(DATES.map((d) => `stats-day-${d}`));
  for (const d of KEN_STATS.days) {
    const text = await page.getByTestId(`stats-day-${d.date}`).textContent();
    expect(text, d.date).toContain(label(d.date));
    expect(text, `${d.date}: số câu`).toMatch(new RegExp(`(^|\\D)${d.questions}(\\D|$)`));
    expect(text, `${d.date}: điểm`).toMatch(new RegExp(`(^|\\D)${d.points}(\\D|$)`));
  }
  await expect(page.locator('canvas')).toHaveCount(0);
  // Chiều cao cột theo điểm: 0 < 50 < 100; ngày 0 điểm vẫn có mặt.
  const [h0, h50, h100] = [await barHeight(page, DATES[0]), await barHeight(page, DATES[2]), await barHeight(page, DATES[12])];
  expect(h0).toBeLessThan(h50);
  expect(h50).toBeLessThan(h100);
  await expect(page.getByTestId(`stats-day-${DATES[0]}`)).toBeVisible();
});

test.describe('STA-19: múi giờ máy khác Nhật', () => {
  test.use({ timezoneId: 'America/Los_Angeles' });
  test('STA-19: chữ ngày lấy từ chuỗi ngày, không đổi theo múi giờ của máy', async ({ page }) => {
    await open(page);
    await expect(dayEls(page)).toHaveCount(14);
    for (const d of DATES) await expect(page.getByTestId(`stats-day-${d}`)).toContainText(label(d));
    await expect(page.getByTestId('stats-day-2026-12-12')).toContainText('Dec 12');
    await expect(page.getByTestId('stats-day-2026-11-29')).toContainText('Nov 29');
  });
});

// ---------- STA-20: bản chữ thay thế ----------
test('STA-20: có một table thật với caption, th col và th row, 14 hàng đúng số liệu (67% hoặc –), cột là hình trang trí', async ({ page }) => {
  await open(page);
  await expect(chart(page)).toBeVisible();
  await expect(page.locator('table')).toHaveCount(1);
  expect((await page.locator('table caption').textContent())?.trim().length).toBeGreaterThan(0);
  const heads = await page.locator('table thead th[scope="col"]').allTextContents();
  expect(heads).toHaveLength(5);
  [/date|day/i, /question/i, /correct|right/i, /accuracy/i, /point/i].forEach((re, i) => expect(heads[i], `cột ${i}`).toMatch(re));
  const rows = page.locator('table tbody tr');
  await expect(rows).toHaveCount(14);
  for (const [i, d] of KEN_STATS.days.entries()) {
    const row = rows.nth(i);
    const th = row.locator('th[scope="row"]');
    await expect(th, d.date).toHaveCount(1);
    expect(await th.textContent(), d.date).toMatch(new RegExp(`${label(d.date)}|${d.date}`));
    expect((await row.locator('td').allTextContents()).map((t) => t.trim())).toEqual([String(d.questions), String(d.correct), d.accuracy === null ? '–' : `${d.accuracy}%`, String(d.points)]);
  }
  await expect(rows.nth(1).locator('td').nth(2)).toHaveText('67%');
  await expect(rows.nth(0).locator('td').nth(2)).toHaveText('–');
  for (const d of DATES) {
    const bar = page.getByTestId(`stats-bar-${d}`);
    await expect(bar, `stats-bar-${d}`).toHaveCount(1);
    const hidden = await bar.evaluate((el) => !!el.closest('[aria-hidden="true"]') || !!el.getAttribute('aria-label'));
    expect(hidden, `${d}: cột phải aria-hidden hoặc có nhãn`).toBe(true);
  }
});

// ---------- STA-21: chuỗi và tổng điểm ----------
for (const [streak, text, bad] of [[3, 'Streak: 3 days', null], [1, 'Streak: 1 day', /1 days/], [0, 'Streak: 0 days', null]]) {
  test(`STA-21: stats-streak hiện "${text}" lấy từ streak của API`, async ({ page }) => {
    await open(page, { stats: makeStats({ streak }) });
    const el = page.getByTestId('stats-streak');
    await expect(el).toContainText(text);
    if (bad) expect(await el.innerText()).not.toMatch(bad);
  });
}
test('STA-21: stats-total hiện tổng điểm bằng chữ và nhãn Last 14 days', async ({ page }) => {
  await open(page);
  const el = page.getByTestId('stats-total');
  await expect(el).toContainText('420 points');
  await expect(el).toContainText('Last 14 days');
  await expect(page.getByTestId('stats-streak')).toContainText('Streak: 6 days');
});

// ---------- STA-22: theo game ----------
test('STA-22: mỗi game trong bảy game có stats-game-<game> với tên tiếng Anh và số câu, kể cả 0', async ({ page }) => {
  await open(page);
  await expect(chart(page)).toBeVisible();
  for (const g of GAMES) {
    const el = page.getByTestId(`stats-game-${g}`);
    await expect(el, g).toHaveCount(1);
    await expect(el, g).toContainText(GAME_NAME[g]);
    expect(await el.textContent(), g).toMatch(new RegExp(`(^|\\D)${KEN_BY_GAME[g]}(\\D|$)`));
  }
  expect(KEN_BY_GAME.logic).toBe(0);
});

// ---------- STA-23: chưa có dữ liệu ----------
test('STA-23: totalQuestions = 0 thì stats-empty thân thiện kèm liên kết về sảnh, không chữ trách móc, không stats-chart; có dữ liệu thì không stats-empty', async ({ page }) => {
  await open(page, { stats: makeStats({ per: EMPTY_PER }) });
  const empty = page.getByTestId('stats-empty');
  await expect(empty).toBeVisible();
  expect(await empty.innerText()).toMatch(/play/i);
  await expect(empty.locator('a[href="/"]')).toHaveCount(1);
  expect(await page.locator('main').innerText()).not.toMatch(FORBIDDEN);
  await expect(page.getByTestId('stats-chart')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'My Progress' })).toBeVisible();
});
test('STA-23: có dữ liệu thì không có stats-empty', async ({ page }) => {
  await open(page);
  await expect(chart(page)).toBeVisible();
  await expect(page.getByTestId('stats-empty')).toHaveCount(0);
});

// ---------- STA-24: lỗi ----------
const FAILURES = {
  '502': (route) => route.fulfill({ status: 502, contentType: 'application/json', body: JSON.stringify({ ok: false, error: 'Supabase kid_attempts secret detail' }) }),
  '503': (route) => route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ ok: false, error: 'SUPABASE_URL missing' }) }),
  'mất mạng': (route) => route.abort('failed'),
  'JSON hỏng': (route) => route.fulfill({ status: 200, contentType: 'application/json', body: '{"days": [ oops secret detail' }),
  'sai dạng (days là chuỗi)': (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ days: 'nope' }) }),
  'sai dạng (3 ngày)': (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ...KEN_STATS, days: KEN_STATS.days.slice(0, 3) }) }),
};
for (const [name, reply] of Object.entries(FAILURES)) {
  test(`STA-24: /api/stats ${name} thì hiện thông báo thân thiện role=alert kèm đường thoát, không biểu đồ, không lộ chi tiết kỹ thuật`, async ({ page, consoleErrors }) => {
    await open(page, { reply });
    const alert = page.getByRole('alert').filter({ hasText: 'Cannot load your progress right now. Try again soon.' });
    await expect(alert).toBeVisible();
    await expect(page.getByRole('link', { name: /Try again|Back|lobby|start/i }).or(page.getByRole('button', { name: /Try again/i })).first()).toBeVisible();
    await expect(page.getByTestId('stats-chart')).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'My Progress' })).toBeVisible();
    const body = await page.locator('body').innerText();
    expect(body).not.toMatch(/secret detail|kid_attempts|SUPABASE|TypeError|SyntaxError|undefined|NaN|\b50[23]\b|Unexpected token|stack/i);
    expect(quietConsole(consoleErrors)).toEqual([]);
  });
}
test('STA-24: /api/stats trả 401 thì như chưa đăng nhập: "Please choose your player first." kèm liên kết về /', async ({ page, consoleErrors }) => {
  await open(page, { reply: (route) => route.fulfill({ status: 401, contentType: 'application/json', body: JSON.stringify({ ok: false, error: 'Chưa đăng nhập.' }) }) });
  await expect(page.getByText('Please choose your player first.')).toBeVisible();
  await expect(page.locator('a[href="/"]').first()).toBeVisible();
  await expect(page.getByTestId('stats-chart')).toHaveCount(0);
  expect(quietConsole(consoleErrors)).toEqual([]);
});

// ---------- STA-25: nhân vật ----------
test('STA-25: đúng một Aquo, cheer khi có dữ liệu, happy khi trống; câu cổ vũ là câu có sẵn của Aquo; điểm và chuỗi vẫn là chữ; không role=status', async ({ page }) => {
  const { LINES } = await import('../../lib/game/companions.ts');
  const aquo = [...LINES.Aquo.start, ...LINES.Aquo.correct, ...LINES.Aquo.wrong];
  await open(page);
  await expect(chart(page)).toBeVisible();
  await expect(page.getByTestId('companion')).toHaveCount(1);
  await expect(page.getByTestId('companion')).toHaveAttribute('data-companion', 'aquo');
  await expect(page.getByTestId('companion')).toHaveAttribute('data-expression', 'cheer');
  await expect(page.getByTestId('companion-line')).toHaveCount(1);
  expect(aquo).toContain((await page.getByTestId('companion-line').innerText()).trim());
  await expect(page.getByTestId('stats-streak')).toContainText(/\d/);
  await expect(page.getByTestId('stats-total')).toContainText(/\d+ points/);
  await expect(page.getByRole('status')).toHaveCount(0);

  await page.unroute('**/api/stats**');
  await page.route('**/api/stats**', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(makeStats({ per: EMPTY_PER })) }));
  await page.goto('/progress');
  await expect(page.getByTestId('stats-empty')).toBeVisible();
  await expect(page.getByTestId('companion')).toHaveCount(1);
  await expect(page.getByTestId('companion')).toHaveAttribute('data-companion', 'aquo');
  await expect(page.getByTestId('companion')).toHaveAttribute('data-expression', 'happy');
  expect(aquo).toContain((await page.getByTestId('companion-line').innerText()).trim());
  await expect(page.getByRole('status')).toHaveCount(0);
});

// ---------- STA-26: điện thoại, trợ năng, giảm chuyển động ----------
test('STA-26: 360 px không cuộn ngang, liên kết và nút cao rộng ≥ 44 px, có liên kết Back/về sảnh', async ({ page }) => {
  await page.setViewportSize(PHONE);
  await open(page);
  await expect(chart(page)).toBeVisible();
  await expect(page.locator('table')).toHaveCount(1);
  expect(await hasHScroll(page), 'trang không được cuộn ngang').toBe(false);
  await expect(page.getByRole('link', { name: /Back|lobby|start/i }).first()).toBeVisible();
  const small = await page.evaluate(() =>
    [...document.querySelectorAll('a, button')]
      .map((el) => ({ el, r: el.getBoundingClientRect() }))
      .filter(({ r }) => r.width > 0 && r.height > 0)
      .filter(({ r }) => r.width < 44 || r.height < 44)
      .map(({ el, r }) => `${el.tagName} "${(el.textContent || '').trim().slice(0, 30)}" ${Math.round(r.width)}x${Math.round(r.height)}`),
  );
  expect(small, 'liên kết và nút phải ≥ 44×44 px').toEqual([]);
  // Trạng thái trống cũng không tràn ngang.
  await page.unroute('**/api/stats**');
  await page.route('**/api/stats**', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(makeStats({ per: EMPTY_PER })) }));
  await page.goto('/progress');
  await expect(page.getByTestId('stats-empty')).toBeVisible();
  expect(await hasHScroll(page)).toBe(false);
});

test('STA-26: không lỗi axe serious/critical khi có dữ liệu, khi trống và khi lỗi', async ({ page }) => {
  await open(page);
  await expect(chart(page)).toBeVisible();
  await a11y(page, 'có dữ liệu');
  await page.unroute('**/api/stats**');
  await page.route('**/api/stats**', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(makeStats({ per: EMPTY_PER })) }));
  await page.goto('/progress');
  await expect(page.getByTestId('stats-empty')).toBeVisible();
  await a11y(page, 'trống');
  await page.unroute('**/api/stats**');
  await page.route('**/api/stats**', FAILURES['502']);
  await page.goto('/progress');
  await expect(page.getByRole('alert').filter({ hasText: 'Cannot load' })).toBeVisible();
  await a11y(page, 'lỗi');
});

test('STA-26: prefers-reduced-motion: reduce thì không có hoạt ảnh đang chạy', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page);
  await expect(chart(page)).toBeVisible();
  await expect(page.getByTestId('companion')).toHaveCount(1);
  await page.waitForTimeout(600);
  const running = await page.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running').map((a) => a.animationName || a.transitionProperty || 'anim'));
  expect(running).toEqual([]);
  await expect(page.getByTestId('stats-total')).toContainText('420 points');
});

// ---------- STA-27: request ra ngoài ----------
test('STA-27: mở /progress chỉ gọi GET /api/me, GET /api/stats và GET /api/companion-icons (không query, không body), không POST, không host ngoài, không ghi localStorage hay cookie, không liên kết ra ngoài', async ({ page, external }) => {
  const seen = [];
  page.on('request', (r) => seen.push({ method: r.method(), url: new URL(r.url()), type: r.resourceType(), body: r.postData() }));
  const { calls } = await open(page);
  await expect(chart(page)).toBeVisible();
  await page.waitForLoadState('networkidle');
  const api = seen.filter((r) => r.type === 'fetch' || r.type === 'xhr');
  expect(api.map((r) => `${r.method} ${r.url.pathname}${r.url.search}`).sort()).toEqual(['GET /api/companion-icons', 'GET /api/me', 'GET /api/stats']); // ICO-12: Aquo tải danh sách icon
  expect(api.every((r) => r.body === null)).toBe(true);
  expect(seen.filter((r) => r.method !== 'GET' && r.method !== 'HEAD')).toEqual([]);
  expect(seen.filter((r) => r.url.hostname !== '127.0.0.1')).toEqual([]);
  expect(external).toEqual([]);
  expect(calls).toHaveLength(1);
  expect(calls[0].url).not.toContain('?');
  expect(page.url()).not.toContain('?');
  expect(await page.evaluate(() => localStorage.length)).toBe(0);
  expect(await page.evaluate(() => sessionStorage.length)).toBe(0);
  expect(await page.context().cookies()).toEqual([]);
  const hrefs = await page.locator('a[href]').evaluateAll((as) => as.map((a) => a.getAttribute('href')));
  expect(hrefs.length).toBeGreaterThan(0);
  expect(hrefs.filter((h) => !/^\/(?!\/)|^#/.test(h))).toEqual([]);
});

// ---------- STA-28: đổi bé ----------
test('STA-28: đăng xuất rồi vào bé khác và mở lại /progress thì chỉ thấy số liệu của bé mới', async ({ page }) => {
  let who = 'ken';
  page.on('request', (r) => {
    if (r.method() === 'POST' && new URL(r.url()).pathname === '/api/session/login') who = r.postDataJSON().profileId === AYA.id ? 'aya' : 'ken';
  });
  await setup(page, { reply: (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(who === 'aya' ? AYA_STATS : KEN_STATS) }) });
  await page.goto('/progress');
  await expect(page.getByTestId('stats-total')).toContainText('420 points');
  await page.goto('/');
  await page.getByRole('button', { name: 'Switch player' }).click();
  await page.getByRole('button', { name: /Aya/ }).click();
  for (const d of ['2', '4', '6', '8']) await page.getByRole('button', { name: d, exact: true }).click();
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(page.getByRole('heading', { name: 'Hi, Ken!' })).toBeVisible(); // mock /api/me luôn trả Ken; số liệu theo người vừa đăng nhập
  await page.goto('/progress');
  await expect(page.getByTestId('stats-total')).toContainText('20 points');
  await expect(page.getByTestId('stats-streak')).toContainText('Streak: 1 day');
  const text = await page.locator('main').innerText();
  expect(text).not.toContain('420');
  expect(text).not.toContain('Streak: 6');
  const stored = await page.evaluate(() => JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage }));
  expect(stored).not.toMatch(/stats|420|Dec 12|2026-12-12/);
});

// ---------- STA-29: sảnh ----------
test('STA-29: sảnh có đúng một liên kết <a href="/progress"> tên chứa My Progress, bấm được bằng bàn phím, tới /progress; không Coming soon, không liên kết ngoài, không prefetch RSC', async ({ page }) => {
  await setup(page);
  const rsc = [];
  page.on('request', (r) => /[?&]_rsc=/.test(r.url()) && rsc.push(r.url()));
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Hi, Ken!' })).toBeVisible();
  const link = page.getByRole('link', { name: /My Progress/ });
  await expect(link).toHaveCount(1);
  await expect(link).toHaveAttribute('href', '/progress');
  await expect(page.getByText('Coming soon')).toHaveCount(0);
  const hrefs = await page.locator('a[href]').evaluateAll((as) => as.map((a) => a.getAttribute('href')));
  expect(hrefs.filter((h) => !/^\/(?!\/)|^#/.test(h))).toEqual([]);
  await page.waitForLoadState('networkidle');
  expect(rsc, 'liên kết phải là <a> thường, không next/link').toEqual([]);
  await link.focus();
  await expect(link).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/progress$/);
  await expect(page.getByRole('heading', { name: 'My Progress' })).toBeVisible();
});

// ---------- STA-30: trang bố mẹ ----------
test('STA-30: /parents nói biểu đồ tiến bộ tính từ kết quả đã ghi, không ghi thêm, và bố mẹ xem ở trang quản lý; các dòng cũ giữ nguyên', async ({ page }) => {
  await page.goto('/parents');
  const main = page.locator('main');
  const all = (await main.innerText()).toLowerCase();
  const block = (await main.locator('p, li').filter({ hasText: /biểu đồ tiến bộ/i }).allInnerTexts()).join('\n').toLowerCase();
  expect(block.length, 'phải có đoạn nói về biểu đồ tiến bộ').toBeGreaterThan(0);
  for (const s of ['theo ngày', 'số câu', 'tỉ lệ đúng', 'điểm', 'chuỗi ngày chơi']) expect(block, s).toContain(s);
  expect(block).toMatch(/tính từ[^.]*kết quả[^.]*đã ghi/);
  expect(block).toMatch(/không ghi thêm/);
  expect(block).toMatch(/từng bé/);
  expect(block).toMatch(/trang quản lý/);
  expect(block).toMatch(/đăng nhập/);
  // Các dòng cũ giữ nguyên (HUB-02).
  for (const s of ['nhật ký truy cập', 'xóa', 'kết quả']) expect(all, s).toContain(s);
  await expect(page.getByRole('heading', { level: 2, name: 'Ghi những gì' })).toBeVisible();
  const hrefs = await page.locator('a[href]').evaluateAll((as) => as.map((a) => a.getAttribute('href')));
  expect(hrefs.filter((h) => !/^\/(?!\/)|^#/.test(h))).toEqual([]);
});
