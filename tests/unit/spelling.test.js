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
    expect(MONSTERS.slice(0, 10).map((m) => m.id)).toEqual(IDS); // Sửa 12/2026 (MHA-22): mùa 2 nối sau
    raw.monsters.forEach((m, i) => {
      expect(m.chapter).toBe(i + 1);
      for (const k of ['land', 'name', 'short', 'error', 'taunt', 'lose', 'hit', 'miss', 'tip']) expect(m[k], `${m.id}.${k}`).toMatch(/\S/);
    });
    // Sửa 12/2026 (QVT-31): số câu tối thiểu tăng, kiểm ở test QVT-31; ở đây giữ mức cũ.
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
      } else if (q.type === 'build' || q.type === 'order') {
        // Sửa 12/2026: hai dạng mới, kiểm chi tiết ở QVT-28.
        expect(q.answer.length, q.id).toBeGreaterThan(0);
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
  it('QVT-33: quái 1–9 có 13 máu, đúng liên tục phải đúng ít nhất 10 câu mới hạ được; trùm 15 máu, ít nhất 12 câu', () => {
    for (const id of IDS) {
      for (const s of [1, 2, 3, 7, 11]) {
        let b = newBattle(id, s);
        const want = id === 'phu-thuy' ? 15 : 13;
        expect(b.maxHp, id).toBe(want);
        expect(b.hp, id).toBe(want);
        let n = 0;
        while (b.status === 'play' && n < 40) {
          b = right(b);
          n++;
        }
        expect(b.status, `${id} seed ${s}`).toBe('won');
        expect(n, `${id} seed ${s}`).toBeGreaterThanOrEqual(id === 'phu-thuy' ? 12 : 10);
        expect(b.correct).toBe(n);
      }
    }
  });

  // Sửa 12/2026 (QVT-33): quái thường 13 máu thay cho 5.
  it('QVT-04: trận mới 5 tim, quái 13 máu, câu của đúng quái; cùng seed cùng trận; vị trí đáp án thay đổi', () => {
    const b = newBattle('rong-hai-dau', 7);
    expect(b.hearts).toBe(5);
    expect(b.hp).toBe(13);
    expect(b.maxHp).toBe(13);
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
    expect(b.hp).toBe(12); // Sửa 12/2026 (QVT-33): quái 13 máu
    expect(b.streak).toBe(1);
    b = right(b);
    r = answer(b, correctChoice(b));
    expect(r.outcome).toMatchObject({ correct: true, damage: 2, combo: true });
    b = r.battle;
    expect(b.hp).toBe(9); // 13 - 1 - 1 - 2
    expect(b.status).toBe('play');
    b = right({ ...b, hp: 1 });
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
    expect(b.hp).toBe(12); // Sửa 12/2026 (QVT-33)
    for (let i = 0; i < 5; i++) b = wrong(b);
    expect(b.hearts).toBe(0);
    expect(b.status).toBe('rest');
    b = rest(b);
    expect(b.hearts).toBe(5);
    expect(b.hp).toBe(12);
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
    // Sửa 12/2026 (QVT-10 mới): giai đoạn 1 là pick và build, giai đoạn 3 là sentence và order của trùm.
    for (const t of seen[1]) expect(['pick', 'build']).toContain(t);
    expect(seen[1].has('pick')).toBe(true);
    expect([...seen[2]]).toEqual(['find']);
    for (const t of seen[3]) expect(['sentence', 'order']).toContain(t);
    expect(seen[3].size).toBeGreaterThan(0);
    // Qua nhiều trận: giai đoạn 1 có ra câu build, giai đoạn 3 có ra câu order của trùm.
    const types = { 1: new Set(), 3: new Set() };
    for (let s = 1; s <= 30; s++) {
      let t = newBattle('phu-thuy', s);
      while (t.status === 'play') {
        const ph = t.hp > 10 ? 1 : t.hp > 5 ? 2 : 3;
        if (ph !== 2) types[ph].add(questionById(t.current).type);
        t = { ...right(t), streak: 0 };
      }
    }
    expect(types[1].has('build')).toBe(true);
    expect(types[3].has('order')).toBe(true);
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
    // Sửa 12/2026 (QVT-32): thêm potionsUsed (số Bình Tim đã dùng).
    expect(Object.keys(o).sort()).toEqual(['cards', 'coins', 'hero', 'missed', 'potions', 'potionsUsed', 'stars', 'story']);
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

// ---------- Sửa 12/2026: dạng Ghép chữ / Ghép câu và ngân hàng câu lớn hơn (QVT-28..31, QVT-10) ----------

// Mọi cách chọn k mảnh khác nhau (theo thứ tự) từ danh sách mà nối lại bằng `target`.
function ways(pieces, k, sep, target) {
  const out = [];
  const go = (used, acc) => {
    if (acc.length === k) {
      if (acc.join(sep) === target) out.push([...acc]);
      return;
    }
    pieces.forEach((p, i) => {
      if (used.has(i)) return;
      used.add(i);
      acc.push(p);
      go(used, acc);
      acc.pop();
      used.delete(i);
    });
  };
  go(new Set(), []);
  return out;
}

describe('dạng câu mới', () => {
  it('QVT-28: câu build và order hợp lệ, chỉ một cách ghép ra đáp án', () => {
    const builds = raw.questions.filter((q) => q.type === 'build');
    const orders = raw.questions.filter((q) => q.type === 'order');
    expect(builds.length).toBeGreaterThan(0);
    expect(orders.length).toBeGreaterThan(0);
    for (const q of builds) {
      expect(q.text.split('___').length - 1, q.id).toBe(1);
      expect(q.parts.length, q.id).toBeGreaterThanOrEqual(2);
      expect(q.parts.length, q.id).toBeLessThanOrEqual(4);
      expect(q.extra.length, q.id).toBeGreaterThanOrEqual(1);
      expect(q.extra.length, q.id).toBeLessThanOrEqual(3);
      const all = [...q.parts, ...q.extra];
      for (const p of all) expect(p.trim().length, q.id).toBeGreaterThan(0);
      expect(new Set(all).size, q.id).toBe(all.length);
      expect(q.answer, q.id).toBe(q.parts.join(''));
      expect(ways(all, q.parts.length, '', q.answer), q.id).toEqual([q.parts]);
      // Mỗi mảnh nhiễu thay đúng chỗ một mảnh thì ra chữ khác: mảnh nhiễu là bẫy thật.
      for (const e of q.extra) {
        const swaps = q.parts.map((_, i) => q.parts.map((p, j) => (j === i ? e : p)).join(''));
        for (const w of swaps) expect(w, q.id).not.toBe(q.answer);
      }
      expect(q.why.length, q.id).toBeLessThanOrEqual(120);
    }
    for (const q of orders) {
      expect(q.words.length, q.id).toBeGreaterThanOrEqual(3);
      expect(q.words.length, q.id).toBeLessThanOrEqual(7);
      expect(q.extra.length, q.id).toBeGreaterThanOrEqual(1);
      expect(q.extra.length, q.id).toBeLessThanOrEqual(2);
      const all = [...q.words, ...q.extra];
      expect(new Set(all).size, q.id).toBe(all.length);
      expect(q.answer, q.id).toBe(q.words.join(' '));
      expect(q.answer, q.id).toMatch(/^\p{Lu}.*[.!?]$/u);
      expect(ways(all, q.words.length, ' ', q.answer), q.id).toEqual([q.words]);
      expect(q.why.length, q.id).toBeLessThanOrEqual(120);
    }
  });

  it('QVT-29: lựa chọn của câu build/order là mọi mảnh đã xáo; chấm cả chuỗi ghép; Kính Lúp bỏ một mảnh nhiễu', () => {
    let found = { build: null, order: null };
    for (let s = 1; s <= 200 && !(found.build && found.order); s++) {
      for (const id of IDS) {
        let b = newBattle(id, s);
        for (let k = 0; k < 4 && b.status === 'play'; k++) {
          const t = questionById(b.current).type;
          if ((t === 'build' || t === 'order') && !found[t]) found[t] = b;
          b = { ...right(b), streak: 0, hp: b.maxHp };
        }
      }
    }
    for (const t of ['build', 'order']) {
      const b = found[t];
      expect(b, t).not.toBeNull();
      const q = questionById(b.current);
      const pieces = t === 'build' ? [...q.parts, ...q.extra] : [...q.words, ...q.extra];
      expect([...b.options].sort()).toEqual([...pieces].sort());
      expect(correctChoice(b)).toBe(q.answer);
      expect(answer(b, q.answer).outcome.correct).toBe(true);
      const wrongJoin = t === 'build' ? [q.extra[0], ...q.parts.slice(1)].join('') : [...q.words.slice(0, -1), q.extra[0]].join(' ');
      expect(answer(b, wrongJoin).outcome.correct).toBe(false);
      const l = useLens(b);
      expect(l.lensUsed).toBe(true);
      expect(q.extra).toContain(l.removed);
    }
  });

  it('QVT-31: ngân hàng câu đủ lớn cho từng quái, tổng ít nhất 200 câu', () => {
    for (const id of IDS.slice(0, 9)) {
      const qs = raw.questions.filter((q) => q.monster === id);
      const n = (t) => qs.filter((q) => q.type === t).length;
      expect(n('pick'), `${id} pick`).toBeGreaterThanOrEqual(12);
      expect(n('find'), `${id} find`).toBeGreaterThanOrEqual(3);
      expect(n('build'), `${id} build`).toBeGreaterThanOrEqual(3);
      expect(n('order'), `${id} order`).toBeGreaterThanOrEqual(2);
    }
    const boss = raw.questions.filter((q) => q.monster === 'phu-thuy');
    expect(boss.filter((q) => q.type === 'sentence').length).toBeGreaterThanOrEqual(10);
    expect(boss.filter((q) => q.type === 'order').length).toBeGreaterThanOrEqual(4);
    expect(raw.questions.length).toBeGreaterThanOrEqual(200);
    // Câu cũ giữ nguyên mã và vị trí đầu danh sách (câu mới thêm vào cuối).
    expect(raw.questions.slice(0, 3).map((q) => q.id)).toEqual(['c1-01', 'c1-02', 'c1-03']);
    expect(QUESTIONS.slice(0, raw.questions.length)).toEqual(raw.questions); // Sửa 12/2026 (MHA-22): câu mùa 2 nối sau
  });
});
