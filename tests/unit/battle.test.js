// BTL-01..08, BTL-14 (specs/battle.md): logic trận đối kháng với máy.
import { describe, it, expect } from 'vitest';
import { CLIPS, FINISH, GUARD, sample } from '../../components/battle/arena3d/clips.ts';
import { ACTORS, FIGHTERS, FIGHTER_IDS, MONSTERS, MONSTER_IDS, isFighter, moveOf, pickMonster } from '../../components/battle/cast.ts';
import { SPELLS, shield } from '../../components/battle/arena3d/magic.ts';
import { SIZE } from '../../components/battle/arena3d/monsters.ts';
import { pace } from '../../components/battle/arena3d/scene.ts';
import { SUBJECTS, ROUNDS, MAX_HP, WINDUP_MS, BLOCK_DAMAGE, newBattle, limitMs, tick, answer, next, loadRecord, saveRecord, recordBattle } from '../../lib/game/battle.ts';

const LEVELS = [1, 2, 3];
const memory = () => {
  const map = new Map();
  return { map, getItem: (k) => map.get(k) ?? null, setItem: (k, v) => map.set(k, String(v)) };
};
const wait = (b, ms) => {
  let s = b;
  for (let t = 0; t < ms; t += 100) s = tick(s, 100).battle;
  return s;
};
const right = (b) => b.questions[b.round].answer;
const wrong = (b) => (right(b) + 1) % b.questions[b.round].choices.length;
// Ép kế hoạch của máy ở câu đầu để thử từng trường hợp.
const withFoe = (hits, at = 5000, over = {}) => {
  const b = newBattle({ subject: 'math', level: 1, seed: 7 });
  return { ...b, foePlan: b.foePlan.map(() => ({ hits, at })), ...over };
};
// Tính lại phép tính từ chữ trên đề, độc lập với bộ sinh đề.
const evaluate = (prompt) => {
  let s = prompt.replace(/−/g, '-').replace(/×/g, '*').replace(/÷/g, '/');
  s = s.replace(/(\([+-]?\d+\)|\d+)²/g, (_, x) => `(${x}*${x})`);
  expect(s).toMatch(/^[\d+\-*/() ]+$/);
  return Function(`return (${s})`)();
};

describe('BTL-01: dựng trận', () => {
  it('BTL-01: 15 câu không trùng, lựa chọn khác nhau, có giải thích, cùng seed cùng trận', () => {
    for (const subject of SUBJECTS)
      for (const level of LEVELS)
        for (let seed = 1; seed <= 30; seed++) {
          const b = newBattle({ subject, level, seed });
          expect(b).toEqual(newBattle({ subject, level, seed }));
          expect(b.questions).toHaveLength(ROUNDS);
          expect(new Set(b.questions.map((q) => q.prompt)).size).toBe(ROUNDS);
          b.questions.forEach((q, i) => {
            expect(q.subject === 'vietnamese' ? [2, 3, 4] : [3, 4]).toContain(q.choices.length); // Sửa 12/2026: BTL-27
            expect(new Set(q.choices).size).toBe(q.choices.length);
            expect(q.choices[q.answer]).toBeTruthy();
            expect(q.why.length).toBeGreaterThan(0);
            for (const w of q.why) expect(w.trim()).not.toBe('');
            if (subject !== 'mix') expect(q.subject).toBe(subject);
            else expect(q.subject).toBe(['math', 'science', 'english', 'vietnamese'][i % 4]); // Sửa 12/2026: BTL-01
            if (q.subject === 'math') expect(Number(q.choices[q.answer].replace('−', '-'))).toBe(evaluate(q.prompt) + 0);
          });
        }
  });
  it('BTL-01: đáp án đúng nằm ở mọi vị trí', () => {
    const at = new Set();
    for (let seed = 1; seed <= 20; seed++) for (const q of newBattle({ subject: 'math', level: 1, seed }).questions) at.add(q.answer);
    expect([...at].sort()).toEqual([0, 1, 2, 3]);
  });
});

describe('BTL-01: không đoán mẹo được', () => {
  it('BTL-01: lựa chọn của bài toán đối xứng quanh 0', () => {
    for (const level of LEVELS)
      for (let seed = 1; seed <= 50; seed++)
        for (const q of newBattle({ subject: 'math', level, seed }).questions) {
          const nums = q.choices.map((c) => Number(c.replace('−', '-')));
          if (nums[q.answer] !== 0) for (const n of nums) expect(nums, q.prompt).toContain(-n);
        }
  });
});

describe('BTL-02, BTL-03: đòn của bé', () => {
  it('BTL-02: đúng thì đối thủ mất 8–16 máu, nhanh hơn đau hơn, máy không ra đòn nữa', () => {
    const b = withFoe(true, 14000);
    const fast = answer(b, right(b));
    const slow = answer(wait(b, 12000), right(b));
    expect(MAX_HP - fast.battle.foeHp).toBe(16);
    expect(MAX_HP - slow.battle.foeHp).toBeLessThan(16);
    expect(MAX_HP - slow.battle.foeHp).toBeGreaterThanOrEqual(8);
    expect(wait(fast.battle, 20000).hp).toBe(MAX_HP);
  });
  it('BTL-03: chuỗi 3 là tuyệt chiêu ×1,5; sai hay hết giờ thì chuỗi về 0', () => {
    let b = withFoe(false);
    const dealt = [];
    for (let i = 0; i < 3; i++) {
      const r = answer(b, right(b));
      dealt.push(b.foeHp - r.battle.foeHp);
      expect(r.hit.special).toBe(i === 2);
      b = next(r.battle);
    }
    expect(dealt).toEqual([16, 16, 24]);
    expect(b.streak).toBe(3);
    expect(answer(b, wrong(b)).battle.streak).toBe(0);
    expect(wait(b, limitMs(b)).streak).toBe(0);
  });
});

describe('BTL-04, BTL-05: đòn của máy', () => {
  it('BTL-04: máy vung tay rồi chém; bé vẫn trả lời được sau đó', () => {
    const b = withFoe(true);
    const windup = wait(b, 5000);
    expect(windup.foeMove).toBe('windup');
    expect(windup.hp).toBe(MAX_HP);
    const hit = wait(windup, WINDUP_MS);
    expect(hit.foeMove).toBe('done');
    expect(hit.hp).toBe(MAX_HP - 9);
    const r = answer(hit, right(hit));
    expect(r.battle.foeHp).toBeLessThan(MAX_HP);
    expect(r.battle.hp).toBe(MAX_HP - 9);
  });
  it('BTL-04: trả lời đúng khi máy vung tay là đỡ đòn, không bị K.O. vì đòn đỡ', () => {
    const b = wait(withFoe(true), 5000);
    const r = answer(b, right(b));
    expect(r.hit.blocked).toBe(true);
    expect(r.battle.hp).toBe(MAX_HP - BLOCK_DAMAGE);
    expect(r.battle.foeHp).toBeLessThan(MAX_HP);
    const low = answer({ ...b, hp: 1 }, right(b));
    expect(low.battle.hp).toBe(1);
    expect(low.battle.status).toBe('play');
  });
  it('BTL-05, BTL-31: sai thì máy luôn chém ngay, kể cả câu máy định bỏ qua hay đã chém trước đó', () => {
    const b = withFoe(true);
    const r = answer(b, wrong(b));
    expect([r.battle.hp, r.battle.foeHp]).toEqual([MAX_HP - 9, MAX_HP]);
    const m = withFoe(false);
    const s = answer(m, wrong(m));
    expect([s.battle.hp, s.battle.foeHp, s.hit.taken]).toEqual([MAX_HP - 9, MAX_HP, 9]); // Sửa 12/2026: BTL-31
    const once = wait(b, 7000);
    expect(answer(once, wrong(once)).battle.hp).toBe(MAX_HP - 18); // Sửa 12/2026: BTL-31
  });
  it('BTL-31: mọi mức, mọi câu: trả lời sai là mất máu; hết giờ bị đánh đúng một lần', () => {
    for (const level of LEVELS)
      for (let seed = 1; seed <= 10; seed++) {
        const start = newBattle({ subject: 'mix', level, seed });
        for (let round = 0; round < ROUNDS; round++) {
          const b = { ...start, round };
          expect(answer(b, wrong(b)).hit.taken, `mức ${level} câu ${round}`).toBeGreaterThan(0);
          let s = b;
          let strikes = 0;
          while (s.phase === 'ask') {
            const r = tick(s, 100);
            if (r.hit.taken > 0) strikes++;
            s = r.battle;
          }
          expect(strikes, `mức ${level} câu ${round}`).toBe(1);
        }
      }
  });
  it('BTL-05: hết giờ thì lỡ lượt, sang phần giải thích', () => {
    const b = wait(withFoe(false), 15000);
    expect(b.phase).toBe('reveal');
    expect(b.answers).toEqual([{ round: 0, picked: null, correct: false }]);
    expect(b.foeHp).toBe(MAX_HP);
  });
});

describe('BTL-06, BTL-07: kết thúc và cân bằng', () => {
  it('BTL-06: K.O., hết câu so máu, hòa; bấm thêm không đổi gì', () => {
    const b = withFoe(true);
    const ko = answer({ ...b, foeHp: 5 }, right(b)).battle;
    expect([ko.status, ko.foeHp]).toEqual(['won', 0]);
    expect(answer(ko, 0).battle).toBe(ko);
    expect(next(ko)).toBe(ko);
    expect(tick(ko, 100).battle).toBe(ko);
    const lost = answer({ ...b, hp: 5 }, wrong(b)).battle;
    expect([lost.status, lost.hp]).toEqual(['lost', 0]);
    const end = (hp, foeHp) => {
      const e = withFoe(false, 5000, { round: ROUNDS - 1, hp, foeHp });
      return answer(e, wrong(e)).battle.status;
    };
    // Câu cuối trả lời sai nên bé mất thêm 9 máu (BTL-31).
    expect([end(59, 40), end(49, 50), end(59, 50)]).toEqual(['won', 'lost', 'draw']);
    const once = answer(b, right(b)).battle;
    expect(answer(once, wrong(b)).battle).toBe(once);
    expect(answer(b, 9).battle).toBe(b);
  });
  it('BTL-07: bé đúng 80% thắng phần lớn trận ở mọi mức, sai hết thì không thắng', () => {
    const winRate = (level, accuracy) => {
      let won = 0;
      for (let seed = 1; seed <= 200; seed++) {
        let b = newBattle({ subject: 'mix', level, seed });
        let n = seed;
        while (b.status === 'play') {
          b = wait(b, limitMs(b) / 2);
          n = (n * 1103515245 + 12345) % 2147483648;
          if (b.status === 'play') b = answer(b, n / 2147483648 < accuracy ? right(b) : wrong(b)).battle;
          b = next(b);
        }
        if (b.status === 'won') won++;
      }
      return won / 200;
    };
    expect(winRate(1, 0.8)).toBeGreaterThanOrEqual(0.8);
    expect(winRate(3, 0.8)).toBeGreaterThan(0.5);
    for (const level of LEVELS) expect(winRate(level, 0)).toBe(0);
  });
});

describe('BTL-08, BTL-14: thành tích và đồng hồ', () => {
  it('BTL-08: lưu riêng từng bé, chỉ năm số đếm, dữ liệu hỏng thì về 0', () => {
    const s = memory();
    let r = loadRecord(s, 'a');
    expect(r).toEqual({ wins: 0, losses: 0, draws: 0, streak: 0, best: 0 });
    for (const x of ['won', 'won', 'draw', 'lost', 'won']) r = recordBattle(r, x);
    expect(r).toEqual({ wins: 3, losses: 1, draws: 1, streak: 1, best: 2 });
    saveRecord(s, 'a', { ...r, name: 'x' });
    expect([...s.map.keys()]).toEqual(['kl_battle_a']);
    expect(JSON.parse(s.map.get('kl_battle_a'))).toEqual(r);
    expect(loadRecord(s, 'a')).toEqual(r);
    expect(loadRecord(s, 'b').wins).toBe(0);
    for (const bad of ['{', '[]', 'null', '{"wins":-1,"losses":1.5,"best":"9","draws":99999}']) {
      s.map.set('kl_battle_a', bad);
      expect(loadRecord(s, 'a')).toEqual({ wins: 0, losses: 0, draws: 0, streak: 0, best: 0 });
    }
    const broken = { getItem: () => { throw new Error('x'); }, setItem: () => { throw new Error('x'); } };
    expect(loadRecord(broken, 'a').wins).toBe(0);
    expect(() => saveRecord(broken, 'a', r)).not.toThrow();
  });
  it('BTL-14: một nhịp tính nhiều nhất 0,25 giây', () => {
    const b = withFoe(true);
    expect(tick(b, 60000).battle.elapsed).toBe(250);
    expect(tick(b, -5).battle.elapsed).toBe(0);
    expect(tick(b, NaN).battle.elapsed).toBe(0);
  });
  it('BTL-21: động tác 3D liền mạch: khung chính đúng thứ tự, đòn xong thì về thế thủ, không giá trị hỏng', () => {
    for (const [name, clip] of Object.entries(CLIPS)) {
      const times = clip.keys.map(([t]) => t);
      expect(times, name).toEqual([...times].sort((a, b) => a - b));
      expect([times[0], times.at(-1)], name).toEqual([0, clip.len]);
      for (let t = 0; t <= clip.len + 0.5; t += 0.05) for (const v of Object.values(sample(clip, t))) expect(Number.isFinite(v), `${name} ${t}`).toBe(true);
      if (clip.loop) expect(sample(clip, 0), name).toEqual(sample(clip, clip.len));
      else if (name !== 'down') {
        const end = sample(clip, clip.len);
        expect(Math.cos(end.pitch), name).toBeCloseTo(1, 5); // lộn đủ vòng
        expect({ ...end, pitch: 0 }, name).toEqual(GUARD);
      }
    }
    for (const n of ['special', 'throw', 'crush']) expect(CLIPS[n].len).toBeGreaterThan(FINISH);
  });
  it('BTL-22: máy chậm thì hạ độ nét, máy rất chậm cũng hạ, một lần khựng do chuyển tab thì không', () => {
    const run = (times) => times.reduce(pace, { scale: 1, slow: 0, gap: false }).scale;
    expect(run(Array(300).fill(16))).toBe(1);
    expect(run(Array(14).fill(60))).toBeLessThan(1);
    expect(run(Array(5).fill(700))).toBeLessThan(1);
    expect(run([...Array(20).fill(16), 60000, ...Array(20).fill(16), 5000, ...Array(20).fill(16)])).toBe(1);
    expect(run(Array(2000).fill(100))).toBeGreaterThan(0.3); // không mờ quá
  });
  it('BTL-23: mỗi chiến binh bốn chiêu thường, hai tuyệt chiêu; quái vật bốn chiêu; ra lần lượt; đủ các nguyên tố', () => {
    for (const id of FIGHTER_IDS) expect([FIGHTERS[id].moves.length, FIGHTERS[id].ults.length], id).toEqual([4, 2]);
    for (const id of MONSTER_IDS) expect(MONSTERS[id].moves.length, id).toBe(4);
    for (const [id, a] of Object.entries(ACTORS)) {
      const all = [...a.moves, ...a.ults];
      for (const key of ['name', 'ja']) expect(new Set(all.map((x) => x[key])).size, `${id} ${key}`).toBe(all.length);
      expect([0, 1, 2, 3].map((n) => moveOf(id, false, n)), id).toEqual(a.moves);
      expect(moveOf(id, false, 4), id).toBe(a.moves[0]);
      if (a.ults.length) expect([0, 1, 2].map((n) => moveOf(id, true, n)), id).toEqual([0, 1, 2].map((n) => a.ults[n % a.ults.length])); // Sửa 12/2026 (MAP-19): quái vật có một tuyệt chiêu
      for (const u of a.ults) if (u.motion === 'summon') expect(u.end?.length, `${id} ${u.name}`).toBeGreaterThan(0);
    }
    const every = Object.values(ACTORS).flatMap((a) => [...a.moves, ...a.ults]);
    expect(new Set(every.map((x) => x.element))).toEqual(new Set(['steel', 'fire', 'wind', 'earth', 'thunder', 'ice', 'seal']));
    const used = new Set(every.flatMap((x) => [...x.spells, ...(x.end ?? [])]));
    expect([...Object.keys(SPELLS)].filter((k) => !used.has(k))).toEqual([]);
    for (const k of ['circle', 'seals', 'tornado', 'pillar', 'spikes', 'bolt']) expect(used).toContain(k);
  });
  it('BTL-23, BTL-25: hiệu ứng nào cũng vẽ được ở mọi thời điểm, có hình lúc trúng đòn và tắt hẳn khi đòn xong', () => {
    const fx = new Proxy({}, { get: () => ({}) });
    const run = (f, t, dir) => {
      const drawn = [];
      f({ paint: { draw: (mesh, at, look) => drawn.push([at, look]) }, fx, t, now: 100 + t, dir, a: -dir * 1.4, b: dir * 1.7, y: 1.1, c: [1, 0.5, 0.2], power: 1 });
      for (const [at, look] of drawn) {
        expect(at.every(Number.isFinite)).toBe(true);
        expect(look?.alpha ?? 1).toBeGreaterThanOrEqual(0);
        expect(look?.alpha ?? 1).toBeLessThanOrEqual(1);
      }
      return drawn.length;
    };
    for (const [name, f] of [...Object.entries(SPELLS), ['shield', shield]])
      for (const dir of [1, -1]) {
        const counts = Array.from({ length: 41 }, (_, i) => run(f, i * 0.05, dir));
        expect(Math.max(...counts.slice(4, 14)), name).toBeGreaterThan(0);
        expect(Math.max(...counts), name).toBeLessThan(260); // máy yếu vẫn vẽ kịp
        expect(counts.at(-1), name).toBe(0);
      }
  });
  it('BTL-24: quái vật chọn theo seed, đủ năm con, to hơn chiến binh; không chọn quái vật làm chiến binh được', () => {
    expect(new Set(Array.from({ length: 20 }, (_, i) => pickMonster(i + 1)))).toEqual(new Set(MONSTER_IDS));
    expect(pickMonster(7)).toBe(pickMonster(7));
    for (const id of MONSTER_IDS) {
      expect(SIZE[id], id).toBeGreaterThanOrEqual(1.25);
      expect(isFighter(id), id).toBe(false);
    }
  });
});
