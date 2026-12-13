// EXP-01..04: lib/game/tiers.ts mở rộng từ 3 lên 4 tầng (Logic Lab, Code Quest), vẫn đọc được bản ghi cũ 3 sao.
//
// Hợp đồng cho implementer (giữ tên hàm, đổi kiểu):
//   type Tier = 1 | 2 | 3 | 4
//   type TierProgress = { unlocked: Tier; stars: [number, number, number, number] }
//   freshTiers() => { unlocked: 1, stars: [0, 0, 0, 0] }
//   loadTiers(storage, key)  chấp nhận `stars` 3 số (đệm số thứ tư = 0) hoặc 4 số; mọi chỗ khác hỏng thì freshTiers() cả bản ghi;
//                            chỉ đọc, không ghi gì
//   saveTiers(storage, key, progress)  ghi đúng một chuỗi JSON { unlocked, stars } (chỉ hai trường)
//   bumpTiers(progress, tier, stars, opens)  tối đa 4; sao ở stars[tier - 1]; không sửa progress truyền vào
import { describe, it, expect, vi } from 'vitest';
import { freshTiers, loadTiers, saveTiers, bumpTiers } from '../../lib/game/tiers.ts';

const KEY = 'kl_test_tiers';
const memStorage = (init = {}) => {
  const m = new Map(Object.entries(init));
  return { map: m, getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)) };
};
const withRaw = (raw) => memStorage({ [KEY]: raw });
const load = (v) => loadTiers(withRaw(typeof v === 'string' ? v : JSON.stringify(v)), KEY);
const DFLT = { unlocked: 1, stars: [0, 0, 0, 0] };

describe('tiers.ts: đọc bản ghi', () => {
  it('EXP-01: freshTiers là tầng 1 và bốn số sao 0', () => {
    expect(freshTiers()).toEqual(DFLT);
    expect(freshTiers().stars).toHaveLength(4);
  });

  it('EXP-01: bản ghi 4 sao hợp lệ (unlocked 1–4, mỗi sao 0–3) được trả đúng giá trị đó', () => {
    for (let u = 1; u <= 4; u++) {
      for (const stars of [[0, 0, 0, 0], [3, 3, 3, 3], [1, 2, 3, 0], [0, 0, 0, 3], [2, 0, 1, 2]]) {
        expect(load({ unlocked: u, stars }), `unlocked ${u} stars ${stars}`).toEqual({ unlocked: u, stars });
      }
    }
  });

  it('EXP-01: bản ghi cũ 3 sao giữ ba số đầu, thêm số thứ tư là 0, giữ unlocked', () => {
    expect(load({ unlocked: 3, stars: [3, 2, 1] })).toEqual({ unlocked: 3, stars: [3, 2, 1, 0] });
    expect(load({ unlocked: 1, stars: [0, 0, 0] })).toEqual({ unlocked: 1, stars: [0, 0, 0, 0] });
    expect(load({ unlocked: 2, stars: [3, 0, 0] })).toEqual({ unlocked: 2, stars: [3, 0, 0, 0] });
  });

  it('EXP-01: việc đọc không ghi gì vào bộ nhớ', () => {
    const st = memStorage({ [KEY]: JSON.stringify({ unlocked: 3, stars: [3, 2, 1] }) });
    const spy = vi.spyOn(st, 'setItem');
    loadTiers(st, KEY);
    expect(spy).not.toHaveBeenCalled();
    expect(st.map.get(KEY)).toBe(JSON.stringify({ unlocked: 3, stars: [3, 2, 1] }));
    expect(st.map.size).toBe(1);
  });

  it('EXP-02: không có khóa, chuỗi rỗng, không phải JSON, hay JSON không phải object thì trả freshTiers, không ném lỗi', () => {
    expect(loadTiers(memStorage(), KEY)).toEqual(DFLT);
    for (const raw of ['', 'not json{', '{', 'undefined', 'null', '123', '"x"', 'true', '[]', '[1,2,3,4]', '[{"unlocked":2,"stars":[0,0,0,0]}]']) {
      expect(load(raw), JSON.stringify(raw)).toEqual(DFLT);
    }
  });

  it('EXP-02: unlocked thiếu, 0, 5, 2.5, "3", null thì cả bản ghi dùng mặc định (kể cả khi stars hợp lệ)', () => {
    for (const unlocked of [undefined, 0, 5, 2.5, '3', null, -1, NaN, true, [], {}]) {
      for (const stars of [[3, 2, 1, 0], [3, 2, 1]]) {
        expect(load({ unlocked, stars }), `unlocked ${String(unlocked)} stars ${stars.length}`).toEqual(DFLT);
      }
    }
    expect(load({ stars: [1, 1, 1, 1] })).toEqual(DFLT);
  });

  it('EXP-02: stars thiếu, không phải mảng, hay có 0, 1, 2, 5 phần tử thì dùng mặc định cả bản ghi (không giữ unlocked hợp lệ)', () => {
    for (const stars of [undefined, null, 'abc', 123, {}, { 0: 1, 1: 1, 2: 1, 3: 1, length: 4 }, [], [1], [1, 2], [0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0]]) {
      expect(load({ unlocked: 3, stars }), `stars ${JSON.stringify(stars)}`).toEqual(DFLT);
    }
    expect(load({ unlocked: 3 })).toEqual(DFLT);
  });

  it('EXP-02: một sao là −1, 4, 1.5, "2", null hay NaN thì dùng mặc định (cả bản ghi 3 sao và 4 sao)', () => {
    for (const bad of [-1, 4, 1.5, '2', null, 99, Infinity, true]) {
      for (let at = 0; at < 4; at++) {
        const stars4 = [1, 2, 3, 0];
        stars4[at] = bad;
        expect(load({ unlocked: 3, stars: stars4 }), `4 sao: ${String(bad)} ở ${at}`).toEqual(DFLT);
        if (at < 3) {
          const stars3 = [1, 2, 3];
          stars3[at] = bad;
          expect(load({ unlocked: 3, stars: stars3 }), `3 sao: ${String(bad)} ở ${at}`).toEqual(DFLT);
        }
      }
    }
    // NaN không biểu diễn được trong JSON hợp lệ: chuỗi thô có NaN là không phải JSON.
    expect(load('{"unlocked":2,"stars":[0,NaN,0,0]}')).toEqual(DFLT);
  });

  it('EXP-02: getItem ném lỗi thì trả freshTiers, không ném ra ngoài', () => {
    const blocked = { getItem: () => { throw new Error('SecurityError'); }, setItem: () => {} };
    expect(() => loadTiers(blocked, KEY)).not.toThrow();
    expect(loadTiers(blocked, KEY)).toEqual(DFLT);
  });
});

describe('tiers.ts: ghi bản ghi', () => {
  it('EXP-03: saveTiers ghi đúng một chuỗi JSON chỉ có hai trường unlocked và stars (bốn số)', () => {
    const st = memStorage();
    const spy = vi.spyOn(st, 'setItem');
    saveTiers(st, KEY, { unlocked: 4, stars: [3, 2, 1, 2] });
    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy.mock.calls[0][0]).toBe(KEY);
    expect(typeof spy.mock.calls[0][1]).toBe('string');
    const raw = JSON.parse(spy.mock.calls[0][1]);
    expect(raw).toEqual({ unlocked: 4, stars: [3, 2, 1, 2] });
    expect(Object.keys(raw).sort()).toEqual(['stars', 'unlocked']);
    expect(raw.stars).toHaveLength(4);
    // Không ghi thêm trường lạ dù đối tượng truyền vào có thêm.
    saveTiers(st, KEY, { unlocked: 2, stars: [1, 0, 0, 0], name: 'Ken', extra: 1 });
    expect(Object.keys(JSON.parse(st.map.get(KEY))).sort()).toEqual(['stars', 'unlocked']);
  });

  it('EXP-03: setItem ném lỗi thì bỏ qua, không ném ra ngoài', () => {
    const throwing = { getItem: () => null, setItem: () => { throw new Error('QuotaExceededError'); } };
    expect(() => saveTiers(throwing, KEY, { unlocked: 2, stars: [1, 0, 0, 0] })).not.toThrow();
  });

  it('EXP-03: loadTiers sau saveTiers trả lại đúng giá trị đã lưu', () => {
    for (const p of [DFLT, { unlocked: 2, stars: [3, 0, 0, 0] }, { unlocked: 4, stars: [3, 3, 3, 3] }, { unlocked: 4, stars: [0, 0, 0, 1] }]) {
      const st = memStorage();
      saveTiers(st, KEY, p);
      expect(loadTiers(st, KEY)).toEqual(p);
    }
  });

  it('EXP-03: bản ghi cũ 3 sao đọc rồi lưu lại thì thành 4 sao, sao thứ tư 0, ba sao đầu không đổi', () => {
    const st = memStorage({ [KEY]: JSON.stringify({ unlocked: 3, stars: [3, 2, 1] }) });
    saveTiers(st, KEY, loadTiers(st, KEY));
    expect(JSON.parse(st.map.get(KEY))).toEqual({ unlocked: 3, stars: [3, 2, 1, 0] });
  });
});

describe('tiers.ts: bumpTiers', () => {
  it('EXP-04: ở tầng 3 đang là tầng cao nhất đã mở và opens đúng thì unlocked thành 4; ở tầng 4 thì vẫn 4', () => {
    expect(bumpTiers({ unlocked: 3, stars: [3, 2, 1, 0] }, 3, 2, true)).toEqual({ unlocked: 4, stars: [3, 2, 2, 0] });
    expect(bumpTiers({ unlocked: 4, stars: [3, 2, 1, 0] }, 4, 3, true)).toEqual({ unlocked: 4, stars: [3, 2, 1, 3] });
    expect(bumpTiers({ unlocked: 4, stars: [3, 3, 3, 3] }, 4, 3, true).unlocked).toBe(4);
  });

  it('EXP-04: opens sai hay tier nhỏ hơn unlocked thì unlocked không đổi; không bao giờ giảm', () => {
    expect(bumpTiers({ unlocked: 3, stars: [0, 0, 0, 0] }, 3, 1, false).unlocked).toBe(3);
    expect(bumpTiers({ unlocked: 3, stars: [0, 0, 0, 0] }, 2, 3, true).unlocked).toBe(3);
    expect(bumpTiers({ unlocked: 4, stars: [0, 0, 0, 0] }, 1, 3, true).unlocked).toBe(4);
    expect(bumpTiers({ unlocked: 2, stars: [0, 0, 0, 0] }, 4, 3, true).unlocked).toBe(2); // tầng cao hơn qua URL: sao tăng, tầng không nhảy
    for (let u = 1; u <= 4; u++) for (let t = 1; t <= 4; t++) for (const opens of [true, false]) expect(bumpTiers({ unlocked: u, stars: [0, 0, 0, 0] }, t, 1, opens).unlocked, `${u} ${t} ${opens}`).toBeGreaterThanOrEqual(u);
  });

  it('EXP-04: sao của tier ở stars[tier - 1] (tầng 4 là chỉ số 3), chỉ tăng, các sao khác không đổi', () => {
    const p = { unlocked: 4, stars: [1, 2, 3, 1] };
    expect(bumpTiers(p, 4, 2, false).stars).toEqual([1, 2, 3, 2]);
    expect(bumpTiers(p, 4, 0, false).stars).toEqual([1, 2, 3, 1]);
    expect(bumpTiers(p, 4, 1, false).stars).toEqual([1, 2, 3, 1]);
    expect(bumpTiers(p, 1, 3, false).stars).toEqual([3, 2, 3, 1]);
    expect(bumpTiers(p, 3, 2, false).stars).toEqual([1, 2, 3, 1]);
    expect(bumpTiers(p, 2, 3, false).stars).toEqual([1, 3, 3, 1]);
  });

  it('EXP-04: hàm không sửa đối tượng progress truyền vào', () => {
    const p = { unlocked: 3, stars: [1, 2, 3, 0] };
    const before = structuredClone(p);
    const out = bumpTiers(p, 3, 3, true);
    expect(p).toEqual(before);
    expect(out).not.toBe(p);
    expect(out.stars).not.toBe(p.stars);
  });

  it('EXP-04: tầng 1, 2, 3 với unlocked 1–2 cho kết quả như trước (mở 1→2, 2→3)', () => {
    expect(bumpTiers(freshTiers(), 1, 3, true)).toEqual({ unlocked: 2, stars: [3, 0, 0, 0] });
    expect(bumpTiers({ unlocked: 2, stars: [3, 0, 0, 0] }, 2, 1, true)).toEqual({ unlocked: 3, stars: [3, 1, 0, 0] });
    expect(bumpTiers(freshTiers(), 1, 2, false)).toEqual({ unlocked: 1, stars: [2, 0, 0, 0] });
    expect(bumpTiers({ unlocked: 2, stars: [3, 0, 0, 0] }, 1, 3, true).unlocked).toBe(2);
  });
});
