// BST-09..13: hiệu ứng động viên sau mỗi câu, /api/* được giả lập.
import { test, expect } from './fixtures.js';
import AxeBuilder from '@axe-core/playwright';
import { mockApi, KEN } from './api-mock.js';
import * as sci from './science-helpers.js';
import * as rdg from './reading-helpers.js';
import * as code from './code-helpers.js';
import { playDaily, resultOf as dailyResult } from './daily-helpers.js';

const boostOf = (page) => page.getByTestId('boost');
const streakOf = (page) => page.getByTestId('streak');

// Trả lời câu Science đang hiện, đúng hoặc sai.
async function answerScience(page, topic, tier, right) {
  await expect(sci.choicesOf(page).first()).toBeVisible();
  const text = (await sci.questionOf(page).innerText()).trim();
  const { item } = sci.findIn(topic, tier, text);
  const pick = right ? item.answer : (item.answer + 1) % item.choices.length;
  await sci.choiceByText(page, item.choices[pick]).click();
  await expect(sci.liveFeedback(page)).toContainText(right ? 'Correct ✓' : 'Not quite ✗');
}

test('BST-09: đúng câu Science tầng 3 thì hiện "Power up!" trong vùng aria-live; sai thì không', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  await sci.seedProgress(page, KEN.id, { matter: { unlocked: 3, stars: [3, 3, 0, 0] } });
  await page.goto(sci.stationUrl('matter', 3, 6));
  await answerScience(page, 'matter', 3, false);
  await expect(boostOf(page)).toHaveCount(0);
  await sci.nextButton(page).click();
  await answerScience(page, 'matter', 3, true);
  await expect(boostOf(page)).toBeVisible();
  await expect(boostOf(page)).toContainText('Power up!');
  await expect(boostOf(page)).toHaveAttribute('data-kind', 'hard');
  expect(await boostOf(page).evaluate((el) => el.closest('[aria-live="polite"]') !== null)).toBe(true);
  await sci.nextButton(page).click();
  await expect(boostOf(page)).toHaveCount(0);
});

test('BST-10: sai một câu rồi đúng câu kế tiếp (tầng 1) thì hiện "Comeback!"', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  await page.goto(sci.stationUrl('life', 1, 3));
  await answerScience(page, 'life', 1, false);
  await sci.nextButton(page).click();
  await answerScience(page, 'life', 1, true);
  await expect(boostOf(page)).toContainText('Comeback!');
  await expect(boostOf(page)).toHaveAttribute('data-kind', 'comeback');
});

test('BST-11: đúng liên tiếp từ 2 câu thì có chip "<n> streak", mốc 3 thì "3 in a row!"; sai thì chip mất', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  await page.goto(sci.stationUrl('life', 1, 3));
  await answerScience(page, 'life', 1, true);
  await expect(streakOf(page)).toHaveCount(0);
  await sci.nextButton(page).click();
  await answerScience(page, 'life', 1, true);
  await expect(streakOf(page)).toHaveText(/2 streak/);
  await sci.nextButton(page).click();
  await answerScience(page, 'life', 1, true);
  await expect(streakOf(page)).toHaveText(/3 streak/);
  await expect(boostOf(page)).toContainText('3 in a row!');
  await sci.nextButton(page).click();
  await answerScience(page, 'life', 1, false);
  await expect(streakOf(page)).toHaveCount(0);
  await expect(boostOf(page)).toHaveCount(0);
});

test('BST-12: hoạt ảnh chạy một lần, hình trang trí aria-hidden, không lỗi axe nghiêm trọng', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  await sci.seedProgress(page, KEN.id, { matter: { unlocked: 3, stars: [3, 3, 0, 0] } });
  await page.goto(sci.stationUrl('matter', 3, 6));
  await answerScience(page, 'matter', 3, true);
  const box = boostOf(page);
  await expect(box).toBeVisible();
  const anim = await box.evaluate((el) => {
    const cs = getComputedStyle(el);
    return { name: cs.animationName, count: cs.animationIterationCount };
  });
  expect(anim.name).toBe('boost-pop');
  expect(anim.count).toBe('1');
  await expect(box.locator('svg')).toHaveAttribute('aria-hidden', 'true');
  const r = await new AxeBuilder({ page }).analyze();
  expect(r.violations.filter((v) => ['serious', 'critical'].includes(v.impact)).map((v) => v.id)).toEqual([]);
});

test('BST-12: khi giảm chuyển động thì không có hoạt ảnh nhưng chữ vẫn hiện', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await mockApi(page, { loggedIn: true });
  await sci.seedProgress(page, KEN.id, { matter: { unlocked: 3, stars: [3, 3, 0, 0] } });
  await page.goto(sci.stationUrl('matter', 3, 6));
  await answerScience(page, 'matter', 3, true);
  await expect(boostOf(page)).toContainText('Power up!');
  expect(await boostOf(page).evaluate((el) => getComputedStyle(el).animationName)).toBe('none');
});

// Dừng hoạt ảnh rồi tua từng 20 ms, để kết quả không phụ thuộc máy nhanh hay chậm.
async function expectNoScrollInAnimation(page, widths) {
  for (const width of widths) {
    await page.setViewportSize({ width, height: 740 });
    const { count, wide } = await boostOf(page).evaluate((el) => {
      const all = el.getAnimations({ subtree: true });
      const root = document.documentElement;
      const wide = [];
      for (const a of all) a.pause();
      for (let t = 0; t <= 1000; t += 20) {
        for (const a of all) a.currentTime = t;
        if (root.scrollWidth > root.clientWidth) wide.push(`${t} ms: ${root.scrollWidth} px`);
      }
      return { count: all.length, wide };
    });
    expect(count, `số hoạt ảnh ở ${width} px`).toBeGreaterThan(0);
    expect(wide, `cuộn ngang ở ${width} px`).toEqual([]);
  }
}
const PHONES = [360, 412, 430, 576];

test('BST-14: Science không cuộn ngang ở mọi thời điểm của hoạt ảnh, rộng 360 tới 576 px', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  await sci.seedProgress(page, KEN.id, { matter: { unlocked: 3, stars: [3, 3, 0, 0] } });
  await page.goto(sci.stationUrl('matter', 3, 6));
  await answerScience(page, 'matter', 3, true);
  await expect(boostOf(page)).toBeVisible();
  await expectNoScrollInAnimation(page, PHONES);
});

test('BST-14: Code Quest (lề hẹp nhất) không cuộn ngang ở mọi thời điểm của hoạt ảnh, rộng 360 tới 576 px', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  const session = await code.openSession(page, 1, 11);
  let measured = false;
  await code.playSession(page, session, {
    afterCheck: async ({ n }) => {
      if (n !== 3) return;
      await expect(boostOf(page)).toBeVisible();
      await expectNoScrollInAnimation(page, PHONES);
      measured = true;
    },
  });
  expect(measured).toBe(true);
});

test('BST-13: Reading B2 đúng thì "Power up!"', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  await rdg.seedProgress(page, KEN.id, { topics: { space: { unlocked: 2, stars: [3, 0] } }, read: [] });
  const { passage } = await rdg.openReading(page, 'space', 2, 7);
  const seen = [];
  await rdg.playPassage(page, {
    passage,
    wrong: new Set([0]),
    onAnswered: async ({ k }) => {
      if (k === 0) await expect(boostOf(page)).toHaveCount(0);
      else await expect(boostOf(page)).toContainText('Power up!');
      seen.push(k);
    },
  });
  expect(seen).toEqual([0, 1, 2, 3]);
});

test('BST-13: Code Quest tầng 1 đúng liên tiếp thì có chip chuỗi và mốc "3 in a row!"', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  const session = await code.openSession(page, 1, 11);
  await code.playSession(page, session, {
    afterCheck: async ({ n }) => {
      if (n >= 2) await expect(streakOf(page)).toHaveText(new RegExp(`${n} streak`));
      if (n === 3) await expect(boostOf(page)).toContainText('3 in a row!');
    },
  });
});

test('BST-13: Daily Challenge sai cả lượt thì không có hiệu ứng; đúng cả lượt thì có chuỗi và "5 in a row!"', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  const date = '2026-03-04';
  await page.goto(`/daily?date=${date}`);
  const first = await playDaily(page, { hooks: { after: async () => { await expect(boostOf(page)).toHaveCount(0); await expect(streakOf(page)).toHaveCount(0); } } });
  await expect(dailyResult(page)).toBeVisible();
  await page.evaluate(() => localStorage.clear());
  await page.goto(`/daily?date=${date}`);
  await playDaily(page, {
    numbers: first.learned,
    hooks: {
      after: async ({ n }) => {
        if (n >= 2) await expect(streakOf(page)).toHaveText(new RegExp(`${n} streak`));
        if (n === 5) await expect(boostOf(page)).toContainText('5 in a row!');
      },
    },
  });
});

test('CMP-35: Science đúng 3 câu liên tiếp thì Mebu tiến hóa thành Leafy, 5 câu thành Sylvagon; sai sau đó dạng giữ nguyên', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  await page.goto(sci.stationUrl('life', 1, 3));
  const comp = page.getByTestId('companion');
  const evolve = page.getByTestId('evolve');
  await expect(comp).toHaveAttribute('data-stage', '1');
  for (let k = 1; k <= 5; k++) {
    await answerScience(page, 'life', 1, true);
    if (k === 3) {
      await expect(comp).toHaveAttribute('data-stage', '2');
      await expect(evolve).toHaveText(/Mebu evolved into Leafy!/);
      expect(await evolve.evaluate((el) => el.closest('[aria-live="polite"]') !== null)).toBe(true);
    } else if (k === 5) {
      await expect(comp).toHaveAttribute('data-stage', '3');
      await expect(evolve).toHaveText(/Leafy evolved into Sylvagon!/);
    } else await expect(evolve).toHaveCount(0);
    await sci.nextButton(page).click();
  }
  await answerScience(page, 'life', 1, false);
  await expect(comp).toHaveAttribute('data-stage', '3');
  await expect(evolve).toHaveCount(0);
});

test('CMP-35: Code Quest đúng 3 câu thì Pip tiến hóa thành Voltowl', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  const session = await code.openSession(page, 1, 11);
  await code.playSession(page, session, {
    afterCheck: async ({ n }) => {
      if (n === 3) {
        await expect(page.getByTestId('evolve')).toHaveText(/Pip evolved into Voltowl!/);
        await expect(page.getByTestId('companion')).toHaveAttribute('data-stage', '2');
      }
    },
  });
});
