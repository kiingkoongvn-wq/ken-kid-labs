// MHA-08, MHA-18..25: bộ đề khoa học, ghép cặp, Câu Trùm, chính tả mùa 2 (specs/mua-2.md).
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import science from '../../content/science.json';
import science5 from '../../content/science-5.json';
import concepts from '../../content/memory-concepts.json';
import season1 from '../../content/spelling.json';
import season2 from '../../content/spelling-2.json';
import { TOPICS, buildStation, bankOf } from '../../lib/game/science.ts';
import { deal, pairById, THEMES } from '../../lib/game/memory.ts';
import { buildDaily, buildBoss, bossAttempt, dailyCoins } from '../../lib/game/daily.ts';
import { MONSTERS, SEASONS, BOSS, newBattle, answer, correctChoice, questionById, rightSpelling, emptyProgress, isUnlocked, recordWin, addCoins, toAttempt, pagesWon, loadProgress, holdCoins, pendingCoins, collectCoins } from '../../lib/game/spelling.ts';
import { MONSTER_ART } from '../../components/spelling/art.tsx';

const BAD = /http|www\.|:\/\/|[<>]/i;
const strings = (v) => (typeof v === 'string' ? [v] : Array.isArray(v) ? v.flatMap(strings) : v && typeof v === 'object' ? Object.values(v).flatMap(strings) : []);

function checkQuestions(list) {
  for (const q of list) {
    expect(q.question.length, q.id).toBeLessThanOrEqual(120);
    expect(q.choices, q.id).toHaveLength(4);
    expect(new Set(q.choices).size, q.id).toBe(4);
    for (const c of q.choices) expect(c.length >= 1 && c.length <= 50, `${q.id}: ${c}`).toBe(true);
    expect([0, 1, 2, 3]).toContain(q.answer);
    expect(q.explanation.length, q.id).toBeGreaterThan(10);
    expect(q.explanation.length, q.id).toBeLessThanOrEqual(140);
  }
  const n = [0, 1, 2, 3].map((i) => list.filter((q) => q.answer === i).length);
  expect(Math.min(...n)).toBeGreaterThan(0);
  expect(Math.max(...n) / list.length).toBeLessThanOrEqual(0.4);
  expect(strings(list).filter((s) => BAD.test(s))).toEqual([]);
}

describe('khoa học', () => {
  it('MHA-08: tầng 5 chỉ có ở Vật chất, ít nhất 15 câu hợp lệ, không trùng câu tầng khác', () => {
    expect(Object.keys(science5)).toEqual(['matter']);
    const list = science5.matter;
    expect(list.length).toBeGreaterThanOrEqual(15);
    checkQuestions(list);
    const old = Object.values(science).flatMap((t) => Object.values(t).flat());
    expect(list.every((q) => /^e_matter_\d\d$/.test(q.id))).toBe(true);
    expect(new Set([...old, ...list].map((q) => q.id)).size).toBe(old.length + list.length);
    expect(new Set([...old, ...list].map((q) => q.question.toLowerCase())).size).toBe(old.length + list.length);
    const st = buildStation('matter', 5, 7);
    expect(st.tier).toBe(5);
    expect(new Set(st.questions.map((q) => q.id)).size).toBe(10);
    for (const t of TOPICS.filter((x) => x !== 'matter')) expect(() => buildStation(t, 5, 7)).toThrow();
    expect(() => buildStation('matter', 6, 7)).toThrow();
  });
  it('MHA-18: Sự sống thêm 10 câu tầng 3 và 10 câu tầng 4 ở cuối, có đủ các đề tài của bản duyệt', () => {
    const [l3, l4] = [science.life['3'].slice(15), science.life['4'].slice(18)];
    expect(science.life['3'][14].id).toBe('life_3_15');
    expect(science.life['4'][17].id).toBe('x_life_18');
    expect(l3).toHaveLength(10);
    expect(l4).toHaveLength(10);
    checkQuestions(l3);
    checkQuestions(l4);
    const text = [...l3, ...l4].map((q) => q.question).join('\n');
    for (const k of ['microscope', 'reproduce', 'foil', 'alcohol', 'BTB']) expect(text).toContain(k);
  });
});

describe('ghép cặp động vật', () => {
  it('MHA-19: 3 bộ, mỗi bộ 8 cặp khái niệm khác nhau; mỗi tầng một bộ, tầng 3 hiện câu đố', () => {
    expect(Object.keys(concepts)).toEqual(['1', '2', '3']);
    const ids = new Set();
    for (const tier of [1, 2, 3]) {
      const set = concepts[tier];
      expect(set).toHaveLength(8);
      for (const k of ['word', 'clue', 'emoji', 'name']) expect(new Set(set.map((p) => p[k])).size, `${tier} ${k}`).toBe(8);
      for (const p of set) {
        ids.add(p.id);
        expect(p.word.length).toBeLessThanOrEqual(16);
        expect(p.clue.length).toBeLessThanOrEqual(30);
        expect(`${p.clue} ${p.name}`.toLowerCase()).not.toContain(p.word.toLowerCase());
        expect(pairById('animals', p.id)).toEqual(p);
      }
      const d = deal('animals', tier, 4);
      expect([d.cols, d.rows, d.cards.length]).toEqual([4, 4, 16]);
      const labels = d.cards.filter((c) => c.kind === 'text').map((c) => c.label).sort();
      expect(labels).toEqual(set.map((p) => (tier === 3 ? p.clue : p.word)).sort());
    }
    expect(ids.size).toBe(24);
    // Đặc điểm chung của nhiều con trên cùng bàn (BH-14): đứng một mình thì bé ghép đúng vẫn bị báo sai.
    const shared = /^(eats only (meat|plants)|eats plants and animals|cold-blooded|no animal hunts it|lays eggs|has no backbone)$/i;
    for (const tier of [2, 3]) expect(concepts[tier].map((p) => (tier === 3 ? p.clue : p.word)).filter((x) => shared.test(x))).toEqual([]);
    expect(strings(concepts).filter((s) => BAD.test(s))).toEqual([]);
    for (const t of THEMES.filter((x) => x !== 'animals')) expect(deal(t, 1, 4).cards).toHaveLength(12);
  });
});

describe('Câu Trùm', () => {
  const days = Array.from({ length: 60 }, (_, i) => new Date(Date.UTC(2026, 11, 1 + i)).toISOString().slice(0, 10));
  it('MHA-20: một câu khoa học tầng 3, xác định theo ngày, khác chủ đề với hai câu trong ngày; đề 5 câu không đổi', () => {
    const topics = new Set();
    for (const d of days) {
      const b = buildBoss(d);
      expect(buildBoss(d)).toEqual(b);
      expect(bankOf(b.topic, 3)[b.q].id).toBe(b.id);
      expect(buildDaily(d).filter((q) => q.type === 'science').map((q) => q.topic)).not.toContain(b.topic);
      expect(buildDaily(d)).toHaveLength(5);
      topics.add(b.topic);
    }
    expect(topics.size).toBeGreaterThanOrEqual(4);
    expect(() => buildBoss('2026-02-30')).toThrow();
    const b = buildBoss(days[0]);
    const a = bossAttempt(b, b.answer, 1234);
    expect(a).toEqual({ game: 'daily', skill: 'daily.science', template: 'science.q', tier: 3, params: { n: 6, q: b.q, pick: b.order[b.answer] }, step: null, answer: String(b.order[b.answer]), correct: true, error_code: null, time_ms: 1234, hint_used: false });
    expect(bossAttempt(b, (b.answer + 1) % b.choices.length, 1).correct).toBe(false);
  });
  it('MHA-21: 5 xu mỗi câu đúng; cộng vào ví xu, không quá trần, không đụng phần khác', () => {
    expect([0, 1, 5].map(dailyCoins)).toEqual([0, 5, 25]);
    const p = { ...emptyProgress(), coins: 30, cards: ['nong-noc'] };
    expect(addCoins(p, 25)).toEqual({ ...p, coins: 55 });
    expect(addCoins({ ...p, coins: 999_999 }, 25).coins).toBe(1_000_000);
    for (const bad of [-5, NaN, 1.5]) expect(addCoins(p, bad)).toEqual(p);
  });
});

describe('chính tả mùa 2', () => {
  const strip = (w) => w.replace(/[.,!?;:"]/g, '');
  it('MHA-22: 10 quái chương 11–20, mỗi quái ≥ 12 câu đủ ba dạng, ≥ 40 từ, câu hợp lệ, mã không trùng mùa 1', () => {
    expect(season2.monsters.map((m) => m.chapter)).toEqual([11, 12, 13, 14, 15, 16, 17, 18, 19, 20]);
    for (const m of season2.monsters) {
      for (const k of ['id', 'land', 'name', 'short', 'error', 'taunt', 'lose', 'hit', 'miss', 'tip']) expect(m[k], `${m.id}.${k}`).toMatch(/\S/);
      const qs = season2.questions.filter((q) => q.monster === m.id);
      expect(qs.length, m.id).toBeGreaterThanOrEqual(12);
      expect(new Set(qs.map((q) => q.type))).toEqual(new Set(['pick', 'find', 'fill']));
    }
    expect(new Set(season2.questions.map((q) => q.full ?? q.answer)).size).toBeGreaterThanOrEqual(40);
    const ids = [...season1.questions, ...season2.questions].map((q) => q.id);
    expect(new Set(ids).size).toBe(ids.length);
    const both = ['kĩ', 'kỹ', 'lí', 'lý', 'mĩ', 'mỹ', 'kí', 'ký', 'sĩ', 'sỹ'];
    for (const q of season2.questions) {
      expect(q.why.length >= 1 && q.why.length <= 120, q.id).toBe(true);
      if (q.type === 'find') {
        expect(q.text.split(' ').map(strip).filter((w) => w === q.wrong), q.id).toHaveLength(1);
        expect(q.answer).not.toBe(q.wrong);
      } else {
        expect(new Set(q.options).size, q.id).toBe(q.options.length);
        expect(q.options, q.id).toContain(q.answer);
      }
      if (q.type === 'pick') {
        expect(q.text.split('___'), q.id).toHaveLength(2);
        for (const o of q.options) expect(both, q.id).not.toContain(o);
      }
    }
    const text = readFileSync(new URL('../../content/spelling-2.json', import.meta.url), 'utf8');
    expect(text).toBe(text.normalize('NFC'));
    expect(text).not.toMatch(/http|:\/\/|[<>]/);
  });
  it('MHA-23: câu fill điền đúng thì ra full; rightSpelling là cả chữ; trận đấu và kết quả gửi lên nhận dạng fill', () => {
    const fills = season2.questions.filter((q) => q.type === 'fill');
    expect(fills.length).toBeGreaterThanOrEqual(30);
    for (const q of fills) {
      expect(q.text.split('_'), q.id).toHaveLength(2);
      const word = strip(q.text.split(' ').find((w) => w.includes('_')));
      expect(word.replace('_', q.answer), q.id).toBe(q.full);
      expect(rightSpelling(questionById(q.id))).toBe(q.full);
    }
    const id = season2.monsters[0].id;
    for (let s = 1, seen = false; s < 50 && !seen; s++) {
      const b = newBattle(id, s);
      if (questionById(b.current).type !== 'fill') continue;
      seen = true;
      expect(answer(b, correctChoice(b)).outcome.correct).toBe(true);
      expect(toAttempt(b, 'x', false, 5)).toMatchObject({ template: 'spelling.fill', skill: `spelling.${id.replace(/-/g, '_')}` });
    }
  });
  it('MHA-24: hai phần 10 quái; chương 11 mở sẵn, chương sau mở lần lượt; mỗi quái có hình riêng', () => {
    expect(SEASONS.map((s) => s.length)).toEqual([10, 10]);
    expect(MONSTERS).toEqual(SEASONS.flat());
    const [a, b] = SEASONS[1];
    const p = emptyProgress();
    expect(isUnlocked(p, a.id)).toBe(true);
    expect(isUnlocked(p, b.id)).toBe(false);
    const won = recordWin(p, a.id, 2, []).progress;
    expect(isUnlocked(won, b.id)).toBe(true);
    expect(isUnlocked(won, SEASONS[0][1].id)).toBe(false);
    expect([pagesWon(won, 0), pagesWon(won, 1)]).toEqual([0, 1]);
    const arts = MONSTERS.map((m) => MONSTER_ART[m.id]);
    expect(arts.every((x) => typeof x === 'function')).toBe(true);
    expect(new Set(arts).size).toBe(20);
  });
  it('MHA-25: Phù Thủy Lẫn Lộn chỉ hỏi câu của mùa 1', () => {
    const s1 = new Set(season1.questions.map((q) => q.id));
    for (let s = 1; s <= 30; s++) {
      let b = newBattle(BOSS, s);
      for (let k = 0; k < 15 && b.status === 'play'; k++) {
        expect(s1.has(b.current)).toBe(true);
        b = answer(b, correctChoice(b)).battle;
      }
    }
  });
});

describe('ví xu chờ', () => {
  const store = (init = {}) => {
    const m = new Map(Object.entries(init));
    return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
  };
  it('MHA-21: giữ xu, cộng dồn, chuyển vào ví đúng một lần; giá trị hỏng coi như 0; bộ nhớ bị chặn không ném lỗi', () => {
    const s = store();
    const p = loadProgress(s, 'x');
    holdCoins(s, 'x', 25);
    holdCoins(s, 'x', 25);
    expect(pendingCoins(s, 'x')).toBe(50);
    const once = collectCoins(s, 'x', p);
    expect(once.coins).toBe(p.coins + 50);
    expect(collectCoins(s, 'x', once).coins).toBe(once.coins);
    expect(loadProgress(s, 'x').coins).toBe(once.coins);
    for (const bad of ['-5', '1.5', 'abc', '{}', '']) expect(pendingCoins(store({ kl_coins_x: bad }), 'x'), bad).toBe(0);
    const boom = () => { throw new Error('blocked'); };
    const blocked = { getItem: boom, setItem: boom, removeItem: boom };
    expect(() => { holdCoins(blocked, 'x', 5); collectCoins(blocked, 'x', p); }).not.toThrow();
  });
});
