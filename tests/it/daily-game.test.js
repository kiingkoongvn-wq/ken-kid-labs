// DLY-01..05, DLY-08..12: logic thuần của Daily Challenge (lib/game/daily.ts). Không đụng DOM.
// Dãy số (DLY-06, DLY-07) nằm ở daily-logic.test.js (lib/game/logic.ts).
//
// API mà test này yêu cầu (hợp đồng cho implementer):
//
//   dailyKey(now?: Date) => string               'YYYY-MM-DD' giờ Nhật; dùng lại tokyoToday của lib/game/schedule.ts
//   buildDaily(date: string) => DailyQuestion[]  đúng 5 phần tử theo thứ tự math, science, math, science, logic; `n` từ 1 đến 5
//        `date` không khớp ^\d{4}-\d{2}-\d{2}$ hay không phải ngày có thật thì ném lỗi. Chỉ nhận ngày: không đọc giờ, múi giờ
//        hay hồ sơ. Seed = băm ổn định của chuỗi ngày.
//     DailyQuestion là một trong ba dạng (chung `n` và `type`):
//       { n, type: 'math', template: Template, seed: number, prompt: string, answer: number, params: Params }
//           -> generate(template, 1, seed) cho một bài kind 'value' có đúng prompt, answer, params này.
//       { n, type: 'science', topic: Topic, q: number, question, choices /* đã xáo */, answer /* vị trí đã xáo */,
//         order /* order[i] = chỉ số gốc */, explanation }      -> lấy từ content/science.json[topic]['2'][q]
//           (cùng ý nghĩa các trường như Question của lib/game/science.ts)
//       { n, type: 'logic', seed: number, kind: Kind, params, seq: number[5], answer: number, explain: string }
//           -> chính là generateLogic(seed) cộng n và type.
//   canPlay(prev: DailyRecord | null, today: string) => boolean
//   streakAfter(prev: { lastDate, streak, best } | null, today: string) => { lastDate, streak, best }
//   finishDaily(answers: { correct: boolean }[]) => { correct: number; stars: 0 | 1 | 2 | 3 } | null   null nếu chưa đủ 5 câu
//   type DailyRecord = { lastDate: string; streak: number; best: number; correct: number; stars: number }
//   loadDaily(storage, profileId) => DailyRecord | null           khóa `kl_daily_<profileId>`; hỏng thì null; không ném lỗi
//   saveDaily(storage, profileId, record: DailyRecord) => void    không bao giờ ném lỗi
//   toAttempts(deck: DailyQuestion[], answers: DailyAnswer[]) => Attempt[]     đúng 5 kết quả theo thứ tự câu
//     type DailyAnswer = { given: string; correct: boolean; time_ms: number }
//       given: math và logic là chuỗi bé nhập (ví dụ '-12'); science là vị trí ĐÃ XÁO bé chọn dạng chuỗi ('0'..'3').
//     Attempt có đúng 10 trường: game, skill, template, tier, params, answer, correct, error_code, step, time_ms (không hint_used).
import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { dailyKey, buildDaily, canPlay, streakAfter, finishDaily, loadDaily, saveDaily, toAttempts } from '../../lib/game/daily.ts';
import { KINDS, generateLogic } from '../../lib/game/logic.ts';
import { generate, TEMPLATES } from '../../lib/game/templates.ts';
import { addDays } from '../../lib/game/schedule.ts';
import { FAKE_ENV, KID_ID, OTHER_ID, mockFetch, req } from '../helpers/fake.js';
import { handleAttempts } from '../../lib/server/progress.ts';
import { signKid } from '../../lib/server/profiles.ts';

const science = () => JSON.parse(readFileSync(new URL('../../content/science.json', import.meta.url), 'utf8'));
const days = (from, n) => Array.from({ length: n }, (_, i) => addDays(from, i));
const memStorage = (init = {}) => {
  const m = new Map(Object.entries(init));
  return { map: m, getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
};

describe('ngày và đề', () => {
  it('DLY-01: dailyKey tính ngày giờ Nhật (UTC+9)', () => {
    expect(dailyKey(new Date('2026-03-04T14:59:59Z'))).toBe('2026-03-04');
    expect(dailyKey(new Date('2026-03-04T15:00:00Z'))).toBe('2026-03-05');
    expect(dailyKey(new Date('2026-12-31T15:00:00Z'))).toBe('2027-01-01');
    expect(dailyKey(new Date('2028-02-28T15:00:00Z'))).toBe('2028-02-29');
    expect(dailyKey()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('DLY-02: đúng 5 câu theo thứ tự toán, khoa học, toán, khoa học, dãy số, đánh số 1–5', () => {
    for (const date of ['2026-03-04', '2026-12-31', '2028-02-29']) {
      const d = buildDaily(date);
      expect(d).toHaveLength(5);
      expect(d.map((q) => q.n)).toEqual([1, 2, 3, 4, 5]);
      expect(d.map((q) => q.type)).toEqual(['math', 'science', 'math', 'science', 'logic']);
    }
  });

  it('DLY-02: ngày sai định dạng hoặc không có thật thì ném lỗi', () => {
    for (const bad of ['2026-02-30', '2027-02-29', '2026-13-01', '2026-00-10', '2026-04-31', '2026-1-1', '26-01-01', '', 'abc', '2026-03-04T00:00:00Z', ' 2026-03-04', '2026-03-04 ', null, undefined, 20260304]) {
      expect(() => buildDaily(bad), String(bad)).toThrow();
    }
    expect(() => buildDaily('2028-02-29')).not.toThrow();
  });

  it('DLY-03: cùng ngày thì cùng kết quả, không phụ thuộc giờ hiện tại hay múi giờ máy; 30 ngày có ít nhất 25 bộ đề khác nhau', () => {
    const a = buildDaily('2026-03-04');
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date('2031-07-01T20:00:00Z'));
      expect(buildDaily('2026-03-04')).toEqual(a);
      vi.setSystemTime(new Date('2020-01-01T00:00:00Z'));
      expect(buildDaily('2026-03-04')).toEqual(a);
    } finally {
      vi.useRealTimers();
    }
    expect(buildDaily.length).toBe(1);
    const decks = new Set(days('2026-03-01', 30).map((d) => JSON.stringify(buildDaily(d))));
    expect(decks.size).toBeGreaterThanOrEqual(25);
  });

  it('DLY-04: hai câu toán tầng 1 từ hai mẫu khác nhau, đáp số nguyên nhập một ô (kind value); 100 ngày liên tiếp', () => {
    for (const date of days('2026-01-01', 100)) {
      const [m1, , m2] = buildDaily(date);
      expect([m1.type, m2.type], date).toEqual(['math', 'math']);
      expect(m1.template, date).not.toBe(m2.template);
      for (const m of [m1, m2]) {
        expect(TEMPLATES, date).toContain(m.template);
        const p = generate(m.template, 1, m.seed);
        expect(p.kind, `${date} ${m.template}`).toBe('value');
        expect(Number.isInteger(m.answer), `${date} ${m.template}`).toBe(true);
        expect(m.answer).toBe(p.answer);
        expect(m.prompt).toBe(p.prompt);
        expect(m.params).toEqual(p.params);
      }
    }
  });

  it('DLY-05: hai câu khoa học từ kho tầng 2, hai chủ đề khác nhau, lựa chọn xáo theo ngày; 100 ngày liên tiếp', () => {
    const c = science();
    for (const date of days('2026-01-01', 100)) {
      const deck = buildDaily(date);
      const [s1, s2] = [deck[1], deck[3]];
      expect([s1.type, s2.type], date).toEqual(['science', 'science']);
      expect(s1.topic, date).not.toBe(s2.topic);
      for (const s of [s1, s2]) {
        const orig = c[s.topic]['2'][s.q];
        expect(orig, `${date} ${s.topic}`).toBeTruthy();
        expect(s.question).toBe(orig.question);
        expect(s.explanation).toBe(orig.explanation);
        expect([...s.choices].sort(), date).toEqual([...orig.choices].sort());
        expect([...s.order].sort(), date).toEqual(orig.choices.map((_, i) => i));
        expect(s.choices.map((_, i) => orig.choices[s.order[i]])).toEqual(s.choices);
        expect(s.choices[s.answer], date).toBe(orig.choices[orig.answer]);
      }
      expect(buildDaily(date)[1]).toEqual(s1); // cùng ngày thì cùng thứ tự lựa chọn
    }
  });

  it('DLY-06: câu thứ 5 chính là dãy generateLogic(seed) kèm n và type', () => {
    for (const date of days('2026-05-01', 30)) {
      const q = buildDaily(date)[4];
      expect(q.type).toBe('logic');
      expect(q).toEqual({ n: 5, type: 'logic', seed: q.seed, ...generateLogic(q.seed) });
      expect(KINDS).toContain(q.kind);
    }
  });
});

describe('chơi một lần mỗi ngày và chuỗi ngày', () => {
  const rec = (over = {}) => ({ lastDate: '2026-03-03', streak: 2, best: 5, correct: 4, stars: 2, ...over });

  it('DLY-08: canPlay là false chỉ khi lastDate bằng hôm nay', () => {
    expect(canPlay(null, '2026-03-04')).toBe(true);
    expect(canPlay(rec({ lastDate: '2026-03-04' }), '2026-03-04')).toBe(false);
    expect(canPlay(rec({ lastDate: '2026-03-03' }), '2026-03-04')).toBe(true);
    expect(canPlay(rec({ lastDate: '2025-01-01' }), '2026-03-04')).toBe(true);
    expect(canPlay(rec({ lastDate: '2026-03-05' }), '2026-03-04')).toBe(true); // đồng hồ máy bị lùi
    expect(canPlay(rec({ lastDate: '2027-01-01' }), '2026-03-04')).toBe(true);
  });

  it('DLY-09: streakAfter: chưa có bản ghi thì chuỗi 1, kỷ lục 1', () => {
    expect(streakAfter(null, '2026-03-04')).toEqual({ lastDate: '2026-03-04', streak: 1, best: 1 });
  });

  it('DLY-09: ngày liền trước thì tăng 1, kể cả qua tháng và năm; best = max và không giảm', () => {
    expect(streakAfter({ lastDate: '2026-03-03', streak: 2, best: 5 }, '2026-03-04')).toEqual({ lastDate: '2026-03-04', streak: 3, best: 5 });
    expect(streakAfter({ lastDate: '2026-03-03', streak: 5, best: 5 }, '2026-03-04')).toEqual({ lastDate: '2026-03-04', streak: 6, best: 6 });
    expect(streakAfter({ lastDate: '2026-12-31', streak: 9, best: 9 }, '2027-01-01')).toEqual({ lastDate: '2027-01-01', streak: 10, best: 10 });
    expect(streakAfter({ lastDate: '2028-02-29', streak: 1, best: 3 }, '2028-03-01')).toEqual({ lastDate: '2028-03-01', streak: 2, best: 3 });
    expect(streakAfter({ lastDate: '2027-02-28', streak: 1, best: 1 }, '2027-03-01')).toEqual({ lastDate: '2027-03-01', streak: 2, best: 2 });
  });

  it('DLY-09: cách từ 2 ngày hoặc đồng hồ lùi thì chuỗi về 1, best giữ nguyên; cùng ngày thì giữ nguyên', () => {
    expect(streakAfter({ lastDate: '2026-03-02', streak: 7, best: 7 }, '2026-03-04')).toEqual({ lastDate: '2026-03-04', streak: 1, best: 7 });
    expect(streakAfter({ lastDate: '2025-03-02', streak: 3, best: 8 }, '2026-03-04')).toEqual({ lastDate: '2026-03-04', streak: 1, best: 8 });
    expect(streakAfter({ lastDate: '2026-03-09', streak: 4, best: 4 }, '2026-03-04')).toEqual({ lastDate: '2026-03-04', streak: 1, best: 4 });
    expect(streakAfter({ lastDate: '2026-03-04', streak: 4, best: 6 }, '2026-03-04')).toEqual({ lastDate: '2026-03-04', streak: 4, best: 6 });
  });

  it('DLY-10: lưu trong khóa kl_daily_<profileId>, mỗi bé một bản ghi', () => {
    const st = memStorage();
    expect(loadDaily(st, KID_ID)).toBeNull();
    const r = { lastDate: '2026-03-04', streak: 3, best: 7, correct: 4, stars: 2 };
    saveDaily(st, KID_ID, r);
    expect([...st.map.keys()]).toEqual([`kl_daily_${KID_ID}`]);
    expect(JSON.parse(st.map.get(`kl_daily_${KID_ID}`))).toEqual(r);
    expect(loadDaily(st, KID_ID)).toEqual(r);
    expect(loadDaily(st, OTHER_ID)).toBeNull();
    saveDaily(st, OTHER_ID, { ...r, streak: 1, best: 1 });
    expect(loadDaily(st, KID_ID)).toEqual(r);
    expect(loadDaily(st, OTHER_ID).streak).toBe(1);
  });

  it('DLY-10: giá trị hỏng, không phải JSON, ngày sai định dạng hay số ngoài khoảng thì null; bộ nhớ bị chặn không ném lỗi', () => {
    const key = `kl_daily_${KID_ID}`;
    const ok = { lastDate: '2026-03-04', streak: 3, best: 7, correct: 4, stars: 2 };
    expect(loadDaily(memStorage({ [key]: JSON.stringify(ok) }), KID_ID)).toEqual(ok);
    for (const raw of ['not json{', '[]', 'null', '"x"', '12', '']) expect(loadDaily(memStorage({ [key]: raw }), KID_ID), raw).toBeNull();
    const bads = [
      { lastDate: '2026-3-4' },
      { lastDate: '2026-02-30' },
      { lastDate: '2026-03-04T00:00:00Z' },
      { lastDate: 20260304 },
      { lastDate: '<script>' },
      { streak: -1 },
      { streak: 100000 },
      { streak: 1.5 },
      { streak: '3' },
      { best: -1 },
      { best: 100000 },
      { correct: 6 },
      { correct: -1 },
      { stars: 4 },
      { stars: -1 },
      { stars: 1.5 },
    ];
    for (const b of bads) expect(loadDaily(memStorage({ [key]: JSON.stringify({ ...ok, ...b }) }), KID_ID), JSON.stringify(b)).toBeNull();
    for (const miss of Object.keys(ok)) {
      const { [miss]: _drop, ...rest } = ok;
      expect(loadDaily(memStorage({ [key]: JSON.stringify(rest) }), KID_ID), `thiếu ${miss}`).toBeNull();
    }
    // Biên hợp lệ.
    const edge = { lastDate: '2026-03-04', streak: 99999, best: 99999, correct: 0, stars: 0 };
    expect(loadDaily(memStorage({ [key]: JSON.stringify(edge) }), KID_ID)).toEqual(edge);
    const blocked = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); }, removeItem: () => {} };
    expect(() => loadDaily(blocked, KID_ID)).not.toThrow();
    expect(loadDaily(blocked, KID_ID)).toBeNull();
    expect(() => saveDaily(blocked, KID_ID, ok)).not.toThrow();
  });

  it('DLY-11: finishDaily: 0–2 đúng 0 sao, 3 đúng 1 sao, 4 đúng 2 sao, 5 đúng 3 sao', () => {
    const run = (k) => finishDaily(Array.from({ length: 5 }, (_, i) => ({ correct: i < k })));
    expect([0, 1, 2, 3, 4, 5].map((k) => run(k))).toEqual([
      { correct: 0, stars: 0 },
      { correct: 1, stars: 0 },
      { correct: 2, stars: 0 },
      { correct: 3, stars: 1 },
      { correct: 4, stars: 2 },
      { correct: 5, stars: 3 },
    ]);
  });

  it('DLY-11: chưa trả lời đủ 5 câu thì không có kết quả (null)', () => {
    for (const n of [0, 1, 4]) expect(finishDaily(Array.from({ length: n }, () => ({ correct: true }))), `${n} câu`).toBeNull();
  });
});

describe('kết quả gửi lên', () => {
  const DATE = '2026-03-04';
  const answers = () => [
    { given: '-7', correct: true, time_ms: 4000 },
    { given: '1', correct: false, time_ms: 9000 },
    { given: '12', correct: false, time_ms: 6500 },
    { given: '0', correct: true, time_ms: 7000 },
    { given: '-250', correct: false, time_ms: 15000 },
  ];

  it('DLY-12: 5 kết quả đúng định dạng cho toán, khoa học, dãy số', () => {
    const deck = buildDaily(DATE);
    const list = toAttempts(deck, answers());
    expect(list).toHaveLength(5);
    const common = { step: null, error_code: null };
    expect(list[0]).toEqual({ ...common, game: 'daily', skill: 'daily.math', template: deck[0].template, tier: 1, params: { n: 1 }, answer: '-7', correct: true, time_ms: 4000 });
    expect(list[2]).toEqual({ ...common, game: 'daily', skill: 'daily.math', template: deck[2].template, tier: 1, params: { n: 3 }, answer: '12', correct: false, time_ms: 6500 });
    // Khoa học: pick theo thứ tự gốc của choices (order[vị trí đã xáo]), answer là pick dạng chuỗi.
    const pick2 = deck[1].order[1];
    const pick4 = deck[3].order[0];
    expect(list[1]).toEqual({ ...common, game: 'daily', skill: 'daily.science', template: 'science.q', tier: 2, params: { n: 2, q: deck[1].q, pick: pick2 }, answer: String(pick2), correct: false, time_ms: 9000 });
    expect(list[3]).toEqual({ ...common, game: 'daily', skill: 'daily.science', template: 'science.q', tier: 2, params: { n: 4, q: deck[3].q, pick: pick4 }, answer: String(pick4), correct: true, time_ms: 7000 });
    expect(list[4]).toEqual({ ...common, game: 'daily', skill: 'daily.logic', template: 'daily.logic', tier: 1, params: { n: 5, kind: KINDS.indexOf(deck[4].kind) }, answer: '-250', correct: false, time_ms: 15000 });
    for (const a of list) expect(Object.keys(a).sort()).toEqual(['answer', 'correct', 'error_code', 'game', 'params', 'skill', 'step', 'template', 'tier', 'time_ms']);
  });

  it('DLY-12: time_ms nằm trong 0–3600000; answer tối đa 12 ký tự', () => {
    const deck = buildDaily(DATE);
    const a = answers();
    a[0].time_ms = -5;
    a[1].time_ms = 99_999_999;
    a[2].given = '1'.repeat(30);
    const list = toAttempts(deck, a);
    expect(list[0].time_ms).toBe(0);
    expect(list[1].time_ms).toBe(3600000);
    for (const x of list) {
      expect(Number.isInteger(x.time_ms) && x.time_ms >= 0 && x.time_ms <= 3600000).toBe(true);
      expect(x.answer.length).toBeLessThanOrEqual(12);
    }
  });

  it('DLY-12: kết quả hợp lệ theo PRG-02 (qua handleAttempts), không chứa mã hồ sơ hay chữ câu hỏi', async () => {
    const f = mockFetch(() => new Response(null, { status: 201 }));
    for (const date of ['2026-03-04', '2026-07-19', '2027-01-01']) {
      const deck = buildDaily(date);
      const list = toAttempts(deck, answers());
      const cookie = `kl_kid=${await signKid(FAKE_ENV, KID_ID)}`;
      const res = await handleAttempts(req('/api/attempts', { method: 'POST', body: { attempts: list }, cookie }), FAKE_ENV);
      expect(res.status, date).toBe(200);
      const sent = JSON.stringify(list);
      expect(sent).not.toMatch(/profile/i);
      expect(sent).not.toContain(deck[1].question);
      expect(sent).not.toContain(deck[0].prompt);
    }
    const inserts = f.mock.calls.filter(([url, init]) => url.endsWith('/rest/v1/kid_attempts') && init.method === 'POST');
    expect(inserts).toHaveLength(3);
    expect(JSON.parse(inserts[0][1].body).map((r) => r.game)).toEqual(['daily', 'daily', 'daily', 'daily', 'daily']);
    expect(f.mock.calls.filter(([url]) => url.includes('kid_reviews'))).toEqual([]);
  });
});
