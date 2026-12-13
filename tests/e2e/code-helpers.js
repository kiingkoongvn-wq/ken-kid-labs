// Dùng chung cho e2e Code Quest (không phải file test).
//
// Hợp đồng giao diện mà các test dựa vào (ghi cả trong specs/code-quest.md, mục "Quy ước cho test"):
// - `/code?tier=<1-4>&seed=<số nguyên dương>`: bỏ qua màn chọn tầng, chơi phiên 5 câu với base = seed (CQ-17).
// - Màn chọn tầng: 3 nút tên bắt đầu bằng "Tier 1 · Basic", "Tier 2 · Loop", "Tier 3 · Condition", kèm "<S> star(s)"; tầng chưa mở
//   có `disabled` và chữ "Locked".
// - Màn câu hỏi: "Question N of 5", "Where does the robot end up?", `data-testid="code-program"` (chữ đơn cách, đúng các dòng
//   renderProgram, không nút/ô nhập bên trong), dòng khái niệm "Loop · 繰り返し" (tầng 2) / "Condition · 条件分岐" (tầng 3).
// - Lưới `data-testid="code-grid"`: size × size <button> tên "Row R, column C" (từ 1), thêm ", robot start, facing <hướng>" ở ô xuất phát,
//   ", wall" ở ô tường (`aria-disabled="true"`, hiện ■); chọn một ô thì `aria-pressed="true"`. Hướng: north ▲, east ►, south ▼, west ◄.
// - "Check" (disabled tới khi chọn ô); vùng `aria-live` hiện "Correct ✓" hoặc "Not quite ✗" và "The robot ends at row R, column C, facing <hướng>.";
//   ô đúng có ✓, ô bé chọn sai có ✗ trong chữ; nút "Next" (câu cuối "Finish").
// - `data-testid="code-trace"` có nút "Step" (không đổi tên, disabled ở bước cuối), "Step k of K", dòng lệnh, "row R, column C, facing <hướng>", "Done".
// - `data-testid="code-result"` có "<C> of 5 correct", "<S> stars", "Tier <N> unlocked"; nút "Choose tier", "Play again".
// - Tiến độ ở localStorage khóa `kl_code_<profileId>`, JSON { unlocked, stars: [s1, s2, s3, s4] } (bản cũ 3 sao vẫn đọc được).
// - Test biết ô đúng bằng cách gọi generateProgram/run/sessionSeeds của lib/game/codequest.ts ngay trong Node (nhập động,
//   chỉ gọi sau khi trang đã hiện ra).
import { expect } from './fixtures.js';

export const codeUrl = (tier, seed) => `/code?tier=${tier}&seed=${seed}`;
export const TIER_NAME = { 1: /^Tier 1 · Basic/, 2: /^Tier 2 · Loop/, 3: /^Tier 3 · Condition/, 4: /^Tier 4 · Expert/ }; // tầng 4 thêm ở giai đoạn Expert (EXP-33)
export const DIR_WORD = { N: 'north', E: 'east', S: 'south', W: 'west' };
export const DIR_ARROW = { N: '▲', E: '►', S: '▼', W: '◄' };

// Toàn bộ phiên: [{ puzzle, result }] cho 5 câu (dùng chính mã của sản phẩm, đã được unit test đối chiếu với trình thông dịch độc lập).
export async function sessionOf(tier, base) {
  const m = await import('../../lib/game/codequest.ts');
  return m.sessionSeeds(base).map((seed) => {
    const puzzle = m.generateProgram(tier, seed);
    return { puzzle, result: m.run(puzzle.program, puzzle.start, { size: puzzle.size, walls: puzzle.walls }), lines: m.renderProgram(puzzle.program) };
  });
}

export const programOf = (page) => page.getByTestId('code-program');
export const gridOf = (page) => page.getByTestId('code-grid');
export const traceOf = (page) => page.getByTestId('code-trace');
export const resultOf = (page) => page.getByTestId('code-result');
export const btn = (page, name) => page.getByRole('button', { name, exact: true });
export const tierButton = (page, n) => page.getByRole('button', { name: TIER_NAME[n] });
export const checkBtn = (page) => btn(page, 'Check');
export const header = (page, n) => page.getByText(new RegExp(`\\bQuestion ${n} of 5\\b`));
export const feedbackLive = (page) => page.locator('[aria-live]').filter({ hasText: /Correct ✓|Not quite ✗/ });
// Ô (x, y) đếm từ 0: tên bắt đầu bằng "Row R, column C" rồi hết hoặc dấu phẩy.
export const cellAt = (page, x, y) => gridOf(page).getByRole('button', { name: new RegExp(`^Row ${y + 1}, column ${x + 1}(,|$)`) });

export async function isLocked(loc) {
  return (await loc.isDisabled()) || (await loc.getAttribute('aria-disabled')) === 'true';
}

// Chờ câu n hiện ra: tiêu đề, chương trình và ô lưới đầu tiên (luôn chờ trước khi đếm).
export async function waitQuestion(page, n) {
  await expect(header(page, n)).toBeVisible();
  await expect(programOf(page)).toBeVisible();
  await expect(gridOf(page).getByRole('button').first()).toBeVisible();
}

export async function openSession(page, tier, base) {
  await page.goto(codeUrl(tier, base));
  await waitQuestion(page, 1);
  return sessionOf(tier, base);
}

// Chơi hết phiên. `right(i)` cho biết câu thứ i (từ 0) trả lời đúng hay sai (sai = chọn ô xuất phát, luôn hợp lệ và khác ô cuối).
// Hooks tùy chọn: before({ n, q }), afterCheck({ n, q, ok }). Trả log [{ x, y, ok }].
export async function playSession(page, session, { right = () => true, before, afterCheck } = {}) {
  const log = [];
  for (let i = 0; i < 5; i++) {
    const q = session[i];
    await waitQuestion(page, i + 1);
    if (before) await before({ n: i + 1, q });
    const ok = right(i);
    const cell = ok ? q.result.final : q.puzzle.start;
    await cellAt(page, cell.x, cell.y).click();
    await checkBtn(page).click();
    await expect(feedbackLive(page)).toContainText(ok ? 'Correct ✓' : 'Not quite ✗');
    log.push({ x: cell.x, y: cell.y, ok });
    if (afterCheck) await afterCheck({ n: i + 1, q, ok });
    await btn(page, i === 4 ? 'Finish' : 'Next').click();
  }
  return log;
}

export async function seedCode(page, id, progress) {
  await page.addInitScript(([key, value]) => { if (!localStorage.getItem(key)) localStorage.setItem(key, value); }, [`kl_code_${id}`, JSON.stringify(progress)]);
}
export const storedCode = (page, id) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? 'null'), `kl_code_${id}`);
