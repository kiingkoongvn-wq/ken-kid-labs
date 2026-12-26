// DET-01..13 (specs/tham-tu.md): 32 vụ án, bảng ✗/✓, chỉ ra người làm, gợi ý, sao, tiến độ, kết quả gửi lên.
import { describe, it, expect, vi, afterEach } from 'vitest';
import { FAKE_ENV, KID_ID, mockFetch, jsonRes, req } from '../helpers/fake.js';
import { signKid } from '../../lib/server/profiles.ts';
import { handleAttempts } from '../../lib/server/progress.ts';
import { handleSavePut } from '../../lib/server/save.ts';
import { cleanSave, mergeSave, readLocal, writeLocal } from '../../lib/game/save.ts';
import { BOOKS } from '../../lib/game/caseList.ts';
import {
  CAST, CASE_COUNT, RANKS, caseAt, caseById, cleanCases, emptyBoard, goalsOf, hintFor, idOf, keepBest, loadCases, markAt, nextCase, proofFor, rankOf,
  recordStars, rowDone, saveCases, storyOf, tap, toAttempt,
} from '../../lib/game/cases.ts';

afterEach(() => vi.unstubAllGlobals());
const store = (init = {}) => {
  const map = new Map(Object.entries(init));
  return { map, getItem: (k) => map.get(k) ?? null, setItem: (k, v) => void map.set(k, String(v)) };
};
const KEY = `kl_cases_${KID_ID}`;
const ALL = Array.from({ length: CASE_COUNT }, (_, i) => caseAt(i));
const stars = (o = {}) => ALL.map((_, i) => o[i] ?? 0);

// Bộ giải độc lập với bộ suy luận của sản phẩm: thử mọi cách sắp xếp và mọi người làm.
const perms = (n) => (n === 0 ? [[]] : perms(n - 1).flatMap((p) => Array.from({ length: n }, (_, i) => [...p.slice(0, i), n - 1, ...p.slice(i)])));
function worlds(k, cards) {
  const n = k.people.length;
  let grids = [[]];
  for (let i = 0; i < k.facts.length; i++) grids = grids.flatMap((g) => perms(n).map((p) => [...g, p]));
  const fits = (g, who, cl) => {
    const has = cl.kind === 'cross' ? g[cl.c2][g[cl.c1].indexOf(cl.v1)] === cl.v2 : g[cl.c][cl.kind === 'did' ? who : cl.p] === cl.v;
    return has !== cl.neg;
  };
  return grids.flatMap((g) => k.people.map((_, who) => ({ g, who })).filter(({ who }) => cards.every((cl) => fits(g, who, cl))));
}
const mark = (b, c, p, v, want) => {
  for (let i = 0; i < 3 && markAt(b, { c, p, v }) !== want; i++) b = tap(b, { c, p, v });
  return b;
};
const fullBoard = (k) => k.solution.reduce((b, row, c) => row.reduce((x, v, p) => mark(x, c, p, v, 'yes'), b), emptyBoard(k));

describe('Thám tử phá án', () => {
  it('DET-01: 32 vụ, đúng số người và dữ kiện từng tập, không trùng chuyện, cùng mã cùng vụ', async () => {
    expect(BOOKS.map((b) => b.cases.length)).toEqual([8, 8, 8, 8]);
    const SIZE = { 1: [3, 1], 2: [3, 2], 3: [4, 2], 4: [4, 3] };
    for (const k of ALL) {
      expect([k.people.length, k.facts.length], k.id).toEqual(SIZE[k.book]);
      expect(new Set(k.people.map((p) => p.name)).size).toBe(k.people.length);
      for (const f of k.facts) expect(new Set(f.values.map((x) => x.name)).size).toBe(k.people.length);
      for (const row of k.solution) expect([...row].sort()).toEqual(k.people.map((_, i) => i));
      expect(k.id).toBe(idOf(k.index));
      expect(k.story).toBe(storyOf(k.index));
      expect(new Set(k.cards.map((c) => c.spot.name)).size, `${k.id}: mỗi thẻ một chỗ giấu`).toBe(k.cards.length);
    }
    for (const f of ['title', 'icon', 'did', 'end']) expect(new Set(ALL.map((k) => k.story[f])).size, f).toBe(32);
    vi.resetModules();
    const again = await import('../../lib/game/cases.ts');
    expect(again.caseAt(17)).toEqual(caseAt(17));
    expect(caseById('2-3').index).toBe(10);
    for (const id of [null, '', '0-1', '5-1', '1-9', '01-1', '<script>']) expect(caseById(id)).toBeNull();
    // Không phải người đứng cùng một chỗ luôn là người làm.
    expect(new Set(ALL.map((k) => k.culprit)).size).toBe(4);
    expect(new Set(ALL.map((k) => k.people[k.culprit].name)).size).toBeGreaterThanOrEqual(6);
  });

  it('DET-02: thử hết mọi cách sắp xếp thì mỗi vụ có đúng một lời giải', () => {
    for (const k of ALL) expect(worlds(k, k.cards), k.id).toEqual([{ g: k.solution, who: k.culprit }]);
  }, 30000);

  it('DET-03, DET-09: làm theo gợi ý từ bảng trống, không đoán, thì đầy bảng rồi tới thẻ về người làm', () => {
    for (const k of ALL) {
      let b = emptyBoard(k);
      let steps = 0;
      for (let h = hintFor(k, b); h.kind !== 'accuse'; h = hintFor(k, b)) {
        expect(['card', 'line'], k.id).toContain(h.kind);
        const { c, p, v } = h.cell;
        if (h.kind === 'line') {
          const others = k.people.map((_, i) => i).filter((i) => i !== (h.by === 'row' ? v : p));
          for (const i of others) expect(markAt(b, h.by === 'row' ? { c, p, v: i } : { c, p: i, v }), `${k.id}: ${h.by} chỉ còn một ô`).toBe('no');
        }
        expect(h.yes, `${k.id}: gợi ý đúng`).toBe(k.solution[c][p] === v);
        b = mark(b, c, p, v, h.yes ? 'yes' : 'no');
        expect(++steps, k.id).toBeLessThan(60);
      }
      for (let p = 0; p < k.people.length; p++) expect(rowDone(k, b, p), k.id).toBe(true);
      expect(k.cards[hintFor(k, b).card].kind).toBe('did');
    }
  });

  it('DET-04: đúng số thẻ, không thẻ thừa, tập 2 trở đi có thẻ nối hai dữ kiện', () => {
    const RANGE = { 1: [3, 3], 2: [4, 6], 3: [5, 8], 4: [7, 11] };
    for (const k of ALL) {
      expect(k.cards.length, k.id).toBeGreaterThanOrEqual(RANGE[k.book][0]);
      expect(k.cards.length, k.id).toBeLessThanOrEqual(RANGE[k.book][1]);
      expect(k.cards.some((c) => c.kind === 'cross'), k.id).toBe(k.book > 1);
      for (const cl of k.cards) expect(worlds(k, k.cards.filter((x) => x !== cl)).length, `${k.id}: bỏ "${cl.text}"`).toBeGreaterThan(1);
    }
  }, 30000);

  it('DET-05: thẻ là câu tiếng Anh gọn, có hình, không nói thẳng người làm hay dữ kiện của người làm', () => {
    for (const k of ALL) {
      expect(k.cards.filter((c) => c.kind === 'did'), k.id).toHaveLength(1);
      for (const c of k.cards) {
        expect(c.text).toMatch(/^[A-Z][a-z]+( [a-z]+)+\.$/);
        expect(c.text.length).toBeLessThanOrEqual(75);
        expect(c.icons).toMatch(/^\S+ [✓✗] \S+$/u);
        const named = CAST.filter((x) => c.text.includes(x.name));
        expect(named).toHaveLength(c.kind === 'who' ? 1 : 0);
        if (c.kind === 'who' && !c.neg) expect(c.p, k.id).not.toBe(k.culprit);
      }
    }
    expect(caseAt(0).cards.map((c) => c.text)).toContain('The one who ate the cake was in the library.');
  });

  it('DET-06: chạm ô trống → ✗ → ✓ → trống; mỗi hàng, cột một ✓; ✗ tự hiện và tự mất', () => {
    const k = caseAt(16);
    const at = (p, v) => ({ c: 0, p, v });
    let b = emptyBoard(k);
    b = tap(b, at(0, 0));
    expect(markAt(b, at(0, 0))).toBe('no');
    expect(markAt(b, at(0, 1))).toBeNull();
    b = tap(b, at(0, 0));
    expect(markAt(b, at(0, 0))).toBe('yes');
    for (const x of [1, 2, 3]) {
      expect(markAt(b, at(0, x))).toBe('no');
      expect(markAt(b, at(x, 0))).toBe('no');
    }
    expect(markAt(b, at(1, 1))).toBeNull();
    expect(markAt(b, { c: 1, p: 0, v: 1 })).toBeNull();
    // Ô tự ✗ chạm một cái thành ✓, và ✓ cũ trong hàng mất.
    b = tap(b, at(0, 2));
    expect(markAt(b, at(0, 2))).toBe('yes');
    expect(markAt(b, at(0, 0))).toBe('no');
    expect(markAt(b, at(1, 0))).toBeNull();
    b = tap(b, at(0, 2));
    expect(b.flat(2).filter(Boolean)).toEqual([]);
    // Dấu ✗ bé tự đặt thì còn khi bỏ ✓ cạnh nó.
    b = tap(emptyBoard(k), at(0, 1));
    b = tap(tap(b, at(0, 0)), at(0, 0));
    b = tap(b, at(0, 0));
    expect(markAt(b, at(0, 1))).toBe('no');
    expect(markAt(b, at(0, 2))).toBeNull();
  });

  it('DET-07: chỉ nhầm thì người đó đưa ra ít thẻ nhất đủ chứng minh mình không làm', () => {
    for (const k of ALL) {
      expect(proofFor(k, k.culprit)).toEqual([]);
      k.people.forEach((x, p) => {
        if (p === k.culprit) return;
        const ids = proofFor(k, p);
        expect(ids.length, `${k.id} ${x.name}`).toBeGreaterThanOrEqual(2);
        expect(ids.length, `${k.id} ${x.name}`).toBeLessThanOrEqual(k.book < 3 ? 3 : 4);
        expect(worlds(k, ids.map((i) => k.cards[i])).some((w) => w.who === p), `${k.id} ${x.name}`).toBe(false);
        for (const i of ids) expect(worlds(k, ids.filter((j) => j !== i).map((j) => k.cards[j])).some((w) => w.who === p), `${k.id} ${x.name}: thẻ thừa`).toBe(true);
      });
    }
  }, 30000);

  it('DET-08: ba mục tiêu tính riêng', () => {
    const k = caseAt(8);
    const full = fullBoard(k);
    expect(goalsOf(k, full, 0)).toEqual({ first: true, board: true, stars: 3 });
    expect(goalsOf(k, full, 1)).toEqual({ first: false, board: true, stars: 2 });
    expect(goalsOf(k, emptyBoard(k), 0)).toEqual({ first: true, board: false, stars: 2 });
    expect(goalsOf(k, emptyBoard(k), 2)).toEqual({ first: false, board: false, stars: 1 });
    // Chỉ cần đúng hàng của người làm, ở mọi dữ kiện.
    let b = emptyBoard(k);
    b = mark(b, 0, k.culprit, k.solution[0][k.culprit], 'yes');
    expect(goalsOf(k, b, 0).board).toBe(false);
    b = mark(b, 1, k.culprit, k.solution[1][k.culprit], 'yes');
    expect(goalsOf(k, b, 0).board).toBe(true);
  });

  it('DET-09: có dấu sai thì gợi ý chỉ đúng hàng có dấu sai trước', () => {
    const k = caseAt(20);
    const x = k.solution[1][2];
    expect(hintFor(k, mark(emptyBoard(k), 1, 2, x, 'no'))).toEqual({ kind: 'wrong', c: 1, p: 2 });
    expect(hintFor(k, mark(emptyBoard(k), 1, 2, (x + 1) % 4, 'yes'))).toEqual({ kind: 'wrong', c: 1, p: 2 });
  });

  it('DET-10: lưu theo bé, sao chỉ tăng, dữ liệu hỏng về 0, hai tab không xóa sao của nhau', () => {
    const s = store();
    expect(loadCases(s, KID_ID)).toEqual({ stars: stars() });
    const a = recordStars(loadCases(s, KID_ID), 3, 2);
    expect(recordStars(a, 3, 1)).toBe(a);
    saveCases(s, KID_ID, a);
    expect([...s.map.keys()]).toEqual([KEY]);
    expect(s.map.get(KEY)).toMatch(/^\{"stars":\[[0-3,]+\]\}$/);
    expect(loadCases(s, KID_ID)).toEqual({ stars: stars({ 3: 2 }) });
    for (const raw of ['{', '[]', 'null', '"x"', '{"stars":"abc"}', '{"stars":[9,-1,"3",1.5,null]}']) expect(loadCases(store({ [KEY]: raw }), KID_ID), raw).toEqual({ stars: stars() });
    const broken = { getItem: () => { throw new Error('chặn'); }, setItem: () => { throw new Error('chặn'); } };
    expect(loadCases(broken, KID_ID).stars).toHaveLength(32);
    expect(() => saveCases(broken, KID_ID, a)).not.toThrow();
    expect(keepBest({ stars: stars({ 1: 3 }) }, { stars: stars({ 0: 3, 1: 1 }) }).stars).toEqual(stars({ 0: 3, 1: 3 }));
    expect(nextCase(stars())).toBe(0);
    expect(nextCase(stars({ 0: 1 }))).toBe(1);
    expect(nextCase(ALL.map((_, i) => (i === 4 ? 2 : 3)))).toBe(4);
    expect(nextCase(ALL.map(() => 3))).toBeNull();
  });

  it('DET-11: gộp hai máy lấy sao cao hơn, sao Logic Lab cũ giữ nguyên; trang cũ gửi thiếu mục cases thì máy chủ giữ', async () => {
    const logic = { unlocked: 3, stars: [3, 2, 0, 0] };
    const m = mergeSave(cleanSave({ cases: { stars: stars({ 0: 3, 1: 1 }) }, logic }), cleanSave({ cases: { stars: stars({ 1: 2 }) } }), null);
    expect(m.cases).toEqual({ stars: stars({ 0: 3, 1: 2 }) });
    expect(m.logic).toEqual(logic);
    const s = store();
    writeLocal(s, KID_ID, readLocal(s, KID_ID), m, true);
    expect(loadCases(s, KID_ID)).toEqual(m.cases);
    expect(readLocal(s, KID_ID).save.cases).toEqual(m.cases);

    let sent;
    mockFetch((url, init) => {
      if (init?.method === 'PATCH') {
        sent = JSON.parse(init.body).data;
        return jsonRes([{ rev: 5 }]);
      }
      return jsonRes([{ rev: 4, data: m }]);
    });
    const put = async (save) => handleSavePut(req('/api/save', { method: 'PUT', body: { id: KID_ID, rev: 4, save }, cookie: `kl_kid=${await signKid(FAKE_ENV, KID_ID)}` }), FAKE_ENV);
    const { cases: _, ...old } = cleanSave({ best: { math: 50 }, robot: { stars: [2] } });
    expect((await put(old)).status).toBe(200);
    expect(sent.cases).toEqual(m.cases);
    expect(sent.best.math).toBe(50);
    expect(sent.robot.stars[0]).toBe(2);
    expect((await put(cleanSave({ cases: { stars: [3, 3] } }))).status).toBe(200);
    expect(sent.cases.stars.slice(0, 2)).toEqual([3, 3]);
  });

  it('DET-12: cấp bậc theo tổng sao', () => {
    expect(RANKS.map((r) => [r.name, r.need])).toEqual([['Rookie', 0], ['Helper', 10], ['Detective', 24], ['Inspector', 44], ['Chief', 66], ['Master', 90]]);
    const full = (n) => ALL.map((_, i) => Math.min(3, Math.max(0, n - i * 3)));
    RANKS.forEach(({ need }, i) => {
      expect(rankOf(full(need))).toBe(i);
      if (i) expect(rankOf(full(need - 1))).toBe(i - 1);
    });
    expect(rankOf(full(96))).toBe(5);
  });

  it('DET-13: kết quả đúng mẫu, chỉ có số, và máy chủ nhận ở mọi vụ', async () => {
    const calls = [];
    mockFetch((url, init) => {
      calls.push(JSON.parse(init.body));
      return new Response(null, { status: 201 });
    });
    const cookie = `kl_kid=${await signKid(FAKE_ENV, KID_ID)}`;
    for (const book of [1, 2, 3, 4]) {
      const list = ALL.filter((k) => k.book === book).map((k) => toAttempt(k, { stars: 2, wrong: 1, hint: true, ms: 12.6 }));
      for (const a of list) {
        expect(a).toMatchObject({ game: 'logic', skill: 'logic.deduction', template: `logic.t${book}`, tier: book, correct: false, hint_used: true, time_ms: 13 });
        expect(Object.keys(a.params).sort()).toEqual(['checks', 'hint', 's', 'stars']);
        expect(Object.values(a.params).every(Number.isInteger)).toBe(true);
      }
      expect((await handleAttempts(req('/api/attempts', { method: 'POST', body: { attempts: list }, cookie }), FAKE_ENV)).status, `tập ${book}`).toBe(200);
    }
    expect(calls.flat()).toHaveLength(32);
    expect(calls.flat().every((r) => r.profile_id === KID_ID)).toBe(true);
    expect(toAttempt(ALL[0], { stars: 3, wrong: 0, hint: false, ms: NaN })).toMatchObject({ correct: true, time_ms: 0, params: { checks: 1, hint: 0 } });
    expect(cleanCases(undefined).stars).toHaveLength(32);
  });
});
