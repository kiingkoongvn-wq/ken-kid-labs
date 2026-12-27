// STK-01..04, STK-06, STK-11: logic thuần của rương và sổ sticker (lib/game/stickers.ts) và kiểm nguồn.
import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync, readdirSync } from 'node:fs';

const mod = () => import('../../lib/game/stickers.ts');
const ROOT = new URL('../../', import.meta.url);
const read = (p) => readFileSync(new URL(p, ROOT), 'utf8');
const NAMES = ['Aquo', 'Fuwa', 'Mebu', 'Pip'];
const STAGES = { Aquo: ['Aquo', 'Rippo', 'Tsunamo'], Fuwa: ['Fuwa', 'Yurei', 'Phantomo'], Mebu: ['Mebu', 'Leafy', 'Sylvagon'], Pip: ['Pip', 'Voltowl', 'Thundra'] };

function fakeStorage(init = {}) {
  const m = new Map(Object.entries(init));
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => void m.set(k, String(v)), removeItem: (k) => void m.delete(k), dump: () => Object.fromEntries(m) };
}
const seq = (...vals) => {
  let i = 0;
  return () => vals[Math.min(i++, vals.length - 1)];
};

describe('STK-01: danh mục', () => {
  it('STK-01: 12 sticker theo NAMES rồi dạng, mã, tên, hiếm thường', async () => {
    const { CATALOG, isSticker } = await mod();
    expect(CATALOG).toHaveLength(12);
    const expected = NAMES.flatMap((n) => [1, 2, 3].map((s) => ({ id: `${n}-${s}`, name: STAGES[n][s - 1], character: n, stage: s, rarity: s === 3 ? 'rare' : 'common' })));
    expect(CATALOG).toEqual(expected);
    expect(CATALOG.filter((c) => c.rarity === 'rare')).toHaveLength(4);
    for (const c of CATALOG) expect(isSticker(c.id)).toBe(true);
    for (const bad of ['Aquo-4', 'Aquo-0', 'aquo-1', 'Mochi-1', '', null, undefined, 3, 'Aquo-1 ', '__proto__', 'constructor']) expect(isSticker(bad), String(bad)).toBe(false);
  });
});

describe('STK-02: câu khó có rương', () => {
  it('STK-02: science, logic, code từ tầng 3; reading từ B2; còn lại không', async () => {
    const { isChestHard } = await mod();
    for (const g of ['science', 'logic', 'code']) {
      expect(isChestHard(g, 2), `${g} 2`).toBe(false);
      expect(isChestHard(g, 3), `${g} 3`).toBe(true);
      expect(isChestHard(g, 4), `${g} 4`).toBe(true);
    }
    expect(isChestHard('reading', 1)).toBe(false);
    expect(isChestHard('reading', 2)).toBe(true);
    expect(isChestHard('reading', 3)).toBe(true);
    for (const g of ['math', 'memory', 'daily', 'chess', null, undefined, 7]) expect(isChestHard(g, 4), String(g)).toBe(false);
    for (const lv of ['3', NaN, 2.5, 3.5, null, undefined, Infinity, {}]) expect(isChestHard('science', lv), String(lv)).toBe(false);
  });
});

describe('STK-03: bốc thăm', () => {
  it('STK-03: rand đầu < 0,2 thì hiếm, ngược lại thường; rand thứ hai chọn đều trong nhóm', async () => {
    const { rollSticker, RARE_CHANCE, CATALOG } = await mod();
    expect(RARE_CHANCE).toBe(0.2);
    const rares = CATALOG.filter((c) => c.rarity === 'rare');
    const commons = CATALOG.filter((c) => c.rarity === 'common');
    expect(rollSticker(seq(0.19, 0)).id).toBe(rares[0].id);
    expect(rollSticker(seq(0.0, 0.99)).id).toBe(rares[3].id);
    expect(rollSticker(seq(0.2, 0)).id).toBe(commons[0].id);
    expect(rollSticker(seq(0.99, 0.99)).id).toBe(commons[7].id);
    expect(rollSticker(seq(0.5, 0.5)).id).toBe(commons[4].id);
    expect(rollSticker(seq(0.19, 0.26)).id).toBe(rares[1].id);
  });

  it('STK-03: rand ngoài [0,1) hoặc NaN coi như 0; cùng chuỗi thì cùng kết quả; phân bố đúng', async () => {
    const { rollSticker, CATALOG } = await mod();
    const rares = CATALOG.filter((c) => c.rarity === 'rare');
    for (const v of [NaN, -1, 5, Infinity, undefined, 'x']) expect(() => rollSticker(() => v), String(v)).not.toThrow();
    expect(rollSticker(() => NaN).id).toBe(rares[0].id);
    expect(rollSticker(seq(0.7, 0.3)).id).toBe(rollSticker(seq(0.7, 0.3)).id);
    // Bộ sinh giả ngẫu nhiên cố định (không dùng Math.random để test ổn định).
    let s = 12345;
    const rnd = () => ((s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296);
    const seen = new Map();
    let rare = 0;
    for (let i = 0; i < 10000; i++) {
      const c = rollSticker(rnd);
      seen.set(c.id, (seen.get(c.id) || 0) + 1);
      if (c.rarity === 'rare') rare++;
    }
    expect(rare / 10000).toBeGreaterThan(0.15);
    expect(rare / 10000).toBeLessThan(0.25);
    expect(seen.size).toBe(12);
  });
});

describe('STK-04: sưu tầm', () => {
  it('STK-04: khóa theo hồ sơ, đọc tolerant, ghi đúng khóa', async () => {
    const { loadStickers, saveStickers, stickerKey } = await mod();
    expect(stickerKey('abc')).toBe('kl_stickers_abc');
    const st = fakeStorage({ kl_stickers_a: JSON.stringify({ 'Aquo-1': 2, 'Pip-3': 1, 'Mochi-1': 4, 'Fuwa-2': 0, 'Mebu-1': 1000, 'Mebu-2': 1.5, 'Pip-1': '3', 'Aquo-2': -1 }) });
    expect(loadStickers(st, 'a')).toEqual({ 'Aquo-1': 2, 'Pip-3': 1 });
    expect(loadStickers(st, 'b')).toEqual({});
    for (const raw of ['{', 'null', '[]', '"x"', '123', '{"Aquo-1":null}']) expect(loadStickers(fakeStorage({ kl_stickers_a: raw }), 'a'), raw).toEqual({});
    expect(loadStickers({ getItem() { throw new Error('boom'); } }, 'a')).toEqual({});
    expect(loadStickers(null, 'a')).toEqual({});
    saveStickers(st, 'b', { 'Pip-2': 3 });
    expect(JSON.parse(st.dump().kl_stickers_b)).toEqual({ 'Pip-2': 3 });
    expect(loadStickers(st, 'a')).toEqual({ 'Aquo-1': 2, 'Pip-3': 1 }); // hồ sơ khác không đổi
    expect(() => saveStickers({ setItem() { throw new Error('full'); } }, 'a', {})).not.toThrow();
    expect(() => saveStickers(null, 'a', {})).not.toThrow();
  });

  it('STK-04: addSticker trả bản mới, isNew, tối đa 999, bỏ qua mã lạ', async () => {
    const { addSticker } = await mod();
    const a = {};
    const r1 = addSticker(a, 'Aquo-1');
    expect(r1).toEqual({ collection: { 'Aquo-1': 1 }, isNew: true, count: 1 });
    expect(a).toEqual({});
    const r2 = addSticker(r1.collection, 'Aquo-1');
    expect(r2).toEqual({ collection: { 'Aquo-1': 2 }, isNew: false, count: 2 });
    expect(r1.collection).toEqual({ 'Aquo-1': 1 });
    expect(addSticker({ 'Pip-3': 999 }, 'Pip-3').collection).toEqual({ 'Pip-3': 999 });
    const bad = addSticker({ 'Pip-3': 1 }, 'Mochi-9');
    expect(bad.collection).toEqual({ 'Pip-3': 1 });
    expect(bad.isNew).toBe(false);
  });
});

describe('STK-06, STK-11: kiểm nguồn', () => {
  it('STK-06: Chest dùng Web Audio có bảo vệ, không tệp âm thanh hay tải ngoài; tôn trọng giảm chuyển động', () => {
    const src = read('components/Chest.tsx');
    expect(src).toMatch(/play\('rare'\)|play\([^)]*'rare'/);
    // Sửa 12/2026 (SND-11): Web Audio nằm ở bộ phát tiếng dùng chung.
    const player = read('components/sound.tsx') + read('lib/game/sound.ts');
    expect(player).toMatch(/AudioContext/);
    expect(player).toMatch(/try\s*{/);
    expect(player).not.toMatch(/new Audio\(|<audio|\.mp3|\.wav\b|\.ogg|fetch\s*\(|XMLHttpRequest|https?:\/\//);
    expect(src).not.toMatch(/new Audio\(|<audio|\.mp3|\.wav|\.ogg|fetch\s*\(|XMLHttpRequest|https?:\/\//);
    expect(src).not.toMatch(/dangerouslySetInnerHTML|innerHTML|eval\(/);
    expect(src).toMatch(/role="status"/);
    expect(src).toMatch(/aria-hidden="true"/);
    const css = read('app/globals.css');
    expect(css).toMatch(/chest/);
    const reduced = css.split('prefers-reduced-motion').slice(1).join('\n');
    expect(reduced).toMatch(/chest/);
  });

  // Sửa 12/2026 (STK-15..17): sticker lưu cả trên máy chủ qua /api/stickers và migration 0009; phía trình duyệt vẫn không gọi
  // Supabase hay fetch trực tiếp (chỉ qua components/api.ts), không biến môi trường.
  it('STK-11: phía trình duyệt không gọi Supabase hay fetch trực tiếp; API sticker chỉ có ở /api/stickers; migration cuối là 0019', () => {
    expect(existsSync(new URL('app/api/stickers/route.ts', ROOT))).toBe(true);
    for (const f of ['lib/game/stickers.ts', 'components/Chest.tsx', 'components/StickerBook.tsx']) expect(read(f), f).not.toMatch(/fetch\s*\(|process\.env|supabase|sbJson/i);
    expect(readdirSync(new URL('supabase/migrations/', ROOT)).sort().at(-1)).toBe('0019_kid_levels.sql'); // Sửa 12/2026 (DAU-11, MHA-11, SAV-01, BTL-28, MAP-11, GGL-19, GGL-24)
  });
});
