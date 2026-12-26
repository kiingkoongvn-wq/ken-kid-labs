// MAP-01..07, MAP-10, MAP-11, MAP-14..17 (specs/ban-do.md): luật bản đồ, lưu sao, API và migration.
import { describe, it, expect, afterEach, vi } from 'vitest';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { FAKE_ENV, KID_ID, mockFetch, jsonRes, req } from '../helpers/fake.js';
import { BARE } from '../../lib/game/gear.ts';
import { signKid } from '../../lib/server/profiles.ts';
import { REGIONS, STAGES, STEPS, cleanStars, currentStage, extraMs, isOpen, loadMap, recordStage, saveMap, stageInfo, starsFor, totalStars } from '../../lib/game/adventure.ts';
import { newStageBattle, stageTopics } from '../../lib/game/stageBattle.ts';
import { SUBJECTS, answer, limitMs, newBattle, next, tick, toAttempts, toBattleRow } from '../../lib/game/battle.ts';
import { cleanSave, mergeSave, readLocal, writeLocal } from '../../lib/game/save.ts';
import { cleanBattles, recordsOf } from '../../lib/game/history.ts';
import { rng } from '../../lib/game/rng.ts';
import { handleSavePut } from '../../lib/server/save.ts';
import { handleBattles } from '../../lib/server/battles.ts';
import { handleAttempts } from '../../lib/server/progress.ts';
import { handleAdminGet, handleAdminPost } from '../../lib/server/admin.ts';
import { cookieFrom } from '../helpers/fake.js';

const QUICK_HASH = '8fdf6ce9cfcb3105'; // trước khi sửa bốn câu sai (12/2026, xem MAP-14) là c80dc132385905b3
const read = (p) => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');
const ALL = Array.from({ length: 55 }, (_, i) => i + 1);
const store = () => {
  const map = new Map();
  return { map, getItem: (k) => map.get(k) ?? null, setItem: (k, v) => void map.set(k, String(v)), removeItem: (k) => void map.delete(k) };
};
const kid = async () => `kl_kid=${await signKid(FAKE_ENV, KID_ID)}`;
afterEach(() => vi.unstubAllGlobals());

// Bé giả: đúng với xác suất p, trả lời ở khoảng [from, to] phần thời gian của câu.
function simulate(stage, seed, p, from, to) {
  const r = rng(seed * 101 + stage);
  let b = newStageBattle({ stage, seed });
  while (b.status === 'play') {
    if (b.phase === 'reveal') { b = next(b); continue; }
    const at = limitMs(b) * (from + r.next() * (to - from));
    while (b.phase === 'ask' && b.elapsed < at) b = tick(b, 100).battle;
    if (b.phase !== 'ask') continue;
    const q = b.questions[b.round];
    b = answer(b, r.next() < p ? q.answer : (q.answer + 1) % q.choices.length).battle;
  }
  return b;
}

describe('MAP-01, MAP-02: 55 chặng khó dần', () => {
  it('MAP-01: 5 vùng, 10 chặng và 1 trận cuối vùng, số câu tăng từng chặng', () => {
    expect([STAGES, STEPS]).toEqual([55, 11]);
    expect(REGIONS.map((r) => r.grade)).toEqual(['小4', '小5', '小6', '中1', '中2']);
    for (const n of ALL) {
      const s = stageInfo(n);
      const r = Math.floor((n - 1) / 11);
      const step = ((n - 1) % 11) + 1;
      expect([s.region, s.step, s.boss]).toEqual([r, step, step === 11]);
      expect(s.questions, `chặng ${n}`).toBe(step === 11 ? 18 + 2 * r : 6 + 2 * r + step - 1);
      if (step > 1) expect(s.questions).toBeGreaterThan(stageInfo(n - 1).questions);
      expect(newStageBattle({ stage: n, seed: 3 }).questions).toHaveLength(s.questions);
    }
    expect(Math.max(...ALL.map((n) => stageInfo(n).questions))).toBe(26);
  });
  it('MAP-01: chặng lạ là lỗi', () => {
    for (const n of [0, 56, 1.5, NaN, '3']) expect(() => stageInfo(n)).toThrow();
  });
  it('MAP-02: mỗi chặng quái vật vung tay sớm hơn và đòn tới nhanh hơn chặng trước', () => {
    expect(stageInfo(1).windup).toBe(1500);
    expect(stageInfo(55).windup).toBe(900);
    for (const n of ALL.slice(1)) {
      const [a, b] = [stageInfo(n - 1), stageInfo(n)];
      expect(b.windup, `chặng ${n}`).toBeLessThan(a.windup);
      expect(b.from).toBeLessThan(a.from);
      expect(b.to).toBeLessThan(a.to);
    }
    for (const n of ALL) for (let seed = 1; seed <= 10; seed++) for (const p of newStageBattle({ stage: n, seed }).foePlan) expect(p.at).toBeGreaterThanOrEqual(1000);
  });
  it('MAP-02: đòn thật sự tới đúng sau thời gian vung tay của chặng', () => {
    const b0 = newStageBattle({ stage: 55, seed: 1 });
    let b = { ...b0, foePlan: b0.foePlan.map(() => ({ hits: true, at: 5000 })) };
    while (b.foeMove !== 'windup') b = tick(b, 100).battle;
    const at = b.elapsed;
    while (b.foeMove !== 'done') b = tick(b, 100).battle;
    expect(b.elapsed - at).toBe(900);
  });
});

describe('MAP-03: cân bằng', () => {
  it('MAP-03: bé khá thắng, đoán bừa thì không; đúng ở mọi chặng', { timeout: 20000 }, () => {
    const rate = (n, p, from, to) => {
      let won = 0;
      for (let seed = 1; seed <= 100; seed++) if (simulate(n, seed, p, from, to).status === 'won') won++;
      return won;
    };
    for (const n of ALL) {
      expect(rate(n, 0.9, 0.2, 0.7), `chặng ${n}, bé khá`).toBeGreaterThanOrEqual(85);
      expect(rate(n, 0.25, 0.05, 0.3), `chặng ${n}, đoán bừa`).toBeLessThanOrEqual(15);
    }
  });
  it('MAP-03: trận dài thì quái vật nhiều máu hơn, đòn nhẹ hơn; hết câu so phần trăm', () => {
    expect(stageInfo(10).foeMax).toBeGreaterThan(stageInfo(1).foeMax);
    const b = newStageBattle({ stage: 9, seed: 1 }); // máu chẵn để có đúng một nửa
    expect(b.foeHp).toBe(stageInfo(9).foeMax);
    const end = { ...b, round: b.questions.length - 1, foePlan: b.foePlan.map(() => ({ hits: false, at: 9000 })) };
    const bad = (x) => (x.questions[x.round].answer + 1) % x.questions[x.round].choices.length;
    // Trả lời sai ở câu cuối nên bé mất thêm một đòn (BTL-31).
    const at = (hp, percent) => { const s = { ...end, hp: hp + b.rules.damage, foeHp: Math.round((b.foeHp * percent) / 100) }; return answer(s, bad(s)).battle.status; };
    expect(at(60, 50)).toBe('won');
    expect(at(40, 50)).toBe('lost');
    expect(at(50, 50)).toBe('draw');
  });
});

describe('MAP-35: boss ra đòn nặng', () => {
  it('MAP-35: mỗi đòn của boss ít nhất 10 máu, gấp 1,5 lần chặng trước, nhưng thưa hơn', () => {
    for (const n of [11, 22, 33, 44, 55]) {
      const [a, b] = [stageInfo(n - 1), stageInfo(n)];
      expect(b.damage, `boss ${n}`).toBeGreaterThanOrEqual(10);
      expect(b.damage, `boss ${n}`).toBeGreaterThanOrEqual(1.5 * a.damage);
      expect(b.accuracy, `boss ${n}`).toBeLessThan(a.accuracy);
    }
  });
});

describe('MAP-04, MAP-05, MAP-06: sao và mở chặng', () => {
  it('MAP-04: 90% là 3 sao, 70% là 2, thắng dưới 70% là 1, thua hay hòa là 0', () => {
    expect([[10, 10], [9, 10], [8, 9], [7, 10], [6, 9], [1, 6]].map(([c, n]) => starsFor('won', c, n))).toEqual([3, 3, 2, 2, 1, 1]);
    expect([starsFor('lost', 10, 10), starsFor('draw', 10, 10), starsFor('won', 0, 0)]).toEqual([0, 0, 0]);
  });
  it('MAP-04: giữ số sao cao nhất', () => {
    let m = loadMap(store(), 'a');
    m = recordStage(m, 1, 'won', 3);
    m = recordStage(m, 1, 'won', 1);
    m = recordStage(m, 1, 'lost', 0);
    expect(m.stars[0]).toBe(3);
    expect(totalStars(m.stars)).toBe(3);
  });
  const stars = (over = {}) => ALL.map((n) => over[n] ?? 0);
  it('MAP-05: 2 sao mới đi tiếp; vùng tới lớp của bé mở sẵn chặng 1', () => {
    for (const s of [0, 1]) expect(isOpen(stars({ 1: s }), 2, 7)).toBe(false);
    for (const s of [2, 3]) expect(isOpen(stars({ 1: s }), 2, 7)).toBe(true);
    expect([1, 12, 23, 34, 45].map((n) => isOpen(stars(), n, 7))).toEqual([true, true, true, true, false]);
    for (const g of [8, 9]) expect(isOpen(stars(), 45, g)).toBe(true);
    expect(isOpen(stars({ 44: 1 }), 45, 7)).toBe(false);
    expect(isOpen(stars({ 44: 2 }), 45, 7)).toBe(true);
    expect(isOpen(stars({ 1: 3 }), 3, 9)).toBe(false);
    for (const n of [0, 56, 2.5, NaN]) expect(isOpen(stars(), n, 9)).toBe(false);
  });
  it('MAP-05: chọn sẵn chặng nên chơi tiếp', () => {
    expect(currentStage(stars(), 9)).toBe(1);
    expect(currentStage(stars({ 1: 2, 2: 3 }), 7)).toBe(3);
    expect(currentStage(stars({ 1: 1 }), 7)).toBe(1);
    expect(currentStage(stars({ 34: 2 }), 7)).toBe(35);
    expect(currentStage(Array(55).fill(3), 7)).toBe(55);
    expect(currentStage(stars(Object.fromEntries(ALL.slice(0, 11).map((n) => [n, 2]))), 7)).toBe(12);
  });
  it('MAP-06: thua 3 lần liền thì thêm 5 giây tới khi thắng, chỉ ở chặng đó', () => {
    const s = store();
    let m = loadMap(s, 'a');
    for (let i = 0; i < 2; i++) m = recordStage(m, 4, 'lost', 0);
    expect(extraMs(m, 4)).toBe(0);
    m = recordStage(m, 4, 'lost', 0);
    saveMap(s, 'a', m);
    m = loadMap(s, 'a');
    expect([extraMs(m, 4), extraMs(m, 5)]).toEqual([5000, 0]);
    const [a, b] = [0, extraMs(m, 4)].map((extra) => newStageBattle({ stage: 4, seed: 9, extra }));
    expect(limitMs(b) - limitMs(a)).toBe(5000);
    expect(b.questions).toEqual(a.questions);
    expect(extraMs(recordStage(m, 4, 'won', 1), 4)).toBe(0);
  });
});

describe('MAP-07: câu hỏi của chặng', () => {
  const MIX = ['math', 'science', 'english', 'math', 'science', 'vietnamese'];
  const sci = JSON.parse(read('content/science.json'));
  const elem = JSON.parse(read('content/science-elementary.json'));
  const tierOf = new Map(Object.values(sci).flatMap((t) => Object.entries(t).flatMap(([k, list]) => list.map((q) => [q.question, `t${k}`]))));
  for (const [g, levels] of Object.entries(elem)) for (const [l, list] of Object.entries(levels)) for (const q of list) tierOf.set(q.question, `${g}.${l}`);
  it('MAP-07: đủ môn theo vòng, không trùng, có giải thích, cùng seed cùng trận, đúng giờ từng môn', () => {
    for (const stage of ALL)
      for (let seed = 1; seed <= 12; seed++) {
        const b = newStageBattle({ stage, seed });
        if (seed < 3) expect(newStageBattle({ stage, seed })).toEqual(b);
        expect(new Set(b.questions.map((q) => q.prompt)).size, `chặng ${stage}`).toBe(b.questions.length);
        const chu = stageInfo(stage).region >= 3;
        b.questions.forEach((q, i) => {
          expect(q.subject).toBe(MIX[i % 6]);
          expect(new Set(q.choices).size, q.prompt).toBe(q.choices.length);
          expect(q.choices[q.answer]).toBeTruthy();
          expect(q.why.length).toBeGreaterThan(0);
          const s = { math: chu ? 30 : 25, science: chu ? 30 : 25, english: 20, vietnamese: 20 }[q.subject];
          expect(limitMs({ ...b, round: i }), `${stage} ${q.subject}`).toBe(s * 1000);
        });
      }
  });
  it('MAP-07: Khoa học lấy đúng lớp và mức từ kho chung', () => {
    const seen = {};
    for (const stage of ALL)
      for (let seed = 1; seed <= 12; seed++)
        for (const q of newStageBattle({ stage, seed }).questions.filter((x) => x.subject === 'science')) {
          const from = tierOf.get(q.prompt);
          expect(from, q.prompt).toBeTruthy();
          (seen[stage] ??= new Set()).add(from);
        }
    const sets = (n) => [...seen[n]].sort();
    expect([1, 3, 4, 7, 8, 10].map((n) => sets(n))).toEqual([['e4.1'], ['e4.1'], ['e4.2'], ['e4.2'], ['e4.3'], ['e4.3']]);
    expect(sets(11)).toEqual(['e4.1', 'e4.2', 'e4.3']);
    expect(sets(22)).toEqual(['e5.1', 'e5.2', 'e5.3']);
    for (const n of [34, 37, 40]) expect(sets(n), `chặng ${n}`).toEqual(['t3']);
    for (const n of [41, 43, 44, 45, 47]) expect(sets(n), `chặng ${n}`).toEqual(['t3', 't4']);
    for (const n of ALL.slice(47)) expect(sets(n), `chặng ${n}`).toEqual(['t4']);
  });
  it('MAP-07: Toán đi qua đủ các dạng của lớp; bảng chặng nêu được chủ đề', () => {
    for (let r = 0; r < 5; r++) {
      const skills = new Set();
      for (let seed = 1; seed <= 12; seed++) for (const q of newStageBattle({ stage: r * 11 + 10, seed }).questions) if (q.subject === 'math') skills.add(q.skill);
      expect(skills.size, `vùng ${r}`).toBeGreaterThanOrEqual(5);
      if (r < 3) for (const s of skills) expect(s).toMatch(new RegExp(`^g${r + 4}_`));
      expect(stageTopics(r).length).toBeGreaterThan(20);
    }
  });
});

describe('MAP-10: lưu sao', () => {
  const at = (o) => ALL.map((n) => o[n] ?? 0);
  it('MAP-10: làm sạch dữ liệu hỏng', () => {
    for (const v of [null, undefined, 'x', {}, [4, -1, 1.5, '3', null]]) expect(cleanStars(v)).toEqual(at({}));
    expect(cleanStars([3, 9, 2])).toEqual(at({ 1: 3, 3: 2 }));
    expect(cleanStars(Array(99).fill(1))).toHaveLength(55);
    const s = store();
    for (const raw of ['{', '[]', '"x"', 'null']) { s.setItem('kl_map_a', raw); expect(loadMap(s, 'a')).toEqual({ stars: at({}), losses: {}, items: [0, 0, 0, 0, 0], worn: BARE }); }
    expect(cleanSave({ map: { stars: [2, 'a'] } }).map).toEqual({ stars: at({ 1: 2 }), items: [0, 0, 0, 0, 0], worn: BARE });
  });
  it('MAP-10: gộp hai máy lấy sao cao hơn; ghi về máy giữ số lần thua', () => {
    const a = cleanSave({ map: { stars: at({ 1: 3, 2: 1 }) } });
    const b = cleanSave({ map: { stars: at({ 1: 2, 2: 2, 3: 1 }) } });
    expect(mergeSave(a, b).map.stars).toEqual(at({ 1: 3, 2: 2, 3: 1 }));
    const s = store();
    let m = loadMap(s, KID_ID);
    for (let i = 0; i < 3; i++) m = recordStage(m, 2, 'lost', 0);
    saveMap(s, KID_ID, m);
    const local = readLocal(s, KID_ID);
    writeLocal(s, KID_ID, local, mergeSave(a, local.save), true);
    expect(loadMap(s, KID_ID).stars).toEqual(at({ 1: 3, 2: 1 }));
    expect(extraMs(loadMap(s, KID_ID), 2)).toBe(5000);
    expect(readLocal(s, KID_ID).save.map.stars).toEqual(at({ 1: 3, 2: 1 }));
  });
  it('MAP-10: trang cũ gửi bản không có map thì sao trên máy chủ còn nguyên', async () => {
    const put = async (save, rev) => handleSavePut(req('/api/save', { method: 'PUT', cookie: await kid(), body: { id: KID_ID, rev, save } }), FAKE_ENV);
    const f = mockFetch((url, init) => jsonRes(init.method === 'PATCH' ? [{ rev: 6 }] : [{ rev: 5, data: { map: { stars: at({ 1: 3 }) } } }]));
    const old = cleanSave(null);
    delete old.map;
    expect((await put(old, 5)).status).toBe(200);
    const patch = f.mock.calls.find(([, i]) => i.method === 'PATCH');
    expect(JSON.parse(patch[1].body).data.map.stars).toEqual(at({ 1: 3 }));
    expect(patch[0]).toContain(`profile_id=eq.${KID_ID}&rev=eq.5`);
    // Bản đang lưu đã khác số bản thì là xung đột, không ghi.
    mockFetch((url, init) => jsonRes(init.method === 'PATCH' ? [] : [{ rev: 7, data: {} }]));
    expect((await put(old, 5)).status).toBe(409);
    // Trang mới thì ghi đúng bản gửi lên, không đọc thêm.
    const g = mockFetch(() => jsonRes([{ rev: 6 }]));
    expect((await put(cleanSave({ map: { stars: at({ 2: 2 }) } }), 5)).status).toBe(200);
    expect(g).toHaveBeenCalledTimes(1);
    expect(JSON.parse(g.mock.calls[0][1].body).data.map.stars).toEqual(at({ 2: 2 }));
  });
  it('MAP-16: khóa trên máy chỉ có mã hồ sơ và số', () => {
    const s = store();
    saveMap(s, KID_ID, recordStage(recordStage(loadMap(s, KID_ID), 1, 'won', 2), 2, 'lost', 0));
    expect([...s.map.keys()]).toEqual([`kl_map_${KID_ID}`]);
    expect(s.map.get(`kl_map_${KID_ID}`)).toMatch(/^\{"stars":\[[0-3,]+\],"losses":\{"\d+":\d+\},"items":\[[0-3,]+\],"worn":\{("(weapon|shield|clothes|hat|charm)":(null|"[a-z-]+"),?){5}\}\}$/);
  });
});

describe('MAP-11, MAP-15: gửi kết quả', () => {
  const info = { id: '00000000-0000-4000-8000-000000000001', subject: 'mix', fighter: 'ren', foe: 'drago', played_at: '2026-12-26T03:00:00.000Z' };
  const post = async (battles) => handleBattles(req('/api/battles', { method: 'POST', cookie: await kid(), body: { id: KID_ID, battles } }), FAKE_ENV);
  it('MAP-11: mọi chặng gửi được trận và từng câu', async () => {
    const f = mockFetch(() => new Response(null, { status: 201 }));
    for (const stage of ALL)
      for (const p of [1, 0]) {
        const b = simulate(stage, 5, p, 0.1, 0.5);
        const row = toBattleRow(b, { ...info, stage });
        expect(row.stage).toBe(stage);
        expect(row.foe_hp).toBeLessThanOrEqual(100);
        expect((await post([row])).status, `chặng ${stage}`).toBe(200);
        expect(JSON.parse(f.mock.calls.at(-1)[1].body)[0]).toMatchObject({ stage, profile_id: KID_ID });
        const attempts = toAttempts(b);
        for (const batch of [attempts.slice(0, 20), attempts.slice(20)].filter((x) => x.length))
          expect((await handleAttempts(req('/api/attempts', { method: 'POST', cookie: await kid(), body: { attempts: batch } }), FAKE_ENV)).status, `chặng ${stage}`).toBe(200);
      }
  });
  it('MAP-11: stage lạ, quá số câu của chặng, hay Quick Fight quá 15 câu thì 400; Quick Fight ghi stage trống', async () => {
    const f = mockFetch(() => new Response(null, { status: 201 }));
    const base = { ...info, level: 1, result: 'won', hp: 50, foe_hp: 0, rounds: 6, correct: 6, best_streak: 6 };
    for (const stage of [0, 56, 1.5, '1']) expect((await post([{ ...base, stage }])).status, String(stage)).toBe(400);
    expect((await post([{ ...base, stage: 1, rounds: 7 }])).status).toBe(400);
    expect((await post([{ ...base, stage: 55, rounds: 27 }])).status).toBe(400);
    expect((await post([{ ...base, stage: 1, subject: 'math' }])).status).toBe(400);
    expect((await post([{ ...base, rounds: 16 }])).status).toBe(400);
    expect(f).not.toHaveBeenCalled();
    expect((await post([base, { ...base, id: info.id.replace(/1$/, '2'), stage: 1 }])).status).toBe(200);
    expect(JSON.parse(f.mock.calls[0][1].body).map((r) => r.stage)).toEqual([null, 1]);
  });
  it('MAP-11: migration 0013 chỉ thêm cột stage và nới số câu', () => {
    const sql = read('supabase/migrations/0013_adventure_map.sql').replace(/--.*$/gm, '').split(';').map((x) => x.replace(/\s+/g, ' ').trim()).filter(Boolean);
    expect(sql).toEqual([
      'alter table public.kid_battles add column if not exists stage smallint check (stage between 1 and 55)',
      'alter table public.kid_battles drop constraint if exists kid_battles_rounds_check',
      'alter table public.kid_battles add constraint kid_battles_rounds_check check (rounds between 1 and 30)',
    ]);
  });
  it('MAP-15: lịch sử giữ số chặng; kỷ lục có tổng sao', () => {
    const row = { subject: 'mix', level: 1, foe: 'drago', result: 'won', hp: 50, foe_hp: 0, rounds: 6, correct: 6, played_at: info.played_at };
    expect(cleanBattles([{ ...row, stage: 12 }, { ...row, stage: null }, row, { ...row, stage: 99 }]).map((b) => b.stage)).toEqual([12, null, null, null]);
    expect(recordsOf(cleanSave({ map: { stars: [3, 2] } })).stars).toBe(5);
  });
  it('MAP-15, MAP-21: admin thấy vùng, chặng, số sao và trận trên bản đồ', async () => {
    const login = await handleAdminPost({ request: req('/admin', { method: 'POST', raw: new URLSearchParams({ action: 'login', password: FAKE_ENV.ADMIN_PASSWORD }).toString(), headers: { 'Content-Type': 'application/x-www-form-urlencoded' } }), env: FAKE_ENV });
    const cookie = cookieFrom(login, 'kl_admin');
    const battle = { subject: 'mix', level: 1, foe: 'drago', result: 'won', hp: 50, foe_hp: 0, rounds: 7, correct: 6, played_at: info.played_at, stage: 13 };
    const stars = ALL.map((n) => (n <= 11 ? 2 : n === 12 ? 3 : 0));
    const show = async (data) => {
      mockFetch((url) => jsonRes(url.includes('kid_profiles') ? [{ id: KID_ID, display_name: 'Bé', grade: 7 }] : url.includes('kid_battles') ? [battle, { ...battle, foe: 'setsuga', stage: 33 }] : url.includes('kid_progress') ? (data ? [{ rev: 1, data }] : []) : []));
      return (await handleAdminGet({ request: req(`/admin?kid=${KID_ID}`, { cookie }), env: FAKE_ENV })).text();
    };
    const html = await show({ map: { stars } });
    expect(html).toMatch(/data-testid="map-progress"[^>]*>[^<]*vùng 小5, chặng 2[^<]*25\/165 sao/);
    expect(html).toContain('Bản đồ 小5, chặng 2');
    expect(html).toContain('<td>Setsuga</td>');
    expect(await show(null)).toContain('chưa có sao nào trên bản đồ');
    // MAP-33: vật phẩm; boss vùng đầu đã hạ nên có ít nhất một món.
    expect(html).toContain('Vật phẩm quý hiếm: 1/15');
    expect(await show({ map: { stars, items: [3, 2, 0, 0, 0] } })).toContain('Vật phẩm quý hiếm: 5/15');
  });
});

describe('MAP-14, MAP-17: Quick Fight không đổi', () => {
  it('MAP-14: cùng seed cho đúng trận như trước khi có bản đồ', () => {
    const h = createHash('sha256');
    for (const subject of SUBJECTS) for (const level of [1, 2, 3]) for (let seed = 1; seed <= 20; seed++) {
      const b = newBattle({ subject, level, seed });
      h.update(JSON.stringify([b.questions, b.foePlan, limitMs(b)]));
    }
    expect(h.digest('hex').slice(0, 16)).toBe(QUICK_HASH);
  });
  it('MAP-17: lib/game/adventure.ts (dùng ở sảnh qua save.ts) không kéo theo kho câu hỏi', () => {
    const imports = [...read('lib/game/adventure.ts').matchAll(/^import (?!type).*from '(.+)'/gm)].map((m) => m[1]);
    expect(imports).toEqual(['./gear.ts']);
    expect(read('lib/game/gear.ts')).not.toMatch(/^import/m);
  });
});
