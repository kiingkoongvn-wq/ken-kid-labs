// SCI-04..12: logic thuần của Science Quiz (lib/game/science.ts). Không đụng DOM.
//
// API mà test này yêu cầu (hợp đồng cho implementer; đặt tên theo lib/game/memory.ts):
//
//   TOPICS: readonly ['life', 'matter', 'earth_space', 'body', 'energy']      Topic = (typeof TOPICS)[number]
//   type SciTier = 1 | 2 | 3
//   type Question = {
//     id: string                // id trong content/science.json
//     q: number                 // vị trí của câu trong danh sách (chủ đề, tầng) theo thứ tự trong file (SCI-12)
//     question: string
//     choices: string[]         // ĐÃ XÁO (thứ tự hiển thị)
//     answer: number            // chỉ số đáp án đúng trong `choices` đã xáo
//     order: number[]           // order[i] = chỉ số trong `choices` GỐC của lựa chọn đang hiển thị ở vị trí i
//     explanation: string
//   }
//   type Station = { topic: Topic; tier: SciTier; seed: number; questions: Question[] }   // đúng 10 câu
//   buildStation(topic, tier, seed) => Station                    (SCI-04, SCI-05; thuần theo tham số)
//
//   Trạng thái một trạm (thuần: mọi hàm trả state mới, không sửa state cũ; thao tác bị bỏ qua thì trả state bằng state cũ):
//   start(station) => State                                       bắt đầu ở câu 1; `station` có thể do test tự dựng
//   current(state) => { question: Question; retry: boolean; number: number /* từ 1 */; of: number }
//        lượt đầu: number 1..10, of 10. Lượt hỏi lại: number 1..K, of K (K = số câu sai ở lượt đầu). Không bao giờ null:
//        sau câu cuối đã trả lời, current vẫn trả câu cuối (để màn hình còn hiện giải thích).
//   feedback(state) => null | { ok: boolean; pick: number /* vị trí đã xáo bé chọn */; explanation: string }
//        null nếu câu hiện tại chưa trả lời.
//   answer(state, i, elapsedMs = 0) => State                      (SCI-06) i: vị trí đã xáo; ghi lại ok, pick, explanation, thời gian
//        bị bỏ qua nếu: câu hiện tại đã trả lời, i không phải số nguyên 0..choices.length-1, i đã bị 50:50 loại, hoặc isDone.
//        Trả lời câu cuối của lượt đầu thì đưa các câu sai (theo thứ tự đã sai) vào hàng đợi hỏi lại (SCI-07).
//   next(state) => State                                          sang câu kế; bị bỏ qua nếu câu hiện tại chưa trả lời hoặc isDone
//   isDone(state) => boolean                                      true ngay khi câu cuối của hàng đợi được trả lời
//   help5050(state) => State                                      (SCI-08) một lần mỗi trạm, khi câu hiện tại chưa trả lời
//   eliminated(state) => number[]                                 vị trí đã xáo bị loại ở câu hiện tại ([] nếu chưa/không dùng)
//   canHelp(state) => boolean                                     còn dùng được 50:50 ở câu hiện tại
//   finish(state) => null | { correct: number; total: 10; stars: 0 | 1 | 2 | 3; wrongIds: string[] }    (SCI-09)
//
//   Tiến độ trên máy (SCI-10, SCI-11):
//   type Progress = Record<Topic, { unlocked: 1 | 2 | 3 | 4; stars: [number, number, number, number] }>
//   loadProgress(storage, profileId) => Progress                  luôn đủ 5 chủ đề; mặc định { unlocked: 1, stars: [0, 0, 0, 0] }
//   saveProgress(storage, profileId, progress) => void            khóa `kl_science_<profileId>`; không bao giờ ném lỗi
//   afterStation(progress, topic, tier, result /* kết quả của finish */) => Progress    thuần
//
//   Ghi kết quả (SCI-12):
//   toAttempts(state) => Attempt[]    mỗi câu đã trả lời ở LƯỢT ĐẦU một phần tử, theo thứ tự hỏi; lượt hỏi lại không tạo.
//        Attempt có đúng 11 trường: game, skill, template, tier, params, answer, correct, error_code, step, time_ms, hint_used.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { TOPICS, buildStation, start, current, feedback, answer, next, isDone, help5050, eliminated, canHelp, finish, loadProgress, saveProgress, afterStation, toAttempts } from '../../lib/game/science.ts';
import { FAKE_ENV, KID_ID, OTHER_ID, mockFetch, req } from '../helpers/fake.js';
import { handleAttempts } from '../../lib/server/progress.ts';
import { signKid } from '../../lib/server/profiles.ts';

const content = () => JSON.parse(readFileSync(new URL('../../content/science.json', import.meta.url), 'utf8'));
const memStorage = (init = {}) => {
  const m = new Map(Object.entries(init));
  return { map: m, getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
};

// Trạm tự dựng (không phụ thuộc nội dung): gốc ['A','B','C','D'(,…)] đáp án gốc là cuối; hiển thị theo order.
function fakeStation({ n = 4, seed = 7 } = {}) {
  const orig = ['A', 'B', 'C', 'D'].slice(0, n);
  const order = n === 4 ? [2, 3, 0, 1] : [2, 0, 1]; // 3 lựa chọn: hiển thị ['C','A','B'], đáp án gốc 'C'
  const origAnswer = n === 4 ? 3 : 2;
  const questions = Array.from({ length: 10 }, (_, i) => ({
    id: `fake_${i}`,
    q: i + 3,
    question: `Question text ${i}?`,
    choices: order.map((o) => orig[o]),
    answer: order.indexOf(origAnswer),
    order,
    explanation: `Because ${i}.`,
  }));
  return { topic: 'life', tier: 1, seed, questions };
}
const right = (s) => current(s).question.answer;
const wrong = (s) => (current(s).question.answer + 1) % current(s).question.choices.length;
// Chơi hết: pick(state, firstPassIndex|null) trả vị trí đã xáo; ms cố định mỗi câu.
function run(s, pick, ms = 1000) {
  let guard = 0;
  let idx = 0;
  while (!isDone(s) && guard++ < 50) {
    s = answer(s, pick(s, current(s).retry ? null : idx), ms);
    if (isDone(s)) break;
    s = next(s);
    idx++;
  }
  return s;
}
const wrongAt = (set) => (s, i) => (i !== null && set.has(i) ? wrong(s) : right(s));
const asked = (s0, pick) => {
  // Ghi lại dãy câu được hỏi: [{ id, retry }]
  const seen = [];
  let s = s0;
  let guard = 0;
  let idx = 0;
  while (!isDone(s) && guard++ < 50) {
    const c = current(s);
    seen.push({ id: c.question.id, retry: c.retry, number: c.number, of: c.of, question: c.question });
    s = answer(s, pick(s, c.retry ? null : idx), 500);
    if (isDone(s)) break;
    s = next(s);
    idx++;
  }
  return { seen, s };
};

describe('chia trạm', () => {
  it('SCI-04: đúng 10 câu khác nhau, thuộc đúng chủ đề và tầng; thứ tự lựa chọn là hoán vị, chỉ số đáp án trỏ đúng chữ gốc', () => {
    expect([...TOPICS]).toEqual(['life', 'matter', 'earth_space', 'body', 'energy']);
    const c = content();
    for (const topic of TOPICS) {
      for (const tier of [1, 2, 3]) {
        for (const seed of [1, 9, 4242]) {
          const st = buildStation(topic, tier, seed);
          const where = `${topic} tầng ${tier} seed ${seed}`;
          const list = c[topic][String(tier)];
          expect(st.questions, where).toHaveLength(10);
          const ids = st.questions.map((x) => x.id);
          expect(new Set(ids).size, where).toBe(10);
          for (const x of st.questions) {
            const orig = list.find((o) => o.id === x.id);
            expect(orig, `${where}: ${x.id} thuộc đúng chủ đề và tầng`).toBeTruthy();
            expect(x.q, x.id).toBe(list.indexOf(orig));
            expect(x.question).toBe(orig.question);
            expect(x.explanation).toBe(orig.explanation);
            expect([...x.choices].sort(), x.id).toEqual([...orig.choices].sort());
            expect([...x.order].sort(), x.id).toEqual(orig.choices.map((_, i) => i));
            expect(x.choices.map((_, i) => orig.choices[x.order[i]]), x.id).toEqual(x.choices);
            expect(x.choices[x.answer], x.id).toBe(orig.choices[orig.answer]);
          }
        }
      }
    }
  });

  it('SCI-05: cùng topic, tier, seed thì cùng kết quả; seed 1–50 cho ít nhất 40 chuỗi câu khác nhau; thứ tự lựa chọn đổi theo seed', () => {
    expect(buildStation('body', 2, 99)).toEqual(buildStation('body', 2, 99));
    expect(buildStation('energy', 3, 5)).toEqual(buildStation('energy', 3, 5));
    const seqs = new Set(Array.from({ length: 50 }, (_, i) => buildStation('life', 1, i + 1).questions.map((q) => q.id).join(',')));
    expect(seqs.size).toBeGreaterThanOrEqual(40);
    const orders = new Map();
    for (let seed = 1; seed <= 50; seed++) for (const q of buildStation('matter', 1, seed).questions) orders.set(q.id, new Set([...(orders.get(q.id) ?? []), q.order.join(',')]));
    expect([...orders.values()].some((s) => s.size > 1)).toBe(true);
  });
});

describe('trả lời một câu', () => {
  it('SCI-06: trả lời hợp lệ ghi lại ok, lựa chọn đã chọn và explanation; không sửa state cũ', () => {
    const s0 = start(fakeStation());
    const before = structuredClone(s0);
    expect(feedback(s0)).toBeNull();
    const s1 = answer(s0, right(s0), 800);
    expect(s0).toEqual(before);
    expect(feedback(s1)).toEqual({ ok: true, pick: right(s0), explanation: 'Because 0.' });
    const sw = answer(s0, wrong(s0), 800);
    expect(feedback(sw)).toEqual({ ok: false, pick: wrong(s0), explanation: 'Because 0.' });
  });

  it('SCI-06: trả lời lần hai, chỉ số ngoài phạm vi, hay lúc đã kết thúc thì bị bỏ qua', () => {
    const s0 = start(fakeStation());
    const s1 = answer(s0, right(s0));
    const b1 = structuredClone(s1);
    expect(answer(s1, wrong(s0))).toEqual(b1); // lần hai cho cùng câu
    const b0 = structuredClone(s0);
    for (const bad of [-1, 4, 99, 1.5, NaN, '1', null, undefined]) expect(answer(s0, bad), String(bad)).toEqual(b0);
    const done = run(start(fakeStation()), wrongAt(new Set()));
    expect(isDone(done)).toBe(true);
    const bd = structuredClone(done);
    expect(answer(done, 0)).toEqual(bd);
    expect(next(done)).toEqual(bd);
  });

  it('SCI-06: next chỉ chuyển câu khi đã trả lời', () => {
    const s0 = start(fakeStation());
    expect(current(s0)).toMatchObject({ retry: false, number: 1, of: 10 });
    expect(next(s0)).toEqual(s0);
    const s1 = next(answer(s0, right(s0)));
    expect(current(s1)).toMatchObject({ retry: false, number: 2, of: 10 });
    expect(current(s1).question.id).toBe('fake_1');
    expect(feedback(s1)).toBeNull();
  });
});

describe('hỏi lại câu sai', () => {
  it('SCI-07: không câu sai nào thì kết thúc ngay sau câu 10', () => {
    const { seen, s } = asked(start(fakeStation()), wrongAt(new Set()));
    expect(seen).toHaveLength(10);
    expect(seen.every((x) => !x.retry)).toBe(true);
    expect(isDone(s)).toBe(true);
  });

  it('SCI-07: câu sai ở lần đầu được hỏi lại đúng một lần, theo thứ tự đã sai, cùng thứ tự lựa chọn', () => {
    const { seen, s } = asked(start(fakeStation()), wrongAt(new Set([1, 4, 8])));
    expect(seen).toHaveLength(13);
    const first = seen.slice(0, 10);
    const retries = seen.slice(10);
    expect(retries.every((x) => x.retry)).toBe(true);
    expect(retries.map((x) => x.id)).toEqual(['fake_1', 'fake_4', 'fake_8']);
    expect(retries.map((x) => [x.number, x.of])).toEqual([[1, 3], [2, 3], [3, 3]]);
    expect(first.map((x) => x.number)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    for (const r of retries) expect(r.question).toEqual(first.find((x) => x.id === r.id).question);
    expect(isDone(s)).toBe(true);
  });

  it('SCI-07: lượt hỏi lại không đổi số câu đúng và không đưa câu vào hàng đợi lần nữa, kể cả khi sai tiếp; tối đa 20 câu', () => {
    // Sai hết 10 câu ở lượt đầu, rồi sai tiếp ở lượt hỏi lại.
    const allWrong = (s) => wrong(s);
    const { seen, s } = asked(start(fakeStation()), allWrong);
    expect(seen).toHaveLength(20);
    expect(seen.slice(10).map((x) => x.id)).toEqual(Array.from({ length: 10 }, (_, i) => `fake_${i}`));
    expect(isDone(s)).toBe(true);
    expect(finish(s)).toMatchObject({ correct: 0, total: 10 });
    // Sai ở lần đầu, đúng ở lượt hỏi lại: số câu đúng vẫn không tăng.
    const s2 = run(start(fakeStation()), wrongAt(new Set([0, 1, 2])));
    expect(finish(s2).correct).toBe(7);
  });
});

describe('50:50', () => {
  it('SCI-08: câu 4 lựa chọn loại đúng 2 lựa chọn sai, không bao giờ loại đáp án đúng', () => {
    const s0 = start(fakeStation({ n: 4 }));
    expect(canHelp(s0)).toBe(true);
    expect(eliminated(s0)).toEqual([]);
    const s1 = help5050(s0);
    const el = eliminated(s1);
    expect(el).toHaveLength(2);
    expect(new Set(el).size).toBe(2);
    expect(el.includes(right(s0))).toBe(false);
    for (const i of el) expect(i).toBeGreaterThanOrEqual(0), expect(i).toBeLessThan(4);
    expect(canHelp(s1)).toBe(false);
  });

  it('SCI-08: câu 3 lựa chọn loại đúng 1 lựa chọn sai', () => {
    const s1 = help5050(start(fakeStation({ n: 3 })));
    const el = eliminated(s1);
    expect(el).toHaveLength(1);
    expect(el.includes(right(s1))).toBe(false);
  });

  it('SCI-08: cùng seed và cùng câu thì loại cùng lựa chọn; mọi seed đều không loại đáp án đúng', () => {
    const a = eliminated(help5050(start(fakeStation({ seed: 21 }))));
    const b = eliminated(help5050(start(fakeStation({ seed: 21 }))));
    expect(a).toEqual(b);
    const seen = new Set();
    for (let seed = 1; seed <= 60; seed++) {
      const s = help5050(start(fakeStation({ seed })));
      expect(eliminated(s).includes(right(s)), `seed ${seed}`).toBe(false);
      seen.add(eliminated(s).join(','));
    }
    expect(seen.size).toBeGreaterThan(1); // có phụ thuộc seed, không phải luôn cùng một cặp
  });

  it('SCI-08: lựa chọn đã loại không chọn được; gọi lần hai, hay khi đã trả lời, hay ở câu sau đều bị bỏ qua', () => {
    const s1 = help5050(start(fakeStation()));
    const [gone] = eliminated(s1);
    const b1 = structuredClone(s1);
    expect(answer(s1, gone)).toEqual(b1);
    expect(help5050(s1)).toEqual(b1);
    const s2 = answer(s1, right(s1));
    expect(help5050(s2)).toEqual(s2); // đã trả lời
    const s3 = next(s2);
    expect(eliminated(s3)).toEqual([]);
    expect(canHelp(s3)).toBe(false); // một lần mỗi trạm
    expect(help5050(s3)).toEqual(s3);
    // Cả ở lượt hỏi lại.
    let s = start(fakeStation());
    s = help5050(s);
    const { s: end } = asked(s, wrongAt(new Set([2])));
    expect(isDone(end)).toBe(true);
    let t = run(help5050(start(fakeStation())), wrongAt(new Set([2])));
    expect(canHelp(t)).toBe(false);
  });
});

describe('kết thúc trạm và tính sao', () => {
  it('SCI-09: chưa kết thúc thì finish là null', () => {
    const s0 = start(fakeStation());
    expect(finish(s0)).toBeNull();
    expect(finish(answer(s0, right(s0)))).toBeNull();
    // Đã trả lời 10 câu nhưng còn lượt hỏi lại thì chưa xong.
    let s = s0;
    for (let i = 0; i < 10; i++) {
      s = answer(s, i === 0 ? wrong(s) : right(s));
      if (i < 9) s = next(s);
    }
    expect(isDone(s)).toBe(false);
    expect(finish(s)).toBeNull();
  });

  it('SCI-09: bảng sao: ≤5 đúng 0 sao, 6–7 một sao, 8–9 hai sao, 10 ba sao', () => {
    const stars = [];
    for (let correct = 0; correct <= 10; correct++) {
      const wrongSet = new Set(Array.from({ length: 10 - correct }, (_, i) => i));
      const r = finish(run(start(fakeStation()), wrongAt(wrongSet)));
      expect(r).toMatchObject({ correct, total: 10 });
      stars.push(r.stars);
    }
    expect(stars).toEqual([0, 0, 0, 0, 0, 0, 1, 1, 2, 2, 3]);
  });

  it('SCI-09: wrongIds là id các câu sai ở lần đầu theo thứ tự hỏi', () => {
    const r = finish(run(start(fakeStation()), wrongAt(new Set([7, 2, 5]))));
    expect(r).toEqual({ correct: 7, total: 10, stars: 1, wrongIds: ['fake_2', 'fake_5', 'fake_7'] });
    expect(finish(run(start(fakeStation()), wrongAt(new Set())))).toEqual({ correct: 10, total: 10, stars: 3, wrongIds: [] });
  });

  it('SCI-09: chơi trạm thật từ buildStation tới hết', () => {
    const st = buildStation('earth_space', 2, 33);
    const r = finish(run(start(st), wrongAt(new Set([0, 9]))));
    expect(r).toEqual({ correct: 8, total: 10, stars: 2, wrongIds: [st.questions[0].id, st.questions[9].id] });
  });
});

describe('mở tầng và lưu trên máy', () => {
  // Sửa ở giai đoạn Expert (spec expert-tier.md, EXP-09): 4 tầng, `stars` bốn số, `unlocked` tối đa 4;
  // bản ghi cũ 3 sao được đọc thành 4 sao (EXP-01).
  const res = (correct) => ({ correct, total: 10, stars: correct <= 5 ? 0 : correct <= 7 ? 1 : correct <= 9 ? 2 : 3, wrongIds: [] });
  const fresh = () => loadProgress(memStorage(), KID_ID);

  it('SCI-10: ≥ 6 đúng ở tầng cao nhất đã mở thì mở tầng kế (tối đa 4); ≤ 5 đúng thì không đổi', () => {
    let p = fresh();
    expect(p.life.unlocked).toBe(1);
    p = afterStation(p, 'life', 1, res(5));
    expect(p.life).toEqual({ unlocked: 1, stars: [0, 0, 0, 0] });
    p = afterStation(p, 'life', 1, res(6));
    expect(p.life).toEqual({ unlocked: 2, stars: [1, 0, 0, 0] });
    p = afterStation(p, 'life', 2, res(10));
    expect(p.life).toEqual({ unlocked: 3, stars: [1, 3, 0, 0] });
    p = afterStation(p, 'life', 3, res(10));
    expect(p.life).toEqual({ unlocked: 4, stars: [1, 3, 3, 0] });
    p = afterStation(p, 'life', 4, res(10));
    expect(p.life).toEqual({ unlocked: 4, stars: [1, 3, 3, 3] });
  });

  it('SCI-10: chơi tầng thấp hơn tầng đã mở thì không đổi tầng; sao chỉ tăng, tầng không bao giờ giảm', () => {
    let p = afterStation(afterStation(fresh(), 'body', 1, res(10)), 'body', 2, res(7));
    expect(p.body).toEqual({ unlocked: 3, stars: [3, 1, 0, 0] });
    p = afterStation(p, 'body', 1, res(6));
    expect(p.body).toEqual({ unlocked: 3, stars: [3, 1, 0, 0] });
    p = afterStation(p, 'body', 2, res(3));
    expect(p.body.unlocked).toBe(3);
    expect(p.body.stars).toEqual([3, 1, 0, 0]);
    p = afterStation(p, 'body', 2, res(9));
    expect(p.body.stars).toEqual([3, 2, 0, 0]);
  });

  it('SCI-10: chơi tầng cao hơn tầng đã mở (qua URL) thì cập nhật sao nhưng không nhảy tầng; không đổi chủ đề khác; thuần', () => {
    const p0 = fresh();
    const before = structuredClone(p0);
    const p1 = afterStation(p0, 'energy', 3, res(10));
    expect(p0).toEqual(before);
    expect(p1.energy).toEqual({ unlocked: 1, stars: [0, 0, 3, 0] });
    for (const t of TOPICS.filter((x) => x !== 'energy')) expect(p1[t]).toEqual({ unlocked: 1, stars: [0, 0, 0, 0] });
  });

  it('SCI-11: lưu trong khóa kl_science_<profileId> theo hồ sơ và chủ đề', () => {
    const st = memStorage();
    expect(loadProgress(st, KID_ID)).toEqual(Object.fromEntries(TOPICS.map((t) => [t, { unlocked: 1, stars: [0, 0, 0, 0] }])));
    saveProgress(st, KID_ID, afterStation(loadProgress(st, KID_ID), 'matter', 1, res(8)));
    expect([...st.map.keys()]).toEqual([`kl_science_${KID_ID}`]);
    const raw = JSON.parse(st.map.get(`kl_science_${KID_ID}`));
    expect(raw.matter).toEqual({ unlocked: 2, stars: [2, 0, 0, 0] });
    expect(Object.keys(raw).every((k) => TOPICS.includes(k))).toBe(true);
    const back = loadProgress(st, KID_ID);
    expect(back.matter).toEqual({ unlocked: 2, stars: [2, 0, 0, 0] });
    expect(back.life).toEqual({ unlocked: 1, stars: [0, 0, 0, 0] });
    expect(loadProgress(st, OTHER_ID).matter).toEqual({ unlocked: 1, stars: [0, 0, 0, 0] });
    saveProgress(st, OTHER_ID, afterStation(loadProgress(st, OTHER_ID), 'life', 1, res(10)));
    expect(loadProgress(st, KID_ID).life).toEqual({ unlocked: 1, stars: [0, 0, 0, 0] });
    expect(loadProgress(st, KID_ID).matter.unlocked).toBe(2);
  });

  it('SCI-11: giá trị hỏng, không phải JSON, hay ngoài khoảng thì dùng tầng 1 và 0 sao; bộ nhớ bị chặn không ném lỗi', () => {
    const key = `kl_science_${KID_ID}`;
    const dflt = { unlocked: 1, stars: [0, 0, 0, 0] };
    for (const bad of ['not json{', '[]', '"x"', 'null', '123']) expect(loadProgress(memStorage({ [key]: bad }), KID_ID).life, bad).toEqual(dflt);
    const bads = [
      { unlocked: 5, stars: [0, 0, 0, 0] },
      { unlocked: 0, stars: [0, 0, 0, 0] },
      { unlocked: 1.5, stars: [0, 0, 0, 0] },
      { unlocked: '2', stars: [0, 0, 0, 0] },
      { unlocked: 2, stars: [0, 4, 0, 0] },
      { unlocked: 2, stars: [0, -1, 0, 0] },
      { unlocked: 2, stars: [0, 0] },
      { unlocked: 2, stars: [0, 0, 0, 0, 0, 0] }, // Sửa 12/2026 (MHA-10): 5 sao là hợp lệ
      { unlocked: 2, stars: 'abc' },
      { stars: [1, 1, 1, 1] },
    ];
    for (const b of bads) {
      const p = loadProgress(memStorage({ [key]: JSON.stringify({ life: b, body: { unlocked: 2, stars: [3, 0, 0, 0] } }) }), KID_ID);
      expect(p.life, JSON.stringify(b)).toEqual(dflt);
      expect(p.body, 'chủ đề hợp lệ khác vẫn giữ').toEqual({ unlocked: 2, stars: [3, 0, 0, 0] });
    }
    const blocked = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); }, removeItem: () => {} };
    expect(() => loadProgress(blocked, KID_ID)).not.toThrow();
    expect(loadProgress(blocked, KID_ID).life).toEqual(dflt);
    expect(() => saveProgress(blocked, KID_ID, fresh())).not.toThrow();
  });
});

describe('kết quả gửi lên', () => {
  const stationState = (wrongSet, { help = -1, ms = (i) => 1000 * (i + 1) } = {}) => {
    let s = start(fakeStation());
    let idx = 0;
    let guard = 0;
    while (!isDone(s) && guard++ < 50) {
      const first = !current(s).retry;
      if (first && idx === help) s = help5050(s);
      s = answer(s, first && wrongSet.has(idx) ? wrong(s) : right(s), first ? ms(idx) : 99999);
      if (isDone(s)) break;
      s = next(s);
      idx++;
    }
    return s;
  };

  it('SCI-12: mỗi câu ở lượt đầu tạo đúng một kết quả; lượt hỏi lại không tạo; pick theo thứ tự gốc của choices', () => {
    const s = stationState(new Set([1, 6]));
    const list = toAttempts(s);
    expect(list).toHaveLength(10);
    list.forEach((a, i) => {
      const wrongNow = i === 1 || i === 6;
      // fake: hiển thị ['C','D','A','B'] (order [2,3,0,1]), đúng ở vị trí 1 (chữ D, gốc 3); sai theo wrong() là vị trí 2 (chữ A, gốc 0)
      const pick = wrongNow ? 0 : 3;
      expect(a, `câu ${i + 1}`).toEqual({
        game: 'science',
        skill: 'science.life',
        template: 'science.q',
        tier: 1,
        params: { q: i + 3, pick, ok: wrongNow ? 0 : 1 },
        answer: String(pick),
        correct: !wrongNow,
        error_code: null,
        step: null,
        time_ms: 1000 * (i + 1),
        hint_used: false,
      });
    });
  });

  it('SCI-12: hint_used chỉ true ở câu đã dùng 50:50; time_ms nằm trong 0–3600000', () => {
    const list = toAttempts(stationState(new Set(), { help: 3, ms: (i) => (i === 0 ? -50 : i === 1 ? 9_999_999 : 400) }));
    expect(list.map((a) => a.hint_used)).toEqual([false, false, false, true, false, false, false, false, false, false]);
    expect(list[0].time_ms).toBe(0);
    expect(list[1].time_ms).toBe(3600000);
    for (const a of list) expect(Number.isInteger(a.time_ms) && a.time_ms >= 0 && a.time_ms <= 3600000).toBe(true);
  });

  it('SCI-12: kết quả hợp lệ theo PRG-02 và không chứa chữ câu hỏi hay mã hồ sơ; trạm thật qua handleAttempts', async () => {
    const f = mockFetch(() => new Response(null, { status: 201 }));
    const st = buildStation('life', 1, 12);
    const s = run(start(st), wrongAt(new Set([0, 3])));
    const list = toAttempts(s);
    expect(list).toHaveLength(10);
    expect(list.map((a) => a.params.q)).toEqual(st.questions.map((x) => x.q));
    const cookie = `kl_kid=${await signKid(FAKE_ENV, KID_ID)}`;
    const res = await handleAttempts(req('/api/attempts', { method: 'POST', body: { attempts: list }, cookie }), FAKE_ENV);
    expect(res.status).toBe(200);
    const insert = f.mock.calls.find(([url, init]) => url.endsWith('/rest/v1/kid_attempts') && init.method === 'POST');
    const rows = JSON.parse(insert[1].body);
    expect(rows).toHaveLength(10);
    expect(rows.every((r) => r.game === 'science' && r.skill === 'science.life' && r.profile_id === KID_ID)).toBe(true);
    const sent = JSON.stringify(list);
    expect(sent).not.toMatch(/profile/i);
    for (const q of st.questions) expect(sent).not.toContain(q.question);
  });
});
