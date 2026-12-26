// MAP-18..22, MAP-25 (specs/ban-do.md): quái vật lên cấp, năm boss và dạng nửa máu.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { ACTORS, BOSS_IDS, MONSTER_IDS, isFighter, isMonster, moveOf, pickMonster, stageMonster } from '../../components/battle/cast.ts';
import { PLAIN, foeMove, foeName, lookOf, scaleOf } from '../../components/battle/looks.ts';
import { SIZE, model, bones } from '../../components/battle/arena3d/monsters.ts';
import { gearOf } from '../../components/battle/arena3d/gear.ts';
import { aura } from '../../components/battle/arena3d/aura.ts';
import { Geo } from '../../components/battle/arena3d/gl.ts';
import { STAGES, stageInfo } from '../../lib/game/adventure.ts';
import { newBattle, tick, answer, next, raging } from '../../lib/game/battle.ts';
import { newStageBattle } from '../../lib/game/stageBattle.ts';

const ALL = Array.from({ length: STAGES }, (_, i) => i + 1);
const BOSS = [11, 22, 33, 44, 55];
// Bộ vẽ giả: lưới là số đỉnh, để so độ chi tiết mà không cần WebGL.
const paint = () => ({ mesh: (g) => { const f = g instanceof Geo ? g.pack() : g; return { n: f.length, bad: f.some((v) => !Number.isFinite(v)) }; } });

describe('MAP-18: quái vật lên cấp', () => {
  it('MAP-18: cấp theo vùng, trong vùng to dần, cấp sau to hơn cấp trước, Quick Fight như cũ', () => {
    expect(scaleOf(PLAIN)).toBe(1);
    for (const n of ALL) expect(lookOf(n, false).rank).toBe(stageInfo(n).region + 1);
    for (const n of ALL) if (stageInfo(n).step < 10) expect(scaleOf(lookOf(n + 1, false)), `chặng ${n}`).toBeGreaterThan(scaleOf(lookOf(n, false)));
    const mid = [5, 16, 27, 38, 49].map((n) => scaleOf(lookOf(n, false)));
    expect(mid).toEqual([...mid].sort((a, b) => a - b));
    expect(mid[0]).toBeLessThan(0.9);
    expect(mid[4]).toBeGreaterThan(1.05);
  });
  it('MAP-18: mỗi cấp thêm phần hình mới: sừng, giáp, vân sáng, gai năng lượng', () => {
    for (const who of MONSTER_IDS) {
      const parts = [0, 1, 2, 3, 4, 5].map((rank) => Object.keys(gearOf(paint(), who, rank)).sort());
      expect(parts[0], who).toEqual([]);
      expect(parts[1], who).toEqual([]);
      expect(parts[2], who).toEqual(['head']);
      expect(parts[3], who).toEqual(['head', 'torso']);
      expect(parts[4], who).toEqual(['eyes', 'fore', 'head', 'torso', 'veins']);
      expect(parts[5], who).toEqual(['eyes', 'fore', 'head', 'spikes', 'torso', 'veins']);
      for (const m of Object.values(gearOf(paint(), who, 5))) { expect(m.n).toBeGreaterThan(0); expect(m.bad).toBe(false); }
    }
  });
  it('MAP-18: tên theo cấp, boss giữ tên riêng', () => {
    expect([PLAIN, ...[1, 12, 23, 34, 45].map((n) => lookOf(n, false))].map((l) => foeName('drago', l))).toEqual(['Drago', 'Baby Drago', 'Horned Drago', 'Iron Drago', 'Rune Drago', 'Titan Drago']);
    expect(foeName('kaede', lookOf(11, true))).toBe('Kaede');
  });
});

describe('MAP-19: số chiêu theo cấp', () => {
  it('MAP-19: hai, ba, bốn chiêu rồi có tuyệt chiêu; Quick Fight không đổi', () => {
    for (const who of MONSTER_IDS) {
      const used = (n) => new Set(Array.from({ length: 24 }, (_, i) => foeMove(who, n ? lookOf(n, false) : PLAIN, i).name));
      expect([1, 12, 23, 34, 45].map((n) => used(n).size), who).toEqual([2, 3, 4, 4, 5]);
      for (let i = 0; i < 9; i++) expect(foeMove(who, PLAIN, i)).toBe(moveOf(who, false, i));
      const ults = Array.from({ length: 16 }, (_, i) => foeMove(who, lookOf(45, false), i)).filter((m) => ACTORS[who].ults.includes(m));
      expect(ults.length, who).toBe(4);
    }
  });
});

describe('MAP-20: hiệu ứng quanh quái vật', () => {
  const draws = (look, scale = 1) => {
    const out = [];
    for (let i = 0; i < 20; i++) aura({ draw: (m, at, k) => { expect(at.every(Number.isFinite)).toBe(true); expect(k?.alpha ?? 1).toBeLessThanOrEqual(1); out.push(m); } }, new Proxy({}, { get: (_, k) => k }), look, 1.5, 100 + i * 0.11, [1, 0.5, 0.2], scale);
    return out;
  };
  it('MAP-20: cấp càng cao càng nhiều; Quick Fight không có; máy chậm thì bớt', () => {
    expect(draws(PLAIN)).toEqual([]);
    const n = [1, 12, 23, 34, 45].map((s) => draws(lookOf(s, false)).length);
    n.forEach((x, i) => expect(x).toBeGreaterThan(i ? n[i - 1] : 0));
    expect(n[4] / 20).toBeLessThan(120);
    expect(draws(lookOf(1, false))).not.toContain('rune');
    expect(draws(lookOf(12, false))).toContain('rune');
    expect(draws(lookOf(45, false))).toEqual(expect.arrayContaining(['bar', 'flame']));
    for (const s of [23, 34, 45]) expect(draws(lookOf(s, false), 0.5).length).toBeLessThan(draws(lookOf(s, false)).length / 2);
  });
});

describe('MAP-21: năm boss', () => {
  it('MAP-21: mỗi vùng một boss riêng ở trận cuối, không lẫn vào chặng thường hay Quick Fight', () => {
    expect(BOSS_IDS).toHaveLength(5);
    const at = (n) => stageMonster(stageInfo(n).region, stageInfo(n).step);
    expect(BOSS.map(at)).toEqual(BOSS_IDS);
    for (const n of ALL) if (!BOSS.includes(n)) expect(MONSTER_IDS).toContain(at(n));
    for (let s = 1; s <= 50; s++) expect(BOSS_IDS).not.toContain(pickMonster(s));
    for (const id of BOSS_IDS) {
      expect(id).toMatch(/^[a-z]{1,20}$/); // ràng buộc cột foe
      expect([isMonster(id), isFighter(id)]).toEqual([true, false]);
      expect([ACTORS[id].moves.length, ACTORS[id].ults.length]).toEqual([4, 1]);
      expect(SIZE[id]).toBeGreaterThan(Math.max(...MONSTER_IDS.map((m) => SIZE[m])));
    }
  });
  it('MAP-21: boss cao hơn mọi quái vật thường trong vùng, tính cả độ to của từng chặng', () => {
    const tops = { mesh: (g) => { const f = g instanceof Geo ? g.pack() : g; let y = 0; for (let i = 1; i < f.length; i += 12) y = Math.max(y, f[i]); return y; } };
    const height = (who, n) => (bones(who).hip + bones(who).neck[1] + Math.max(model(tops, who).head, isMonster(who) && !BOSS_IDS.includes(who) ? (gearOf(tops, who, lookOf(n, false).rank).head ?? 0) : 0)) * SIZE[who] * scaleOf(lookOf(n, false));
    for (const b of BOSS) {
      const at = (n) => stageMonster(stageInfo(n).region, stageInfo(n).step);
      for (let n = b - 10; n < b; n++) expect(height(at(b), b), `${at(b)} và ${at(n)} chặng ${n}`).toBeGreaterThan(height(at(n), n));
    }
  });
  it('MAP-21: hình 3D của boss đủ khớp, không giá trị hỏng, không trùng nhau', () => {
    const p = paint();
    const sizes = BOSS_IDS.map((id) => {
      const m = model(p, id);
      for (const k of ['torso', 'head', 'cloth', 'armR', 'armL', 'foreR', 'foreL', 'legR', 'legL', 'eyes', 'shut', 'glad']) { expect(m[k].n, `${id} ${k}`).toBeGreaterThan(0); expect(m[k].bad, `${id} ${k}`).toBe(false); }
      if (m.wingR) expect(bones(id).wing).toBeTruthy();
      return m.torso.n + m.head.n;
    });
    expect(new Set(sizes).size).toBe(5);
  });
});

describe('MAP-22: boss đổi dạng khi còn nửa máu', () => {
  const play = (n, percent) => { const b = newStageBattle({ stage: n, seed: 3 }); return { ...b, foeHp: Math.round((b.rules.foeMax * percent) / 100), foePlan: b.foePlan.map(() => ({ hits: true, at: 5000 })) }; };
  const strikeAt = (b) => { let s = b; for (let t = 0; t < 20000; t += 50) { const r = tick(s, 50); if (r.hit.taken) return [r.battle.elapsed, r.hit.taken]; s = r.battle; } throw new Error('không ra đòn'); };
  it('MAP-22: từ nửa máu trở xuống thì nhanh hơn 20%, mạnh hơn 25%; quái vật thường và Quick Fight thì không', () => {
    for (const n of BOSS) {
      const [calm, mad] = [play(n, 51), play(n, 50)];
      expect([raging(calm), raging(mad)]).toEqual([false, true]);
      const [[t0, d0], [t1, d1]] = [strikeAt(calm), strikeAt(mad)];
      expect(Math.abs((t1 - 5000) / (t0 - 5000) - 0.8), `chặng ${n}`).toBeLessThan(0.06);
      expect(d1).toBe(Math.round(d0 * 1.25));
    }
    expect(raging(play(10, 20))).toBe(false);
    expect(raging({ ...newBattle({ subject: 'math', level: 1, seed: 1 }), foeHp: 10 })).toBe(false);
  });
  it('MAP-22: đã đổi thì không quay lại, và hay ra tuyệt chiêu', () => {
    let b = newStageBattle({ stage: 11, seed: 5 });
    const seen = [];
    while (b.status === 'play') { b = answer(b, b.questions[b.round].answer).battle; seen.push(raging(b)); if (b.status === 'play') b = next(b); }
    expect(seen.indexOf(true)).toBeGreaterThan(0);
    expect(seen.slice(seen.indexOf(true))).not.toContain(false);
    for (const id of BOSS_IDS) {
      const ults = (rage) => Array.from({ length: 12 }, (_, i) => foeMove(id, lookOf(11, rage), i)).filter((m) => ACTORS[id].ults.includes(m)).length;
      expect([ults(false), ults(true)]).toEqual([0, 6]);
    }
  });
});

describe('MAP-24: vừa khung hình', () => {
  // Phần soát bằng mắt nằm ở ảnh trong PR; ở đây chặn việc phóng quá to.
  it('MAP-24: không quái vật nào to quá 1,7 lần khung mẫu, boss đổi dạng không quá 1,85', () => {
    for (const who of MONSTER_IDS) expect(SIZE[who] * scaleOf(lookOf(54, false)), who).toBeLessThanOrEqual(1.7);
    // Ryuo to nhất (1,64) để cao hơn Titan Golmo có sừng; đổi dạng ×1,1 là 1,8.
    for (const who of BOSS_IDS) expect(SIZE[who] * scaleOf(lookOf(55, true)), who).toBeLessThanOrEqual(1.85);
  });
});

describe('MAP-25: tự vẽ, không tải gì', () => {
  it('MAP-25: mã mới không có liên kết, ảnh hay thư viện ngoài', () => {
    for (const f of ['looks.ts', 'arena3d/bosses.ts', 'arena3d/gear.ts', 'arena3d/aura.ts']) {
      const s = readFileSync(new URL(`../../components/battle/${f}`, import.meta.url), 'utf8');
      expect(s, f).not.toMatch(/https?:|url\(|fetch\(|<img/);
      for (const [, from] of s.matchAll(/from '([^']+)'/g)) expect(from, f).toMatch(/^(\.|@\/)/);
    }
  });
});
