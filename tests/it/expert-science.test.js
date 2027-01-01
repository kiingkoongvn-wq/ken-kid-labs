// EXP-05..11: Science Quiz tầng 4 "Expert": nội dung (content/science.json khóa "4"), trạm, mở tầng, kết quả gửi lên, Daily không đổi.
//
// Hợp đồng cho implementer:
//   content/science.json: mỗi chủ đề có thêm "4": [ câu, … ] (>= 14 câu mỗi chủ đề; id bắt đầu `x_`), nội dung chỉ THÊM, không đổi tầng 1–3.
//   lib/game/science.ts: SciTier = 1 | 2 | 3 | 4; buildStation(topic, 4, seed) hợp lệ, tier ngoài 1–4 (0, 5, 2.5, '4') ném lỗi;
//     TopicProgress = { unlocked: 1..4, stars: [n, n, n, n] }; loadProgress đọc bản ghi cũ 3 sao thành 4 sao; afterStation(…, 4, …) ghi stars[3].
//   Nội dung tầng 4 do Claude soạn; phụ huynh phải đọc duyệt trước khi merge (không kiểm tự động ở đây).
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import {
  TOPICS, bankOf, buildStation, start, current, answer, next, isDone, help5050, eliminated, canHelp, finish, loadProgress, saveProgress, afterStation, toAttempts,
} from '../../lib/game/science.ts';
import { buildDaily } from '../../lib/game/daily.ts';
import { addDays } from '../../lib/game/schedule.ts';
import { FAKE_ENV, KID_ID, OTHER_ID, mockFetch, req } from '../helpers/fake.js';
import { handleAttempts } from '../../lib/server/progress.ts';
import { signKid } from '../../lib/server/profiles.ts';

const content = () => JSON.parse(readFileSync(new URL('../../content/science.json', import.meta.url), 'utf8'));
const tier4 = (c, t) => c[t]?.['4'] ?? [];
const all4 = (c) => TOPICS.flatMap((t) => tier4(c, t).map((q) => ({ t, q, where: `${t}/4/${q.id}` })));
const len = (s) => [...s].length;
const memStorage = (init = {}) => {
  const m = new Map(Object.entries(init));
  return { map: m, getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
};
const allStrings = (v) => (typeof v === 'string' ? [v] : Array.isArray(v) ? v.flatMap(allStrings) : v && typeof v === 'object' ? Object.entries(v).flatMap(([k, x]) => [k, ...allStrings(x)]) : []);
const ceilPct = (n, pct) => Math.ceil((n * pct) / 100);

describe('nội dung Science tầng 4', () => {
  it('EXP-05: mỗi chủ đề có khóa "4" với ít nhất 14 câu; tầng 4 tổng ít nhất 70; cả file ít nhất 250; các khóa tầng còn lại giữ nguyên', () => {
    const c = content();
    let t4 = 0;
    let total = 0;
    for (const t of TOPICS) {
      expect(Object.keys(c[t]).sort(), t).toEqual(['1', '2', '3', '4']);
      expect(Array.isArray(c[t]['4']), `${t}/4`).toBe(true);
      expect(c[t]['4'].length, `${t}/4`).toBeGreaterThanOrEqual(14);
      t4 += c[t]['4'].length;
      for (const r of ['1', '2', '3', '4']) total += c[t][r].length;
    }
    expect(t4).toBeGreaterThanOrEqual(70);
    expect(total).toBeGreaterThanOrEqual(250);
  });

  it('EXP-05: nội dung tầng 1–3 giữ nguyên (q là vị trí trong danh sách: chỉ thêm tầng 4, không sửa hay đổi thứ tự tầng cũ)', () => {
    const c = content();
    expect(tier4(c, 'life').length, 'tầng 4 phải tồn tại để phép thử có nghĩa').toBeGreaterThanOrEqual(14);
    const GOLD = {
      life: ['e1f87ad47d6dfa7a', 'f6020581a255bfe7', '4de116686b9e0a54'],
      matter: ['374f3e01b7bb3cf3', 'd231d6c430cd0e1b', '37a9a71efe97958f'],
      earth_space: ['22c2908ed629d893', 'da8d110cf72202b3', 'd4393febe57bb819'],
      body: ['dae0c9d392424ee5', '4b098d50a928196a', '1f7d25ffae541c5c'],
      energy: ['a28ca54af4f80d65', 'af8a6cc564969b34', 'cf182f0ea4e2e4f8'],
    };
    for (const t of TOPICS) {
      // Sửa 12/2026 (SET-05): chỉ khóa 12 câu gốc đầu mỗi tầng; thêm câu mới vào cuối danh sách thì được (xem specs/more-sets.md).
      const got = ['1', '2', '3'].map((r) => createHash('sha256').update(JSON.stringify(c[t][r].slice(0, 12))).digest('hex').slice(0, 16));
      expect(got, t).toEqual(GOLD[t]);
    }
  });

  it('EXP-05: mỗi câu tầng 4 đúng ràng buộc SCI-01 (id, question 1–120, 3–4 choices 1–50 ký tự, answer nguyên trong choices, explanation 1–140)', () => {
    const list = all4(content());
    expect(list.length).toBeGreaterThanOrEqual(70);
    for (const { where, q } of list) {
      expect(Object.keys(q).sort(), where).toEqual(['answer', 'choices', 'explanation', 'id', 'question']);
      expect(q.id, where).toMatch(/^[a-z0-9_]{1,40}$/);
      expect(typeof q.question, where).toBe('string');
      expect(len(q.question), where).toBeGreaterThanOrEqual(1);
      expect(len(q.question), where).toBeLessThanOrEqual(120);
      expect([3, 4], where).toContain(q.choices.length);
      for (const ch of q.choices) {
        expect(typeof ch, where).toBe('string');
        expect(len(ch), `${where}: ${ch}`).toBeGreaterThanOrEqual(1);
        expect(len(ch), `${where}: ${ch}`).toBeLessThanOrEqual(50);
      }
      expect(Number.isInteger(q.answer), where).toBe(true);
      expect(q.answer, where).toBeGreaterThanOrEqual(0);
      expect(q.answer, where).toBeLessThan(q.choices.length);
      expect(len(q.explanation), where).toBeGreaterThanOrEqual(1);
      expect(len(q.explanation), where).toBeLessThanOrEqual(140);
    }
  });

  it('EXP-05: SCI-02, SCI-03 áp cho tầng 4: id không trùng trong cả file, lựa chọn không trùng, không http, www., ://, <, >', () => {
    const c = content();
    expect(all4(c).length).toBeGreaterThanOrEqual(70);
    const ids = TOPICS.flatMap((t) => ['1', '2', '3', '4'].flatMap((r) => c[t][r].map((q) => q.id)));
    expect(ids.filter((id, i) => ids.indexOf(id) !== i)).toEqual([]);
    for (const { where, q } of all4(c)) {
      const norm = q.choices.map((x) => x.trim().toLowerCase());
      expect(new Set(norm).size, `${where}: lựa chọn trùng`).toBe(norm.length);
    }
    const bad = /http|www\.|:\/\/|[<>]/i;
    const strings = allStrings(TOPICS.map((t) => tier4(c, t)));
    expect(strings.length).toBeGreaterThan(70 * 5);
    expect(strings.filter((s) => bad.test(s))).toEqual([]);
  });

  it('EXP-06: id mọi câu tầng 4 bắt đầu bằng x_', () => {
    const list = all4(content());
    expect(list.length).toBeGreaterThanOrEqual(70);
    expect(list.filter(({ q }) => !q.id.startsWith('x_')).map((x) => x.where)).toEqual([]);
  });

  it('EXP-06: question tầng 4 không trùng nhau trong chủ đề và không trùng (không phân biệt hoa thường, bỏ khoảng trắng đầu cuối) question tầng 1–3 cùng chủ đề', () => {
    const c = content();
    expect(all4(c).length).toBeGreaterThanOrEqual(70);
    const norm = (s) => s.trim().toLowerCase();
    for (const t of TOPICS) {
      const mine = tier4(c, t).map((q) => norm(q.question));
      expect(mine.filter((x, i) => mine.indexOf(x) !== i), `${t}: trùng trong tầng 4`).toEqual([]);
      const old = new Set(['1', '2', '3'].flatMap((r) => c[t][r].map((q) => norm(q.question))));
      expect(mine.filter((x) => old.has(x)), `${t}: trùng tầng 1–3`).toEqual([]);
    }
  });

  it('EXP-06: explanation không rỗng sau khi bỏ khoảng trắng và khác question; không chuỗi nào có khoảng trắng thừa đầu cuối hay xuống dòng', () => {
    const c = content();
    expect(all4(c).length).toBeGreaterThanOrEqual(70);
    for (const { where, q } of all4(c)) {
      expect(q.explanation.trim().length, where).toBeGreaterThan(0);
      expect(q.explanation.trim(), where).not.toBe(q.question.trim());
    }
    const strings = allStrings(TOPICS.map((t) => tier4(c, t)));
    expect(strings.filter((s) => s !== s.trim())).toEqual([]);
    expect(strings.filter((s) => /[\r\n]/.test(s))).toEqual([]);
  });

  it('EXP-07: (a) ít nhất 80% câu tầng 4 có 4 lựa chọn', () => {
    const list = all4(content());
    expect(list.length).toBeGreaterThanOrEqual(70);
    const four = list.filter(({ q }) => q.choices.length === 4).length;
    expect(four / list.length, `${four}/${list.length}`).toBeGreaterThanOrEqual(0.8);
  });

  it('EXP-07: (b) mỗi chỉ số 0–3 là đáp án của ít nhất một câu 4 lựa chọn trong mỗi chủ đề, không chỉ số nào quá 40% (làm tròn lên); toàn tầng 4 mỗi chỉ số chiếm 15–35%', () => {
    const c = content();
    expect(all4(c).length).toBeGreaterThanOrEqual(70);
    const overall = [0, 0, 0, 0];
    for (const t of TOPICS) {
      const qs = tier4(c, t).filter((q) => q.choices.length === 4);
      const cnt = [0, 0, 0, 0];
      for (const q of qs) cnt[q.answer]++;
      const cap = ceilPct(qs.length, 40);
      for (let i = 0; i < 4; i++) {
        expect(cnt[i], `${t}: chỉ số ${i} chưa là đáp án của câu nào (${cnt})`).toBeGreaterThanOrEqual(1);
        expect(cnt[i], `${t}: chỉ số ${i} quá ${cap}/${qs.length} (${cnt})`).toBeLessThanOrEqual(cap);
        overall[i] += cnt[i];
      }
    }
    const n = overall.reduce((a, b) => a + b, 0);
    expect(n).toBeGreaterThanOrEqual(56);
    for (let i = 0; i < 4; i++) {
      expect(overall[i] / n, `chỉ số ${i}: ${overall}`).toBeGreaterThanOrEqual(0.15);
      expect(overall[i] / n, `chỉ số ${i}: ${overall}`).toBeLessThanOrEqual(0.35);
    }
  });

  it('EXP-07: (c) lựa chọn đúng là lựa chọn dài nhất duy nhất ở không quá 35% số câu tầng 4 và không quá 40% (làm tròn lên) mỗi chủ đề', () => {
    const c = content();
    const list = all4(c);
    expect(list.length).toBeGreaterThanOrEqual(70);
    const uniqueLongest = (q) => {
      const lens = q.choices.map(len);
      const max = Math.max(...lens);
      return lens[q.answer] === max && lens.filter((l) => l === max).length === 1;
    };
    const total = list.filter(({ q }) => uniqueLongest(q)).length;
    expect(total / list.length, `${total}/${list.length}`).toBeLessThanOrEqual(0.35);
    for (const t of TOPICS) {
      const qs = tier4(c, t);
      const k = qs.filter(uniqueLongest).length;
      expect(k, `${t}: ${k}/${qs.length}`).toBeLessThanOrEqual(ceilPct(qs.length, 40));
    }
  });

  it('EXP-07: (d) trong mỗi câu tầng 4, lựa chọn dài nhất không dài quá 3 lần lựa chọn ngắn nhất', () => {
    const list = all4(content());
    expect(list.length).toBeGreaterThanOrEqual(70);
    for (const { where, q } of list) {
      const lens = q.choices.map(len);
      expect(Math.max(...lens), `${where}: ${JSON.stringify(q.choices)}`).toBeLessThanOrEqual(3 * Math.min(...lens));
    }
  });
});

// ---------- trạm tầng 4 ----------
const right = (s) => current(s).question.answer;
const wrong = (s) => (current(s).question.answer + 1) % current(s).question.choices.length;
function play(s, pick) {
  let idx = 0;
  let guard = 0;
  while (!isDone(s) && guard++ < 60) {
    s = answer(s, pick(s, current(s).retry ? null : idx), 700);
    if (isDone(s)) break;
    s = next(s);
    idx++;
  }
  return s;
}
const wrongAt = (set) => (s, i) => (i !== null && set.has(i) ? wrong(s) : right(s));

describe('trạm Science tầng 4', () => {
  it('EXP-08: buildStation(topic, 4, seed) trả đúng 10 câu khác nhau thuộc đúng chủ đề và tầng 4, station.tier là 4, thứ tự lựa chọn là hoán vị trỏ đúng chữ gốc', () => {
    const c = content();
    for (const topic of TOPICS) {
      for (const seed of [1, 9, 4242]) {
        const st = buildStation(topic, 4, seed);
        const where = `${topic} tầng 4 seed ${seed}`;
        expect(st.tier, where).toBe(4);
        expect(st.topic, where).toBe(topic);
        expect(st.seed, where).toBe(seed);
        expect(st.questions, where).toHaveLength(10);
        expect(new Set(st.questions.map((x) => x.id)).size, where).toBe(10);
        const list = c[topic]['4'];
        for (const x of st.questions) {
          const orig = list.find((o) => o.id === x.id);
          expect(orig, `${where}: ${x.id} thuộc tầng 4 của chủ đề`).toBeTruthy();
          expect(x.q, x.id).toBe(list.indexOf(orig));
          expect(x.question).toBe(orig.question);
          expect(x.explanation).toBe(orig.explanation);
          expect([...x.order].sort(), x.id).toEqual(orig.choices.map((_, i) => i));
          expect(x.choices[x.answer], x.id).toBe(orig.choices[orig.answer]);
          expect(bankOf(topic, 4)[x.q].id).toBe(x.id);
        }
      }
    }
  });

  it('EXP-08: SCI-05 cho tầng 4: cùng (topic, seed) cùng kết quả; seed 1–50 cho ít nhất 40 chuỗi câu hỏi khác nhau; có câu đổi thứ tự lựa chọn giữa hai seed', () => {
    expect(buildStation('body', 4, 99)).toEqual(buildStation('body', 4, 99));
    const seqs = new Set(Array.from({ length: 50 }, (_, i) => buildStation('life', 4, i + 1).questions.map((q) => q.id).join(',')));
    expect(seqs.size).toBeGreaterThanOrEqual(40);
    const orders = new Map();
    for (let seed = 1; seed <= 50; seed++) for (const q of buildStation('matter', 4, seed).questions) orders.set(q.id, new Set([...(orders.get(q.id) ?? []), q.order.join(',')]));
    expect([...orders.values()].some((s) => s.size > 1)).toBe(true);
  });

  it('EXP-08: buildStation với tier ngoài 1–4 (0, 5, 2.5, "4") ném lỗi, không trả trạm rỗng hay thiếu câu; tier 4 hợp lệ thì không ném', () => {
    expect(() => buildStation('life', 4, 3)).not.toThrow();
    for (const tier of [0, 5, 2.5, '4', -1, NaN, null, undefined]) expect(() => buildStation('life', tier, 3), `tier ${String(tier)}`).toThrow();
  });

  it('EXP-08: SCI-07 trên trạm tầng 4: câu sai được hỏi lại đúng một lần theo thứ tự đã sai; không câu sai thì kết thúc ngay sau câu 10', () => {
    const st = buildStation('energy', 4, 12);
    const seen = [];
    let s = start(st);
    let idx = 0;
    const set = new Set([1, 4, 8]);
    let guard = 0;
    while (!isDone(s) && guard++ < 40) {
      const c = current(s);
      seen.push({ id: c.question.id, retry: c.retry, number: c.number, of: c.of });
      s = answer(s, wrongAt(set)(s, c.retry ? null : idx), 500);
      if (isDone(s)) break;
      s = next(s);
      idx++;
    }
    expect(seen).toHaveLength(13);
    expect(seen.slice(10).map((x) => x.id)).toEqual([1, 4, 8].map((i) => st.questions[i].id));
    expect(seen.slice(10).map((x) => [x.number, x.of])).toEqual([[1, 3], [2, 3], [3, 3]]);
    expect(finish(s)).toMatchObject({ correct: 7, total: 10 });
    expect(finish(play(start(st), wrongAt(new Set())))).toMatchObject({ correct: 10, total: 10, stars: 3, wrongIds: [] });
  });

  it('EXP-08: SCI-08 trên trạm tầng 4: 50:50 một lần mỗi trạm, loại floor(n/2) lựa chọn sai, không loại đáp án đúng, cùng seed cùng kết quả', () => {
    const st = buildStation('earth_space', 4, 21);
    const s0 = start(st);
    expect(canHelp(s0)).toBe(true);
    const s1 = help5050(s0);
    const q = current(s0).question;
    const gone = eliminated(s1);
    expect(gone).toHaveLength(Math.floor(q.choices.length / 2));
    expect(gone).not.toContain(q.answer);
    expect(eliminated(help5050(start(buildStation('earth_space', 4, 21))))).toEqual(gone);
    expect(canHelp(s1)).toBe(false);
    expect(help5050(s1)).toBe(s1);
  });

  it('EXP-08: SCI-09 trên trạm tầng 4: sao theo số câu đúng ở lần đầu (≤5: 0, 6–7: 1, 8–9: 2, 10: 3) và wrongIds đúng', () => {
    const st = buildStation('life', 4, 33);
    expect(finish(play(start(st), wrongAt(new Set([0, 9]))))).toEqual({ correct: 8, total: 10, stars: 2, wrongIds: [st.questions[0].id, st.questions[9].id] });
    expect(finish(play(start(st), wrongAt(new Set([0, 1, 2, 3])))).stars).toBe(1);
    expect(finish(play(start(st), wrongAt(new Set([0, 1, 2, 3, 4])))).stars).toBe(0);
  });
});

describe('tiến độ Science với tầng 4', () => {
  const res = (correct) => ({ correct, total: 10, stars: correct <= 5 ? 0 : correct <= 7 ? 1 : correct <= 9 ? 2 : 3, wrongIds: [] });
  const fresh = () => loadProgress(memStorage(), KID_ID);
  const key = `kl_science_${KID_ID}`;
  const DFLT = { unlocked: 1, stars: [0, 0, 0, 0] };

  it('EXP-09: afterStation(…, 4, …) ghi sao vào stars[3] và chỉ tăng', () => {
    let p = { ...fresh(), life: { unlocked: 4, stars: [3, 3, 2, 1] } };
    p = afterStation(p, 'life', 4, res(8));
    expect(p.life).toEqual({ unlocked: 4, stars: [3, 3, 2, 2] });
    p = afterStation(p, 'life', 4, res(6));
    expect(p.life.stars).toEqual([3, 3, 2, 2]);
    p = afterStation(p, 'life', 4, res(10));
    expect(p.life).toEqual({ unlocked: 4, stars: [3, 3, 2, 3] });
  });

  it('EXP-09: trạm tầng 3 có correct ≥ 6 khi unlocked là 3 thì unlocked thành 4; correct ≤ 5, tầng thấp hơn, hay tầng 4 thì không vượt 4 và không giảm', () => {
    const p3 = { ...fresh(), matter: { unlocked: 3, stars: [3, 3, 0, 0] } };
    expect(afterStation(p3, 'matter', 3, res(6)).matter).toEqual({ unlocked: 4, stars: [3, 3, 1, 0] });
    expect(afterStation(p3, 'matter', 3, res(10)).matter).toEqual({ unlocked: 4, stars: [3, 3, 3, 0] });
    expect(afterStation(p3, 'matter', 3, res(5)).matter).toEqual({ unlocked: 3, stars: [3, 3, 0, 0] });
    expect(afterStation(p3, 'matter', 2, res(10)).matter.unlocked).toBe(3);
    expect(afterStation(p3, 'matter', 1, res(10)).matter.unlocked).toBe(3);
    const p4 = { ...fresh(), matter: { unlocked: 4, stars: [3, 3, 3, 0] } };
    expect(afterStation(p4, 'matter', 4, res(10)).matter.unlocked).toBe(4);
    expect(afterStation(p4, 'matter', 3, res(10)).matter.unlocked).toBe(4);
    expect(afterStation(p4, 'matter', 1, res(0)).matter.unlocked).toBe(4);
  });

  it('EXP-09: tầng 4 qua URL khi chưa mở thì sao tăng nhưng không nhảy tầng; chủ đề này không đổi chủ đề khác; thuần', () => {
    const p0 = fresh();
    const before = structuredClone(p0);
    const p1 = afterStation(p0, 'body', 4, res(10));
    expect(p0).toEqual(before);
    expect(p1.body).toEqual({ unlocked: 1, stars: [0, 0, 0, 3] });
    for (const t of TOPICS.filter((x) => x !== 'body')) expect(p1[t], t).toEqual(DFLT);
    const p2 = afterStation({ ...p0, life: { unlocked: 3, stars: [1, 1, 0, 0] } }, 'life', 3, res(7));
    expect(p2.life.unlocked).toBe(4);
    for (const t of TOPICS.filter((x) => x !== 'life')) expect(p2[t], t).toEqual(DFLT);
  });

  it('EXP-09: kl_science_<profileId> lưu { <topic>: { unlocked: 1–4, stars: [4 số] } } và đọc lại đúng', () => {
    const st = memStorage();
    saveProgress(st, KID_ID, afterStation({ ...fresh(), energy: { unlocked: 3, stars: [3, 2, 1, 0] } }, 'energy', 3, res(9)));
    expect([...st.map.keys()]).toEqual([key]);
    const raw = JSON.parse(st.map.get(key));
    expect(raw.energy).toEqual({ unlocked: 4, stars: [3, 2, 2, 0] });
    for (const t of TOPICS) {
      expect(Object.keys(raw[t]).sort(), t).toEqual(['stars', 'unlocked']);
      expect(raw[t].stars, t).toHaveLength(4);
    }
    expect(loadProgress(st, KID_ID).energy).toEqual({ unlocked: 4, stars: [3, 2, 2, 0] });
    expect(loadProgress(st, OTHER_ID).energy).toEqual(DFLT);
  });

  it('EXP-09: loadProgress đọc bản ghi cũ 3 sao thành 4 sao (thêm 0, giữ ba sao và unlocked cũ); bản ghi 4 sao giữ nguyên', () => {
    const old = { life: { unlocked: 3, stars: [3, 2, 1] }, matter: { unlocked: 1, stars: [0, 0, 0] }, body: { unlocked: 4, stars: [3, 3, 3, 1] } };
    const p = loadProgress(memStorage({ [key]: JSON.stringify(old) }), KID_ID);
    expect(p.life).toEqual({ unlocked: 3, stars: [3, 2, 1, 0] });
    expect(p.matter).toEqual(DFLT);
    expect(p.body).toEqual({ unlocked: 4, stars: [3, 3, 3, 1] });
    expect(p.earth_space).toEqual(DFLT);
    expect(Object.keys(p).sort()).toEqual([...TOPICS].sort());
  });

  it('EXP-09: chủ đề có bản ghi hỏng (unlocked ngoài 1–4, stars không phải 3 hay 4 số nguyên 0–3, không phải object) dùng mặc định; chủ đề hợp lệ khác giữ nguyên', () => {
    const bads = [
      { unlocked: 5, stars: [0, 0, 0, 0] },
      { unlocked: 0, stars: [0, 0, 0, 0] },
      { unlocked: 2.5, stars: [0, 0, 0, 0] },
      { unlocked: '3', stars: [0, 0, 0, 0] },
      { unlocked: null, stars: [0, 0, 0, 0] },
      { unlocked: 2, stars: [0, 0] },
      { unlocked: 2, stars: [0, 0, 0, 0, 0, 0] }, // Sửa 12/2026 (MHA-10): 5 sao là hợp lệ
      { unlocked: 2, stars: [0, 4, 0, 0] },
      { unlocked: 2, stars: [0, -1, 0] },
      { unlocked: 2, stars: [0, 1.5, 0, 0] },
      { unlocked: 2, stars: ['1', 0, 0, 0] },
      { unlocked: 2, stars: 'abc' },
      { unlocked: 2 },
      { stars: [1, 1, 1, 1] },
      'x',
      7,
      null,
      [],
    ];
    for (const b of bads) {
      const p = loadProgress(memStorage({ [key]: JSON.stringify({ life: b, body: { unlocked: 2, stars: [3, 0, 0, 0] }, energy: { unlocked: 3, stars: [1, 1, 1] } }) }), KID_ID);
      expect(p.life, JSON.stringify(b)).toEqual(DFLT);
      expect(p.body, 'chủ đề hợp lệ 4 sao giữ').toEqual({ unlocked: 2, stars: [3, 0, 0, 0] });
      expect(p.energy, 'chủ đề hợp lệ 3 sao được đệm').toEqual({ unlocked: 3, stars: [1, 1, 1, 0] });
    }
  });

  it('EXP-09: JSON hỏng hay getItem/setItem ném lỗi thì không ném ra ngoài', () => {
    for (const bad of ['not json{', '[]', '"x"', 'null', '']) {
      const p = loadProgress(memStorage({ [key]: bad }), KID_ID);
      for (const t of TOPICS) expect(p[t], bad).toEqual(DFLT);
    }
    const blocked = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); }, removeItem: () => {} };
    expect(() => loadProgress(blocked, KID_ID)).not.toThrow();
    expect(loadProgress(blocked, KID_ID).life).toEqual(DFLT);
    expect(() => saveProgress(blocked, KID_ID, fresh())).not.toThrow();
  });
});

describe('kết quả Science tầng 4', () => {
  it('EXP-10: kết quả trạm tầng 4: skill science.<topic>, template science.q, tier 4, params { q, pick, ok } với q là vị trí trong danh sách tầng 4, pick theo thứ tự gốc', () => {
    const c = content();
    for (const topic of ['life', 'energy']) {
      const st = buildStation(topic, 4, 17);
      const s = play(start(st), wrongAt(new Set([2, 5])));
      const list = toAttempts(s);
      expect(list, topic).toHaveLength(10);
      list.forEach((a, i) => {
        const q = st.questions[i];
        const orig = c[topic]['4'][q.q];
        expect(orig.id, `${topic} câu ${i}`).toBe(q.id);
        const wrongNow = i === 2 || i === 5;
        expect(Object.keys(a).sort()).toEqual(['answer', 'correct', 'error_code', 'game', 'hint_used', 'params', 'skill', 'step', 'template', 'tier', 'time_ms']);
        expect(a).toMatchObject({ game: 'science', skill: `science.${topic}`, template: 'science.q', tier: 4, correct: !wrongNow, error_code: null, step: null });
        expect(Object.keys(a.params).sort()).toEqual(['ok', 'pick', 'q']);
        expect(a.params.q).toBe(c[topic]['4'].indexOf(orig));
        expect(a.params.ok).toBe(wrongNow ? 0 : 1);
        expect(a.params.pick, 'theo thứ tự gốc của choices').toBe(q.order[wrongNow ? (q.answer + 1) % q.choices.length : q.answer]);
        expect(a.answer).toBe(String(a.params.pick));
      });
    }
  });

  it('EXP-10: trạm có lượt hỏi lại vẫn chỉ tạo đúng 10 kết quả', () => {
    const st = buildStation('matter', 4, 5);
    const s = play(start(st), wrongAt(new Set([0, 1, 2, 3, 4, 5, 6, 7, 8, 9])));
    expect(s.asked.length).toBe(20);
    expect(toAttempts(s)).toHaveLength(10);
  });

  it('EXP-10: kết quả hợp lệ theo PRG-02 (tier 4 được nhận, Supabase nhận dòng tier 4), không chứa chữ câu hỏi hay mã hồ sơ', async () => {
    const f = mockFetch(() => new Response(null, { status: 201 }));
    const st = buildStation('earth_space', 4, 12);
    const list = toAttempts(play(start(st), wrongAt(new Set([0, 3]))));
    expect(list).toHaveLength(10);
    const cookie = `kl_kid=${await signKid(FAKE_ENV, KID_ID)}`;
    const res = await handleAttempts(req('/api/attempts', { method: 'POST', body: { attempts: list }, cookie }), FAKE_ENV);
    expect(res.status).toBe(200);
    const insert = f.mock.calls.find(([url, init]) => url.endsWith('/rest/v1/kid_attempts') && init.method === 'POST');
    const rows = JSON.parse(insert[1].body);
    expect(rows).toHaveLength(10);
    expect(rows.every((r) => r.game === 'science' && r.skill === 'science.earth_space' && r.tier === 4 && r.profile_id === KID_ID)).toBe(true);
    const sent = JSON.stringify(list);
    expect(sent).not.toMatch(/profile/i);
    for (const q of st.questions) expect(sent).not.toContain(q.question);
  });
});

describe('Daily Challenge không đổi', () => {
  it('EXP-11: câu khoa học của Daily lấy từ bankOf(topic, 2), không câu nào có id x_ hay thuộc tầng 4 (seed/ngày 1–200); số câu tầng 2 không đổi', () => {
    const c = content();
    expect(all4(c).length, 'tầng 4 phải tồn tại để phép thử có nghĩa').toBeGreaterThanOrEqual(70);
    for (const t of TOPICS) {
      expect(bankOf(t, 2)).toEqual(c[t]['2']);
      expect(bankOf(t, 2).every((q) => !q.id.startsWith('x_')), t).toBe(true);
    }
    const ids4 = new Set(all4(c).map(({ q }) => q.id));
    let date = '2026-01-01';
    for (let i = 1; i <= 200; i++) {
      for (const q of buildDaily(date).filter((x) => x.type === 'science')) {
        expect(q.id.startsWith('x_'), `${date}: ${q.id}`).toBe(false);
        expect(ids4.has(q.id), `${date}: ${q.id}`).toBe(false);
        expect(c[q.topic]['2'][q.q].id, `${date}`).toBe(q.id);
      }
      date = addDays(date, 1);
    }
  });
});
