// Dùng chung cho e2e Logic Lab (không phải file test).
//
// Hợp đồng giao diện mà các test dựa vào (ghi cả trong specs/logic-lab.md, mục "Quy ước cho test"):
// - `/logic?tier=<1-4>&seed=<số nguyên dương>`: bỏ qua màn chọn tầng, chơi generatePuzzle(tier, seed) (LGL-17).
// - Màn chọn tầng: 4 nút tên bắt đầu bằng "Tier 1", "Tier 2", "Tier 3", "Tier 4 · Expert" (EXP-32), kèm chữ "<S> star(s)"; tầng chưa mở có `disabled` và chữ "Locked".
// - Màn câu đố: `data-testid="logic-clues"` (mỗi manh mối một <li> đúng chữ `text`), `data-testid="logic-grid"` chứa các
//   `role="group"` tên "<Tên>, <loại>" (ví dụ "Mia, pet"), mỗi group chứa các <button> tên đúng chữ giá trị với `aria-pressed`.
//   Ô bị khóa do gợi ý: group có `aria-disabled="true"`. Nút "Check", "Hint", "Show answer", "Next puzzle", "Choose tier".
// - Vùng `aria-live` hiện "Not yet — N of M correct" sau lần kiểm chưa đúng. `data-testid="logic-result"` chứa "Solved ✓" và
//   "<S> stars" (hoặc "1 star") hoặc "Here is the answer.", và "Tier <N> unlocked" nếu mở tầng.
// - Tiến độ lưu ở localStorage khóa `kl_logic_<profileId>`, JSON { unlocked, stars: [s1, s2, s3, s4] } (bản cũ 3 sao vẫn đọc được).
// - Test biết lời giải bằng cách gọi generatePuzzle(tier, seed) của lib/game/logiclab.ts ngay trong Node (nhập động,
//   chỉ gọi sau khi trang đã hiện ra để test đỏ vì thiếu trang, không vì thiếu module).
import { expect } from './fixtures.js';

export const logicUrl = (tier, seed) => `/logic?tier=${tier}&seed=${seed}`;
export const puzzleOf = async (tier, seed) => (await import('../../lib/game/logiclab.ts')).generatePuzzle(tier, seed);

export const cluesOf = (page) => page.getByTestId('logic-clues');
export const gridOf = (page) => page.getByTestId('logic-grid');
export const resultOf = (page) => page.getByTestId('logic-result');
export const tierButton = (page, n) => page.getByRole('button', { name: new RegExp(`^Tier ${n}\\b`) });
export const btn = (page, name) => page.getByRole('button', { name, exact: true });
export const checkBtn = (page) => btn(page, 'Check');
export const hintBtn = (page) => btn(page, 'Hint');
export const showBtn = (page) => btn(page, 'Show answer');
export const cellOf = (page, pz, p, c) => gridOf(page).getByRole('group', { name: `${pz.people[p]}, ${pz.categories[c].key}`, exact: true });
export const valueBtn = (page, pz, p, c, v) => cellOf(page, pz, p, c).getByRole('button', { name: pz.categories[c].values[v], exact: true });
export const notYet = (page) => page.locator('[aria-live]').filter({ hasText: /Not yet/ });

// Khóa localStorage: khóa nút theo `disabled` hoặc `aria-disabled`.
export async function isLocked(loc) {
  return (await loc.isDisabled()) || (await loc.getAttribute('aria-disabled')) === 'true';
}
// "Tự khóa" hoặc ẩn đi đều được chấp nhận.
export async function goneOrLocked(loc) {
  return (await loc.count()) === 0 || (await isLocked(loc.first()));
}

// Chờ màn câu đố hiện ra: manh mối và ít nhất một nút giá trị đã hiện (luôn chờ trước khi đếm).
export async function waitPuzzle(page) {
  await expect(cluesOf(page)).toBeVisible();
  await expect(gridOf(page).getByRole('button').first()).toBeVisible();
}

export async function openPuzzle(page, tier, seed) {
  await page.goto(logicUrl(tier, seed));
  await waitPuzzle(page);
  return puzzleOf(tier, seed);
}

// Điền các ô theo `grid[c][p]` (chỉ số giá trị).
export async function fill(page, pz, grid, only) {
  for (let p = 0; p < pz.people.length; p++) {
    for (let c = 0; c < pz.categories.length; c++) {
      if (only && !only(p, c)) continue;
      await valueBtn(page, pz, p, c, grid[c][p]).click();
    }
  }
}

// Lưới mọi ô đều sai; lưới có k ô đầu (người trước, loại sau) đúng.
export const wrongGrid = (pz) => pz.solution.map((row) => row.map((v) => (v + 1) % pz.people.length));
export function gridWith(pz, k) {
  const g = wrongGrid(pz);
  let i = 0;
  for (let p = 0; p < pz.people.length; p++) for (let c = 0; c < pz.categories.length; c++) if (i++ < k) g[c][p] = pz.solution[c][p];
  return g;
}

// Đặt tiến độ Logic Lab trước khi mở trang (chỉ đặt nếu chưa có, để tải lại trang không ghi đè).
export async function seedLogic(page, id, progress) {
  await page.addInitScript(([key, value]) => { if (!localStorage.getItem(key)) localStorage.setItem(key, value); }, [`kl_logic_${id}`, JSON.stringify(progress)]);
}
export const storedLogic = (page, id) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? 'null'), `kl_logic_${id}`);
