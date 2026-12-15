// QVT-01..14: nội dung và logic thuần của Quái Vật Tiếng Việt (content/spelling.json, lib/game/spelling.ts).
//
// API mà test này yêu cầu (hợp đồng cho implementer; logic thuần, không đụng DOM):
//
//   MONSTERS: Monster[] (theo chương), QUESTIONS: Question[], questionById(id)
//   newBattle(monsterId, seed, prefer = []) => Battle
//     Battle = { monster, hp, maxHp, hearts, heartsLost, streak, bestStreak, shield, lensUsed, removed,
//                current /* mã câu */, options /* chuỗi, đã xáo */, missed: { id, chosen }[], status: 'play'|'won'|'rest', ... }
//   correctChoice(battle) => chuỗi đúng của câu hiện tại (câu find: chữ sai cần bấm)
//   answer(battle, choice) => { battle, outcome: { correct, damage, combo, shieldGained, shieldUsed, heartLost } }
//   useLens(battle), rest(battle), drinkPotion(battle) => Battle
//   starsFor(heartsLost) => 1 | 2 | 3
//   diffParts(right, wrong) => { text, diff }[]
//   emptyProgress(), loadProgress(storage, profileId), saveProgress(storage, profileId, p), setHero(p, name, scarf),
//   recordWin(p, monsterId, stars, missedIds) => { progress, reward: { coins, newCard, potion } }, isUnlocked(p, monsterId)
//   SCARVES: 4 mã màu, SCARVES[0] là đỏ
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  MONSTERS,
  QUESTIONS,
  questionById,
  newBattle,
  correctChoice,
  answer,
  useLens,
  rest,
  drinkPotion,
  starsFor,
  diffParts,
  emptyProgress,
  loadProgress,
  saveProgress,
  setHero,
  recordWin,
  isUnlocked,
  SCARVES,
} from '../../lib/game/spelling.ts';

const raw = JSON.parse(readFileSync(new URL('../../content/spelling.json', import.meta.url), 'utf8'));
const IDS = ['nong-noc', 'sau-xu', 'tre-chanh', 'tai-tay', 'ma-lang', 'hac-hat', 'rua-ba-dau', 'huou-cuu', 'rong-hai-dau', 'phu-thuy'];
const strip = (w) => w.replace(/[.,!?;:"]/g, '');
const wrongChoice = (b) => {
  const q = questionById(b.current);
  if (q.type === 'find') return strip(q.text.split(' ').find((w) => strip(w) !== q.wrong));
  return b.options.find((o) => o !== correctChoice(b));
};
const right = (b) => answer(b, correctChoice(b)).battle;
const wrong = (b) => answer(b, wrongChoice(b)).battle;

function memStorage() {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), _m: m };
}

describe('nội dung', () => {
  it('QVT-01: 10 quái vật đúng thứ tự, đủ trường, đủ câu hỏi', () => {
    expect(raw.monsters.map((m) => m.id)).toEqual(IDS);
    expect(MONSTERS.map((m) => m.id)).toEqual(IDS);
    raw.monsters.forEach((m, i) => {
      expect(m.chapter).toBe(i + 1);
      for (const k of ['land', 'name', 'short', 'error', 'taunt', 'lose', 'hit', 'miss', 'tip']) expect(m[k], `${m.id}.${k}`).toMatch(/\S/);
    });
    for (const id of IDS.slice(0, 9)) {
      const qs = raw.questions.filter((q) => q.monster === id);
      expect(qs.filter((q) => q.type === 'pick').length, id).toBeGreaterThanOrEqual(6);
      expect(qs.filter((q) => q.type === 'find').length, id).toBeGreaterThanOrEqual(1);
    }
    expect(raw.questions.filter((q) => q.monster === 'phu-thuy' && q.type === 'sentence').length).toBeGreaterThanOrEqual(5);
  });

  it('QVT-02: câu hỏi hợp lệ theo từng dạng, NFC, không liên kết hay mã', () => {
    const ids = raw.questions.map((q) => q.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const q of raw.questions) {
      expect(q.why.length, q.id).toBeGreaterThanOrEqual(1);
      expect(q.why.length, q.id).toBeLessThanOrEqual(120);
      if (q.type === 'pick') {
        expect(q.options.length).toBeGreaterThanOrEqual(2);
        expect(q.options.length).toBeLessThanOrEqual(3);
        expect(new Set(q.options).size).toBe(q.options.length);
        expect(q.options).toContain(q.answer);
        expect(q.text.split('___').length - 1, q.id).toBe(1);
      } else if (q.type === 'find') {
        expect(q.text.split(' ').map(strip).filter((w) => w === q.wrong).length, q.id).toBe(1);
        expect(q.answer).not.toBe(q.wrong);
      } else {
        expect(q.type).toBe('sentence');
        expect(new Set(q.options).size).toBe(3);
        expect(q.options).toContain(q.answer);
      }
    }
    const text = readFileSync(new URL('../../content/spelling.json', import.meta.url), 'utf8');
    expect(text).toBe(text.normalize('NFC'));
    for (const bad of ['http', '://', '<', '>']) expect(text).not.toContain(bad);
  });

  it('QVT-03: không có cặp mà cả hai cách viết đều đúng', () => {
    const both = ['kĩ', 'kỹ', 'lí', 'lý', 'mĩ', 'mỹ', 'kí', 'ký', 'sĩ', 'sỹ'];
    for (const q of raw.questions.filter((x) => x.type === 'pick')) for (const o of q.options) expect(both, q.id).not.toContain(o.toLowerCase());
  });
});

describe('trận đấu', () => {
  it('QVT-04: trận mới 5 tim, quái 5 máu, câu của đúng quái; cùng seed cùng trận; vị trí đáp án thay đổi', () => {
    const b = newBattle('rong-hai-dau', 7);
    expect(b.hearts).toBe(5);
    expect(b.hp).toBe(5);
    expect(b.maxHp).toBe(5);
    expect(b.status).toBe('play');
    expect(questionById(b.current).monster).toBe('rong-hai-dau');
    expect(newBattle('rong-hai-dau', 7)).toEqual(b);
    let x = newBattle('rong-hai-dau', 7);
    let y = newBattle('rong-hai-dau', 7);
    for (let i = 0; i < 4; i++) {
      x = right(x);
      y = right(y);
      expect(x.current).toBe(y.current);
      expect(x.options).toEqual(y.options);
    }
    const positions = new Set();
    for (let s = 1; s <= 40; s++) {
      const n = newBattle('nong-noc', s);
      if (questionById(n.current).type === 'pick') positions.add(n.options.indexOf(correctChoice(n)));
    }
    expect(positions.size).toBeGreaterThan(1);
  });

  it('QVT-05: đúng thì mất 1 máu, chuỗi 3 thì Đòn Bút Thần mất 2 máu; máu về 0 là thắng', () => {
    let b = newBattle('sau-xu', 3);
    let r = answer(b, correctChoice(b));
    expect(r.outcome).toMatchObject({ correct: true, damage: 1, combo: false });
    b = r.battle;
    expect(b.hp).toBe(4);
    expect(b.streak).toBe(1);
    b = right(b);
    r = answer(b, correctChoice(b));
    expect(r.outcome).toMatchObject({ correct: true, damage: 2, combo: true });
    b = r.battle;
    expect(b.hp).toBe(1); // 5 - 1 - 1 - 2
    expect(b.status).toBe('play');
    b = right(b);
    expect(b.hp).toBe(0);
    expect(b.status).toBe('won');
    expect(b.bestStreak).toBe(4);
  });

  it('QVT-05: máu không xuống dưới 0', () => {
    let b = newBattle('sau-xu', 3);
    b = right(right(b)); // còn 3 máu, chuỗi 2
    b = { ...b, hp: 1 };
    b = right(b); // chuỗi 3: đòn 2 máu nhưng chỉ còn 1
    expect(b.hp).toBe(0);
    expect(b.status).toBe('won');
  });

  it('QVT-06: chuỗi 5 nhận Khiên Chữ; sai khi có khiên thì mất khiên, giữ tim', () => {
    let b = { ...newBattle('phu-thuy', 2) };
    let gained = false;
    for (let i = 0; i < 5; i++) {
      const r = answer(b, correctChoice(b));
      if (i === 4) gained = r.outcome.shieldGained;
      b = r.battle;
    }
    expect(gained).toBe(true);
    expect(b.shield).toBe(true);
    const r = answer(b, wrongChoice(b));
    expect(r.outcome).toMatchObject({ correct: false, shieldUsed: true, heartLost: false });
    expect(r.battle.hearts).toBe(5);
    expect(r.battle.shield).toBe(false);
    expect(r.battle.streak).toBe(0);
  });

  it('QVT-07: sai thì mất 1 tim, ghi chữ trượt, câu đó hỏi lại sau đúng 2 câu', () => {
    let b = newBattle('tai-tay', 11);
    const missedId = b.current;
    const chosen = wrongChoice(b);
    const r = answer(b, chosen);
    expect(r.outcome).toMatchObject({ correct: false, heartLost: true });
    b = r.battle;
    expect(b.hearts).toBe(4);
    expect(b.heartsLost).toBe(1);
    expect(b.streak).toBe(0);
    expect(b.missed).toEqual([{ id: missedId, chosen }]);
    expect(b.current).not.toBe(missedId);
    b = right(b);
    expect(b.current).not.toBe(missedId);
    b = right(b);
    expect(b.current).toBe(missedId);
  });

  it('QVT-08: hết tim thì nghỉ; rest() hồi 5 tim, giữ máu quái', () => {
    let b = newBattle('huou-cuu', 5);
    b = right(b);
    expect(b.hp).toBe(4);
    for (let i = 0; i < 5; i++) b = wrong(b);
    expect(b.hearts).toBe(0);
    expect(b.status).toBe('rest');
    b = rest(b);
    expect(b.hearts).toBe(5);
    expect(b.hp).toBe(4);
    expect(b.status).toBe('play');
    expect(b.heartsLost).toBe(5);
  });

  it('QVT-09: Kính Lúp bỏ một lựa chọn sai, một lần mỗi trận; không cho câu find; Bình Tim hồi 1 tim', () => {
    let b = newBattle('rua-ba-dau', 1);
    while (questionById(b.current).type !== 'pick') b = right(b);
    const before = b.options.length;
    const l = useLens(b);
    expect(l.lensUsed).toBe(true);
    expect(l.removed).not.toBeNull();
    expect(l.removed).not.toBe(correctChoice(l));
    expect(l.options).toContain(l.removed); // nút vẫn còn nhưng bị tắt
    expect(l.options.length).toBe(before);
    expect(useLens(l)).toEqual(l);
    let f = newBattle('nong-noc', 1);
    let guard = 0;
    while (questionById(f.current).type !== 'find' && guard++ < 50) f = { ...right(f), streak: 0, hp: 5, status: 'play' };
    expect(questionById(f.current).type).toBe('find');
    expect(useLens(f)).toEqual(f);
    let h = wrong(newBattle('ma-lang', 4));
    expect(h.hearts).toBe(4);
    h = drinkPotion(h);
    expect(h.hearts).toBe(5);
    expect(drinkPotion(h).hearts).toBe(5);
  });

  it('QVT-10: trùm 15 máu, ba giai đoạn pick → find → sentence, ưu tiên câu từng trượt', () => {
    let b = newBattle('phu-thuy', 9, ['c9-01', 'c3-02']);
    expect(b.maxHp).toBe(15);
    expect(b.hp).toBe(15);
    expect(b.current).toBe('c9-01');
    const q1 = questionById(b.current);
    expect(q1.type).toBe('pick');
    b = { ...right(b), streak: 0 };
    expect(b.current).toBe('c3-02');
    const seen = { 1: new Set(), 2: new Set(), 3: new Set() };
    while (b.status === 'play') {
      const q = questionById(b.current);
      const phase = b.hp > 10 ? 1 : b.hp > 5 ? 2 : 3;
      seen[phase].add(q.type);
      if (phase < 3) expect(q.monster).not.toBe('phu-thuy');
      b = { ...right(b), streak: 0 };
    }
    expect([...seen[1]]).toEqual(['pick']);
    expect([...seen[2]]).toEqual(['find']);
    expect([...seen[3]]).toEqual(['sentence']);
  });

  it('QVT-11: số sao theo số tim đã mất', () => {
    expect(starsFor(0)).toBe(3);
    expect(starsFor(1)).toBe(2);
    expect(starsFor(2)).toBe(2);
    expect(starsFor(3)).toBe(1);
    expect(starsFor(9)).toBe(1);
  });
});

describe('tiến độ', () => {
  it('QVT-12: recordWin giữ sao cao nhất, cộng xu, thẻ lần đầu, Bình Tim khi 3 sao, mở chương sau, nhớ chữ trượt', () => {
    let p = emptyProgress();
    expect(isUnlocked(p, 'nong-noc')).toBe(true);
    expect(isUnlocked(p, 'sau-xu')).toBe(false);
    let r = recordWin(p, 'nong-noc', 3, ['c1-02']);
    expect(r.reward).toEqual({ coins: 30, newCard: true, potion: true });
    p = r.progress;
    expect(p.stars['nong-noc']).toBe(3);
    expect(p.coins).toBe(30);
    expect(p.cards).toEqual(['nong-noc']);
    expect(p.potions).toBe(1);
    expect(isUnlocked(p, 'sau-xu')).toBe(true);
    expect(isUnlocked(p, 'tre-chanh')).toBe(false);
    r = recordWin(p, 'nong-noc', 1, ['c1-05', 'c1-02']);
    expect(r.reward).toEqual({ coins: 10, newCard: false, potion: false });
    p = r.progress;
    expect(p.stars['nong-noc']).toBe(3);
    expect(p.cards).toEqual(['nong-noc']);
    expect(p.missed).toEqual(['c1-05', 'c1-02']);
    for (let i = 0; i < 40; i++) p = recordWin(p, 'nong-noc', 2, [`x${i}`]).progress;
    expect(p.missed.length).toBe(30);
    expect(p.missed[0]).toBe('x39');
  });

  it('QVT-13: lưu theo từng bé, dữ liệu hỏng thì mặc định, tên tối đa 12 ký tự, khăn chỉ 4 màu', () => {
    const st = memStorage();
    expect(loadProgress(st, 'kid-a')).toEqual(emptyProgress());
    expect(emptyProgress().hero).toBeNull();
    let p = setHero(emptyProgress(), '   Siêu Nhân Chính Tả Số Một  ', SCARVES[2]);
    expect(p.hero).toEqual({ name: 'Siêu Nhân Ch', scarf: SCARVES[2] });
    expect(setHero(p, 'Bin', '#000000').hero.scarf).toBe(SCARVES[0]);
    expect(setHero(p, '   ', SCARVES[1]).hero.name).toBe('Dũng sĩ');
    p = recordWin(p, 'nong-noc', 2, []).progress;
    saveProgress(st, 'kid-a', p);
    expect([...st._m.keys()]).toEqual(['kl_spelling_kid-a']);
    expect(loadProgress(st, 'kid-a')).toEqual(p);
    expect(loadProgress(st, 'kid-b')).toEqual(emptyProgress());
    for (const bad of ['{', '"x"', '[]', JSON.stringify({ hero: { name: 5 }, stars: { 'nong-noc': 99 }, coins: -4, cards: 'x' })]) {
      st.setItem('kl_spelling_kid-c', bad);
      const q = loadProgress(st, 'kid-c');
      expect(q.hero).toBeNull();
      expect(q.coins).toBe(0);
      expect(q.cards).toEqual([]);
      expect(q.stars['nong-noc'] ?? 0).toBeLessThanOrEqual(3);
    }
  });

  it('QVT-22: giá trị lưu chỉ có các khóa cho phép, không chứa mã hồ sơ; tên bỏ ký tự ẩn', () => {
    const st = memStorage();
    const kid = '11111111-2222-4333-8444-555555555555';
    let p = setHero(emptyProgress(), '\u202Eab\u200Bc\u0007', SCARVES[1]);
    expect(p.hero.name).toBe('abc');
    p = recordWin({ ...p, story: true }, 'nong-noc', 3, ['c1-01']).progress;
    saveProgress(st, kid, p);
    const value = st.getItem(`kl_spelling_${kid}`);
    expect(value).not.toContain(kid);
    expect(value).not.toMatch(/\bpin\b|family|fake-family-code|2468/i);
    const o = JSON.parse(value);
    expect(Object.keys(o).sort()).toEqual(['cards', 'coins', 'hero', 'missed', 'potions', 'stars', 'story']);
    expect(Object.keys(o.hero).sort()).toEqual(['name', 'scarf']);
  });

  it('QVT-14: diffParts tô phần khác nhau', () => {
    expect(diffParts('cũng', 'củng')).toEqual([
      { text: 'c', diff: false },
      { text: 'ũ', diff: true },
      { text: 'ng', diff: false },
    ]);
    expect(diffParts('trường', 'chường')).toEqual([
      { text: 'tr', diff: true },
      { text: 'ường', diff: false },
    ]);
    expect(diffParts('hươu', 'hưu').map((p) => p.text).join('')).toBe('hươu');
  });
});
