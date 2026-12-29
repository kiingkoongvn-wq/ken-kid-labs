// EXP-20..25: STEM Reading cấp B3 (mức "3" trong content/reading.json): nội dung, chọn đoạn, dựng bài, mở B3, kết quả (tier 3).
//
// Hợp đồng cho implementer:
//   content/reading.json: mỗi chủ đề có thêm "3": [ đoạn, … ] (>= 4 đoạn mỗi chủ đề, tổng >= 20), mức "1" và "2" giữ nguyên (băm cố định bên dưới).
//   Đoạn mức 3: 200–280 từ, text 3–4 đoạn văn (mỗi đoạn 1–700 ký tự), glossary 2–4 mục, đúng 4 câu gồm một câu mỗi loại detail, vocabulary, inference, reasoning.
//   lib/game/reading.ts: Level = 1 | 2 | 3; passagesOf/pickPassage/buildSession nhận mức 3 (buildSession trả level 3, p theo danh sách mức 3);
//     TopicProgress = { unlocked: 1..3, stars: [n, n, n] }; loadProgress đọc stars 2 số thành 3 số (thêm 0), read nhận cả id đoạn mức 3;
//     afterSession: đoạn mức 2 với correct >= 3 khi unlocked 2 thì unlocked 3; sao mức 3 ở stars[2]; toAttempts mức 3 ghi tier 3.
//   Nội dung B3 do Claude soạn; phụ huynh phải đọc duyệt toàn bộ đoạn B3 trước khi merge (không kiểm tự động ở đây).
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import {
  TOPICS, passagesOf, pickPassage, buildSession, start, current, feedback, answer, next, isDone, finish, loadProgress, saveProgress, afterSession, toAttempts,
} from '../../lib/game/reading.ts';
import { FAKE_ENV, KID_ID, OTHER_ID, mockFetch, req } from '../helpers/fake.js';
import { handleAttempts } from '../../lib/server/progress.ts';
import { signKid } from '../../lib/server/profiles.ts';

const content = () => JSON.parse(readFileSync(new URL('../../content/reading.json', import.meta.url), 'utf8'));
const lvl3 = (c, t) => c[t]?.['3'] ?? [];
const all3 = (c) => TOPICS.flatMap((t) => lvl3(c, t).map((p, i) => ({ t, p, i, where: `${t}/3/${p.id}` })));
const len = (s) => [...s].length;
const words = (p) => p.text.join(' ').split(/\s+/).filter(Boolean).length;
const strings = (v) => (typeof v === 'string' ? [v] : Array.isArray(v) ? v.flatMap(strings) : v && typeof v === 'object' ? Object.entries(v).flatMap(([k, x]) => [k, ...strings(x)]) : []);
const idsOf3 = (t) => lvl3(content(), t).map((p) => p.id);
const memStorage = (init = {}) => {
  const m = new Map(Object.entries(init));
  return { map: m, getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
};
const TYPES = ['detail', 'vocabulary', 'inference', 'reasoning'];

describe('nội dung Reading B3', () => {
  it('EXP-20: mỗi chủ đề có thêm mức "3" với ít nhất 4 đoạn (tổng ít nhất 20); mức "1" và "2" giữ nguyên', () => {
    const c = content();
    let total = 0;
    for (const t of TOPICS) {
      expect(Object.keys(c[t]).sort(), t).toEqual(['1', '2', '3']);
      expect(Array.isArray(c[t]['3']), `${t}/3`).toBe(true);
      expect(c[t]['3'].length, `${t}/3`).toBeGreaterThanOrEqual(4);
      total += c[t]['3'].length;
    }
    expect(total).toBeGreaterThanOrEqual(20);
    const GOLD = {
      space: ['2baf3735888b9dfc', 'e44330d23905150b'],
      technology: ['8498943b31522bf5', '17707e1df1a9278b'],
      body: ['da79ad40f3acde3c', '8e160dd3b5b74eaf'],
      environment: ['38f33e5d669ccb42', '7a4cdb86ae25d208'],
      math_logic: ['d2ae424fecf75253', 'fb759d108a0e82fe'],
    };
    for (const t of TOPICS) {
      // Sửa 12/2026 (SET-05): chỉ khóa 4 đoạn gốc đầu mỗi mức; đoạn mới thêm vào cuối danh sách thì được (xem specs/more-sets.md).
      const got = ['1', '2'].map((r) => createHash('sha256').update(JSON.stringify(c[t][r].slice(0, 4))).digest('hex').slice(0, 16));
      expect(got, `${t}: mức 1 và 2 không đổi`).toEqual(GOLD[t]);
    }
  });

  it('EXP-20: mọi đoạn mức 3 thỏa RDG-01 (trường, id, title), RDG-03 (4 câu, 4 lựa chọn không trùng, answer 0–3, độ dài), RDG-04 (glossary xuất hiện trong text)', () => {
    const list = all3(content());
    expect(list.length).toBeGreaterThanOrEqual(20);
    for (const { where, p } of list) {
      expect(Object.keys(p).sort(), where).toEqual(['glossary', 'id', 'questions', 'text', 'title']);
      expect(p.id, where).toMatch(/^[a-z0-9_]{1,40}$/);
      expect(len(p.title), where).toBeGreaterThanOrEqual(1);
      expect(len(p.title), where).toBeLessThanOrEqual(60);
      expect(p.questions, where).toHaveLength(4);
      p.questions.forEach((q, i) => {
        const w = `${where} câu ${i + 1}`;
        expect(Object.keys(q).sort(), w).toEqual(['answer', 'choices', 'explanation', 'question', 'type']);
        expect(TYPES, w).toContain(q.type);
        expect(len(q.question), w).toBeGreaterThanOrEqual(1);
        expect(len(q.question), w).toBeLessThanOrEqual(120);
        expect(q.choices, w).toHaveLength(4);
        for (const ch of q.choices) {
          expect(len(ch), `${w}: ${ch}`).toBeGreaterThanOrEqual(1);
          expect(len(ch), `${w}: ${ch}`).toBeLessThanOrEqual(60);
        }
        const norm = q.choices.map((x) => x.trim().toLowerCase());
        expect(new Set(norm).size, `${w}: lựa chọn trùng`).toBe(4);
        expect(Number.isInteger(q.answer) && q.answer >= 0 && q.answer <= 3, w).toBe(true);
        expect(len(q.explanation), w).toBeGreaterThanOrEqual(1);
        expect(len(q.explanation), w).toBeLessThanOrEqual(140);
      });
      expect(p.glossary.length, where).toBeLessThanOrEqual(4);
      const body = p.text.join(' ').toLowerCase();
      const ws = p.glossary.map((g) => g.word.trim().toLowerCase());
      expect(new Set(ws).size, `${where}: word trùng`).toBe(ws.length);
      for (const g of p.glossary) {
        expect(Object.keys(g).sort(), where).toEqual(['meaning', 'word']);
        expect(len(g.word), where).toBeLessThanOrEqual(30);
        expect(len(g.meaning), where).toBeLessThanOrEqual(60);
      }
      for (const w of ws) expect(body, `${where}: "${w}" phải có trong text`).toContain(w);
    }
  });

  it('EXP-20: RDG-05 (id, title không trùng trong cả file; không khoảng trắng thừa hay xuống dòng) và RDG-06 (không liên kết hay mã) áp cho mức 3', () => {
    const c = content();
    expect(all3(c).length).toBeGreaterThanOrEqual(20);
    const every = TOPICS.flatMap((t) => ['1', '2', '3'].flatMap((l) => (c[t][l] ?? []).map((p) => p)));
    const ids = every.map((p) => p.id);
    const titles = every.map((p) => p.title);
    expect(ids.filter((x, i) => ids.indexOf(x) !== i)).toEqual([]);
    expect(titles.filter((x, i) => titles.indexOf(x) !== i)).toEqual([]);
    const own = strings(all3(c).map((x) => x.p));
    expect(own.length).toBeGreaterThan(20 * 10);
    expect(own.filter((s) => s !== s.trim())).toEqual([]);
    expect(own.filter((s) => /[\r\n]/.test(s))).toEqual([]);
    expect(own.filter((s) => /http|www\.|:\/\/|[<>]/i.test(s))).toEqual([]);
  });

  it('EXP-21: số từ mỗi đoạn mức 3 trong 200–280; text có 3–4 đoạn văn, mỗi đoạn 1–700 ký tự; glossary 2–4 mục', () => {
    const list = all3(content());
    expect(list.length).toBeGreaterThanOrEqual(20);
    for (const { where, p } of list) {
      const n = words(p);
      expect(n, `${where}: ${n} từ`).toBeGreaterThanOrEqual(200);
      expect(n, `${where}: ${n} từ`).toBeLessThanOrEqual(280);
      expect(p.text.length, where).toBeGreaterThanOrEqual(3);
      expect(p.text.length, where).toBeLessThanOrEqual(4);
      for (const para of p.text) {
        expect(para.trim().length, where).toBeGreaterThan(0);
        expect(len(para), where).toBeLessThanOrEqual(700);
      }
      expect(p.glossary.length, where).toBeGreaterThanOrEqual(2);
      expect(p.glossary.length, where).toBeLessThanOrEqual(4);
    }
  });

  it('EXP-21: 4 câu hỏi của mỗi đoạn mức 3 gồm đúng một câu mỗi loại detail, vocabulary, inference, reasoning', () => {
    const list = all3(content());
    expect(list.length).toBeGreaterThanOrEqual(20);
    for (const { where, p } of list) expect(p.questions.map((q) => q.type).sort(), where).toEqual([...TYPES].sort());
  });

  it('EXP-22: (a) trên mọi câu mức 3 (>= 80) mỗi chỉ số đáp án 0–3 chiếm 17,5–32,5%; mỗi đoạn không cùng một chỉ số; mỗi chủ đề không chỉ số nào quá một nửa số câu', () => {
    const c = content();
    const list = all3(c);
    expect(list.length).toBeGreaterThanOrEqual(20);
    const qs = list.flatMap(({ p }) => p.questions);
    expect(qs.length).toBeGreaterThanOrEqual(80);
    const cnt = [0, 0, 0, 0];
    for (const q of qs) cnt[q.answer]++;
    for (let i = 0; i < 4; i++) {
      expect(cnt[i] / qs.length, `chỉ số ${i}: ${cnt}`).toBeGreaterThanOrEqual(0.175);
      expect(cnt[i] / qs.length, `chỉ số ${i}: ${cnt}`).toBeLessThanOrEqual(0.325);
    }
    for (const { where, p } of list) expect(new Set(p.questions.map((q) => q.answer)).size, `${where}: cả 4 câu cùng chỉ số đáp án`).toBeGreaterThan(1);
    for (const t of TOPICS) {
      const tq = lvl3(c, t).flatMap((p) => p.questions);
      const tc = [0, 0, 0, 0];
      for (const q of tq) tc[q.answer]++;
      for (let i = 0; i < 4; i++) expect(tc[i], `${t}: chỉ số ${i} ${tc}`).toBeLessThanOrEqual(tq.length / 2);
    }
  });

  it('EXP-22: (b) lựa chọn đúng là lựa chọn dài nhất duy nhất ở không quá 35% số câu mức 3; (c) lựa chọn dài nhất không dài quá 3 lần lựa chọn ngắn nhất', () => {
    const list = all3(content());
    expect(list.length).toBeGreaterThanOrEqual(20);
    const qs = list.flatMap(({ p, where }) => p.questions.map((q) => ({ q, where })));
    let uniq = 0;
    for (const { q, where } of qs) {
      const lens = q.choices.map(len);
      const max = Math.max(...lens);
      if (lens[q.answer] === max && lens.filter((l) => l === max).length === 1) uniq++;
      expect(max, `${where}: ${JSON.stringify(q.choices)}`).toBeLessThanOrEqual(3 * Math.min(...lens));
    }
    expect(uniq / qs.length, `${uniq}/${qs.length}`).toBeLessThanOrEqual(0.35);
  });
});

describe('chọn đoạn và dựng bài B3', () => {
  it('EXP-23: passagesOf(topic, 3) trả các đoạn mức 3 theo thứ tự trong file; pickPassage trả đoạn đúng (chủ đề, mức 3) với p là vị trí', () => {
    const c = content();
    for (const topic of TOPICS) {
      const list = lvl3(c, topic);
      expect(list.length, topic).toBeGreaterThanOrEqual(4);
      expect(passagesOf(topic, 3), topic).toEqual(list);
      for (const seed of [1, 9, 4242]) {
        const { passage, p } = pickPassage(topic, 3, seed, []);
        expect(list[p], `${topic} seed ${seed}`).toBeTruthy();
        expect(passage, `${topic} seed ${seed}`).toEqual(list[p]);
      }
      expect(pickPassage(topic, 3, 99, [])).toEqual(pickPassage(topic, 3, 99, []));
      const seen = new Set(Array.from({ length: 50 }, (_, i) => pickPassage(topic, 3, i + 1, []).passage.id));
      expect(seen.size, topic).toBeGreaterThanOrEqual(2);
    }
  });

  it('EXP-23: ưu tiên đoạn chưa đọc (RDG-08): chỉ còn một đoạn thì mọi seed trả đoạn đó; id lạ và id mức khác bị bỏ qua; đọc hết 4 đoạn thì quay vòng', () => {
    for (const topic of TOPICS) {
      const ids = idsOf3(topic);
      expect(ids.length).toBeGreaterThanOrEqual(4);
      for (let keep = 0; keep < ids.length; keep++) {
        const read = ids.filter((_, i) => i !== keep);
        for (const seed of [1, 2, 3, 17, 50]) expect(pickPassage(topic, 3, seed, read).passage.id, `${topic} giữ ${keep}`).toBe(ids[keep]);
      }
      for (let seed = 1; seed <= 50; seed++) {
        const { passage, p } = pickPassage(topic, 3, seed, ids.slice(0, 2));
        expect(ids.slice(0, 2), `${topic} seed ${seed}`).not.toContain(passage.id);
        expect(ids[p]).toBe(passage.id);
      }
      const seen = new Set();
      for (let seed = 1; seed <= 50; seed++) {
        const { passage, p } = pickPassage(topic, 3, seed, ids);
        expect(ids).toContain(passage.id);
        expect(ids[p]).toBe(passage.id);
        seen.add(passage.id);
      }
      expect(seen.size, `${topic}: quay vòng`).toBeGreaterThanOrEqual(2);
      const junk = ['zzz_not_real', '', 7, null, undefined, {}, [], true];
      const others = [...junk, ...passagesOf(topic, 1).map((p) => p.id), ...passagesOf(topic, 2).map((p) => p.id)];
      for (let seed = 1; seed <= 20; seed++) expect(pickPassage(topic, 3, seed, others)).toEqual(pickPassage(topic, 3, seed, []));
    }
  });

  it('EXP-23: buildSession(đoạn mức 3, seed) trả level 3, p là vị trí trong (chủ đề, mức 3), 4 câu có lựa chọn là hoán vị khớp order; cùng seed cùng kết quả', () => {
    const c = content();
    for (const topic of TOPICS) {
      for (const [p, passage] of lvl3(c, topic).entries()) {
        for (const seed of [1, 9, 4242]) {
          const where = `${passage.id} seed ${seed}`;
          const before = structuredClone(passage);
          const s = buildSession(passage, seed);
          expect(passage, `${where}: không sửa passage`).toEqual(before);
          expect(s).toMatchObject({ topic, level: 3, p, seed });
          expect(s.passage, where).toEqual(passage);
          expect(s.questions, where).toHaveLength(4);
          s.questions.forEach((x, i) => {
            const orig = passage.questions[i];
            const w = `${where} câu ${i + 1}`;
            expect(x.type, w).toBe(orig.type);
            expect([...x.order].sort(), w).toEqual([0, 1, 2, 3]);
            expect(x.choices.map((_, k) => orig.choices[x.order[k]]), w).toEqual(x.choices);
            expect(x.choices[x.answer], w).toBe(orig.choices[orig.answer]);
          });
        }
      }
    }
    const passage = passagesOf('space', 3)[1];
    expect(buildSession(passage, 99)).toEqual(buildSession(passage, 99));
    const orders = new Map();
    for (let seed = 1; seed <= 50; seed++) buildSession(passage, seed).questions.forEach((q, i) => orders.set(i, new Set([...(orders.get(i) ?? []), q.order.join(',')])));
    expect([...orders.values()].some((s) => s.size > 1)).toBe(true);
  });

  it('EXP-23: finish, answer, next không đổi trên bài B3 (RDG-10, RDG-11): kết thúc sau câu 4, sao theo số câu đúng', () => {
    const s0 = start(buildSession(passagesOf('body', 3)[0], 7));
    expect(current(s0)).toMatchObject({ number: 1, of: 4 });
    expect(next(s0)).toEqual(s0);
    expect(finish(s0)).toBeNull();
    for (const [k, stars] of [[0, 0], [1, 0], [2, 1], [3, 2], [4, 3]]) {
      let s = s0;
      for (let i = 0; i < 4; i++) {
        const q = current(s).question;
        s = answer(s, i < k ? q.answer : (q.answer + 1) % 4, 100);
        expect(feedback(s).ok, `k=${k} câu ${i}`).toBe(i < k);
        if (i < 3) s = next(s);
      }
      expect(isDone(s)).toBe(true);
      expect(finish(s), `k=${k}`).toEqual({ correct: k, total: 4, stars });
    }
  });
});

describe('mở B3, sao và đoạn đã đọc', () => {
  const fresh = () => loadProgress(memStorage(), KID_ID);
  const sess = (topic, level, id = `x_${topic}_${level}`) => ({ topic, level, passage: { id } });
  const res = (correct) => ({ correct, total: 4, stars: [0, 0, 1, 2, 3][correct] });
  const key = `kl_reading_${KID_ID}`;
  const DFLT = { unlocked: 1, stars: [0, 0, 0] };

  it('EXP-24: đoạn mức 2 với correct ≥ 3 khi mức đã mở là 2 thì mức đã mở thành 3; correct ≤ 2, chơi mức 1, hay chơi mức 3 thì không đổi', () => {
    const p2 = (t) => ({ ...fresh(), topics: { ...fresh().topics, [t]: { unlocked: 2, stars: [3, 0, 0] } }, read: [] });
    expect(afterSession(p2('space'), sess('space', 2), res(3)).topics.space).toEqual({ unlocked: 3, stars: [3, 2, 0] });
    expect(afterSession(p2('space'), sess('space', 2), res(4)).topics.space).toEqual({ unlocked: 3, stars: [3, 3, 0] });
    expect(afterSession(p2('space'), sess('space', 2), res(2)).topics.space).toEqual({ unlocked: 2, stars: [3, 1, 0] });
    expect(afterSession(p2('space'), sess('space', 2), res(0)).topics.space).toEqual({ unlocked: 2, stars: [3, 0, 0] });
    expect(afterSession(p2('space'), sess('space', 1), res(4)).topics.space).toEqual({ unlocked: 2, stars: [3, 0, 0] });
    expect(afterSession(p2('space'), sess('space', 3), res(4)).topics.space).toEqual({ unlocked: 2, stars: [3, 0, 3] });
  });

  it('EXP-24: mức 1 mở mức 2 như cũ (RDG-12); mức 2 qua URL khi mới có mức 1 chỉ cập nhật sao; mức đã mở không giảm hay vượt 3', () => {
    let p = afterSession(fresh(), sess('technology', 1), res(3));
    expect(p.topics.technology).toEqual({ unlocked: 2, stars: [2, 0, 0] });
    expect(afterSession(fresh(), sess('technology', 2), res(4)).topics.technology).toEqual({ unlocked: 1, stars: [0, 3, 0] });
    p = afterSession(p, sess('technology', 2), res(3));
    expect(p.topics.technology).toEqual({ unlocked: 3, stars: [2, 2, 0] });
    p = afterSession(p, sess('technology', 3), res(4));
    expect(p.topics.technology).toEqual({ unlocked: 3, stars: [2, 2, 3] });
    for (const lv of [1, 2, 3]) for (const c of [0, 2, 3, 4]) expect(afterSession(p, sess('technology', lv), res(c)).topics.technology.unlocked, `mức ${lv} đúng ${c}`).toBe(3);
  });

  it('EXP-24: sao mức 3 ở stars[2], chỉ tăng; chủ đề này không đổi chủ đề khác; thuần', () => {
    const p0 = { ...fresh(), topics: { ...fresh().topics, body: { unlocked: 3, stars: [3, 3, 2] } } };
    const before = structuredClone(p0);
    expect(afterSession(p0, sess('body', 3), res(2)).topics.body.stars).toEqual([3, 3, 2]);
    expect(afterSession(p0, sess('body', 3), res(4)).topics.body.stars).toEqual([3, 3, 3]);
    expect(p0).toEqual(before);
    const p1 = afterSession(fresh(), sess('math_logic', 3), res(4));
    expect(p1.topics.math_logic).toEqual({ unlocked: 1, stars: [0, 0, 3] });
    for (const t of TOPICS.filter((x) => x !== 'math_logic')) expect(p1.topics[t], t).toEqual(DFLT);
  });

  it('EXP-24: kl_reading_<profileId> lưu { topics: { <topic>: { unlocked: 1–3, stars: [3 số] } }, read } và đọc lại đúng', () => {
    const st = memStorage();
    const id = idsOf3('space')[0];
    expect(id, 'có đoạn B3 thật').toBeTruthy();
    const base = { ...fresh(), topics: { ...fresh().topics, space: { unlocked: 2, stars: [3, 1, 0] } } };
    saveProgress(st, KID_ID, afterSession(base, sess('space', 2, id), res(4)));
    expect([...st.map.keys()]).toEqual([key]);
    const raw = JSON.parse(st.map.get(key));
    expect(Object.keys(raw).sort()).toEqual(['read', 'topics']);
    expect(raw.topics.space).toEqual({ unlocked: 3, stars: [3, 3, 0] });
    for (const t of TOPICS) expect(raw.topics[t].stars, t).toHaveLength(3);
    expect(raw.read).toEqual([id]);
    expect(loadProgress(st, KID_ID).topics.space).toEqual({ unlocked: 3, stars: [3, 3, 0] });
    expect(loadProgress(st, OTHER_ID)).toEqual(fresh());
  });

  it('EXP-24: bản ghi cũ có stars hai số đọc thành ba số (thêm 0, giữ unlocked và hai sao cũ)', () => {
    const old = { topics: { space: { unlocked: 2, stars: [3, 1] }, body: { unlocked: 1, stars: [0, 0] }, math_logic: { unlocked: 3, stars: [3, 3, 2] } }, read: [] };
    const p = loadProgress(memStorage({ [key]: JSON.stringify(old) }), KID_ID);
    expect(p.topics.space).toEqual({ unlocked: 2, stars: [3, 1, 0] });
    expect(p.topics.body).toEqual(DFLT);
    expect(p.topics.math_logic).toEqual({ unlocked: 3, stars: [3, 3, 2] });
    expect(p.topics.environment).toEqual(DFLT);
    expect(Object.keys(p.topics).sort()).toEqual([...TOPICS].sort());
  });

  it('EXP-24: chủ đề hỏng (unlocked ngoài 1–3, stars không phải 2 hay 3 số nguyên 0–3) dùng mặc định { unlocked: 1, stars: [0, 0, 0] }, chủ đề hợp lệ giữ nguyên', () => {
    const bads = [
      { unlocked: 4, stars: [0, 0, 0] },
      { unlocked: 0, stars: [0, 0, 0] },
      { unlocked: 1.5, stars: [0, 0, 0] },
      { unlocked: '2', stars: [0, 0, 0] },
      { unlocked: null, stars: [0, 0, 0] },
      { unlocked: 2, stars: [0] },
      { unlocked: 2, stars: [0, 0, 0, 0] },
      { unlocked: 2, stars: [0, 4, 0] },
      { unlocked: 2, stars: [-1, 0] },
      { unlocked: 2, stars: [0.5, 0, 0] },
      { unlocked: 2, stars: ['1', 0] },
      { unlocked: 2, stars: 'abc' },
      { unlocked: 2 },
      { stars: [1, 1, 1] },
      'x',
      null,
      [],
    ];
    for (const b of bads) {
      const p = loadProgress(memStorage({ [key]: JSON.stringify({ topics: { space: b, body: { unlocked: 2, stars: [3, 1, 0] }, technology: { unlocked: 2, stars: [3, 1] } }, read: [] }) }), KID_ID);
      expect(p.topics.space, JSON.stringify(b)).toEqual(DFLT);
      expect(p.topics.body, 'chủ đề hợp lệ 3 sao giữ').toEqual({ unlocked: 2, stars: [3, 1, 0] });
      expect(p.topics.technology, 'chủ đề hợp lệ 2 sao được đệm').toEqual({ unlocked: 2, stars: [3, 1, 0] });
    }
  });

  it('EXP-24: read chỉ giữ id có thật trong file, gồm id các đoạn mức 3 (id lạ bị bỏ, thứ tự giữ nguyên); afterSession ghi id đoạn B3 vào read', () => {
    const [a, b] = idsOf3('technology');
    const [r1] = passagesOf('technology', 1).map((p) => p.id);
    expect(a && b && r1, 'có đoạn B3 thật').toBeTruthy();
    const p = loadProgress(memStorage({ [key]: JSON.stringify({ topics: {}, read: [a, 'deleted_old_id', r1, '<script>', b] }) }), KID_ID);
    expect(p.read).toEqual([a, r1, b]);
    const q = afterSession(fresh(), sess('technology', 3, a), res(3));
    expect(q.read).toEqual([a]);
    expect(afterSession(q, sess('technology', 3, b), res(3)).read).toEqual([a, b]);
  });

  it('EXP-24: JSON hỏng hay getItem/setItem ném lỗi thì không ném ra ngoài', () => {
    for (const bad of ['not json{', '[]', '"x"', 'null', '']) expect(loadProgress(memStorage({ [key]: bad }), KID_ID), bad).toEqual(fresh());
    const blocked = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); }, removeItem: () => {} };
    expect(() => loadProgress(blocked, KID_ID)).not.toThrow();
    expect(loadProgress(blocked, KID_ID)).toEqual(fresh());
    expect(() => saveProgress(blocked, KID_ID, fresh())).not.toThrow();
    expect(fresh().topics.space).toEqual(DFLT);
  });
});

describe('kết quả Reading B3', () => {
  const play = (session, ms = (i) => 1000 * (i + 1)) => {
    let s = start(session);
    for (let i = 0; i < 4; i++) {
      const q = current(s).question;
      s = answer(s, i === 1 || i === 3 ? (q.answer + 1) % 4 : q.answer, ms(i));
      if (i < 3) s = next(s);
    }
    return s;
  };

  it('EXP-25: kết quả đoạn mức 3: tier 3, skill reading.<topic>, template reading.<type>, params { p, q, pick, ok } với p là vị trí trong danh sách mức 3; đúng 4 kết quả', () => {
    const c = content();
    for (const topic of TOPICS) {
      const passage = passagesOf(topic, 3)[2];
      const s = play(buildSession(passage, 12));
      const list = toAttempts(s);
      expect(list, topic).toHaveLength(4);
      expect(list.map((a) => a.template)).toEqual(passage.questions.map((q) => `reading.${q.type}`));
      list.forEach((a, i) => {
        expect(Object.keys(a).sort()).toEqual(['answer', 'correct', 'error_code', 'game', 'hint_used', 'params', 'skill', 'step', 'template', 'tier', 'time_ms']);
        expect(a).toMatchObject({ game: 'reading', skill: `reading.${topic}`, tier: 3, correct: !(i === 1 || i === 3), error_code: null, step: null, hint_used: false, time_ms: 1000 * (i + 1) });
        expect(Object.keys(a.params).sort()).toEqual(['ok', 'p', 'pick', 'q']);
        expect(a.params.p).toBe(c[topic]['3'].findIndex((x) => x.id === passage.id));
        expect(a.params.p).toBe(2);
        expect(a.params.q).toBe(i + 1);
        expect(a.answer).toBe(String(a.params.pick));
        if (a.correct) expect(a.params.pick).toBe(passage.questions[i].answer);
        else expect(a.params.pick).not.toBe(passage.questions[i].answer);
      });
    }
  });

  it('EXP-25: kết quả B3 hợp lệ theo PRG-02 (tier 3), Supabase nhận 4 dòng tier 3 của game reading; không chứa mã hồ sơ, tiêu đề hay chữ đoạn văn', async () => {
    const f = mockFetch(() => new Response(null, { status: 201 }));
    const passage = passagesOf('space', 3)[0];
    const list = toAttempts(play(buildSession(passage, 5)));
    expect(list).toHaveLength(4);
    const cookie = `kl_kid=${await signKid(FAKE_ENV, KID_ID)}`;
    const res = await handleAttempts(req('/api/attempts', { method: 'POST', body: { attempts: list }, cookie }), FAKE_ENV);
    expect(res.status).toBe(200);
    const insert = f.mock.calls.find(([url, init]) => url.endsWith('/rest/v1/kid_attempts') && init.method === 'POST');
    const rows = JSON.parse(insert[1].body);
    expect(rows).toHaveLength(4);
    expect(rows.every((r) => r.game === 'reading' && r.tier === 3 && r.skill === 'reading.space' && r.profile_id === KID_ID)).toBe(true);
    const sent = JSON.stringify(list);
    expect(sent).not.toMatch(/profile/i);
    expect(sent).not.toContain(passage.title);
    for (const para of passage.text) expect(sent).not.toContain(para);
    for (const q of passage.questions) for (const t of [q.question, q.explanation]) expect(sent).not.toContain(t);
  });
});
