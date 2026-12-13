// OPN-02..05: mọi tầng bấm được ngay, không "Locked", không "unlocked"; tiến độ vẫn được lưu như cũ. /api/* được giả lập.
import { test, expect } from './fixtures.js';
import { mockApi, KEN } from './api-mock.js';
import * as sci from './science-helpers.js';
import * as logic from './logic-helpers.js';
import * as code from './code-helpers.js';
import * as rdg from './reading-helpers.js';

const SCI_BTN = { 1: /^Easy/, 2: /^Medium/, 3: /^Hard/, 4: /^Expert/ };

async function expectOpen(loc, label) {
  await expect(loc, label).toBeEnabled();
  await expect(loc, label).not.toContainText('Locked');
  await expect(loc, label).toContainText(/\bstars?\b/);
}

test('OPN-02: Science hồ sơ mới: 5 chủ đề × 4 nút tầng đều bấm được, có sao, không Locked; bấm Expert vào trạm tầng 4', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  await page.goto('/science');
  await expect(page.getByTestId('topic-life')).toBeVisible();
  for (const t of sci.TOPICS) {
    const box = page.getByTestId(`topic-${t}`);
    await expect(box.getByRole('button'), t).toHaveCount(4);
    for (const tier of [1, 2, 3, 4]) await expectOpen(box.getByRole('button', { name: SCI_BTN[tier] }), `${t} tầng ${tier}`);
  }
  await page.getByTestId('topic-life').getByRole('button', { name: SCI_BTN[4] }).click();
  await expect(sci.header(page, 1)).toBeVisible();
  sci.findIn('life', 4, (await sci.questionOf(page).innerText()).trim());
});

test('OPN-03: Logic Lab hồ sơ mới: Tier 1–4 đều bấm được; bấm Tier 4 vào câu đố tầng 4', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  await page.goto('/logic');
  for (const n of [1, 2, 3, 4]) await expectOpen(logic.tierButton(page, n), `Tier ${n}`);
  await logic.tierButton(page, 4).click();
  await expect(logic.gridOf(page)).toBeVisible();
});

test('OPN-03: Code Quest hồ sơ mới: 4 nút tầng đều bấm được; bấm Tier 4 vào phiên tầng 4', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  await page.goto('/code');
  for (const n of [1, 2, 3, 4]) await expectOpen(code.tierButton(page, n), `Tier ${n}`);
  await code.tierButton(page, 4).click();
  await expect(code.gridOf(page)).toBeVisible();
  await expect(code.gridOf(page).getByRole('button')).toHaveCount(49); // lưới 7×7 của tầng Expert
});

test('OPN-03: STEM Reading hồ sơ mới: 5 chủ đề × B1–B3 đều bấm được; bấm B3 vào đoạn B3', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  await page.goto('/reading');
  await expect(page.getByTestId('topic-space')).toBeVisible();
  for (const t of rdg.TOPICS) {
    const box = page.getByTestId(`topic-${t}`);
    await expect(box.getByRole('button'), t).toHaveCount(3);
    for (const level of [1, 2, 3]) await expectOpen(box.getByRole('button', { name: rdg.LEVEL_BTN[level] }), `${t} B${level}`);
  }
  await page.getByTestId('topic-space').getByRole('button', { name: rdg.LEVEL_BTN[3] }).click();
  await rdg.readScreen(page, 'space', 3);
});

test('OPN-04: Science: trạm tầng 1 đủ điều kiện mở tầng kế vẫn không hiện thì không hiện "unlocked"; sao hiện, tiến độ vẫn lưu', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  await page.goto(sci.stationUrl('life', 1, 3));
  await sci.playStation(page, { topic: 'life', tier: 1 });
  const result = page.getByTestId('science-result');
  await expect(result).toContainText('10 of 10 correct');
  await expect(result).toContainText(/(?<!\d)3 stars/);
  await expect(result).not.toContainText(/unlocked/i);
  await expect(page.getByText(/unlocked/i)).toHaveCount(0);
  const saved = await page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? 'null'), `kl_science_${KEN.id}`);
  expect(saved.life).toEqual({ unlocked: 2, stars: [3, 0, 0, 0] });
});

test('OPN-04: Logic Lab: giải xong không gợi ý vẫn không hiện thì không hiện "unlocked"; tiến độ vẫn lưu', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  const pz = await logic.openPuzzle(page, 1, 13);
  await logic.fill(page, pz, pz.solution);
  await logic.checkBtn(page).click();
  await expect(logic.resultOf(page)).toContainText('Solved ✓');
  await expect(page.getByText(/unlocked/i)).toHaveCount(0);
  await expect.poll(() => logic.storedLogic(page, KEN.id)).toEqual({ unlocked: 2, stars: [3, 0, 0, 0] });
});

test('OPN-04: Code Quest: 5 đúng vẫn không hiện thì không hiện "unlocked"; tiến độ vẫn lưu', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  const s = await code.openSession(page, 1, 20);
  await code.playSession(page, s);
  await expect(code.resultOf(page)).toContainText('5 of 5 correct');
  await expect(page.getByText(/unlocked/i)).toHaveCount(0);
  await expect.poll(() => code.storedCode(page, KEN.id)).toEqual({ unlocked: 2, stars: [3, 0, 0, 0] });
});

test('OPN-04: STEM Reading: 4 đúng ở B1 vẫn không hiện thì không hiện "unlocked"; tiến độ vẫn lưu', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  const { passage } = await rdg.openReading(page, 'space', 1, 9);
  await rdg.playPassage(page, { passage });
  await expect(rdg.resultBox(page)).toContainText('4 of 4 correct');
  await expect(page.getByText(/unlocked/i)).toHaveCount(0);
  await expect.poll(async () => (await rdg.stored(page, KEN.id))?.topics?.space).toEqual({ unlocked: 2, stars: [3, 0, 0] });
});

test('OPN-05: dữ liệu cũ hoặc hỏng trong localStorage vẫn cho mọi tầng bấm được; sao theo dữ liệu đọc được, chủ đề khác không bị ảnh hưởng', async ({ page }) => {
  await mockApi(page, { loggedIn: true });
  await sci.seedProgress(page, KEN.id, { life: { unlocked: 2, stars: [3, 1, 0] }, body: { unlocked: 99, stars: [9, 9, 9, 9] } });
  await page.addInitScript((id) => {
    if (!localStorage.getItem(`kl_logic_${id}`)) localStorage.setItem(`kl_logic_${id}`, '{{không phải JSON');
    if (!localStorage.getItem(`kl_code_${id}`)) localStorage.setItem(`kl_code_${id}`, JSON.stringify({ unlocked: -5, stars: 'x' }));
    if (!localStorage.getItem(`kl_reading_${id}`)) localStorage.setItem(`kl_reading_${id}`, '[1,2,3]');
  }, KEN.id);

  await page.goto('/science');
  const life = page.getByTestId('topic-life');
  await expect(life).toBeVisible();
  await expect(life.getByRole('button', { name: SCI_BTN[1] })).toContainText(/(?<!\d)3 stars/);
  await expect(life.getByRole('button', { name: SCI_BTN[2] })).toContainText(/(?<!\d)1 star(?!s)/);
  for (const t of sci.TOPICS) for (const tier of [1, 2, 3, 4]) await expectOpen(page.getByTestId(`topic-${t}`).getByRole('button', { name: SCI_BTN[tier] }), `${t}/${tier}`);
  await expect(page.getByTestId('topic-body').getByRole('button', { name: SCI_BTN[1] })).toContainText(/(?<!\d)0 stars/); // dữ liệu hỏng: 0 sao
  await expect(page.getByTestId('topic-matter').getByRole('button', { name: SCI_BTN[1] })).toContainText(/(?<!\d)0 stars/);

  await page.goto('/logic');
  for (const n of [1, 2, 3, 4]) await expectOpen(logic.tierButton(page, n), `logic ${n}`);
  await page.goto('/code');
  for (const n of [1, 2, 3, 4]) await expectOpen(code.tierButton(page, n), `code ${n}`);
  await page.goto('/reading');
  await expect(page.getByTestId('topic-space')).toBeVisible();
  for (const t of rdg.TOPICS) for (const level of [1, 2, 3]) await expectOpen(page.getByTestId(`topic-${t}`).getByRole('button', { name: rdg.LEVEL_BTN[level] }), `${t}/B${level}`);
});
