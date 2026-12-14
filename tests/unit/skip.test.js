// SKP-01..04: thẻ Skip, bỏ qua một câu khó mỗi buổi chơi (specs/skip.md).
import { describe, it, expect } from 'vitest';

const sci = () => import('@/lib/game/science.ts');
const cq = () => import('@/lib/game/codequest.ts');
const plan = () => import('@/lib/game/plan.ts');

describe('SKP-01: Science skip', () => {
  it('SKP-01: thay câu hiện tại bằng câu mới cùng chủ đề và tầng, id chưa có trong trạm, giữ nguyên các câu khác', async () => {
    const { buildStation, start, canSkip, skip, current } = await sci();
    const st = buildStation('life', 1, 7);
    const s0 = start(st);
    expect(canSkip(s0)).toBe(true);
    const s1 = skip(s0);
    expect(s1).not.toBe(s0);
    expect(s1.skipped).toBe(true);
    expect(s1.pos).toBe(0);
    const oldIds = st.questions.map((q) => q.id);
    const nq = current(s1).question;
    expect(oldIds).not.toContain(nq.id);
    expect(nq.id.startsWith('life_1_')).toBe(true);
    expect(s1.station.questions).toHaveLength(10);
    expect(s1.station.questions.slice(1).map((q) => q.id)).toEqual(oldIds.slice(1));
    expect(nq.choices[nq.answer]).toBeTruthy();
    expect(nq.order.map((o, i) => nq.choices[i] === o).length).toBe(nq.choices.length);
    // state cũ không bị sửa
    expect(s0.station.questions[0].id).toBe(oldIds[0]);
    expect(s0.skipped).toBeFalsy();
  });
  it('SKP-01: xác định theo đầu vào; mỗi trạm một lần; không skip khi đã trả lời hay câu hỏi lại', async () => {
    const { buildStation, start, canSkip, skip, current, answer, next } = await sci();
    const mk = () => start(buildStation('matter', 2, 3));
    expect(current(skip(mk())).question).toEqual(current(skip(mk())).question);
    const s1 = skip(mk());
    expect(canSkip(s1)).toBe(false);
    expect(skip(s1)).toBe(s1);
    const a = answer(mk(), 0);
    expect(canSkip(a)).toBe(false);
    expect(skip(a)).toBe(a);
    // câu sau khi trả lời câu 1: skip được ở câu 2, vị trí giữ nguyên
    const b = next(answer(mk(), 0));
    expect(canSkip(b)).toBe(true);
    expect(skip(b).pos).toBe(1);
  });
  it('SKP-01: câu hỏi lại không skip được', async () => {
    const { buildStation, start, canSkip, answer, next, current } = await sci();
    let s = start(buildStation('life', 1, 5));
    for (let i = 0; i < 10; i++) {
      const wrong = (current(s).question.answer + 1) % current(s).question.choices.length;
      s = answer(s, wrong);
      if (i < 9) s = next(s);
    }
    s = next(s);
    expect(current(s).retry).toBe(true);
    expect(canSkip(s)).toBe(false);
  });
  it('SKP-01: mọi (chủ đề, tầng) skip được ở mọi vị trí mà không trùng id', async () => {
    const { TOPICS, buildStation, start, skip, current, next, answer } = await sci();
    for (const t of TOPICS) {
      for (const tier of [1, 2, 3, 4]) {
        for (const pos of [0, 4, 9]) {
          let s = start(buildStation(t, tier, 11));
          for (let i = 0; i < pos; i++) s = next(answer(s, 0));
          const before = s.station.questions.map((q) => q.id);
          const s2 = skip(s);
          expect(s2.skipped, `${t} ${tier} ${pos}`).toBe(true);
          const ids = s2.station.questions.map((q) => q.id);
          expect(new Set(ids).size).toBe(10);
          expect(before).not.toContain(current(s2).question.id);
        }
      }
    }
  });
});

describe('SKP-02: câu bị bỏ không tính', () => {
  it('SKP-02: toAttempts và finish vẫn đúng 10 câu, không chứa câu bị bỏ; 50:50 không áp sang câu mới', async () => {
    const { buildStation, start, skip, answer, next, toAttempts, finish, current, help5050, eliminated, canHelp } = await sci();
    const st = buildStation('body', 3, 9);
    const dropped = st.questions[0].id;
    let s = help5050(start(st));
    expect(eliminated(s).length).toBeGreaterThan(0);
    s = skip(s);
    expect(eliminated(s)).toEqual([]);
    expect(canHelp(s)).toBe(false);
    for (let i = 0; i < 10; i++) {
      s = answer(s, current(s).question.answer);
      if (i < 9) s = next(s);
    }
    const r = finish(s);
    expect(r.total).toBe(10);
    expect(r.correct).toBe(10);
    expect(r.wrongIds).toEqual([]);
    const att = toAttempts(s);
    expect(att).toHaveLength(10);
    expect(att.map((a) => a.params.q)).not.toContain(undefined);
    expect(s.station.questions.map((q) => q.id)).not.toContain(dropped);
  });
});

describe('SKP-03: Code Quest skip', () => {
  it('SKP-03: thay câu bằng chương trình cùng tầng, seed mới, một lần mỗi phiên, chưa trả lời mới skip được', async () => {
    const { start, canSkip, skip, question, answer, next, sessionSeeds } = await cq();
    for (const tier of [1, 2, 3, 4]) {
      const s0 = start(tier, 21);
      expect(canSkip(s0)).toBe(true);
      const s1 = skip(s0);
      expect(s1.skipped).toBe(true);
      expect(s1.pos).toBe(0);
      const seeds = sessionSeeds(21);
      expect(seeds).not.toContain(s1.slots[0].puzzle.seed);
      expect(s1.slots[0].puzzle.tier).toBe(tier);
      expect(s1.slots[0].result.final).toBeTruthy();
      expect(s1.slots.slice(1)).toEqual(s0.slots.slice(1));
      expect(skip(s1)).toBe(s1);
      expect(canSkip(s1)).toBe(false);
      expect(question(skip(start(tier, 21))).puzzle).toEqual(question(s1).puzzle);
    }
    const s = start(1, 3);
    const a = answer(s, 0, 0);
    // ô (0,0) có thể là tường: khi đó answer bị bỏ qua, nên tìm ô hợp lệ
    let ans = a;
    for (let x = 0; x < s.slots[0].puzzle.size && ans === s; x++) ans = answer(s, x, 1);
    expect(canSkip(ans)).toBe(false);
    expect(skip(ans)).toBe(ans);
    expect(canSkip(skip(next(ans)))).toBe(false);
  });
  it('SKP-03: finish và toAttempts vẫn tính đủ 5 câu', async () => {
    const { start, skip, answer, next, finish, toAttempts, question } = await cq();
    let s = skip(start(2, 5));
    for (let i = 0; i < 5; i++) {
      const f = question(s).result.final;
      s = answer(s, f.x, f.y);
      if (i < 4) s = next(s);
    }
    expect(finish(s)).toEqual({ correct: 5, total: 5, stars: 3 });
    expect(toAttempts(s)).toHaveLength(5);
  });
});

describe('SKP-04: Math Dojo skipItem', () => {
  it('SKP-04: thay bài bằng bài cùng mẫu và tầng, seed khác, giữ các bài khác; không áp cho 例題 hay index lạ', async () => {
    const { planSession, skipItem } = await plan();
    const items = planSession({ due: [], learned: [], tiers: {}, seed: 5 });
    const i = items.findIndex((x) => x.type === 'problem');
    const out = skipItem(items, i);
    expect(out).toHaveLength(items.length);
    expect(out[i].type).toBe('problem');
    expect(out[i].template).toBe(items[i].template);
    expect(out[i].tier).toBe(items[i].tier);
    expect(out[i].seed).not.toBe(items[i].seed);
    expect(out.filter((_, k) => k !== i)).toEqual(items.filter((_, k) => k !== i));
    expect(skipItem(items, i)).toEqual(out);
    const ex = items.findIndex((x) => x.type === 'example');
    expect(skipItem(items, ex)).toBe(items);
    for (const bad of [-1, 999, 1.5, NaN, '1', undefined]) expect(skipItem(items, bad)).toBe(items);
  });
});
