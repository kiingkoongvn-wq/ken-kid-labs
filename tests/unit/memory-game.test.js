// MEM-03..10, MEM-15: logic thuần của Memory Match (lib/game/memory.ts).
//
// API mà test này yêu cầu (hợp đồng cho implementer; logic thuần, không đụng DOM):
//
//   THEMES: readonly ['planets', 'animals', 'body', 'weather', 'plants']
//   type Card = { pair: string /* id của cặp */, kind: 'picture' | 'text', label: string }
//     label: thẻ hình là emoji; thẻ chữ là word (tầng 1, 2) hoặc clue (tầng 3).
//   deal(theme, tier, seed) => { theme, tier, seed, cols, rows, cards: Card[] }
//     tầng 1: cols 3, rows 4 (6 cặp); tầng 2: cols 4, rows 4 (8 cặp); tầng 3: cols 4, rows 5 (10 cặp).
//   start(dealt) => GameState = { cards: Card[], status: ('down' | 'up' | 'matched')[], turns: number }
//   flip(state, index) => GameState      thuần, không sửa state cũ; lần lật bị bỏ qua thì trả state bằng state cũ
//   hide(state) => GameState             úp lại hai thẻ đang ngửa chưa ghép (không đổi số lượt)
//   isDone(state) => boolean
//   starsFor(turns, pairs) => 1 | 2 | 3
//   result(state, elapsedMs) => { turns, time_ms, stars } | null   (null khi chưa xong; time_ms tối đa 3600000)
//   nextTier({ tier, ones }, stars) => { tier, ones }   ones: số ván 1 sao liền nhau ngay trước đó (0 hoặc 1)
//   loadTier(storage, profileId, theme) => { tier, ones }        mặc định { tier: 1, ones: 0 }
//   saveTier(storage, profileId, theme, { tier, ones }) => void  một khóa localStorage mỗi bé: `kl_memory_<profileId>`,
//     giá trị JSON { <theme>: { tier, ones } }. Không bao giờ ném lỗi (bộ nhớ bị chặn thì bỏ qua).
//   toAttempt(dealt, result) => kết quả gửi /api/attempts theo MEM-15 (đúng 10 trường, không có hint_used).
import concepts from '../../content/memory-concepts.json';
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { THEMES, deal, start, flip, hide, isDone, starsFor, result, nextTier, loadTier, saveTier, toAttempt } from '../../lib/game/memory.ts';
import { FAKE_ENV, KID_ID, OTHER_ID, mockFetch, req } from '../helpers/fake.js';
import { handleAttempts } from '../../lib/server/progress.ts';
import { signKid } from '../../lib/server/profiles.ts';

const content = () => JSON.parse(readFileSync(new URL('../../content/memory.json', import.meta.url), 'utf8'));
const SIZE = { 1: { cols: 3, rows: 4, pairs: 6 }, 2: { cols: 4, rows: 4, pairs: 8 }, 3: { cols: 4, rows: 5, pairs: 10 } };

// Nhóm chỉ số thẻ theo cặp: [[i, j], …] theo thứ tự xuất hiện.
function groups(cards) {
  const m = new Map();
  cards.forEach((c, i) => m.set(c.pair, [...(m.get(c.pair) ?? []), i]));
  return [...m.values()];
}
// Chơi một ván: `misses` lượt lật nhầm (hai thẻ khác cặp) trước, rồi ghép đúng hết. Trả state cuối.
function play(d, misses = 0) {
  const g = groups(d.cards);
  let s = start(d);
  for (let k = 0; k < misses; k++) s = hide(flip(flip(s, g[0][0]), g[1][0]));
  for (const [i, j] of g) s = flip(flip(s, i), j);
  return s;
}
function memStorage(init = {}) {
  const m = new Map(Object.entries(init));
  return { map: m, getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
}

describe('chia thẻ', () => {
  it('MEM-03: đúng 5 chủ đề; lưới 3×4 / 4×4 / 4×5 theo tầng, cặp khác nhau, lấy từ đúng chủ đề, mỗi cặp một hình một chữ', () => {
    expect([...THEMES]).toEqual(['planets', 'animals', 'body', 'weather', 'plants']);
    const c = content();
    for (const theme of THEMES) {
      for (const tier of [1, 2, 3]) {
        // Sửa 12/2026 (MHA-19): animals mỗi tầng một bộ 8 cặp khái niệm, luôn là lưới 4×4.
        const ids = new Set((theme === 'animals' ? concepts[tier] : c[theme]).map((p) => p.id));
        for (const seed of [1, 7, 12345]) {
          const d = deal(theme, tier, seed);
          const { cols, rows, pairs } = SIZE[theme === 'animals' ? 2 : tier];
          expect({ cols: d.cols, rows: d.rows }, `${theme} tầng ${tier}`).toEqual({ cols, rows });
          expect(d.cards).toHaveLength(pairs * 2);
          const g = groups(d.cards);
          expect(g).toHaveLength(pairs);
          for (const [i, j, ...rest] of g) {
            expect(rest).toEqual([]);
            expect([d.cards[i].kind, d.cards[j].kind].sort()).toEqual(['picture', 'text']);
            expect(ids.has(d.cards[i].pair), d.cards[i].pair).toBe(true);
          }
        }
      }
    }
  });

  it('MEM-04: cùng theme, tier, seed thì cùng bố cục; seed 1–50 ở tầng 2 cho ít nhất 40 thứ tự khác nhau', () => {
    expect(deal('animals', 2, 99)).toEqual(deal('animals', 2, 99));
    expect(deal('plants', 3, 5)).toEqual(deal('plants', 3, 5));
    const orders = new Set(Array.from({ length: 50 }, (_, i) => deal('planets', 2, i + 1).cards.map((c) => `${c.kind}:${c.pair}`).join(',')));
    expect(orders.size).toBeGreaterThanOrEqual(40);
  });

  it('MEM-05: tầng 1, 2 thẻ chữ hiện word; tầng 3 thẻ chữ hiện clue; thẻ hình luôn hiện emoji', () => {
    const c = content();
    for (const theme of THEMES) {
      for (const tier of [1, 2, 3]) {
        const byId = Object.fromEntries((theme === 'animals' ? concepts[tier] : c[theme]).map((p) => [p.id, p])); // MHA-19
        for (const card of deal(theme, tier, 3).cards) {
          const p = byId[card.pair];
          if (card.kind === 'picture') expect(card.label).toBe(p.emoji);
          else expect(card.label, `${theme} tầng ${tier}`).toBe(tier === 3 ? p.clue : p.word);
        }
      }
    }
  });
});

describe('luật lật thẻ', () => {
  const d = deal('planets', 1, 7);
  const g = groups(d.cards);

  it('MEM-06: đang có 2 thẻ ngửa chưa ghép thì lật thêm bị bỏ qua cho tới khi úp lại', () => {
    const s2 = flip(flip(start(d), g[0][0]), g[1][0]); // hai thẻ khác cặp
    const before = structuredClone(s2);
    expect(flip(s2, g[2][0])).toEqual(before);
    expect(s2).toEqual(before); // flip không sửa state cũ
    const s3 = hide(s2);
    expect(flip(s3, g[2][0]).status[g[2][0]]).toBe('up');
  });

  it('MEM-06: lật thẻ đang ngửa hoặc thẻ đã ghép bị bỏ qua', () => {
    const s1 = flip(start(d), g[0][0]);
    const b1 = structuredClone(s1);
    expect(flip(s1, g[0][0])).toEqual(b1);
    const sm = flip(flip(start(d), g[1][0]), g[1][1]); // ghép xong cặp 2
    const bm = structuredClone(sm);
    expect(flip(sm, g[1][0])).toEqual(bm);
    expect(flip(sm, g[1][1])).toEqual(bm);
  });

  it('MEM-07: lật thẻ thứ hai thì tăng 1 lượt; cùng cặp thì cả hai thành đã ghép', () => {
    const s0 = start(d);
    expect(s0.turns).toBe(0);
    expect(s0.status.every((x) => x === 'down')).toBe(true);
    const s1 = flip(s0, g[0][0]);
    expect(s1.turns).toBe(0);
    expect(s1.status[g[0][0]]).toBe('up');
    const s2 = flip(s1, g[0][1]);
    expect(s2.turns).toBe(1);
    expect(s2.status[g[0][0]]).toBe('matched');
    expect(s2.status[g[0][1]]).toBe('matched');
  });

  it('MEM-07: khác cặp thì sau khi úp lại cả hai về úp, số lượt giữ nguyên', () => {
    const s2 = flip(flip(start(d), g[0][0]), g[1][1]);
    expect(s2.turns).toBe(1);
    expect([s2.status[g[0][0]], s2.status[g[1][1]]]).toEqual(['up', 'up']);
    const s3 = hide(s2);
    expect(s3.turns).toBe(1);
    expect(s3.status.every((x) => x === 'down')).toBe(true);
  });
});

describe('kết thúc ván và tính sao', () => {
  it('MEM-08: bảng sao theo số lượt: ≤ cặp + 2 → 3, ≤ 2 × cặp → 2, còn lại 1', () => {
    expect([8, 9, 12, 13].map((t) => starsFor(t, 6))).toEqual([3, 2, 2, 1]);
    expect([6, 7].map((t) => starsFor(t, 6))).toEqual([3, 3]);
    expect([12, 13, 20, 21].map((t) => starsFor(t, 10))).toEqual([3, 2, 2, 1]);
  });

  it('MEM-08: ván 6 cặp chơi 8 / 9 / 12 / 13 lượt cho 3 / 2 / 2 / 1 sao; chưa xong thì không có kết quả', () => {
    const d = deal('weather', 1, 11);
    const g = groups(d.cards);
    const partial = flip(flip(start(d), g[0][0]), g[0][1]);
    expect(isDone(partial)).toBe(false);
    expect(result(partial, 1000)).toBeNull();
    const cases = [[2, 8, 3], [3, 9, 2], [6, 12, 2], [7, 13, 1]];
    for (const [misses, turns, stars] of cases) {
      const s = play(d, misses);
      expect(isDone(s)).toBe(true);
      expect(result(s, 61234)).toEqual({ turns, time_ms: 61234, stars });
    }
  });

  it('MEM-08: time_ms tối đa 3600000', () => {
    expect(result(play(deal('body', 1, 2)), 5_000_000).time_ms).toBe(3600000);
  });
});

describe('đổi tầng theo chủ đề', () => {
  it('MEM-09: ván 3 sao thì lên tầng (tối đa 3)', () => {
    expect(nextTier({ tier: 1, ones: 0 }, 3)).toEqual({ tier: 2, ones: 0 });
    expect(nextTier({ tier: 2, ones: 1 }, 3)).toEqual({ tier: 3, ones: 0 });
    expect(nextTier({ tier: 3, ones: 0 }, 3)).toEqual({ tier: 3, ones: 0 });
  });

  it('MEM-09: hai ván 1 sao liền nhau thì xuống tầng (tối thiểu 1); ván 2 sao ngắt chuỗi', () => {
    expect(nextTier({ tier: 2, ones: 0 }, 1)).toEqual({ tier: 2, ones: 1 });
    expect(nextTier({ tier: 2, ones: 1 }, 1)).toEqual({ tier: 1, ones: 0 });
    expect(nextTier({ tier: 1, ones: 1 }, 1)).toEqual({ tier: 1, ones: 0 });
    expect(nextTier({ tier: 3, ones: 1 }, 2)).toEqual({ tier: 3, ones: 0 });
    // 1 sao, 2 sao, 1 sao: không xuống tầng.
    let lv = { tier: 3, ones: 0 };
    for (const s of [1, 2, 1]) lv = nextTier(lv, s);
    expect(lv.tier).toBe(3);
  });

  it('MEM-10: tầng lưu theo hồ sơ và theo chủ đề trong một khóa kl_memory_<profileId>', () => {
    const st = memStorage();
    expect(loadTier(st, KID_ID, 'planets')).toEqual({ tier: 1, ones: 0 });
    saveTier(st, KID_ID, 'planets', { tier: 2, ones: 1 });
    expect(loadTier(st, KID_ID, 'planets')).toEqual({ tier: 2, ones: 1 });
    expect(loadTier(st, KID_ID, 'animals')).toEqual({ tier: 1, ones: 0 });
    expect(loadTier(st, OTHER_ID, 'planets')).toEqual({ tier: 1, ones: 0 });
    saveTier(st, KID_ID, 'animals', { tier: 3, ones: 0 });
    expect(loadTier(st, KID_ID, 'planets')).toEqual({ tier: 2, ones: 1 });
    expect([...st.map.keys()]).toEqual([`kl_memory_${KID_ID}`]);
    expect(JSON.parse(st.map.get(`kl_memory_${KID_ID}`))).toEqual({ planets: { tier: 2, ones: 1 }, animals: { tier: 3, ones: 0 } });
  });

  it('MEM-10: giá trị lưu hỏng hoặc ngoài 1–3 thì dùng tầng 1; bộ nhớ bị chặn thì không ném lỗi', () => {
    const key = `kl_memory_${KID_ID}`;
    for (const raw of ['not json', '[]', 'null', '{"planets":{"tier":7,"ones":0}}', '{"planets":{"tier":0}}', '{"planets":{"tier":"2"}}', '{"planets":{"tier":2.5}}', '{"planets":"<script>"}']) {
      expect(loadTier(memStorage({ [key]: raw }), KID_ID, 'planets').tier, raw).toBe(1);
    }
    const blocked = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); }, removeItem: () => {} };
    expect(loadTier(blocked, KID_ID, 'planets')).toEqual({ tier: 1, ones: 0 });
    expect(() => saveTier(blocked, KID_ID, 'planets', { tier: 2, ones: 0 })).not.toThrow();
  });
});

describe('kết quả gửi đi', () => {
  it('MEM-15: một kết quả đúng 10 trường: game memory, skill memory.<theme>, template memory.pairs, answer là số lượt', () => {
    const d = deal('planets', 1, 7);
    const s = play(d, 3); // 9 lượt, 2 sao
    const a = toAttempt(d, result(s, 45000));
    expect(a).toEqual({
      game: 'memory',
      skill: 'memory.planets',
      template: 'memory.pairs',
      tier: 1,
      params: { pairs: 6, turns: 9, stars: 2 },
      answer: '9',
      correct: true,
      error_code: null,
      step: null,
      time_ms: 45000,
    });
    const one = toAttempt(d, result(play(d, 7), 3_900_000));
    expect(one).toMatchObject({ correct: false, answer: '13', params: { pairs: 6, turns: 13, stars: 1 }, time_ms: 3600000 });
    // Không có chữ của thẻ hay tầng lưu trên máy ngoài trường tier.
    const text = JSON.stringify([a, one]);
    const words = content().planets.flatMap((p) => [p.word, p.clue, p.fact]);
    expect(words.filter((w) => text.includes(w))).toEqual([]);
    expect(text).not.toMatch(/ones|profile/);
  });

  it('MEM-15: kết quả Memory Match hợp lệ theo PRG-02 (API nhận 200)', async () => {
    mockFetch((url, init) => (init.method === 'POST' ? new Response(null, { status: 201 }) : new Response('[]', { status: 200 })));
    const d = deal('animals', 3, 4);
    const attempts = [toAttempt(d, result(play(d, 0), 30000)), toAttempt(d, result(play(d, 15), 600000))];
    const cookie = `kl_kid=${await signKid(FAKE_ENV, KID_ID)}`;
    const res = await handleAttempts(req('/api/attempts', { method: 'POST', body: { attempts }, cookie }), FAKE_ENV);
    expect(res.status).toBe(200);
  });
});
