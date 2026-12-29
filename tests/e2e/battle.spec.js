// BTL-09..13, BTL-15..31 (specs/battle.md): Brain Battle trên bản build, /api/* giả lập, đồng hồ do test điều khiển.
import { readFileSync } from 'node:fs';
import { test, expect } from './fixtures.js';
import AxeBuilder from '@axe-core/playwright';
import { mockApi, KEN } from './api-mock.js';

const bank = JSON.parse(readFileSync(new URL('../../content/science.json', import.meta.url), 'utf8'));
const ITEMS = new Map(Object.values(bank).flatMap((t) => Object.values(t).flat()).map((q) => [q.question, q]));
// Luật và giao diện giống nhau ở hai bản; test dài chạy bản 2D vì máy CI vẽ 3D bằng CPU. Cảnh 3D có test riêng (BTL-20..22).
const solid = (level = 1, seed = 5) => `/battle?subject=science&level=${level}&fighter=ren&seed=${seed}`;
const url = (level, seed) => `${solid(level, seed)}&view=2d`;
const choices = (page) => page.getByTestId('btl-choices').getByRole('button');
const hp = async (page, who) => Number((await page.getByTestId(`btl-hp-${who}`).innerText()).match(/\d+/)[0]);
const item = async (page) => ITEMS.get(await page.getByTestId('btl-question').innerText());

async function open(page, path = url()) {
  await page.clock.install({ time: new Date('2026-12-26T10:00:00+09:00') });
  const api = await mockApi(page, { loggedIn: true });
  await page.goto(path);
  return api;
}
// Dừng đồng hồ của trang: từ đây thời gian chỉ trôi khi test gọi clock.runFor/fastForward.
async function freeze(page) {
  await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 3000);
}
async function pick(page, correct) {
  await expect(page.getByTestId('btl-question')).toBeVisible();
  await page.clock.runFor(400); // qua khoảng chống bấm đúp (BTL-17)
  const q = await item(page);
  const texts = await choices(page).locator('[data-choice]').allInnerTexts();
  const i = texts.findIndex((t) => (t === q.choices[q.answer]) === correct);
  await choices(page).nth(i).click();
  return q;
}
async function a11y(page, where) {
  const r = await new AxeBuilder({ page }).analyze();
  expect(r.violations.filter((v) => ['serious', 'critical'].includes(v.impact)).map((v) => `${where}: ${v.id}`)).toEqual([]);
}
const sideways = (page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
// Đánh tới hết trận; plan: đúng hay sai mọi câu, hoặc hàm theo số thứ tự câu.
async function playOut(page, plan) {
  for (let i = 1; i <= 15; i++) {
    const correct = typeof plan === 'function' ? plan(i) : plan;
    await expect(page.getByText(`Round ${i} of 15`)).toBeVisible();
    await pick(page, correct);
    if (correct) await page.clock.runFor(3500); // lâu nhất là cảnh K.O.
    else await page.getByRole('button', { name: /^(Next|See result)$/ }).click();
    if (await page.getByTestId('btl-result').isVisible()) return i;
  }
  await expect(page.getByTestId('btl-result')).toBeVisible();
  return 15;
}

test('BTL-09: thẻ Brain Battle trên sảnh tới /battle; chưa đăng nhập thì mời chọn người chơi', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  await page.goto('/');
  const card = page.getByRole('link', { name: /Brain Battle/ });
  await expect(card).toHaveAttribute('href', '/battle');
  await page.unrouteAll();
  await mockApi(page);
  await page.goto('/battle');
  await expect(page.getByText('Please choose your player first.')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Go to start' })).toHaveAttribute('href', '/');
});

test('BTL-10, BTL-15: chọn chiến binh, môn, mức rồi đếm ngược vào trận', async ({ page }) => {
  await open(page, '/battle?view=2d');
  for (const [group, n] of [['Fighter', 4], ['Subject', 5], ['Level', 3]]) await expect(page.getByRole('group', { name: group }).getByRole('button')).toHaveCount(n);
  await page.getByRole('group', { name: 'Fighter' }).getByRole('button', { name: /Tora/ }).click();
  await expect(page.getByRole('group', { name: 'Fighter' }).getByRole('button', { name: /Tora/ })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('group', { name: 'Level' }).getByRole('button', { name: /Hard/ }).click();
  await a11y(page, 'chọn');
  expect(await sideways(page)).toBeLessThanOrEqual(0);
  await page.getByRole('button', { name: 'Fight!' }).click();
  await expect(page.getByTestId('btl-count')).toHaveText('3');
  await page.clock.runFor(3500);
  await expect(page.getByText('Round 1 of 15')).toBeVisible();
  await expect(page.getByTestId('btl-hp-me')).toContainText('100');
});

test('BTL-11, BTL-15: đúng thì đối thủ mất máu rồi tự sang câu; nút vừa màn hình', async ({ page }) => {
  await open(page);
  await expect(page.getByText('Round 1 of 15')).toBeVisible();
  const height = page.viewportSize().height;
  for (const b of await choices(page).all()) {
    const box = await b.boundingBox();
    expect(box.height).toBeGreaterThanOrEqual(48);
    expect(box.y + box.height).toBeLessThanOrEqual(height);
  }
  await a11y(page, 'trong trận');
  await pick(page, true);
  await expect(page.getByTestId('btl-feedback')).toContainText('Hit!');
  expect(await hp(page, 'foe')).toBeLessThan(100);
  for (let i = 0; i < 12; i++) {
    expect(await sideways(page)).toBeLessThanOrEqual(0);
    await page.clock.runFor(50);
  }
  await a11y(page, 'đúng');
  await page.clock.runFor(2000);
  await expect(page.getByText('Round 2 of 15')).toBeVisible();
  // Phím số chọn đáp án.
  await page.clock.runFor(400);
  await page.keyboard.press('1');
  await expect(page.getByTestId('btl-feedback')).not.toBeEmpty();
});

test('BTL-12, BTL-15: sai thì dừng lại giải thích và chờ Next; hết giờ cũng vậy', async ({ page }) => {
  await open(page);
  const q = await pick(page, false);
  const fb = page.getByTestId('btl-feedback');
  await expect(fb).toContainText(q.choices[q.answer]);
  await expect(fb).toContainText(q.explanation);
  await a11y(page, 'sai');
  await page.clock.runFor(30000);
  await expect(page.getByText('Round 1 of 15')).toBeVisible();
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await expect(page.getByText('Round 2 of 15')).toBeVisible();
  const q2 = await item(page);
  await page.clock.runFor(21000);
  await expect(fb).toContainText("Time's up");
  await expect(fb).toContainText(q2.explanation);
});

for (const level of [1, 2, 3])
  test(`BTL-13, BTL-16: mức ${level}: thắng thì có một rương; chỉ gửi trận, từng câu và sticker (SAV-13)`, async ({ page, external }) => {
    const writes = [];
    page.on('request', (r) => r.method() !== 'GET' && writes.push(`${r.method()} ${new URL(r.url()).pathname} ${r.postData()}`));
    const api = await open(page, url(level));
    await playOut(page, true);
    const result = page.getByTestId('btl-result');
    await expect(result).toContainText('You win!');
    await expect(result).toContainText('K.O.!');
    await expect(page.getByTestId('chest')).toHaveCount(1);
    await a11y(page, 'thắng');
    await page.getByRole('button', { name: 'Chest 1' }).click();
    await expect(page.getByTestId('sticker-reveal')).toBeVisible();
    // Sửa 12/2026 (SAV-13): trận đấu và từng câu nay được gửi; không có chữ của câu hỏi hay tên bé.
    expect(writes.map((w) => w.split(' ').slice(0, 2).join(' ')).sort()).toEqual(['POST /api/attempts', 'POST /api/battles', 'POST /api/stickers']);
    expect(writes.join('\n')).not.toMatch(/question|choices|explanation|Ken/);
    expect(writes.find((w) => w.startsWith('POST /api/stickers'))).toMatch(new RegExp(` \\{"id":"${KEN.id}","add":"[A-Za-z]+-[123]"\\}$`));
    const saved = await page.evaluate(() => Object.fromEntries(Object.entries(localStorage)));
    expect(JSON.parse(saved[`kl_battle_${KEN.id}`])).toEqual({ wins: 1, losses: 0, draws: 0, streak: 1, best: 1 });
    expect(Object.keys(saved).filter((k) => !/^kl_(queue|battles)_/.test(k)).sort()).toEqual([`kl_battle_${KEN.id}`, `kl_stickers_${KEN.id}`]);
    for (const k of [`kl_queue_${KEN.id}`, `kl_battles_${KEN.id}`]) expect(JSON.parse(saved[k] ?? '[]'), 'gửi xong thì hàng đợi rỗng').toEqual([]);
    expect(api.battles).toHaveLength(1);
    const row = api.battles[0].battles[0];
    expect(row).toMatchObject({ level, result: 'won', foe_hp: 0 });
    expect(api.attempts.flatMap((b) => b.attempts)).toHaveLength(row.rounds);
    expect(api.attempts.flatMap((b) => b.ids)).toHaveLength(row.rounds);
    expect(external).toEqual([]);
    await page.getByRole('button', { name: 'Fight again' }).click();
    await page.clock.runFor(3500);
    await expect(page.getByText('Round 1 of 15')).toBeVisible();
  });

test('BTL-13: thua thì có lời động viên, xem lại câu sai, không có rương', async ({ page }) => {
  await open(page, url(3));
  const q = await item(page);
  await playOut(page, false);
  const result = page.getByTestId('btl-result');
  await expect(result).toContainText('Good try!');
  await expect(result).toContainText(q.question);
  await expect(result).toContainText(q.choices[q.answer]);
  await expect(page.getByTestId('chest')).toHaveCount(0);
  await a11y(page, 'thua');
  await page.getByRole('button', { name: 'Change fighter' }).click();
  await expect(page.getByRole('button', { name: 'Fight!' })).toBeVisible();
});

test('BTL-15: giảm chuyển động thì không có hoạt ảnh trong trận', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page);
  await pick(page, true);
  const running = await page.evaluate(() => document.getAnimations().length);
  expect(running).toBe(0);
});

test('BTL-16, SAV-17: trang bố mẹ nói rõ Brain Battle và tiến độ lưu những gì ở máy chủ', async ({ page }) => {
  await page.goto('/parents');
  const text = (await page.locator('main li').filter({ hasText: 'Brain Battle' }).allInnerTexts()).join('\n');
  // Sửa 12/2026 (SAV-13, SAV-17): trận đấu nay được lưu trên máy chủ.
  for (const s of ['thắng', 'thua', 'hòa', 'không ghi chữ của câu hỏi']) expect(text).toContain(s);
  const all = await page.locator('main').innerText();
  for (const s of ['Tiến độ của mọi trò', 'kỷ lục 百ます', 'IP']) expect(all).toContain(s);
  expect(all).not.toMatch(/chỉ lưu trên máy|chỉ nằm trên máy|không gửi lên máy chủ/);
});

test('BTL-11: ba câu đúng liền là tuyệt chiêu; trả lời khi đối thủ vung tay là đỡ đòn', async ({ page }) => {
  await open(page, url(3, 4));
  const fb = page.getByTestId('btl-feedback');
  for (let i = 1; i <= 3; i++) {
    await expect(page.getByText(`Round ${i} of 15`)).toBeVisible();
    await pick(page, true);
    if (i < 3) await page.clock.runFor(1600);
  }
  await expect(fb).toContainText('Crimson Slash!');
  await page.clock.runFor(2200);
  for (let i = 4; i <= 15; i++) {
    await expect(page.getByText(`Round ${i} of 15`)).toBeVisible();
    let warned = false;
    for (let t = 0; t < 28 && !warned; t++) {
      await page.clock.runFor(900);
      warned = await page.getByText('Incoming!').isVisible();
    }
    await pick(page, true);
    if (warned) {
      await expect(fb).toContainText('Blocked!');
      await expect(page.getByTestId('btl-shield')).toHaveCount(1); // BTL-25: khiên lục giác
      return;
    }
    await page.clock.runFor(2200);
  }
  throw new Error('không câu nào đối thủ ra đòn');
});

test('BTL-13: hết 15 câu mà không ai K.O. thì so máu', async ({ page }) => {
  await open(page, url(1, 2));
  // Cứ ba câu đúng một câu: hai bên đều mất máu mà không ai gục (sai hết thì gục ở câu 12, BTL-31).
  expect(await playOut(page, (i) => i % 3 === 0)).toBe(15);
  await expect(page.getByTestId('btl-result')).toContainText('All 15 rounds done!');
  await expect(page.getByTestId('btl-result')).toContainText('5 of 15 correct');
});

test('BTL-17: bấm đáp án ngay khi câu vừa hiện thì không tính; giữ Enter không lướt qua lời giải thích', async ({ page }) => {
  await open(page);
  await pick(page, false);
  const nextBtn = page.getByRole('button', { name: 'Next', exact: true });
  await expect(nextBtn).toBeFocused();
  await nextBtn.evaluate((el) => {
    const e = new KeyboardEvent('keydown', { key: 'Enter', repeat: true, bubbles: true, cancelable: true });
    el.dispatchEvent(e);
    window.__prevented = e.defaultPrevented;
  });
  expect(await page.evaluate(() => window.__prevented)).toBe(true);
  // Bấm Next rồi bấm luôn đáp án đầu trong cùng một nhịp.
  await page.evaluate(async () => {
    [...document.querySelectorAll('button')].find((b) => b.textContent === 'Next').click();
    await new Promise((r) => requestAnimationFrame(() => r()));
    document.querySelector('[data-testid="btl-choices"] button').click();
  });
  await expect(page.getByText('Round 2 of 15')).toBeVisible();
  await expect(page.getByTestId('btl-feedback')).toBeEmpty();
});

test('BTL-18: nút Fight! thấy ngay trên điện thoại; xoay ngang vẫn thấy đủ đáp án', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 664 });
  await open(page, '/battle');
  await expect(page.getByRole('button', { name: 'Fight!' })).toBeInViewport({ ratio: 1 });
  await page.setViewportSize({ width: 844, height: 390 });
  for (const seed of [1, 2, 3, 4, 5]) {
    await page.goto(url(3, seed));
    await expect(page.getByTestId('btl-question')).toBeInViewport({ ratio: 1 });
    for (const b of await choices(page).all()) await expect(b).toBeInViewport({ ratio: 1 });
    expect(await sideways(page)).toBeLessThanOrEqual(0);
  }
});

test('BTL-19: bốn chiến binh dáng người, tay chân và vũ khí cử động riêng, trúng đòn rồi trở lại thế thủ', async ({ page }) => {
  await open(page, '/battle?view=2d');
  const cards = page.getByRole('group', { name: 'Fighter' }).getByRole('button');
  for (const [i, n] of ['Ren', 'Sora', 'Yuki', 'Tora'].entries()) {
    await expect(cards.nth(i)).toContainText(n);
    for (const part of ['head', 'arm', 'leg-front', 'leg-back', 'weapon']) await expect(cards.nth(i).locator(`[data-part="${part}"]`)).toHaveCount(1);
  }
  await page.goto(url());
  const pose = (who) => page.getByTestId(`btl-${who}`).getAttribute('data-pose');
  expect([await pose('me'), await pose('foe')]).toEqual(['idle', 'idle']);
  await pick(page, true);
  await expect.poll(() => pose('me')).toBe('attack');
  expect(await pose('foe')).toBe('hurt');
  const moving = await page.evaluate(() => new Set(document.getAnimations().map((a) => a.effect.target?.getAttribute?.('data-part'))).size);
  expect(moving).toBeGreaterThan(3);
  await page.clock.runFor(2000);
  await expect.poll(() => pose('me')).toBe('idle');
  // Đòn ở câu sau cũng phải diễn, không chỉ đòn đầu.
  await expect(page.getByText('Round 2 of 15')).toBeVisible();
  await pick(page, true);
  await expect.poll(() => pose('me')).toBe('attack');
});

for (const [width, height] of [[1280, 720], [900, 620], [1920, 1080]])
  test(`BTL-20: máy tính ${width}×${height}: cảnh phủ kín màn hình, bảng câu hỏi không che mặt chiến binh, nút Next thấy được`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    const check = async () => {
      await expect(page.getByTestId('btl-question')).toBeVisible();
      const arena = await page.locator('.btl-arena').boundingBox();
      expect([arena.width, arena.height]).toEqual([width, height]);
      const panel = await page.locator('.btl-panel').boundingBox();
      for (const who of ['me', 'foe']) {
        // Đầu chiếm nửa trên của ô dành cho chiến binh, ở cả bản 3D lẫn 2D.
        const spot = await page.getByTestId(`btl-${who}`).boundingBox();
        expect(spot.y).toBeGreaterThan(0);
        expect(spot.y + spot.height / 2).toBeLessThanOrEqual(panel.y);
      }
    };
    for (const subject of ['math', 'science']) {
      await open(page, `/battle?subject=${subject}&level=3&fighter=yuki&seed=6&view=2d`);
      await check();
      await page.clock.runFor(31000);
      await expect(page.getByRole('button', { name: 'Next', exact: true })).toBeInViewport({ ratio: 1 });
      expect(await sideways(page)).toBeLessThanOrEqual(0);
    }
    await page.goto('/battle?subject=science&level=3&fighter=yuki&seed=6');
    await expect(page.locator('canvas[data-ready="true"]')).toBeVisible();
    await check();
  });

test('BTL-20: bị đánh thì xem hết đòn rồi mới hiện giải thích; giảm chuyển động thì hiện ngay', async ({ page }) => {
  // Mức Hard, seed 1..: tìm câu mà đối thủ chém ngay khi bé trả lời sai.
  const late = async (wait) => {
    for (let seed = 1; seed <= 12; seed++) {
      await page.goto(url(3, seed));
      await expect(page.getByTestId('btl-question')).toBeVisible();
      await freeze(page);
      const before = await hp(page, 'me');
      await pick(page, false);
      await page.clock.runFor(20);
      if ((await hp(page, 'me')) === before) continue;
      const next = page.getByRole('button', { name: 'Next', exact: true });
      await expect(next).toHaveCount(wait ? 0 : 1);
      await page.clock.runFor(1000);
      await expect(next).toHaveCount(1);
      return;
    }
    throw new Error('không câu nào đối thủ ra đòn');
  };
  await open(page);
  await late(true);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await late(false);
});

test('BTL-20: bị K.O. thì xem hết cảnh ngã rồi mới hiện giải thích', async ({ page }) => {
  await open(page, url(3));
  await expect(page.getByTestId('btl-question')).toBeVisible();
  await freeze(page);
  const next = page.getByRole('button', { name: /^(Next|See result)$/ });
  for (let i = 1; i <= 15; i++) {
    await pick(page, false);
    await page.clock.runFor(20);
    if ((await hp(page, 'me')) === 0) break;
    await page.clock.runFor(1000);
    await next.click();
  }
  expect(await hp(page, 'me')).toBe(0);
  await page.clock.runFor(1900);
  await expect(next).toHaveCount(0);
  await page.clock.runFor(400);
  await expect(next).toHaveText('See result');
});

test('BTL-20: màn 360: chữ dài không tràn khỏi nút đáp án; nút Fight! ghi môn và mức đang chọn', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await open(page, '/battle?view=2d');
  await expect(page.getByRole('button', { name: 'Fight!' })).toContainText('Mix · Easy');
  // Seed 24 có đáp án "Caterpillar": đáp án ngắn nhưng có từ dài.
  await page.goto(url(1, 24));
  expect((await item(page)).choices).toContain('Caterpillar');
  for (const b of await choices(page).all()) expect(await b.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
});

test('BTL-10: tham số lạ trên địa chỉ thì về màn chọn, seed lạ thì vẫn vào trận', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await open(page, '/battle?view=2d&subject=math&level=1&fighter=%3Cscript%3E');
  await expect(page.getByRole('button', { name: 'Fight!' })).toBeVisible();
  for (const q of ['subject=math&level=1&fighter=__proto__', 'subject=x&level=1&fighter=ren', 'subject=math&level=9&fighter=ren']) {
    await page.goto(`/battle?view=2d&${q}`);
    await expect(page.getByRole('button', { name: 'Fight!' })).toBeVisible();
  }
  for (const seed of ['-1', 'abc', '1e308']) {
    await page.goto(url(1, seed));
    await expect(page.getByText('Round 1 of 15')).toBeVisible();
  }
  expect(errors).toEqual([]);
});

// Số màu khác nhau trên canvas 3D: cảnh trống chỉ có một màu.
const colors = async (page) => {
  const png = await page.getByTestId('btl-3d').screenshot();
  return page.evaluate(async (b64) => {
    const img = new Image();
    img.src = `data:image/png;base64,${b64}`;
    await img.decode();
    const c = new OffscreenCanvas(img.width, img.height).getContext('2d');
    c.drawImage(img, 0, 0);
    const d = c.getImageData(0, 0, img.width, img.height).data;
    const set = new Set();
    for (let i = 0; i < d.length; i += 404) set.add(((d[i] >> 4) << 8) | ((d[i + 1] >> 4) << 4) | (d[i + 2] >> 4));
    return set.size;
  }, png.toString('base64'));
};

test('BTL-21, BTL-23: trận đấu là cảnh 3D, đòn đầu và các đòn sau đều được diễn, không tải gì từ ngoài', async ({ page, external }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const files = [];
  page.on('request', (r) => /\.(glb|gltf|png|jpe?g|webp|mp3|ogg|wav)(\?|$)/.test(r.url()) && files.push(r.url()));
  await page.setViewportSize({ width: 390, height: 664 }); // khung nhỏ: máy CI vẽ 3D bằng CPU
  await open(page, solid());
  await expect(page.locator('canvas[data-ready="true"]')).toBeVisible();
  await expect(page.getByTestId('btl-me').locator('svg')).toHaveCount(0);
  await freeze(page);
  await page.clock.runFor(100);
  expect(await colors(page)).toBeGreaterThan(40);
  const moves = [];
  for (let i = 1; i <= 2; i++) {
    await expect(page.getByText(`Round ${i} of 15`)).toBeVisible();
    await pick(page, true);
    await expect(page.getByTestId('btl-me')).toHaveAttribute('data-pose', 'attack');
    await expect(page.getByTestId('btl-foe')).toHaveAttribute('data-pose', 'hurt');
    // Chính cảnh 3D báo đòn nào đang được vẽ, không phải giao diện.
    await page.clock.runFor(60);
    await expect(page.getByTestId('btl-3d')).toHaveAttribute('data-strike', String(i));
    moves.push(await page.getByTestId('btl-3d').getAttribute('data-move'));
    await expect(page.getByTestId('btl-move')).toContainText(moves.at(-1)); // chữ và hình cùng một chiêu
    await page.clock.fastForward(1600);
  }
  expect(new Set(moves).size).toBe(2); // BTL-23: đòn sau là chiêu khác
  expect([errors, files, external]).toEqual([[], [], []]);
});

test('BTL-22: không có WebGL2 thì dùng bản 2D ngay từ màn chọn', async ({ page }) => {
  await page.addInitScript(() => {
    const old = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (kind, ...rest) {
      return kind === 'webgl2' ? null : old.call(this, kind, ...rest);
    };
  });
  await open(page, '/battle');
  await expect(page.getByRole('group', { name: 'Fighter' }).locator('svg')).toHaveCount(4);
  await page.goto(solid());
  await expect(page.getByTestId('btl-me').locator('svg')).toHaveCount(1);
  await pick(page, true);
  await expect(page.getByTestId('btl-feedback')).toContainText('Hit!');
});

test('BTL-22: mất ngữ cảnh đồ họa giữa trận thì chuyển sang 2D và đấu tiếp', async ({ page }) => {
  await open(page, solid());
  await expect(page.locator('canvas[data-ready="true"]')).toBeVisible();
  await page.getByTestId('btl-3d').evaluate((c) => c.getContext('webgl2').getExtension('WEBGL_lose_context').loseContext());
  await expect(page.getByTestId('btl-me').locator('svg')).toHaveCount(1);
  await expect(page.getByTestId('btl-3d')).toHaveCount(0);
  await pick(page, true);
  await expect(page.getByTestId('btl-feedback')).toContainText('Hit!');
});

test('BTL-22: bé chọn giảm chuyển động thì dùng bản 2D ở cả màn chọn lẫn trong trận', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page, '/battle');
  await expect(page.getByRole('group', { name: 'Fighter' }).locator('svg')).toHaveCount(4);
  await expect(page.locator('canvas')).toHaveCount(0);
  await page.goto(solid());
  await expect(page.getByTestId('btl-me').locator('svg')).toHaveCount(1);
  await expect(page.locator('canvas')).toHaveCount(0);
});

test('BTL-24: đối thủ là quái vật, năm seed liền nhau ra năm con khác nhau', async ({ page }) => {
  await open(page, url(1, 1));
  const seen = new Set();
  for (let seed = 1; seed <= 5; seed++) {
    if (seed > 1) await page.goto(url(1, seed));
    await expect(page.getByTestId('btl-question')).toBeVisible();
    const foe = page.getByTestId('btl-foe');
    seen.add(await foe.getAttribute('data-who'));
    await expect(foe.locator('svg[data-monster]')).toHaveCount(1);
    await expect(page.getByTestId('btl-me').locator('svg[data-monster]')).toHaveCount(0);
  }
  expect([...seen].sort()).toEqual(['drago', 'gale', 'golmo', 'kongo', 'raiju']);
});

// Trận level 2, seed 5: quái vật gồng ngay ở câu 1.
async function untilWindup(page) {
  await freeze(page);
  for (let t = 0; t < 60; t++) {
    if (await page.getByText('Incoming!').isVisible()) return;
    await page.clock.fastForward(250); // mỗi nhịp game cộng tối đa 250 ms; nhảy cóc để cảnh 3D chỉ vẽ ít khung (BH-17)
  }
  await expect(page.getByText('Incoming!')).toBeVisible();
}

test('BTL-24, BTL-25: bản 2D: gồng có vòng phép; đòn nổ trên khiên khi chiến binh còn đứng thủ, xong mới đánh trả', async ({ page }) => {
  await open(page, url(2, 5));
  await untilWindup(page);
  await expect(page.getByTestId('btl-circle')).toHaveCount(1);
  await pick(page, true);
  await expect(page.getByTestId('btl-shield')).toHaveCount(1);
  await expect(page.getByTestId('btl-foul')).toHaveCount(1);
  await expect(page.getByTestId('btl-me')).toHaveAttribute('data-pose', 'idle');
  await expect(page.getByTestId('btl-foe')).toHaveAttribute('data-pose', 'attack');
  // Lúc đòn nổ rõ nhất thì khiên còn nguyên.
  const seen = await page.evaluate(() => {
    // Chiêu đầu của Drago là lửa: mọi hiệu ứng trên khiên phải diễn xong trong nhịp đỡ 0,6 giây.
    const ends = document.getAnimations().filter((a) => a.effect.target?.closest('.btl-foul')).map((a) => a.effect.getComputedTiming().endTime);
    for (const a of document.getAnimations()) if (a.effect.getComputedTiming().iterations !== Infinity) [a.pause(), (a.currentTime = 330)];
    return { ends, look: ['.btl-shield', '.btl-foul .btl-burst', '.btl-foul .btl-rise'].map((n) => Number(getComputedStyle(document.querySelector(n)).opacity)) };
  });
  expect(Math.min(...seen.look)).toBeGreaterThan(0.85);
  expect(Math.max(...seen.ends)).toBeLessThanOrEqual(600);
  await page.clock.runFor(650);
  await expect(page.getByTestId('btl-shield')).toHaveCount(0);
  await expect(page.getByTestId('btl-me')).toHaveAttribute('data-pose', 'attack');
  await expect(page.getByTestId('btl-foe')).toHaveAttribute('data-pose', 'hurt');
});

test('BTL-24, BTL-25: cảnh 3D vẽ vòng phép lúc quái vật gồng và khiên lục giác lúc đỡ', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 664 }); // khung nhỏ: máy CI vẽ 3D bằng CPU
  await open(page, solid(2, 5));
  const scene = page.getByTestId('btl-3d');
  await expect(page.locator('canvas[data-ready="true"]')).toBeVisible();
  await untilWindup(page);
  await page.clock.runFor(60);
  await expect(scene).toHaveAttribute('data-aura', 'true');
  await expect(scene).not.toHaveAttribute('data-shield', /./);
  await pick(page, true);
  await page.clock.runFor(60);
  await expect(scene).toHaveAttribute('data-shield', '1');
});

// BTL-29: đáp án đúng của câu tiếng Anh, tiếng Việt lấy từ chính logic, cùng seed.
for (const subject of ['english', 'vietnamese'])
  test(`BTL-29: môn ${subject}: đề và đáp án vừa màn hình, chữ không tràn, chữ tiếng Việt có lang, kết quả gửi đúng môn`, async ({ page }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width: 390, height: 844 });
    const vi = subject === 'vietnamese';
    const api = await open(page, `/battle?subject=${subject}&level=3&fighter=ren&seed=5&view=2d`);
    for (let i = 1; i <= 15; i++) {
      await expect(page.getByText(`Round ${i} of 15`)).toBeVisible();
      await page.clock.runFor(400);
      const lang = (loc) => loc.evaluate((e) => e.closest('[lang]').lang);
      expect(await lang(page.getByTestId('btl-question'))).toBe(vi ? 'vi' : 'en');
      for (const b of await choices(page).all()) {
        const box = await b.boundingBox();
        expect(box.height).toBeGreaterThanOrEqual(48);
        expect(box.y + box.height).toBeLessThanOrEqual(844);
        expect(await b.evaluate((e) => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(0);
        expect(await lang(b.locator('[data-choice]'))).toBe(vi ? 'vi' : 'en');
      }
      expect(await sideways(page)).toBeLessThanOrEqual(0);
      await choices(page).first().click();
      await page.clock.runFor(3500);
      const go = page.getByRole('button', { name: /^(Next|See result)$/ });
      if (await go.isVisible()) {
        const why = page.getByTestId('btl-feedback').locator('p').last();
        expect(await lang(why)).toBe(vi ? 'vi' : 'en');
        if (i < 3) await a11y(page, 'sai');
        await go.click();
      }
      if (await page.getByTestId('btl-result').isVisible()) break;
    }
    await expect(page.getByTestId('btl-result')).toBeVisible();
    await a11y(page, 'kết quả');
    const missed = page.getByRole('region', { name: 'Train these' }).getByRole('listitem');
    expect(await missed.first().evaluate((e) => e.closest('[lang]').lang)).toBe(vi ? 'vi' : 'en');
    if (vi) {
      const find = missed.filter({ hasText: 'Từ nào viết sai?' });
      for (const li of await find.all()) await expect(li).toContainText(' → ');
    }
    await expect.poll(() => api.battles.length).toBe(1);
    expect(api.battles[0].battles[0].subject).toBe(subject);
  });

test('BTL-29: trang bố mẹ nói Brain Battle dùng bốn môn', async ({ page }) => {
  await page.goto('/parents');
  await expect(page.getByText(/câu hỏi Toán, Khoa học, Tiếng Anh và Tiếng Việt/)).toBeVisible();
});

test('BTL-10, BTL-29: màn 360: năm môn đọc được trọn tên, chọn Vietnamese thì nút Fight! ghi đúng', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await open(page, '/battle?view=2d');
  const group = page.getByRole('group', { name: 'Subject' }).getByRole('button');
  await expect(group).toHaveText([/Math/, /Science/, /English/, /Vietnamese/, /Mix/]);
  for (const b of await group.all()) expect(await b.evaluate((e) => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(0);
  await group.nth(3).click();
  await expect(page.getByRole('button', { name: /Fight!/ })).toContainText('Vietnamese · Easy');
});

test('BTL-30: màn 360×640: đọc giải thích đang cuộn, bấm Next thì câu mới mở ra từ đầu; đáp án vừa bảng', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await open(page, url(3, 5));
  const panel = page.locator('.btl-panel');
  let scrolled = 0;
  for (let i = 0; i < 6; i++) {
    await expect(page.getByTestId('btl-question')).toBeVisible();
    expect(await panel.evaluate((p) => p.scrollTop), `câu ${i}`).toBe(0);
    await expect(page.getByRole('timer')).toBeInViewport({ ratio: 1 });
    const box = await choices(page).last().boundingBox();
    expect(box.y + box.height, `câu ${i}`).toBeLessThanOrEqual(640);
    await pick(page, false);
    await page.clock.runFor(2500);
    scrolled += await panel.evaluate((p) => { p.scrollTop = 999; return p.scrollTop; });
    await page.getByRole('button', { name: /^(Next|See result)$/ }).click();
    if (await page.getByTestId('btl-result').isVisible()) break;
  }
  expect(scrolled, 'phải có câu cuộn được thì phép thử mới có nghĩa').toBeGreaterThan(0);
});

test('BTL-30: đếm ngược và lúc hỏi cùng một khung võ đài', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, '/battle?view=2d');
  await page.getByRole('button', { name: 'Fight!' }).click();
  await expect(page.getByTestId('btl-count')).toBeVisible();
  const box = await page.locator('.btl-arena').boundingBox();
  await page.clock.runFor(3500);
  await expect(page.getByTestId('btl-question')).toBeVisible();
  expect(await page.locator('.btl-arena').boundingBox()).toEqual(box);
});

// BTL-30: đo khung võ đài ở mọi trạng thái của trận.
for (const [name, width, height, subject, level] of [['điện thoại', 390, 844, 'science', 3], ['điện thoại nhỏ', 360, 640, 'english', 3], ['điện thoại, tiếng Việt', 390, 664, 'vietnamese', 1], ['xoay ngang', 844, 390, 'science', 2]]) {
  test(`BTL-30: ${name} ${width}×${height}: võ đài không đổi cỡ, trang không cuộn, Next luôn thấy`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await open(page, `/battle?subject=${subject}&level=${level}&fighter=ren&seed=5&view=2d`);
    await expect(page.getByTestId('btl-question')).toBeVisible();
    const arena = page.locator('.btl-arena');
    const first = await arena.boundingBox();
    const steady = async (when) => {
      expect(await arena.boundingBox(), when).toEqual(first);
      expect(await page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight), when).toBeLessThanOrEqual(0);
    };
    for (let i = 0; i < 5; i++) {
      await page.clock.runFor(400);
      await steady(`câu ${i}, đang hỏi`);
      await choices(page).nth(i % (await choices(page).count())).click();
      for (const ms of [100, 500, 1000]) {
        await page.clock.runFor(ms);
        await steady(`câu ${i}, sau ${ms}`);
      }
      const next = page.getByRole('button', { name: /^(Next|See result)$/ });
      if (await next.isVisible()) {
        const box = await next.boundingBox();
        expect(box.y).toBeGreaterThanOrEqual(0);
        expect(box.y + box.height).toBeLessThanOrEqual(height);
        await expect(page.getByTestId('btl-feedback').getByText(/^(Time's up! )?Answer:/)).toBeInViewport();
        await next.click();
      } else await page.clock.runFor(3000);
      if (await page.getByTestId('btl-result').isVisible()) break;
    }
  });
}

test('BTL-30: chạm đúp không phóng to trang, vẫn cho phóng to bằng hai ngón', async ({ page }) => {
  await open(page);
  await expect(page.getByTestId('btl-question')).toBeVisible();
  expect(await page.locator('main').evaluate((m) => getComputedStyle(m).touchAction)).toBe('manipulation');
  expect(await page.locator('meta[name=viewport]').getAttribute('content')).not.toMatch(/user-scalable|maximum-scale/);
});

test('BTL-31: câu nào trả lời sai quái vật cũng đánh và bé mất máu', async ({ page }) => {
  await open(page);
  let before = 100;
  for (let i = 1; i <= 6; i++) {
    await pick(page, false);
    await expect(page.getByTestId('btl-foe'), `câu ${i}`).toHaveAttribute('data-pose', 'attack');
    const now = await hp(page, 'me');
    expect(now, `câu ${i}`).toBeLessThan(before);
    before = now;
    await page.getByRole('button', { name: 'Next' }).click();
  }
});
