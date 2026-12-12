// Dùng chung cho e2e Memory Match (không phải file test).
//
// Hợp đồng giao diện mà các test dựa vào (ghi cả trong specs/memory-match.md, mục "Quy ước cho test"):
// - `/memory?theme=<theme>&tier=<1-3>&seed=<số nguyên dương>`: bỏ qua màn chọn chủ đề, chia ván deal(theme, tier, seed).
//   `tier` chỉ dùng cho ván đó (không ghi đè tầng đã lưu); thiếu `tier` thì dùng tầng đã lưu; thiếu `seed` thì ngẫu nhiên.
// - Lưới thẻ có `data-testid="memory-grid"`, mỗi thẻ là một `<button>` trong lưới theo thứ tự Card 1, 2, …
// - Hai thẻ ngửa khác cặp tự úp lại sau một khoảng ngắn (≤ 2 giây), không cần bấm gì.
// - Nút tắt tiếng tên "Mute", có `aria-pressed` ("false" lúc đầu: mặc định có tiếng; không nhớ qua lần mở trang).
// - Kết thúc ván hiện "<N> turns" và "<S> stars" (hoặc "1 star").
// - Tầng lưu trong localStorage khóa `kl_memory_<profileId>`, giá trị JSON { <theme>: { tier, ones } }.
import { readFileSync } from 'node:fs';
import { expect } from './fixtures.js';

export const content = () => JSON.parse(readFileSync(new URL('../../content/memory.json', import.meta.url), 'utf8'));

export const cardsOf = (page) => page.getByTestId('memory-grid').getByRole('button');

// Tên truy cập do trình duyệt tính (Playwright aria snapshot), không phụ thuộc cách code đặt tên.
export async function accName(loc) {
  const snap = (await loc.ariaSnapshot()).trim();
  const m = /^- button "((?:[^"\\]|\\.)*)"/.exec(snap);
  if (m) return JSON.parse(`"${m[1]}"`);
  return (await loc.getAttribute('aria-label')) ?? (await loc.innerText()).trim();
}

const HIDDEN = /^Card \d+, hidden$/;

// Giả lập speechSynthesis để ghi lại các câu được đọc ({ text, lang }) vào window.__spoken.
export async function recordSpeech(page) {
  await page.addInitScript(() => {
    window.__spoken = [];
    class FakeUtterance {
      constructor(text = '') {
        this.text = text;
        this.lang = '';
        this.rate = 1;
        this.pitch = 1;
        this.volume = 1;
        this.voice = null;
      }
      addEventListener() {}
      removeEventListener() {}
    }
    window.SpeechSynthesisUtterance = FakeUtterance;
    const synth = {
      speaking: false,
      pending: false,
      paused: false,
      speak: (u) => window.__spoken.push({ text: u.text, lang: u.lang }),
      cancel() {},
      pause() {},
      resume() {},
      getVoices: () => [],
      addEventListener() {},
      removeEventListener() {},
    };
    Object.defineProperty(window, 'speechSynthesis', { configurable: true, get: () => synth });
  });
}
export const spoken = (page) => page.evaluate(() => window.__spoken);

// Trình duyệt không có speechSynthesis.
export async function noSpeech(page) {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'speechSynthesis', { configurable: true, get: () => undefined });
    Object.defineProperty(window, 'SpeechSynthesisUtterance', { configurable: true, get: () => undefined });
  });
}

// Chơi hết ván như một người nhớ tốt: lật lần lượt, nhớ tên mọi thẻ đã thấy, ghép ngay khi biết cặp.
// keyOf(name) đưa tên thẻ về khóa chung của cặp ("Picture: Mars" và "Mars" cùng khóa "Mars").
// onMatch(key) chạy sau mỗi cặp ghép xong (trừ cặp cuối, vì màn kết thúc có thể thay lưới).
export async function playAll(page, { keyOf = (n) => n.replace(/^Picture: /, ''), onMatch } = {}) {
  const cards = cardsOf(page);
  // Chờ lưới thẻ hiện ra: count() không tự chờ phần tử.
  await expect(cards.first()).toBeVisible();
  const n = await cards.count();
  expect(n).toBeGreaterThan(0);
  const known = new Map();
  const done = new Set();
  const keys = [];
  let turns = 0;
  // Thẻ đã ghép từ trước (ví dụ test tự lật bằng bàn phím) thì bỏ qua: Playwright không bấm phần tử aria-disabled.
  for (let i = 0; i < n; i++) if ((await cards.nth(i).getAttribute('aria-disabled')) === 'true') done.add(i);

  const flip = async (i) => {
    const last = done.size >= n - 2;
    await cards.nth(i).click();
    if (last) return known.get(i);
    await expect(cards.nth(i)).not.toHaveAccessibleName(HIDDEN);
    const k = keyOf(await accName(cards.nth(i)));
    known.set(i, k);
    return k;
  };
  const partner = (i) => [...known].find(([j, k]) => j !== i && !done.has(j) && k === known.get(i))?.[0];
  const matched = async (i, j) => {
    const last = done.size >= n - 2;
    done.add(i);
    done.add(j);
    keys.push(known.get(i));
    if (last) return;
    await expect(cards.nth(i)).toHaveAttribute('aria-disabled', 'true');
    await expect(cards.nth(j)).toHaveAttribute('aria-disabled', 'true');
    if (onMatch) await onMatch(known.get(i));
  };
  const waitHidden = async (...idx) => {
    for (const i of idx) await expect(cards.nth(i)).toHaveAccessibleName(HIDDEN, { timeout: 5000 });
  };

  while (done.size < n) {
    // Hai thẻ cuối chắc chắn là một cặp.
    const rest = Array.from({ length: n }, (_, i) => i).filter((i) => !done.has(i));
    if (rest.length === 2) {
      await flip(rest[0]);
      await flip(rest[1]);
      turns++;
      await matched(rest[0], rest[1]);
      continue;
    }
    // Đã biết đủ một cặp thì ghép luôn.
    const knownPair = [...known.keys()].filter((i) => !done.has(i)).map((i) => [i, partner(i)]).find(([, j]) => j !== undefined);
    if (knownPair) {
      await flip(knownPair[0]);
      await flip(knownPair[1]);
      turns++;
      await matched(knownPair[0], knownPair[1]);
      continue;
    }
    const unknown = Array.from({ length: n }, (_, i) => i).filter((i) => !known.has(i) && !done.has(i));
    const i = unknown[0];
    await flip(i);
    const j0 = partner(i);
    if (j0 !== undefined) {
      await flip(j0);
      turns++;
      await matched(i, j0);
      continue;
    }
    const j = unknown[1];
    const kj = await flip(j);
    turns++;
    if (kj === known.get(i)) {
      await matched(i, j);
      continue;
    }
    await waitHidden(i, j);
  }
  return { turns, keys, pairs: n / 2 };
}

export const starsFor = (turns, pairs) => (turns <= pairs + 2 ? 3 : turns <= 2 * pairs ? 2 : 1);
