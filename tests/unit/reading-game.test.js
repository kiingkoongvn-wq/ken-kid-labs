// RDG-07..15: logic thuần của STEM Reading (lib/game/reading.ts). Không đụng DOM.
//
// API mà test này yêu cầu (hợp đồng cho implementer; đặt tên theo lib/game/science.ts):
//
//   TOPICS: readonly ['space', 'technology', 'body', 'environment', 'math_logic']      Topic = (typeof TOPICS)[number]
//   isTopic(x) => boolean
//   type Level = 1 | 2 | 3                                        1 = B1, 2 = B2, 3 = B3 (EXP-20..25)
//   type RawPassage = { id; title; text: string[]; glossary: { word; meaning }[]; questions: RawQuestion[] }   đúng như trong content/reading.json
//   passagesOf(topic, level) => RawPassage[]                      danh sách theo thứ tự trong file (chính các đối tượng trong file)
//
//   pickPassage(topic, level, seed, readIds) => { passage: RawPassage; p: number }      (RDG-07, RDG-08)
//        `p` = vị trí của đoạn trong passagesOf(topic, level); `passage` bằng sâu passagesOf(topic, level)[p].
//        Thuần theo bốn tham số. Ưu tiên đoạn có id không nằm trong `readIds`; hết đoạn chưa đọc thì quay vòng (chọn trong cả danh sách).
//        Phần tử của `readIds` không phải chuỗi hay không phải id của (chủ đề, mức) này thì bị bỏ qua.
//
//   type Question = {
//     type: 'detail' | 'vocabulary' | 'inference' | 'reasoning'
//     question: string
//     choices: string[]         // ĐÃ XÁO (thứ tự hiển thị), đúng 4
//     answer: number            // chỉ số đáp án đúng trong `choices` đã xáo
//     order: number[]           // order[i] = chỉ số trong `choices` GỐC của lựa chọn đang hiển thị ở vị trí i
//     explanation: string
//   }
//   type Session = { topic: Topic; level: Level; p: number; seed: number; passage: RawPassage; questions: Question[] }   // đúng 4 câu
//   buildSession(passage, seed) => Session                        (RDG-09; thuần theo tham số)
//        `passage` là đối tượng lấy từ passagesOf/pickPassage; topic, level, p được tra theo `passage.id` (id không trùng, RDG-05).
//        Không sửa `passage`. Câu theo đúng thứ tự trong file; `type`, `question`, `explanation` giữ nguyên.
//
//   Trạng thái một bài (thuần: mọi hàm trả state mới, không sửa state cũ; thao tác bị bỏ qua thì trả state bằng state cũ):
//   start(session) => State                                       bắt đầu ở câu 1; `session` có thể do test tự dựng
//   current(state) => { question: Question; number: number /* 1..4 */; of: 4 }       không bao giờ null: sau câu cuối đã trả lời vẫn trả câu 4
//   feedback(state) => null | { ok: boolean; pick: number /* vị trí đã xáo bé chọn */; explanation: string }   null nếu câu hiện tại chưa trả lời
//   answer(state, i, elapsedMs = 0) => State                      (RDG-10) i: vị trí đã xáo; ghi lại ok, pick, thời gian
//        bị bỏ qua nếu: câu hiện tại đã trả lời, i không phải số nguyên 0..3, hoặc isDone.
//   next(state) => State                                          sang câu kế; bị bỏ qua nếu câu hiện tại chưa trả lời hoặc isDone
//   isDone(state) => boolean                                      true ngay khi câu thứ 4 được trả lời (không hỏi lại câu sai)
//   finish(state) => null | { correct: number; total: 4; stars: 0 | 1 | 2 | 3 }       (RDG-11)
//
//   Tiến độ trên máy (RDG-12, RDG-13, RDG-14):
//   type Progress = { topics: Record<Topic, { unlocked: 1 | 2 | 3; stars: [number, number, number] }>; read: string[] }
//   loadProgress(storage, profileId) => Progress                  luôn đủ 5 chủ đề (mặc định { unlocked: 1, stars: [0, 0, 0] }), read mặc định []
//   saveProgress(storage, profileId, progress) => void            khóa `kl_reading_<profileId>`, một bản ghi JSON { topics, read }; không bao giờ ném lỗi
//   afterSession(progress, session, result /* kết quả của finish */) => Progress      thuần; dùng session.topic, session.level, session.passage.id
//
//   Ghi kết quả (RDG-15):
//   toAttempts(state) => Attempt[]    mỗi câu đã trả lời một phần tử, theo thứ tự câu. Attempt có đúng 11 trường:
//        game, skill, template, tier, params, answer, correct, error_code, step, time_ms, hint_used.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { TOPICS, isTopic, passagesOf, pickPassage, buildSession, start, current, feedback, answer, next, isDone, finish, loadProgress, saveProgress, afterSession, toAttempts } from '../../lib/game/reading.ts';
import { FAKE_ENV, KID_ID, OTHER_ID, mockFetch, req } from '../helpers/fake.js';
import { handleAttempts } from '../../lib/server/progress.ts';
import { signKid } from '../../lib/server/profiles.ts';

const content = () => JSON.parse(readFileSync(new URL('../../content/reading.json', import.meta.url), 'utf8'));
const LEVELS = [1, 2];
const memStorage = (init = {}) => {
  const m = new Map(Object.entries(init));
  return { map: m, getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
};
const idsOf = (topic, level) => content()[topic][String(level)].map((p) => p.id);
const allIds = () => TOPICS.flatMap((t) => LEVELS.flatMap((l) => idsOf(t, l)));

// Bài tự dựng (không phụ thuộc nội dung): gốc ['A','B','C','D'], đáp án gốc là 'D' (chỉ số 3); hiển thị theo order [2,3,0,1]
// tức ['C','D','A','B'], đáp án đúng ở vị trí 1; chọn sai: vị trí 0 là 'C' (gốc 2), vị trí 2 là 'A' (gốc 0), vị trí 3 là 'B' (gốc 1).
const TYPES = ['detail', 'vocabulary', 'inference', 'reasoning'];
function fakeSession({ topic = 'body', level = 2, p = 5, seed = 7, id = 'fake_passage' } = {}) {
  const order = [2, 3, 0, 1];
  const orig = ['A', 'B', 'C', 'D'];
  const questions = TYPES.map((type, i) => ({
    type,
    question: `Question text ${i}?`,
    choices: order.map((o) => orig[o]),
    answer: order.indexOf(3),
    order,
    explanation: `Because ${i}.`,
  }));
  return { topic, level, p, seed, passage: { id, title: 'Fake', text: ['One.', 'Two.'], glossary: [], questions: [] }, questions };
}
const right = (s) => current(s).question.answer;
const wrong = (s) => (current(s).question.answer + 1) % 4;
// Chơi hết: pick(state, index) trả vị trí đã xáo; ms theo câu.
function run(s, pick, ms = (i) => 1000 * (i + 1)) {
  let idx = 0;
  while (!isDone(s) && idx < 10) {
    s = answer(s, pick(s, idx), ms(idx));
    if (isDone(s)) break;
    s = next(s);
    idx++;
  }
  return s;
}
const wrongAt = (set) => (s, i) => (set.has(i) ? wrong(s) : right(s));
const res = (correct) => ({ correct, total: 4, stars: [0, 0, 1, 2, 3][correct] });

describe('chọn đoạn', () => {
  it('RDG-07: TOPICS đúng 5 chủ đề; pickPassage trả đoạn thuộc đúng (chủ đề, mức) và p là vị trí của nó trong danh sách theo thứ tự trong file', () => {
    expect([...TOPICS]).toEqual(['space', 'technology', 'body', 'environment', 'math_logic']);
    expect(TOPICS.every(isTopic)).toBe(true);
    for (const bad of ['cooking', '', 'Space', null, undefined, 3]) expect(isTopic(bad), String(bad)).toBe(false);
    const c = content();
    for (const topic of TOPICS) {
      for (const level of LEVELS) {
        const list = c[topic][String(level)];
        expect(passagesOf(topic, level), `${topic} ${level}`).toEqual(list);
        for (const seed of [1, 9, 4242]) {
          const { passage, p } = pickPassage(topic, level, seed, []);
          const where = `${topic} mức ${level} seed ${seed}`;
          expect(Number.isInteger(p), where).toBe(true);
          expect(list[p], where).toBeTruthy();
          expect(passage, where).toEqual(list[p]);
          expect(list.map((x) => x.id).indexOf(passage.id), where).toBe(p);
        }
      }
    }
  });

  it('RDG-07: cùng bốn tham số thì cùng đoạn; seed 1–50 với readIds rỗng chọn ra ít nhất 2 đoạn khác nhau ở mọi (chủ đề, mức)', () => {
    expect(pickPassage('body', 2, 99, [])).toEqual(pickPassage('body', 2, 99, []));
    const some = idsOf('space', 1).slice(0, 1);
    expect(pickPassage('space', 1, 5, some)).toEqual(pickPassage('space', 1, 5, [...some]));
    for (const topic of TOPICS) {
      for (const level of LEVELS) {
        const seen = new Set(Array.from({ length: 50 }, (_, i) => pickPassage(topic, level, i + 1, []).passage.id));
        expect(seen.size, `${topic} mức ${level}`).toBeGreaterThanOrEqual(2);
      }
    }
  });

  it('RDG-08: readIds có một số đoạn nhưng chưa phải tất cả thì chỉ trả đoạn chưa đọc, với mọi seed 1–50', () => {
    for (const topic of TOPICS) {
      for (const level of LEVELS) {
        const ids = idsOf(topic, level);
        const cases = [ids.slice(0, 1), ids.slice(0, ids.length - 1), ids.filter((_, i) => i % 2 === 0 && i < ids.length - 1), ids.slice(1)];
        for (const read of cases) {
          for (let seed = 1; seed <= 50; seed++) {
            const { passage, p } = pickPassage(topic, level, seed, read);
            expect(read, `${topic} mức ${level} seed ${seed}: ${passage.id} đã đọc`).not.toContain(passage.id);
            expect(ids[p]).toBe(passage.id);
          }
        }
      }
    }
  });

  it('RDG-08: chỉ còn một đoạn chưa đọc thì mọi seed đều trả đúng đoạn đó', () => {
    const ids = idsOf('environment', 2);
    for (let keep = 0; keep < ids.length; keep++) {
      const read = ids.filter((_, i) => i !== keep);
      for (const seed of [1, 2, 3, 17, 50]) expect(pickPassage('environment', 2, seed, read).passage.id).toBe(ids[keep]);
    }
  });

  it('RDG-08: tất cả đã đọc thì quay vòng: vẫn trả đoạn của (chủ đề, mức) đó, không lỗi, và không chỉ một đoạn', () => {
    for (const topic of TOPICS) {
      for (const level of LEVELS) {
        const ids = idsOf(topic, level);
        const seen = new Set();
        for (let seed = 1; seed <= 50; seed++) {
          const { passage, p } = pickPassage(topic, level, seed, ids);
          expect(ids, `${topic} mức ${level}`).toContain(passage.id);
          expect(ids[p]).toBe(passage.id);
          seen.add(passage.id);
        }
        expect(seen.size, `${topic} mức ${level}`).toBeGreaterThanOrEqual(2);
      }
    }
  });

  it('RDG-08: id lạ hay không phải chuỗi trong readIds bị bỏ qua; id của (chủ đề, mức) khác không làm hết đoạn chưa đọc', () => {
    const ids = idsOf('math_logic', 1);
    const junk = ['zzz_not_real', '', 7, null, undefined, {}, [], true, ids[0].toUpperCase()];
    for (let seed = 1; seed <= 20; seed++) {
      expect(() => pickPassage('math_logic', 1, seed, junk)).not.toThrow();
      // Chỉ còn ids[2] chưa đọc, xen lẫn rác.
      const read = [...junk, ...ids.filter((_, i) => i !== 2)];
      expect(pickPassage('math_logic', 1, seed, read).passage.id).toBe(ids[2]);
    }
    // Rác và id của mức/chủ đề khác không ảnh hưởng: kết quả như readIds rỗng.
    const others = [...junk, ...idsOf('math_logic', 2), ...idsOf('space', 1)];
    for (let seed = 1; seed <= 20; seed++) expect(pickPassage('math_logic', 1, seed, others)).toEqual(pickPassage('math_logic', 1, seed, []));
  });
});

describe('dựng bài', () => {
  it('RDG-09: đúng 4 câu theo thứ tự trong file; lựa chọn là hoán vị, chỉ số đáp án trỏ đúng chữ gốc, order[i] là chỉ số gốc', () => {
    const c = content();
    for (const topic of TOPICS) {
      for (const level of LEVELS) {
        const list = c[topic][String(level)];
        for (const [p, passage] of list.entries()) {
          for (const seed of [1, 9, 4242]) {
            const where = `${passage.id} seed ${seed}`;
            const before = structuredClone(passage);
            const s = buildSession(passage, seed);
            expect(passage, `${where}: không sửa passage`).toEqual(before);
            expect(s.passage, where).toEqual(passage);
            expect(s).toMatchObject({ topic, level, p, seed });
            expect(s.questions, where).toHaveLength(4);
            s.questions.forEach((x, i) => {
              const orig = passage.questions[i];
              const w = `${where} câu ${i + 1}`;
              expect(x.type, w).toBe(orig.type);
              expect(x.question, w).toBe(orig.question);
              expect(x.explanation, w).toBe(orig.explanation);
              expect(x.choices, w).toHaveLength(4);
              expect([...x.choices].sort(), w).toEqual([...orig.choices].sort());
              expect([...x.order].sort(), w).toEqual([0, 1, 2, 3]);
              expect(x.choices.map((_, k) => orig.choices[x.order[k]]), w).toEqual(x.choices);
              expect(x.choices[x.answer], w).toBe(orig.choices[orig.answer]);
            });
          }
        }
      }
    }
  });

  it('RDG-09: cùng passage và seed thì kết quả bằng nhau (so sánh sâu); seed 1–50 cho ít nhất một câu có thứ tự lựa chọn khác nhau giữa hai seed', () => {
    const passage = passagesOf('technology', 2)[1];
    expect(buildSession(passage, 99)).toEqual(buildSession(passage, 99));
    expect(buildSession(passage, 5)).toEqual(buildSession(structuredClone(passage), 5));
    const orders = new Map();
    for (let seed = 1; seed <= 50; seed++) buildSession(passage, seed).questions.forEach((q, i) => orders.set(i, new Set([...(orders.get(i) ?? []), q.order.join(',')])));
    expect([...orders.values()].some((s) => s.size > 1)).toBe(true);
  });
});

describe('trạng thái bài', () => {
  it('RDG-10: trả lời hợp lệ ghi lại đúng/sai, chỉ số đã chọn và explanation; không sửa state cũ', () => {
    const s0 = start(fakeSession());
    const before = structuredClone(s0);
    expect(feedback(s0)).toBeNull();
    expect(current(s0)).toMatchObject({ number: 1, of: 4 });
    expect(current(s0).question.type).toBe('detail');
    const s1 = answer(s0, right(s0), 800);
    expect(s0).toEqual(before);
    expect(feedback(s1)).toEqual({ ok: true, pick: right(s0), explanation: 'Because 0.' });
    const sw = answer(s0, wrong(s0), 800);
    expect(feedback(sw)).toEqual({ ok: false, pick: wrong(s0), explanation: 'Because 0.' });
    for (let i = 0; i < 4; i++) expect(feedback(answer(s0, i)).ok, `vị trí ${i}`).toBe(i === right(s0));
  });

  it('RDG-10: trả lời lần hai, chỉ số ngoài 0–3 hay không phải số nguyên thì bị bỏ qua', () => {
    const s0 = start(fakeSession());
    const s1 = answer(s0, right(s0));
    const b1 = structuredClone(s1);
    expect(answer(s1, wrong(s0))).toEqual(b1); // lần hai cho cùng câu
    expect(answer(s1, right(s0))).toEqual(b1);
    const b0 = structuredClone(s0);
    for (const bad of [-1, 4, 99, 1.5, NaN, Infinity, '1', null, undefined, [1], {}]) expect(answer(s0, bad), String(bad)).toEqual(b0);
  });

  it('RDG-10: next chỉ đi tiếp khi câu hiện tại đã trả lời; sang câu kế thì chưa có phản hồi', () => {
    const s0 = start(fakeSession());
    expect(next(s0)).toEqual(s0);
    let s = s0;
    for (let i = 0; i < 3; i++) {
      expect(current(s)).toMatchObject({ number: i + 1, of: 4 });
      expect(current(s).question.question).toBe(`Question text ${i}?`);
      s = next(answer(s, right(s)));
      expect(feedback(s)).toBeNull();
      expect(next(s)).toEqual(s);
    }
    expect(current(s)).toMatchObject({ number: 4, of: 4 });
    expect(isDone(s)).toBe(false);
  });

  it('RDG-10: bài kết thúc ngay sau câu thứ 4, kể cả khi sai hết; không câu nào bị hỏi lại; sau đó mọi thao tác bị bỏ qua', () => {
    for (const set of [new Set(), new Set([0, 1, 2, 3]), new Set([1])]) {
      let s = start(fakeSession());
      const seen = [];
      for (let i = 0; i < 4; i++) {
        expect(isDone(s), `chưa xong trước câu ${i + 1}`).toBe(false);
        seen.push(current(s).question.question);
        s = answer(s, set.has(i) ? wrong(s) : right(s));
        if (i < 3) s = next(s);
      }
      expect(isDone(s)).toBe(true);
      expect(seen).toEqual(['Question text 0?', 'Question text 1?', 'Question text 2?', 'Question text 3?']);
      expect(current(s)).toMatchObject({ number: 4, of: 4 });
      expect(feedback(s)).not.toBeNull(); // màn hình còn hiện giải thích câu cuối
      const bd = structuredClone(s);
      expect(next(s)).toEqual(bd);
      expect(answer(s, 0)).toEqual(bd);
      expect(answer(s, right(s))).toEqual(bd);
    }
  });

  it('RDG-11: finish là null khi chưa kết thúc (kể cả đã trả lời 3 câu)', () => {
    let s = start(fakeSession());
    expect(finish(s)).toBeNull();
    expect(finish(answer(s, right(s)))).toBeNull();
    for (let i = 0; i < 3; i++) s = next(answer(s, right(s)));
    expect(finish(s)).toBeNull();
    expect(finish(answer(s, right(s)))).not.toBeNull();
  });

  it('RDG-11: bảng sao: 0–1 đúng 0 sao, 2 đúng 1 sao, 3 đúng 2 sao, 4 đúng 3 sao; total là 4', () => {
    const out = [];
    for (let correct = 0; correct <= 4; correct++) {
      const wrongSet = new Set(Array.from({ length: 4 - correct }, (_, i) => i));
      const r = finish(run(start(fakeSession()), wrongAt(wrongSet)));
      expect(r, `${correct} đúng`).toEqual({ correct, total: 4, stars: [0, 0, 1, 2, 3][correct] });
      out.push(r.stars);
    }
    expect(out).toEqual([0, 0, 1, 2, 3]);
    // Câu sai ở vị trí nào cũng không đổi kết quả.
    expect(finish(run(start(fakeSession()), wrongAt(new Set([3])))).correct).toBe(3);
    expect(finish(run(start(fakeSession()), wrongAt(new Set([0, 2])))).stars).toBe(1);
  });

  it('RDG-11: chơi bài thật từ buildSession tới hết', () => {
    const passage = passagesOf('body', 1)[0];
    const s = run(start(buildSession(passage, 33)), wrongAt(new Set([0, 3])));
    expect(isDone(s)).toBe(true);
    expect(finish(s)).toEqual({ correct: 2, total: 4, stars: 1 });
    const t = run(start(buildSession(passage, 33)), wrongAt(new Set()));
    expect(finish(t)).toEqual({ correct: 4, total: 4, stars: 3 });
  });
});

describe('mở mức, sao và đoạn đã đọc', () => {
  const fresh = () => loadProgress(memStorage(), KID_ID);
  const sess = (topic, level, id = `x_${topic}_${level}`) => fakeSession({ topic, level, id });

  it('RDG-12: mặc định mọi chủ đề mức 1, 0 sao; đoạn mức 1 đúng ≥ 3 thì mở mức 2; đúng ≤ 2 thì không đổi mức đã mở', () => {
    let p = fresh();
    expect(Object.keys(p.topics).sort()).toEqual([...TOPICS].sort());
    for (const t of TOPICS) expect(p.topics[t], t).toEqual({ unlocked: 1, stars: [0, 0, 0] });
    expect(p.read).toEqual([]);
    p = afterSession(p, sess('space', 1), res(2));
    expect(p.topics.space).toEqual({ unlocked: 1, stars: [1, 0, 0] });
    p = afterSession(p, sess('space', 1), res(0));
    expect(p.topics.space).toEqual({ unlocked: 1, stars: [1, 0, 0] });
    p = afterSession(p, sess('space', 1), res(3));
    expect(p.topics.space).toEqual({ unlocked: 2, stars: [2, 0, 0] });
    const q = afterSession(fresh(), sess('body', 1), res(4));
    expect(q.topics.body).toEqual({ unlocked: 2, stars: [3, 0, 0] });
  });

  it('RDG-12: làm xong đoạn mức 2 đúng từ 3 câu thì mở mức 3 (EXP-24), sau đó mức đã mở không đổi; mức đã mở không giảm; sao từng mức chỉ tăng', () => {
    let p = afterSession(fresh(), sess('technology', 1), res(4));
    p = afterSession(p, sess('technology', 2), res(3));
    expect(p.topics.technology).toEqual({ unlocked: 3, stars: [3, 2, 0] });
    p = afterSession(p, sess('technology', 2), res(1)); // kém hơn: sao không giảm, mức không giảm
    expect(p.topics.technology).toEqual({ unlocked: 3, stars: [3, 2, 0] });
    p = afterSession(p, sess('technology', 1), res(0));
    expect(p.topics.technology).toEqual({ unlocked: 3, stars: [3, 2, 0] });
    p = afterSession(p, sess('technology', 2), res(4));
    expect(p.topics.technology).toEqual({ unlocked: 3, stars: [3, 3, 0] });
    // Chơi mức 2 khi mới có mức 1 (qua URL): cập nhật sao mức 2 nhưng không nhảy mức.
    const q = afterSession(fresh(), sess('environment', 2), res(4));
    expect(q.topics.environment).toEqual({ unlocked: 1, stars: [0, 3, 0] });
    const r = afterSession(fresh(), sess('environment', 2), res(0));
    expect(r.topics.environment).toEqual({ unlocked: 1, stars: [0, 0, 0] });
  });

  it('RDG-12: không đổi chủ đề khác; hàm thuần (không sửa progress cũ)', () => {
    const p0 = fresh();
    const before = structuredClone(p0);
    const p1 = afterSession(p0, sess('math_logic', 1), res(4));
    expect(p0).toEqual(before);
    expect(p1.topics.math_logic).toEqual({ unlocked: 2, stars: [3, 0, 0] });
    for (const t of TOPICS.filter((x) => x !== 'math_logic')) expect(p1.topics[t], t).toEqual({ unlocked: 1, stars: [0, 0, 0] });
  });

  it('RDG-13: lưu một bản ghi JSON ở khóa kl_reading_<profileId> gồm topics và read; mỗi bé một bản ghi riêng', () => {
    const st = memStorage();
    const [id1, id2] = idsOf('space', 1);
    expect(loadProgress(st, KID_ID)).toEqual({ topics: Object.fromEntries(TOPICS.map((t) => [t, { unlocked: 1, stars: [0, 0, 0] }])), read: [] });
    const p = afterSession(loadProgress(st, KID_ID), fakeSession({ topic: 'space', level: 1, id: id1 }), res(3));
    saveProgress(st, KID_ID, p);
    expect([...st.map.keys()]).toEqual([`kl_reading_${KID_ID}`]);
    const raw = JSON.parse(st.map.get(`kl_reading_${KID_ID}`));
    expect(Object.keys(raw).sort()).toEqual(['read', 'topics']);
    expect(Object.keys(raw.topics).every((k) => TOPICS.includes(k))).toBe(true);
    expect(raw.topics.space).toEqual({ unlocked: 2, stars: [2, 0, 0] });
    expect(raw.read).toEqual([id1]);
    const back = loadProgress(st, KID_ID);
    expect(back.topics.space).toEqual({ unlocked: 2, stars: [2, 0, 0] });
    expect(back.topics.body).toEqual({ unlocked: 1, stars: [0, 0, 0] });
    expect(back.read).toEqual([id1]);
    // Bé khác trên cùng máy có bản ghi riêng.
    expect(loadProgress(st, OTHER_ID)).toEqual(fresh());
    saveProgress(st, OTHER_ID, afterSession(loadProgress(st, OTHER_ID), fakeSession({ topic: 'body', level: 1, id: id2 }), res(4)));
    expect([...st.map.keys()].sort()).toEqual([`kl_reading_${KID_ID}`, `kl_reading_${OTHER_ID}`].sort());
    expect(loadProgress(st, KID_ID).topics.body).toEqual({ unlocked: 1, stars: [0, 0, 0] });
    expect(loadProgress(st, KID_ID).read).toEqual([id1]);
    expect(loadProgress(st, OTHER_ID).read).toEqual([id2]);
    expect(loadProgress(st, OTHER_ID).topics.space.unlocked).toBe(1);
  });

  it('RDG-13: giá trị lưu không phải JSON hay sai kiểu ở cấp ngoài cùng thì dùng mặc định, không ném lỗi', () => {
    const key = `kl_reading_${KID_ID}`;
    for (const bad of ['not json{', '[]', '"x"', 'null', '123', 'true', '']) {
      const p = loadProgress(memStorage({ [key]: bad }), KID_ID);
      expect(p, bad).toEqual(fresh());
    }
  });

  it('RDG-13: mức hay sao của một chủ đề ngoài khoảng hoặc sai kiểu thì chủ đề đó dùng mặc định, chủ đề hợp lệ khác vẫn giữ', () => {
    const key = `kl_reading_${KID_ID}`;
    const dflt = { unlocked: 1, stars: [0, 0, 0] };
    const bads = [
      { unlocked: 4, stars: [0, 0, 0] },
      { unlocked: 0, stars: [0, 0, 0] },
      { unlocked: 1.5, stars: [0, 0, 0] },
      { unlocked: '2', stars: [0, 0, 0] },
      { unlocked: 2, stars: [0, 4, 0] },
      { unlocked: 2, stars: [-1, 0, 0] },
      { unlocked: 2, stars: [0.5, 0, 0] },
      { unlocked: 2, stars: [0] },
      { unlocked: 2, stars: [0, 0, 0, 0] },
      { unlocked: 2, stars: 'abc' },
      { stars: [1, 1, 1] },
      { unlocked: 2 },
      'x',
      null,
      [],
    ];
    for (const b of bads) {
      const p = loadProgress(memStorage({ [key]: JSON.stringify({ topics: { space: b, body: { unlocked: 2, stars: [3, 1] } }, read: [] }) }), KID_ID);
      expect(p.topics.space, JSON.stringify(b)).toEqual(dflt);
      expect(p.topics.body, 'chủ đề hợp lệ khác vẫn giữ').toEqual({ unlocked: 2, stars: [3, 1, 0] });
    }
    // topics sai kiểu thì dùng mặc định cho tất cả chủ đề nhưng read hợp lệ vẫn giữ.
    const real = idsOf('space', 1)[0];
    for (const topics of ['x', 5, [], null]) {
      const p = loadProgress(memStorage({ [key]: JSON.stringify({ topics, read: [real] }) }), KID_ID);
      expect(p.topics, JSON.stringify(topics)).toEqual(fresh().topics);
      expect(p.read, JSON.stringify(topics)).toEqual([real]);
    }
    // Khóa chủ đề lạ bị bỏ qua.
    const p = loadProgress(memStorage({ [key]: JSON.stringify({ topics: { cooking: { unlocked: 2, stars: [3, 3] } }, read: [] }) }), KID_ID);
    expect(Object.keys(p.topics).sort()).toEqual([...TOPICS].sort());
  });

  it('RDG-13: read không phải mảng chuỗi thì dùng mặc định (chưa đọc đoạn nào); topics hợp lệ vẫn giữ', () => {
    const key = `kl_reading_${KID_ID}`;
    for (const read of ['abc', {}, 123, null, [1, 2, 3], [null], [{}], [[]]]) {
      const p = loadProgress(memStorage({ [key]: JSON.stringify({ topics: { space: { unlocked: 2, stars: [1, 1] } }, read }) }), KID_ID);
      expect(p.read, JSON.stringify(read)).toEqual([]);
      expect(p.topics.space, JSON.stringify(read)).toEqual({ unlocked: 2, stars: [1, 1, 0] });
    }
    const p = loadProgress(memStorage({ [key]: JSON.stringify({ topics: {} }) }), KID_ID);
    expect(p.read).toEqual([]);
  });

  it('RDG-13: read chỉ giữ id có thật trong content/reading.json (id lạ bị bỏ, thứ tự giữ nguyên)', () => {
    const key = `kl_reading_${KID_ID}`;
    const [a, b, c] = idsOf('technology', 2);
    const p = loadProgress(memStorage({ [key]: JSON.stringify({ topics: {}, read: [a, 'deleted_old_id', b, '<script>', c] }) }), KID_ID);
    expect(p.read).toEqual([a, b, c]);
    expect(p.read.every((x) => allIds().includes(x))).toBe(true);
    expect(loadProgress(memStorage({ [key]: JSON.stringify({ topics: {}, read: ['nope'] }) }), KID_ID).read).toEqual([]);
  });

  it('RDG-13: bộ nhớ bị chặn không ném lỗi khi đọc hay ghi', () => {
    const blocked = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); }, removeItem: () => {} };
    expect(() => loadProgress(blocked, KID_ID)).not.toThrow();
    expect(loadProgress(blocked, KID_ID)).toEqual(fresh());
    expect(() => saveProgress(blocked, KID_ID, fresh())).not.toThrow();
  });

  it('RDG-14: id của đoạn được thêm vào cuối read; đã có thì chuyển xuống cuối, không trùng', () => {
    const [a, b, c] = idsOf('space', 1);
    let p = fresh();
    p = afterSession(p, fakeSession({ topic: 'space', level: 1, id: a }), res(1));
    p = afterSession(p, fakeSession({ topic: 'space', level: 1, id: b }), res(4));
    p = afterSession(p, fakeSession({ topic: 'space', level: 1, id: c }), res(2));
    expect(p.read).toEqual([a, b, c]);
    p = afterSession(p, fakeSession({ topic: 'space', level: 1, id: a }), res(0));
    expect(p.read).toEqual([b, c, a]);
    p = afterSession(p, fakeSession({ topic: 'space', level: 1, id: a }), res(0));
    expect(p.read).toEqual([b, c, a]);
  });

  it('RDG-14: read giữ tối đa 200 id mới nhất; hàm thuần', () => {
    let p = fresh();
    const before = structuredClone(p);
    afterSession(p, sess('space', 1, 'id_0'), res(2));
    expect(p).toEqual(before);
    for (let i = 0; i < 230; i++) p = afterSession(p, sess('space', 1, `id_${i}`), res(2));
    expect(p.read).toHaveLength(200);
    expect(p.read[0]).toBe('id_30');
    expect(p.read.at(-1)).toBe('id_229');
    // Đưa một id cũ xuống cuối thì vẫn 200, không loại ai (id đã có không làm danh sách dài thêm).
    p = afterSession(p, sess('space', 1, 'id_100'), res(2));
    expect(p.read).toHaveLength(200);
    expect(p.read.at(-1)).toBe('id_100');
    expect(p.read.filter((x) => x === 'id_100')).toHaveLength(1);
    expect(p.read[0]).toBe('id_30');
    // Thêm một id mới thì id cũ nhất bị loại.
    p = afterSession(p, sess('space', 1, 'id_new'), res(2));
    expect(p.read).toHaveLength(200);
    expect(p.read.at(-1)).toBe('id_new');
    expect(p.read[0]).toBe('id_31');
  });

  it('RDG-14: chơi đoạn ép hay mức chưa mở vẫn ghi vào read nhưng không mở mức; mức 2 khi mới có mức 1 chỉ cập nhật sao', () => {
    const id = idsOf('body', 2)[0];
    const p = afterSession(fresh(), fakeSession({ topic: 'body', level: 2, id }), res(4));
    expect(p.read).toEqual([id]);
    expect(p.topics.body).toEqual({ unlocked: 1, stars: [0, 3, 0] });
  });

  it('RDG-14: kết quả gửi lên chỉ có trường của RDG-15, không có mức đã mở, read hay id đoạn', () => {
    const id = idsOf('space', 1)[0];
    const s = run(start(fakeSession({ topic: 'space', level: 1, id })), wrongAt(new Set()));
    const p = afterSession(fresh(), fakeSession({ topic: 'space', level: 1, id }), finish(s));
    expect(p.read).toEqual([id]);
    const sent = JSON.stringify(toAttempts(s));
    expect(sent).not.toContain(id);
    expect(sent).not.toMatch(/unlocked|read"|topics/);
    for (const a of toAttempts(s)) expect(Object.keys(a.params).sort()).toEqual(['ok', 'p', 'pick', 'q']);
  });
});

describe('kết quả gửi lên', () => {
  const state = (wrongSet, { ms = (i) => 1000 * (i + 1), session = fakeSession() } = {}) => run(start(session), wrongAt(wrongSet), ms);

  it('RDG-15: mỗi câu một kết quả theo thứ tự câu, đủ 11 trường; pick là chỉ số theo thứ tự gốc của choices', () => {
    const list = toAttempts(state(new Set([1, 3])));
    expect(list).toHaveLength(4);
    list.forEach((a, i) => {
      const wrongNow = i === 1 || i === 3;
      // fake: hiển thị ['C','D','A','B']; đúng ở vị trí 1 (chữ D, gốc 3); sai theo wrong() là vị trí 2 (chữ A, gốc 0)
      const pick = wrongNow ? 0 : 3;
      expect(Object.keys(a).sort(), `câu ${i + 1}`).toEqual(['answer', 'correct', 'error_code', 'game', 'hint_used', 'params', 'skill', 'step', 'template', 'tier', 'time_ms']);
      expect(a, `câu ${i + 1}`).toEqual({
        game: 'reading',
        skill: 'reading.body',
        template: `reading.${TYPES[i]}`,
        tier: 2,
        params: { p: 5, q: i + 1, pick, ok: wrongNow ? 0 : 1 },
        answer: String(pick),
        correct: !wrongNow,
        error_code: null,
        step: null,
        time_ms: 1000 * (i + 1),
        hint_used: false,
      });
    });
  });

  it('RDG-15: skill theo chủ đề, tier theo mức, p theo vị trí đoạn; time_ms nằm trong 0–3600000', () => {
    for (const topic of TOPICS) {
      const list = toAttempts(state(new Set(), { session: fakeSession({ topic, level: 1, p: 0 }) }));
      expect(list.map((a) => a.skill)).toEqual(Array(4).fill(`reading.${topic}`));
      expect(list.map((a) => a.tier)).toEqual([1, 1, 1, 1]);
      expect(list.map((a) => a.params.p)).toEqual([0, 0, 0, 0]);
    }
    const list = toAttempts(state(new Set(), { ms: (i) => [-50, 9_999_999, 400, 12.6][i] }));
    expect(list.map((a) => a.time_ms).slice(0, 3)).toEqual([0, 3600000, 400]);
    expect([12, 13]).toContain(list[3].time_ms); // làm tròn thành số nguyên
    for (const a of list) expect(Number.isInteger(a.time_ms) && a.time_ms >= 0 && a.time_ms <= 3600000).toBe(true);
  });

  it('RDG-15: chỉ lần trả lời đầu được ghi: trả lời lại cùng câu bị bỏ qua nên không đổi kết quả', () => {
    let s = start(fakeSession());
    s = answer(s, wrong(s), 100);
    s = answer(s, right(s), 200); // bị bỏ qua
    for (let i = 1; i < 4; i++) s = answer(next(s), right(s), 50);
    const list = toAttempts(s);
    expect(list).toHaveLength(4);
    expect(list[0]).toMatchObject({ correct: false, answer: '0', time_ms: 100, params: { q: 1, pick: 0, ok: 0 } });
    expect(list.slice(1).every((a) => a.correct && a.time_ms === 50)).toBe(true);
  });

  it('RDG-15: bài thật qua handleAttempts: 4 kết quả hợp lệ theo PRG-02, ghi đúng game, skill, template, params; không chứa chữ đoạn văn hay mã hồ sơ', async () => {
    const f = mockFetch(() => new Response(null, { status: 201 }));
    const passage = passagesOf('space', 1)[2];
    const s = run(start(buildSession(passage, 12)), wrongAt(new Set([0, 3])));
    const list = toAttempts(s);
    expect(list).toHaveLength(4);
    expect(list.map((a) => a.params.q)).toEqual([1, 2, 3, 4]);
    expect(list.map((a) => a.template)).toEqual(passage.questions.map((q) => `reading.${q.type}`));
    expect(list.every((a) => a.params.p === 2 && a.skill === 'reading.space' && a.tier === 1)).toBe(true);
    // pick là chỉ số gốc: đúng thì bằng answer gốc.
    list.forEach((a, i) => { if (a.correct) expect(a.params.pick).toBe(passage.questions[i].answer); else expect(a.params.pick).not.toBe(passage.questions[i].answer); });
    const cookie = `kl_kid=${await signKid(FAKE_ENV, KID_ID)}`;
    const res = await handleAttempts(req('/api/attempts', { method: 'POST', body: { attempts: list }, cookie }), FAKE_ENV);
    expect(res.status).toBe(200);
    const insert = f.mock.calls.find(([url, init]) => url.endsWith('/rest/v1/kid_attempts') && init.method === 'POST');
    const rows = JSON.parse(insert[1].body);
    expect(rows).toHaveLength(4);
    expect(rows.every((r) => r.game === 'reading' && r.skill === 'reading.space' && r.profile_id === KID_ID)).toBe(true);
    const sent = JSON.stringify(list);
    expect(sent).not.toMatch(/profile/i);
    expect(sent).not.toContain(passage.title);
    for (const para of passage.text) expect(sent).not.toContain(para);
    for (const q of passage.questions) for (const t of [q.question, q.explanation]) expect(sent).not.toContain(t);
  });
});
