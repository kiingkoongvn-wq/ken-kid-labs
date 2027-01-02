// Bố cục điện thoại và máy tính của mọi game (specs/giao-dien.md, GDN-01..15).
import { readFileSync } from 'node:fs';
import AxeBuilder from '@axe-core/playwright';
import { test, expect } from './fixtures.js';
import { mockApi, KEN } from './api-mock.js';
import { sessionOf, cellAt } from './code-helpers.js';
import { findScience, typeNumber, WRONG_NUMBER } from './daily-helpers.js';
import { openPuzzle, fill } from './logic-helpers.js';
import { playAll } from './memory-helpers.js';

const PC = { width: 1280, height: 800 };
const LAPTOP = { width: 1366, height: 650 };
const TABLET = { width: 820, height: 1180 };
const PHONE = { width: 390, height: 844 };
const SMALL = { width: 360, height: 640 };
const TURNED = { width: 844, height: 390 };
const label = (v) => `${v.width}×${v.height}`;

const btn = (page, name) => page.getByRole('button', { name, exact: true });
const left = (page) => page.getByTestId('play-left');
const right = (page) => page.getByTestId('play-right');

// Mỗi màn chơi: đường dẫn và việc cần làm để tới câu đầu tiên.
const lesson = (page) => btn(page, 'Got it').click();
const PLAY = {
  math: ['/math?skill=eq.both&seed=5', lesson],
  science: ['/science?topic=life&tier=2&seed=3'],
  daily: ['/daily?date=2026-12-20', (page) => btn(page, 'Start').click()],
  reading: ['/reading?topic=space&level=2&seed=3', (page) => btn(page, 'Start questions').click()],
  logic: ['/logic?tier=4&seed=3'],
  code: ['/code?tier=3&seed=3'],
  memory: ['/memory?theme=animals&tier=3&seed=7'],
  'quai-vat': ['/quai-vat?monster=tai-tay&seed=3'],
  warmup: ['/math?seed=5'],
};
// Bài gõ phím một ô, không nằm trong PLAY vì chỉ GDN-15 cần.
const MATH_KEY = ['/math?skill=neg.add&seed=5', lesson];
// Đổi dạng bài thì màn giới thiệu hiện lại.
const skipLesson = async (page) => {
  await btn(page, 'Got it').or(page.getByTestId('prompt')).first().waitFor();
  if (await btn(page, 'Got it').count()) await btn(page, 'Got it').click();
};
const PICK = ['/science', '/reading', '/logic', '/code', '/memory', '/stickers', '/quai-vat'];

async function open(page, url, { warmup = false } = {}) {
  await mockApi(page, { loggedIn: true });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  // Đã khởi động hôm nay (MDO-02) thì vào thẳng bài học.
  if (!warmup)
    await page.addInitScript((key) => {
      const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tokyo' }).format(new Date());
      if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify({ learned: [], tiers: {}, history: {}, warmup: day }));
    }, `kl_progress_${KEN.id}`);
  await page.goto(url);
  await expect(page.locator('main button, main li').first()).toBeVisible();
}
async function play(page, game, view) {
  await page.setViewportSize(view);
  const [url, act] = game === 'mathKey' ? MATH_KEY : PLAY[game];
  await open(page, url, { warmup: game === 'warmup' });
  if (act) await act(page);
  await expect(right(page)).toBeVisible();
}

const box = (loc) => loc.evaluate((e) => {
  const r = e.getBoundingClientRect();
  return { x: r.x, y: r.y, right: r.right, bottom: r.bottom, width: r.width, height: r.height };
});
// Nằm trọn trong màn hình ở vị trí cuộn hiện tại (cho phép lệch 1 px do làm tròn).
async function onScreen(page, loc, what) {
  const { width, height } = page.viewportSize();
  await expect.poll(async () => {
    const b = await box(loc);
    return b.x >= -1 && b.y >= -1 && b.right <= width + 1 && b.bottom <= height + 1 ? 'trong màn hình' : JSON.stringify(b);
  }, { message: `${what} phải nằm trọn trong màn hình` }).toBe('trong màn hình');
}
const allOnScreen = async (page, locs, what) => {
  for (const [i, l] of (await locs.all()).entries()) await onScreen(page, l, `${what} ${i + 1}`);
};

for (const view of [PC, TURNED])
  test(`GDN-01: màn rộng ${label(view)} có đề bài bên trái, chỗ trả lời bên phải ở mọi game`, async ({ page }) => {
    for (const game of Object.keys(PLAY)) {
      await play(page, game, view);
      const [a, b] = [await box(left(page)), await box(right(page))];
      expect(b.x, `${game}: cột phải bắt đầu sau cột trái`).toBeGreaterThanOrEqual(a.right);
      expect(b.right - a.x, `${game}: dùng ít nhất 75% bề ngang`).toBeGreaterThanOrEqual(view.width * 0.75);
      expect(b.right - a.x, game).toBeLessThanOrEqual(1152);
    }
  });

for (const view of [PHONE, TABLET])
  test(`GDN-02: màn dọc ${label(view)} là một cột, chỗ trả lời dưới đề bài`, async ({ page }) => {
    for (const game of Object.keys(PLAY).filter((g) => g !== 'logic')) {
      await play(page, game, view);
      expect((await box(right(page))).y, game).toBeGreaterThanOrEqual((await box(left(page))).bottom);
    }
    await play(page, 'logic', view);
    expect((await box(right(page))).y, 'logic').toBeGreaterThanOrEqual((await box(page.getByRole('region', { name: 'Clues' }))).bottom);
  });

const QUESTION = {
  math: (page) => [page.getByTestId('prompt'), page.getByTestId('answer-box'), page.getByTestId('keypad'), btn(page, 'Check this step')],
  science: (page) => [page.getByTestId('science-question'), page.getByTestId('science-choices')],
  daily: (page) => [page.getByTestId('daily-question'), page.getByTestId('keypad'), btn(page, 'Submit')],
  memory: (page) => [page.getByTestId('companion'), page.getByTestId('memory-grid')],
};
for (const view of [PC, LAPTOP, TURNED])
  test(`GDN-03: trên ${label(view)} một câu Math, Science, Daily, một bàn Memory không phải cuộn`, async ({ page }) => {
    for (const [game, parts] of Object.entries(QUESTION)) {
      await play(page, game, view);
      for (const [i, p] of parts(page).entries()) await onScreen(page, p, `${game}, phần ${i + 1}`);
    }
  });

test('GDN-04: điện thoại dọc thấy trọn một câu Math hai ô và một câu Science; Skip và Hint cùng một hàng', async ({ page }) => {
  for (const game of ['math', 'science']) {
    await play(page, game, PHONE);
    for (const [i, p] of QUESTION[game](page).entries()) await onScreen(page, p, `${game}, phần ${i + 1}`);
    const [skip, hint] = [await box(btn(page, 'Skip, 1 left')), await box(btn(page, 'Hint, 3 left'))];
    expect(skip.y).toBe(hint.y);
  }
});

for (const view of [PC, LAPTOP, TABLET, PHONE, SMALL, TURNED])
  test(`GDN-05: trên ${label(view)} kiểm tra xong thì bàn phím số nhường chỗ cho nút Next, bước sau hiện lại`, async ({ page }) => {
    await play(page, 'math', view);
    const keypad = page.getByTestId('keypad');
    for (const name of ['Coefficient of x', 'Number on the right']) {
      await page.getByRole('textbox', { name }).click();
      await keypad.getByRole('button', { name: '9', exact: true }).click();
    }
    await btn(page, 'Check this step').click();
    await expect(page.getByRole('status')).toBeVisible();
    await expect(keypad).toHaveCount(0);
    await onScreen(page, btn(page, 'Next'), 'nút Next');
    await btn(page, 'Next').click();
    await expect(keypad).toBeVisible();
  });

for (const view of [PC, PHONE, SMALL, TURNED])
  test(`GDN-06: trên ${label(view)} manh mối Logic Lab vẫn thấy khi chọn cho người cuối`, async ({ page }) => {
    await play(page, 'logic', view);
    const clues = page.getByRole('region', { name: 'Clues' });
    const last = page.getByTestId('logic-grid').getByRole('button').last();
    await last.click();
    await expect(last).toHaveAttribute('aria-pressed', 'true');
    await onScreen(page, clues, 'khung manh mối');
    await onScreen(page, last, 'nút vừa chọn');
    // Dòng cuối của manh mối cuộn tới được trong khung bằng bàn phím.
    await clues.focus();
    await expect(clues).toBeFocused();
    await page.keyboard.press('End');
    await onScreen(page, clues.getByRole('listitem').last(), 'manh mối cuối');
  });

for (const view of [PC, TURNED, PHONE])
  test(`GDN-07: trên ${label(view)} bấm Step vẫn thấy robot trong lưới`, async ({ page }) => {
    await play(page, 'code', view);
    const grid = page.getByTestId('code-grid');
    await grid.getByRole('button', { name: /^Row \d, column \d$/ }).first().click();
    await btn(page, 'Check').click();
    await onScreen(page, btn(page, 'Next'), 'nút Next');
    const step = btn(page, 'Step');
    for (let i = 0; i < 3; i++) {
      await step.click();
      await onScreen(page, step, 'nút Step');
      await onScreen(page, grid.getByRole('button').filter({ hasText: /[▲►▼◄]/ }), `robot ở bước ${i + 1}`);
    }
  });

// BH-48: nút Next được cuộn lại vài lần sau khi trả lời; bé bấm Step ngay thì lượt cuộn sau không được kéo mất robot.
for (const view of [TURNED, PHONE])
  test(`GDN-16: trên ${label(view)} bấm Step ngay sau Check thì robot không bị cuộn mất`, async ({ page }) => {
    await play(page, 'code', view);
    const grid = page.getByTestId('code-grid');
    await grid.getByRole('button', { name: /^Row \d, column \d$/ }).first().click();
    await btn(page, 'Check').click();
    await btn(page, 'Step').click();
    await page.waitForTimeout(700); // qua lượt cuộn cuối (450 ms)
    await onScreen(page, grid.getByRole('button').filter({ hasText: /[▲►▼◄]/ }), 'robot');
  });

for (const view of [PC, TURNED])
  test(`GDN-08: trên ${label(view)} đọc tới cuối đoạn văn vẫn thấy câu hỏi và lựa chọn`, async ({ page }) => {
    await play(page, 'reading', view);
    await page.getByTestId('reading-passage').locator('p').last().scrollIntoViewIfNeeded();
    await onScreen(page, page.getByTestId('reading-question'), 'câu hỏi');
    await allOnScreen(page, page.getByTestId('reading-choices').getByRole('button'), 'lựa chọn');
    await page.getByTestId('reading-choices').getByRole('button').first().click();
    await onScreen(page, btn(page, 'Next'), 'nút Next');
    expect((await box(btn(page, 'Next'))).height).toBeGreaterThanOrEqual(44);
  });

test('GDN-09: màn chọn và Sổ sticker trên máy tính xếp nhiều cột, không phải cuộn', async ({ page }) => {
  await page.setViewportSize(PC);
  const columns = async (loc) => new Set((await Promise.all((await loc.all()).map(box))).map((b) => Math.round(b.x))).size;
  const cases = [
    ['/science', (p) => p.getByTestId(/^topic-/), 2],
    ['/reading', (p) => p.getByTestId(/^topic-/), 2],
    ['/logic', (p) => p.getByRole('button', { name: /^Tier/ }), 2],
    ['/code', (p) => p.getByRole('button', { name: /^Tier/ }), 2],
    ['/memory', (p) => p.locator('main button'), 3],
    ['/stickers', (p) => p.getByTestId('sticker-slot'), 5],
  ];
  for (const [url, items, min] of cases) {
    await open(page, url);
    await expect(items(page).first()).toBeVisible();
    expect(await columns(items(page)), url).toBeGreaterThanOrEqual(min);
    await allOnScreen(page, items(page), url);
  }
});

for (const view of [PC, TURNED])
  test(`GDN-10: Quái Vật Tiếng Việt trên ${label(view)} thấy trọn cảnh đánh và câu hỏi`, async ({ page }) => {
    await play(page, 'quai-vat', view);
    await onScreen(page, page.getByTestId('qvt-scene'), 'cảnh đánh');
    await allOnScreen(page, page.getByTestId('qvt-question').getByRole('button'), 'lựa chọn');
  });

for (const view of [PC, LAPTOP, TABLET, PHONE, SMALL, TURNED])
  test(`GDN-11: ${label(view)} không cuộn ngang, nút đủ to`, async ({ page }) => {
    test.setTimeout(60_000);
    const check = async (what) => {
      const r = await page.evaluate(() => ({
        over: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        small: [...document.querySelectorAll('button, a')]
          .filter((e) => e.getClientRects().length)
          .map((e) => [e.getAttribute('aria-label') || e.textContent, e.getBoundingClientRect()])
          .filter(([, b]) => b.width < 43.5 || b.height < 43.5)
          .map(([t, b]) => `${t} ${Math.round(b.width)}×${Math.round(b.height)}`),
      }));
      expect(r, what).toEqual({ over: 0, small: [] });
    };
    for (const url of PICK) {
      await page.setViewportSize(view);
      await open(page, url);
      await check(url);
    }
    for (const game of Object.keys(PLAY)) {
      await play(page, game, view);
      await check(game);
    }
  });

for (const view of [PC, LAPTOP, TABLET, PHONE, SMALL, TURNED])
  test(`GDN-11: ${label(view)} axe không có lỗi nặng ở màn chọn và màn chơi`, async ({ page }) => {
    test.setTimeout(90_000);
    const check = async (what) => {
      const { violations } = await new AxeBuilder({ page }).analyze();
      expect(violations.filter((v) => ['serious', 'critical'].includes(v.impact)).map((v) => v.id), what).toEqual([]);
    };
    await page.setViewportSize(view);
    for (const url of PICK) {
      await open(page, url);
      await check(url);
    }
    for (const game of Object.keys(PLAY)) {
      await play(page, game, view);
      await check(game);
    }
  });

for (const view of [PC, PHONE, SMALL, TURNED])
  test(`GDN-12: trên ${label(view)} có kết quả thì thấy ngay nút đi tiếp hay lời chúc mừng`, async ({ page }) => {
    test.setTimeout(60_000);
    // Code Quest tầng 3: đúng câu khó thì có rương, mở rương xong vẫn thấy Next.
    await play(page, 'code', view);
    const { final } = (await sessionOf(3, 3))[0].result;
    await cellAt(page, final.x, final.y).click();
    await btn(page, 'Check').click();
    await page.getByTestId('chest').getByRole('button', { name: 'Chest 2' }).click();
    await expect(page.getByTestId('sticker-reveal')).toBeVisible();
    await onScreen(page, btn(page, 'Next'), 'nút Next sau khi mở rương');

    await play(page, 'quai-vat', view);
    // "Mưa rơi lộp độp trên ? nhà": chọn "máy" là sai.
    await page.getByTestId('qvt-question').getByRole('button', { name: 'máy', exact: true }).click();
    await onScreen(page, btn(page, 'Câu tiếp'), 'nút Câu tiếp');

    const pz = await openPuzzle(page, 2, 3);
    await fill(page, pz, pz.solution);
    await btn(page, 'Check').click();
    await onScreen(page, page.getByTestId('celebration'), 'khung chúc mừng Logic Lab');
    await expect(page.getByRole('region', { name: 'Clues' })).not.toHaveCSS('position', 'sticky');

    await page.goto('/memory?theme=planets&tier=1&seed=7');
    await playAll(page);
    await onScreen(page, page.getByTestId('celebration'), 'khung chúc mừng Memory');
  });

for (const view of [SMALL, PHONE, LAPTOP])
  test(`GDN-14: khởi động 百ます trên ${label(view)} thấy đủ ô đang làm, bàn phím và nút Next`, async ({ page }) => {
    await page.setViewportSize(view);
    await open(page, '/math?seed=5', { warmup: true });
    const next = page.getByRole('button', { name: /^Next square/ });
    const current = page.locator('td[aria-current="true"]');
    for (const [from, to] of [[0, 0], [0, 45], [45, 99]]) {
      for (let i = from; i < to; i++) await page.keyboard.press('Enter');
      await expect(next).toHaveText(`Next square (${to + 1}/100)`);
      await onScreen(page, next, 'nút Next square');
      await onScreen(page, current, 'ô đang làm');
      await onScreen(page, page.getByTestId('keypad'), 'bàn phím');
      // Hàng số trên cùng của lưới không che ô đang làm.
      const head = await page.locator('thead').boundingBox();
      const cell = await current.boundingBox();
      expect(head.y + head.height).toBeLessThanOrEqual(cell.y + 1);
      await onScreen(page, page.locator('thead'), 'hàng số trên cùng');
    }
  });

// GDN-15: trả lời một câu, đúng hoặc sai. Trả đáp số máy hiện ra khi sai, để lượt sau trả lời đúng.
const ANSWER = {
  math: async (page, right, known) => {
    await page.keyboard.type(right ? known.replace('−', '-') : '99');
    await btn(page, 'Check this step').click();
    if (!right) return (await page.getByRole('status').innerText()).match(/Answer: .*?([-−]?\d+)\s*$/m)[1];
  },
  daily: async (page, right, known) => {
    if (await page.getByTestId('science-choices').count()) {
      const { item } = findScience((await page.getByTestId('daily-question').innerText()).trim());
      return void (await btn(page, item.choices[right ? item.answer : (item.answer + 1) % item.choices.length]).click());
    }
    await typeNumber(page, right ? known : WRONG_NUMBER);
    await btn(page, 'Submit').click();
    if (!right) return (await page.locator('main').innerText()).match(/Answer:\s*([-−]?\d+)/)[1].replace('−', '-');
  },
  science: async (page, right) => {
    const text = (await page.getByTestId('science-question').innerText()).trim();
    const item = contentOf('science').life['2'].find((x) => x.question === text);
    await btn(page, item.choices[right ? item.answer : (item.answer + 1) % item.choices.length]).click();
  },
  reading: async (page, right) => {
    const text = (await page.getByTestId('reading-question').innerText()).trim();
    const q = contentOf('reading').space['2'].flatMap((x) => x.questions).find((x) => text.includes(x.question));
    await btn(page, q.choices[right ? q.answer : (q.answer + 1) % q.choices.length]).click();
  },
  code: async (page, right) => {
    const [first, second] = await sessionOf(3, 3);
    const cell = right ? second.result.final : first.puzzle.start; // ô xuất phát luôn là đáp án sai
    await cellAt(page, cell.x, cell.y).click();
    await btn(page, 'Check').click();
  },
};
const contentOf = (name) => JSON.parse(readFileSync(new URL(`../../content/${name}.json`, import.meta.url), 'utf8'));

for (const view of [SMALL, PHONE])
  for (const game of Object.keys(ANSWER))
    test(`GDN-15: ${game} trên ${label(view)}, sai rồi đúng, khung động viên không đẩy nút Next khỏi màn`, async ({ page }) => {
      const go = () => play(page, game === 'math' ? 'mathKey' : game, view);
      // Lượt đầu sai cả hai câu để biết đáp số của câu 2.
      let known;
      if (game === 'math' || game === 'daily') {
        await go();
        await ANSWER[game](page, false);
        await btn(page, 'Next').click();
        if (game === 'math') await skipLesson(page);
        known = await ANSWER[game](page, false);
      }
      await go();
      await ANSWER[game](page, false);
      await page.waitForTimeout(600); // khung hiện xong, trang không cuộn nữa
      await onScreen(page, btn(page, 'Next'), 'nút Next sau câu sai');
      await btn(page, 'Next').click();
      if (game === 'math') await skipLesson(page);
      await ANSWER[game](page, true, known);
      await expect(page.getByTestId('boost')).toBeVisible();
      await page.waitForTimeout(600);
      await onScreen(page, btn(page, 'Next'), 'nút Next cạnh khung động viên');
    });
