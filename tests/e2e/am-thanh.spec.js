// SND-01, SND-05..11 (specs/am-thanh.md): tiếng trong các game trên bản build, Web Audio giả ghi lại tiếng đã phát.
import { readFileSync } from 'node:fs';
import { test, expect } from './fixtures.js';
import { mockApi, KEN } from './api-mock.js';
import { fakeAudio } from '../helpers/audio.js';
import { hasHScroll } from './science-helpers.js';

const { SOUNDS } = await import('../../lib/game/sound.ts');
const { beatsAt } = await import('../../lib/game/music.ts');
const MARKS = Object.entries(SOUNDS).map(([name, voices]) => [name, voices.map((v) => v.from)]).sort((a, b) => b[1].length - a[1].length);
const science = new Map(Object.values(JSON.parse(readFileSync(new URL('../../content/science.json', import.meta.url), 'utf8'))).flatMap((t) => Object.values(t).flat()).map((q) => [q.question, q]));

// Tên các tiếng đã phát, theo thứ tự: mỗi tiếng là một dãy tần số bắt đầu không trùng tiếng khác (SND-01).
async function heard(page) {
  const log = await page.evaluate(() => window.__audio.voices);
  const out = [];
  for (let i = 0; i < log.length; ) {
    const m = MARKS.find(([, from]) => from.every((f, k) => log[i + k] === f));
    if (!m) throw new Error(`Không nhận ra tiếng ở ${i}: ${log.slice(i, i + 6)}`);
    out.push(m[0]);
    i += m[1].length;
  }
  return out;
}
const count = async (page, name) => (await heard(page)).filter((n) => n === name).length;
const hears = (page, name, n = 1) => expect.poll(() => count(page, name), { message: name }).toBe(n);
async function open(page, url, { clock = false } = {}) {
  if (clock) await page.clock.install({ time: new Date('2026-12-26T10:00:00+09:00') });
  await page.addInitScript(`{ const { Ctx, log } = (${fakeAudio.toString()})(); window.AudioContext = Ctx; window.__audio = log; Object.defineProperty(navigator, 'userActivation', { value: { hasBeenActive: true } }); }`);
  await mockApi(page, { loggedIn: true });
  await page.goto(url);
}
const btn = (page, name) => page.getByRole('button', { name, exact: true });
const mute = (page) => page.getByRole('button', { name: /^(Mute|Tắt tiếng)$/ });

// ---------- Brain Battle ----------
const FIGHT = '/battle?subject=science&level=1&fighter=ren&seed=5&view=2d';
async function strike(page, right) {
  // Câu phải hiện rồi mới tua: tua sớm hơn thì cú bấm rơi vào 0,3 giây chống bấm nhầm (BTL-14) và bị bỏ qua.
  await expect(page.getByTestId('btl-question')).toBeVisible();
  await page.clock.runFor(400);
  const q = science.get(await page.getByTestId('btl-question').innerText());
  const texts = await page.getByTestId('btl-choices').locator('[data-choice]').allInnerTexts();
  await page.getByTestId('btl-choices').getByRole('button').nth(texts.findIndex((t) => (t === q.choices[q.answer]) === right)).click();
}
const hits = async (page) => (await heard(page)).filter((n) => n.startsWith('hit-')).length;

test('SND-05: đếm ngược, đòn thứ nhất và thứ hai, trúng đòn, thắng trận đều có tiếng', async ({ page }) => {
  await open(page, '/battle?view=2d', { clock: true });
  await page.getByRole('button', { name: 'Science' }).click();
  await page.getByRole('button', { name: /^Fight!/ }).click();
  await page.clock.runFor(3000);
  await expect(page.getByTestId('btl-question')).toBeVisible();
  expect((await heard(page)).slice(0, 4)).toEqual(['count', 'count', 'count', 'go']);
  for (const n of [1, 2]) {
    await strike(page, true);
    await expect.poll(() => hits(page)).toBe(n);
    await page.clock.runFor(3500);
  }
  await strike(page, false);
  await hears(page, 'hurt');
  await page.getByRole('button', { name: 'Next' }).click();
  for (let i = 0; i < 15 && !(await page.getByTestId('btl-result').isVisible()); i++) {
    await strike(page, true);
    await page.clock.runFor(3500);
  }
  const all = await heard(page);
  expect(all).toContain('charge');
  expect(all).toContain('boom');
  expect(all.filter((n) => n === 'ko')).toHaveLength(1);
  expect(all.at(-1)).toBe('win');
});

test('SND-05: thua trận có tiếng ko và lose', async ({ page }) => {
  await open(page, FIGHT, { clock: true });
  for (let i = 0; i < 15 && !(await page.getByTestId('btl-result').isVisible()); i++) {
    await strike(page, false);
    await hears(page, 'whoosh', i + 1);
    await page.clock.fastForward(2500); // xem hết đòn rồi mới có nút (BTL-20)
    await page.getByRole('button', { name: /^(Next|See result)$/ }).click();
  }
  await expect(page.getByTestId('btl-result')).toBeVisible();
  await hears(page, 'ko');
  expect((await heard(page)).at(-1)).toBe('lose');
});

test('SND-06: ba giây cuối có tick, quái vật tụ lực có windup, trả lời xong thì hết', async ({ page }) => {
  await open(page, FIGHT, { clock: true });
  await expect(page.getByTestId('btl-question')).toBeVisible();
  for (let i = 0; i < 200 && (await count(page, 'tick')) < 2; i++) await page.clock.runFor(200);
  expect(await count(page, 'tick')).toBe(2);
  await strike(page, false); // sai thì trang đứng chờ bé đọc, đồng hồ có trôi cũng không được kêu nữa
  await expect(page.getByRole('button', { name: 'Next' })).toBeAttached();
  const after = [await count(page, 'tick'), await count(page, 'windup')];
  await page.clock.runFor(4000);
  expect([await count(page, 'tick'), await count(page, 'windup')]).toEqual(after);
  for (let i = 0; i < 200 && (await count(page, 'windup')) <= after[1]; i++) {
    const next = page.getByRole('button', { name: 'Next' });
    if (await next.isVisible()) await next.click();
    await page.clock.runFor(500);
  }
  expect(await count(page, 'windup')).toBeGreaterThan(after[1]);
});

test('SND-07: đấu 2 người: đếm ngược, mỗi câu một đòn dù hỏi máy chủ nhiều lần, kết quả, nút Mute', async ({ page }) => {
  const question = { subject: 'math', prompt: '2 + 1 = ?', choices: ['3', '4', '5', '6'] };
  let state = { phase: 'countdown', side: 'guest', you: { name: 'Ken', fighter: 'ren' }, foe: { name: 'Swift Tiger 42', fighter: 'yuki' }, round: 0, left: 2500, hp: { host: 100, guest: 100 }, answered: { you: false, foe: false }, question: null, last: null, result: null, left_early: false };
  let polls = 0;
  await open(page, 'about:blank');
  await page.route('**/api/duel**', (route) => {
    if (route.request().method() === 'POST') return route.fulfill({ json: { room: 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee' } });
    if (route.request().url().includes('room=')) {
      polls++;
      return route.fulfill({ json: state });
    }
    return route.fulfill({ json: { rooms: [], board: [], wins: 0 } });
  });
  await page.setViewportSize({ width: 360, height: 640 });
  await page.goto('/battle/duel?view=2d');
  await btn(page, 'Make a room').click();
  await hears(page, 'count');
  state = { ...state, phase: 'ask', left: 12000, question };
  await hears(page, 'go');
  await expect(mute(page)).toBeVisible();
  expect(await hasHScroll(page)).toBe(false);
  const blow = (x) => ({ picked: 0, correct: true, taken: 0, special: false, blocked: false, ...x });
  state = { ...state, phase: 'reveal', question: { ...question, answer: 0, why: [] }, hp: { host: 80, guest: 100 }, last: { you: blow(), foe: blow({ picked: 1, correct: false, taken: 20 }) } };
  await expect.poll(() => hits(page)).toBe(1);
  const seen = polls;
  await expect.poll(() => polls, { timeout: 8000 }).toBeGreaterThan(seen + 1);
  expect(await hits(page)).toBe(1);
  state = { ...state, round: 1, last: { you: blow({ picked: 1, correct: false, taken: 20 }), foe: blow() } };
  await expect.poll(() => hits(page)).toBe(2);
  await hears(page, 'hurt');
  state = { ...state, phase: 'over', result: 'won' };
  await hears(page, 'win');
});

test('SND-07: đấu 2 người hòa có tiếng draw; phòng đóng giữa chừng thì về sảnh, không kêu lại đòn cũ', async ({ page }) => {
  const blow = (x) => ({ picked: 0, correct: true, taken: 0, special: false, blocked: false, ...x });
  const question = { subject: 'math', prompt: '2 + 1 = ?', choices: ['3', '4', '5', '6'], answer: 0, why: [] };
  const reveal = { phase: 'reveal', side: 'guest', you: { name: 'Ken', fighter: 'ren' }, foe: { name: 'Swift Tiger 42', fighter: 'yuki' }, round: 3, left: 2500, hp: { host: 80, guest: 80 }, answered: { you: true, foe: true }, question, last: { you: blow(), foe: blow({ picked: 1, correct: false, taken: 20 }) }, result: null, left_early: false };
  let reply = { json: reveal };
  await open(page, 'about:blank');
  await page.route('**/api/duel**', (route) => {
    if (route.request().method() === 'POST') return route.fulfill({ json: { room: 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee' } });
    return route.fulfill(route.request().url().includes('room=') ? reply : { json: { rooms: [], board: [], wins: 0 } });
  });
  await page.goto('/battle/duel?view=2d');
  await btn(page, 'Make a room').click();
  await expect.poll(() => hits(page)).toBe(1);
  reply = { status: 404, json: { error: 'x' } };
  await expect(page.getByText('This room is closed.')).toBeVisible();
  await page.waitForTimeout(300); // tiếng kêu lại (nếu có) nằm trong effect sau lần vẽ này
  expect(await hits(page)).toBe(1);
  reply = { json: { ...reveal, phase: 'over', result: 'draw' } };
  await btn(page, 'Make a room').click();
  await hears(page, 'draw');
});

// ---------- các game khác ----------
const answer = async (page, right) => {
  const q = science.get((await page.getByTestId('science-question').innerText()).trim());
  await page.getByTestId('science-choices').getByRole('button', { name: q.choices[right ? q.answer : (q.answer + 1) % q.choices.length], exact: true }).click();
};

test('SND-08: Science: sai, đúng, mốc động viên, chúc mừng; mỗi câu một tiếng', async ({ page }) => {
  await open(page, '/science?topic=life&tier=1&seed=8');
  await answer(page, false);
  await hears(page, 'wrong');
  for (let i = 0; i < 10; i++) {
    await btn(page, 'Next').click();
    await answer(page, true);
    await expect.poll(async () => (await heard(page)).length).toBe(i + 2);
  }
  const all = await heard(page);
  for (const n of ['correct', 'streak', 'levelup']) expect(all).toContain(n);
  await btn(page, 'Next').click();
  await hears(page, 'fanfare');
});

test('SND-08: Math, Daily, Reading và câu thưởng Code Quest trả lời xong có tiếng', async ({ page }) => {
  const judged = async () => (await heard(page)).filter((n) => ['correct', 'wrong', 'streak', 'levelup'].includes(n)).length;
  await open(page, '/daily');
  await btn(page, 'Start').click();
  await expect(btn(page, 'Submit')).toBeVisible(); // SLP-02: Start hỏi giờ máy chủ rồi mới hiện câu
  await page.keyboard.press('1');
  await btn(page, 'Submit').click();
  await expect.poll(judged).toBe(1);
  await page.goto('/reading?topic=space&level=1&seed=3');
  await btn(page, 'Start questions').click();
  await page.getByTestId('reading-choices').getByRole('button').first().click();
  await expect.poll(judged).toBe(1);
  await page.goto('/code?tier=1&seed=3');
  await page.getByTestId('code-grid').getByRole('button', { name: /^Row \d+, column \d+$/ }).first().click();
  await btn(page, 'Check').click();
  await expect.poll(judged).toBe(1);
  await page.goto('/math?skill=neg.add&seed=3');
  await btn(page, 'Skip warm-up').click();
  while (await btn(page, 'Got it').isVisible()) await btn(page, 'Got it').click();
  await page.keyboard.press('1');
  await btn(page, 'Check this step').click();
  await expect.poll(judged).toBe(1);
});

test('SND-09: Memory: lật thẻ, ghép đúng, ghép sai có tiếng khác nhau; xong ván có fanfare', async ({ page }) => {
  await open(page, '/memory?theme=planets&tier=1&seed=5'); // animals ghép với câu đố nên chữ không trùng
  const grid = page.getByTestId('memory-grid').getByRole('button');
  const total = await grid.count();
  const word = async (i) => ((await grid.nth(i).getAttribute('aria-label')) ?? (await grid.nth(i).innerText())).replace('Picture: ', '').trim();
  const words = [];
  let [flips, misses, matches] = [0, 0, 0];
  const two = async (a, b) => {
    await grid.nth(a).click();
    await hears(page, 'flip', ++flips);
    words[a] = await word(a);
    await grid.nth(b).click();
    words[b] = await word(b);
    if (words[a] === words[b]) return hears(page, 'match', ++matches);
    await hears(page, 'miss', ++misses);
    await expect(grid.nth(a)).toHaveAttribute('aria-label', /hidden/, { timeout: 4000 });
  };
  for (let i = 0; i < total; i += 2) await two(i, i + 1);
  expect(misses).toBeGreaterThan(0);
  for (let i = 0; i < total; i++) {
    const k = words.findIndex((w, n) => n > i && w === words[i]);
    if (k > 0 && !(await grid.nth(i).getAttribute('aria-disabled'))) await two(i, k);
  }
  expect(matches).toBe(total / 2);
  await hears(page, 'fanfare');
});

test('SND-09: Code Quest: robot đi, quay, đụng tường; chưa tới rương có wrong, tới rương có fanfare', async ({ page }) => {
  await open(page, '/code?stage=1-1');
  for (const n of ['turn left', 'turn left', 'move']) await btn(page, `Add ${n}`).click();
  await btn(page, 'Run').click();
  await hears(page, 'wrong');
  await hears(page, 'turn', 2);
  await hears(page, 'bump');
  await page.goto('/code?stage=1-1');
  for (let i = 0; i < 4; i++) await btn(page, 'Add move').click();
  await btn(page, 'Run').click();
  await hears(page, 'fanfare');
  const all = await heard(page);
  expect(all.filter((n) => n === 'step' || n === 'gem')).toHaveLength(4);
  expect(all).not.toContain('wrong');
});

test('SND-09: Code Quest: trượt trên băng có slide, nhặt đá quý có gem', async ({ page }) => {
  await open(page, '/code?stage=2-5');
  for (let i = 0; i < 2; i++) await btn(page, 'Add move').click();
  await btn(page, 'Run').click();
  await hears(page, 'wrong');
  expect((await heard(page)).filter((n) => ['step', 'slide', 'gem'].includes(n))).toEqual(['step', 'slide', 'slide', 'slide', 'gem']);
});

test('SND-09: Logic Lab: tìm thẻ, đánh dấu, chỉ nhầm rồi chỉ đúng đều có tiếng', async ({ page }) => {
  const k = (await import('../../lib/game/cases.ts')).caseById('1-1');
  await open(page, '/logic?case=1-1');
  for (let i = 0; i < k.cards.length; i++) await page.getByRole('button', { name: /, look here$/ }).first().click();
  await hears(page, 'flip', k.cards.length);
  await btn(page, 'Open the case board').click();
  await page.getByTestId('case-board').getByRole('button').first().click();
  await hears(page, 'tap');
  for (const [p, sound] of [[(k.culprit + 1) % k.people.length, 'wrong'], [k.culprit, 'fanfare']]) {
    await btn(page, k.people[p].name).click();
    await btn(page, `It was ${k.people[p].name}!`).click();
    await hears(page, sound);
  }
});

const bank = JSON.parse(readFileSync(new URL('../../content/spelling.json', import.meta.url), 'utf8'));
async function spell(page, { id, ok }) {
  const q = bank.questions.find((x) => x.id === id);
  const box = page.getByTestId('qvt-options');
  const tap = (t) => box.getByRole('button').filter({ hasText: new RegExp(`^\\s*${t.replace(/[.?]/g, '\\$&')}[.,!?]?\\s*$`) }).first().click();
  if (q.type === 'build') for (const t of ok ? q.parts : [q.extra[0], ...q.parts.slice(1)]) await tap(t);
  else if (q.type === 'order') for (const t of ok ? q.words : [...q.words.slice(0, -1), q.extra[0]]) await tap(t);
  else if (q.type === 'find') await tap(ok ? q.wrong : q.text.split(' ').map((w) => w.replace(/[.,!?;:"]/g, '')).find((w) => w !== q.wrong));
  else await tap(ok ? q.answer : q.options.find((o) => o !== q.answer));
}
test('SND-09, SND-10: Quái Vật Tiếng Việt: sai và đúng có tiếng, thắng có tiếng, có nút Tắt tiếng', async ({ page }) => {
  await page.addInitScript(([key, v]) => localStorage.setItem(key, v), [`kl_spelling_${KEN.id}`, JSON.stringify({ hero: { name: 'Bin', scarf: '#E5484D' }, story: true, stars: {}, coins: 0, cards: [], potions: 0, missed: [] })]);
  await page.setViewportSize({ width: 360, height: 640 });
  await open(page, '/quai-vat?monster=nong-noc&seed=3');
  const question = page.getByTestId('qvt-question');
  await expect(mute(page)).toHaveAttribute('aria-pressed', 'false');
  expect((await mute(page).boundingBox()).width).toBeGreaterThanOrEqual(44);
  expect(await hasHScroll(page)).toBe(false);
  await spell(page, { id: await question.getAttribute('data-qid'), ok: false });
  await hears(page, 'hurt');
  await btn(page, 'Câu tiếp').click();
  const won = page.getByRole('heading', { name: 'Chiến thắng!' });
  for (let n = 1; n < 16 && !(await won.isVisible()); n++) {
    const id = await question.getAttribute('data-qid');
    await spell(page, { id, ok: true });
    await hears(page, 'correct', n);
    const next = btn(page, 'Câu tiếp');
    await expect(won.or(next).or(question.and(page.locator(`:not([data-qid="${id}"])`)))).toBeVisible({ timeout: 4000 });
    if (await next.isVisible()) await next.click();
  }
  await hears(page, 'fanfare');
});

// ---------- nút Mute ----------
const SCREENS = ['/battle', '/battle/map', '/battle/gear', '/battle/duel', FIGHT, '/science', '/science?topic=life&tier=1&seed=8', '/math?seed=3', '/reading?topic=space&level=1&seed=3', '/daily', '/memory?theme=animals&tier=1&seed=5', '/code', '/code?stage=1-1', '/code?tier=1&seed=3', '/logic', '/logic?case=1-1', '/logic?tier=1&seed=4'];
test('SND-10: màn nào cũng có đúng một nút Mute đủ to, mặc định có tiếng, không cuộn ngang ở 360 px', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await open(page, SCREENS[0]);
  for (const url of SCREENS) {
    await page.goto(url);
    await expect(mute(page), url).toHaveCount(1);
    await expect(mute(page), url).toHaveAttribute('aria-pressed', 'false');
    // Trang vẽ lại khi biết hồ sơ, nên đo tới khi ổn định.
    await expect.poll(async () => { const box = await mute(page).boundingBox(); return box ? Math.min(box.width, box.height) : 0; }, { message: url }).toBeGreaterThanOrEqual(43.5);
    expect(await hasHScroll(page), url).toBe(false);
  }
});

test('SND-01, SND-11: Mute ở trận đấu tắt hết tiếng, còn nhớ khi tải lại và ở game khác; chỉ thêm khóa kl_sound', async ({ page, external }) => {
  await open(page, FIGHT, { clock: true });
  const files = [];
  page.on('request', (r) => /\.(mp3|wav|ogg|m4a|aac)/.test(r.url()) && files.push(r.url()));
  const before = new Set(await page.evaluate(() => Object.keys(localStorage)));
  await mute(page).click();
  await expect(mute(page)).toHaveAttribute('aria-pressed', 'true');
  expect((await page.evaluate(() => Object.keys(localStorage))).filter((k) => !before.has(k))).toEqual(['kl_sound']);
  await strike(page, true);
  await page.clock.runFor(1000);
  expect(await heard(page)).toEqual([]);
  await page.goto('/science?topic=life&tier=1&seed=8');
  await expect(mute(page)).toHaveAttribute('aria-pressed', 'true');
  await answer(page, true);
  await expect(btn(page, 'Next')).toBeVisible();
  expect(await heard(page)).toEqual([]);
  await mute(page).click();
  await btn(page, 'Next').click();
  await answer(page, true);
  await expect.poll(async () => (await heard(page)).length).toBe(1);
  expect(await page.evaluate(() => localStorage.getItem('kl_sound'))).toBeNull();
  expect(files).toEqual([]);
  expect(external).toEqual([]);
});

// ---------- nhạc nền ----------
const START = 6; // số nốt đầu đủ để biết đang chơi bản nào
const opening = (name) => {
  const out = [];
  for (let n = 0; out.length < START; n++) out.push(...beatsAt(name, n).map((b) => b.hz));
  return out.slice(0, START);
};
const music = (page) => page.evaluate(() => window.__audio.music);
const clearMusic = (page) => page.evaluate(() => void (window.__audio.music.length = 0));
async function hearsTune(page, name) {
  await expect.poll(async () => (await music(page)).length, { message: name, timeout: 10000 }).toBeGreaterThanOrEqual(START);
  expect((await music(page)).slice(0, START), name).toEqual(opening(name));
}

test('SND-13, SND-14: mỗi game một bản nhạc, chỉ vào sau cú chạm đầu; Reading không nhạc; Mute thì im', async ({ page }) => {
  await open(page, '/science?topic=life&tier=1&seed=8');
  for (const [url, tune] of [['/science?topic=life&tier=1&seed=8', 'calm'], ['/logic?case=1-1', 'calm'], ['/battle/map', 'map'], ['/battle/duel', 'map'], [FIGHT, 'battle']]) {
    await page.goto(url);
    await expect(mute(page), url).toBeVisible();
    await page.waitForTimeout(400);
    expect(await music(page), url).toEqual([]);
    await page.keyboard.press('Shift');
    await hearsTune(page, tune);
  }
  await mute(page).click();
  await page.waitForTimeout(200);
  await clearMusic(page);
  await page.waitForTimeout(700);
  expect(await music(page)).toEqual([]);
  await mute(page).click();
  await expect.poll(async () => (await music(page)).length).toBeGreaterThan(0);
  await page.goto('/reading?topic=space&level=1&seed=3');
  await btn(page, 'Start questions').click();
  await page.waitForTimeout(700);
  expect(await music(page)).toEqual([]);
});

test('SND-13: trận ngã ngũ thì nhạc dừng, sang màn kết quả là nhạc của màn chọn', async ({ page }) => {
  await open(page, FIGHT, { clock: true });
  for (let i = 0; i < 15; i++) {
    await strike(page, false);
    await hears(page, 'whoosh', i + 1);
    await page.clock.fastForward(2500);
    if (await page.getByRole('button', { name: 'See result' }).isVisible()) break;
    await btn(page, 'Next').click();
  }
  await expect(btn(page, 'See result')).toBeVisible();
  await clearMusic(page);
  await page.clock.runFor(1500);
  expect(await music(page)).toEqual([]);
  await btn(page, 'See result').click();
  await page.clock.runFor(4000);
  await hearsTune(page, 'map');
});
