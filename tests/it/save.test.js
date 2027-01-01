// SAV-01..10, SAV-12..16, SAV-18 (specs/luu-db.md): migration 0011, bản lưu, gộp nhiều máy, API lưu và lịch sử.
import { describe, it, expect, afterEach, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { FAKE_ENV, KID_ID, OTHER_ID, mockFetch, jsonRes, req, cookieFrom } from '../helpers/fake.js';
import { signKid } from '../../lib/server/profiles.ts';
import { cleanSave, mergeSave, settleBase, readLocal, writeLocal, saveBase, battleTotals, loadWarmup, saveWarmup } from '../../lib/game/save.ts';
import { recordBattle, loadRecord, saveRecord, newBattle, answer, next, tick, toAttempts, toBattleRow, ROUNDS } from '../../lib/game/battle.ts';
import { playsByDay, battleWeakSpots, cleanBattles } from '../../lib/game/history.ts';
import { computeStats } from '../../lib/game/stats.ts';
import { createQueue } from '../../lib/game/queue.ts';
import { handleSaveGet, handleSavePut } from '../../lib/server/save.ts';
import { handleBattles } from '../../lib/server/battles.ts';
import { addDays, tokyoToday } from '../../lib/game/schedule.ts';
import { handleAdminGet, handleAdminPost } from '../../lib/server/admin.ts';
import { handleHistory } from '../../lib/server/history.ts';
import { handleAttempts } from '../../lib/server/progress.ts';

const kid = async (id = KID_ID) => `kl_kid=${await signKid(FAKE_ENV, id)}`;
const U = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const store = () => {
  const map = new Map();
  return { map, getItem: (k) => map.get(k) ?? null, setItem: (k, v) => void map.set(k, String(v)), removeItem: (k) => void map.delete(k) };
};
afterEach(() => vi.unstubAllGlobals());

// Máy chủ giả một dòng, theo đúng luật rev của /api/save.
const server = () => ({ rev: 0, save: null });
// Một lần đồng bộ trọn vẹn như components/saveSync.ts; lost: máy chủ đã ghi nhưng máy bé không nhận được phản hồi.
function sync(db, s, { lost = false } = {}) {
  const local = readLocal(s, KID_ID);
  const merged = mergeSave(cleanSave(db.save), local.save, local.base);
  db.save = JSON.parse(JSON.stringify(merged));
  db.rev++;
  if (!lost) writeLocal(s, KID_ID, local, merged, true);
}
const play = (s, status) => saveRecord(s, KID_ID, recordBattle(loadRecord(s, KID_ID), status));

describe('SAV-01: migration 0011', () => {
  const sql = readFileSync(new URL('../../supabase/migrations/0011_save_all.sql', import.meta.url), 'utf8').replace(/--.*$/gm, '').replace(/\s+/g, ' ').toLowerCase();
  it('SAV-01: chỉ thêm; hai bảng mới bật RLS, không policy, chỉ service_role, xóa theo hồ sơ', () => {
    for (const t of ['kid_progress', 'kid_battles']) {
      expect(sql).toContain(`create table public.${t}`);
      expect(sql).toContain(`alter table public.${t} enable row level security`);
      expect(sql).toContain(`revoke all on table public.${t} from anon, authenticated`);
      expect(sql).toContain(`grant select, insert, update, delete on table public.${t} to service_role`);
    }
    expect(sql.match(/references public\.kid_profiles \(id\) on delete cascade/g)).toHaveLength(2);
    expect(sql).toContain('add column client_id uuid;');
    expect(sql).toContain('unique (client_id)');
    expect(sql).not.toMatch(/create policy|drop table|drop column|truncate|delete from|update public|disable row level/);
    expect(sql).not.toMatch(/\b(ip|user_agent|email|name)\b (text|inet)/);
  });
});

describe('bản lưu và cách gộp', () => {
  it('SAV-02: dữ liệu hỏng về mặc định, khóa lạ và chữ tự do bị bỏ', () => {
    const empty = cleanSave(null);
    for (const bad of [undefined, 1, 'x', [], { science: 5, math: [], battle: 'a', daily: { lastDate: '2026-02-30' }, warmup: -1 }]) expect(cleanSave(bad)).toEqual(empty);
    const dirty = cleanSave({
      name: 'Ken',
      code: { unlocked: 3, stars: [3, 2, 1, 0], note: 'Ken' },
      best: { math: 50, daily: 1e9, chess: 10 },
      math: { learned: ['neg.add', 'neg.add', '<script>'], marks: { 'neg.add': { tier: 2, history: [true, 'hint', 'Ken', ...Array(20).fill(false)] }, zzz: { tier: 1 } } },
      battle: { devices: { '0123abcd': { wins: 2, losses: -1, draws: 0 }, 'my phone': { wins: 5 } }, streak: 1, best: 4 },
      memory: { planets: { tier: 9, ones: 1 } },
    });
    expect(JSON.stringify(dirty)).not.toMatch(/Ken|script|chess|zzz|phone/);
    expect(dirty.code).toEqual({ unlocked: 3, stars: [3, 2, 1, 0] });
    expect(dirty.math.learned).toEqual(['neg.add']);
    expect(dirty.math.marks['neg.add']).toEqual({ tier: 2, history: Array(10).fill(false) });
    expect(dirty.battle.devices).toEqual({ '0123abcd': { wins: 2, losses: 0, draws: 0 } });
    expect(dirty.memory.planets).toEqual({ tier: 1, ones: 0 });
    expect(cleanSave(JSON.parse(JSON.stringify(dirty)))).toEqual(dirty);
  });

  it('SAV-02: hàng nghìn máy hay khóa lạ vẫn gọn trong giới hạn của bảng', () => {
    const devices = Object.fromEntries(Array.from({ length: 3000 }, (_, i) => [i.toString(16).padStart(8, '0'), { wins: 9999, losses: 9999, draws: 9999 }]));
    const s = cleanSave({ battle: { devices }, reading: { topics: {}, read: Array(5000).fill('x') } });
    expect(Object.keys(s.battle.devices)).toHaveLength(50);
    expect(JSON.stringify(s).length).toBeLessThan(20000);
  });

  it('SAV-03: tầng, sao, kỷ lục lấy số lớn; đoạn đã đọc và dạng đã học gộp; 百ます lấy nhanh hơn; gộp lại không đổi', () => {
    const a = cleanSave({ code: { unlocked: 3, stars: [3, 0, 0, 0] }, science: { life: { unlocked: 2, stars: [3, 1, 0, 0, 2] } }, best: { math: 40, code: 10 }, levels: { life: 2 }, math: { learned: ['neg.add'], warmup: '2026-12-25' }, warmup: 90000 });
    const b = cleanSave({ code: { unlocked: 2, stars: [1, 2, 0, 0] }, science: { life: { unlocked: 3, stars: [1, 2, 1, 0] } }, best: { math: 30, code: 50 }, levels: { life: 1, body: 3 }, math: { learned: ['neg.sub'], warmup: '2026-12-26' }, warmup: 80000 });
    const m = mergeSave(a, b);
    expect(m.code).toEqual({ unlocked: 3, stars: [3, 2, 0, 0] });
    expect(m.science.life).toEqual({ unlocked: 3, stars: [3, 2, 1, 0, 2] });
    expect(m.best).toMatchObject({ math: 40, code: 50 });
    expect(m.levels).toEqual({ life: 2, body: 3 });
    expect(m.math.learned).toEqual(['neg.add', 'neg.sub']);
    expect(m.math.warmup).toBe('2026-12-26');
    expect(m.warmup).toBe(80000);
    expect(mergeSave(m, b)).toEqual(m);
    expect(mergeSave(m, m)).toEqual(m);
    expect(mergeSave(cleanSave(null), a)).toEqual(a);
    expect(mergeSave(a, cleanSave(null))).toEqual(a);
  });

  it('SAV-04: một bên đổi thì theo bên đó, kể cả xuống tầng; cả hai đổi thì lấy tầng cao hơn', () => {
    const at = (tier, history = []) => cleanSave({ math: { marks: { 'neg.add': { tier, history } } }, memory: { planets: { tier, ones: 0 } } });
    const tiers = (s) => [s.math.marks['neg.add'].tier, s.memory.planets.tier];
    expect(tiers(mergeSave(at(3), at(2), at(3)))).toEqual([2, 2]);
    expect(tiers(mergeSave(at(2), at(3), at(3)))).toEqual([2, 2]);
    expect(tiers(mergeSave(at(1), at(3), at(2)))).toEqual([3, 3]);
    expect(tiers(mergeSave(at(3), at(1), at(2)))).toEqual([3, 3]);
    // Đang chơi dở mà máy chủ đã nhận bản tầng 3: lần sau máy xuống tầng 2 thì vẫn là thay đổi của máy.
    const base = settleBase(at(1), at(3), at(3));
    expect(tiers(mergeSave(at(3), at(2), base))).toEqual([2, 2]);
  });

  it('SAV-05: chuỗi ngày nối giữa hai máy; ngày mới hơn được giữ', () => {
    const d = (lastDate, streak, best, correct = 3, stars = 1) => cleanSave({ daily: { lastDate, streak, best, correct, stars } });
    const merge = (a, b) => mergeSave(a, b).daily;
    expect(merge(d('2026-12-25', 4, 6), d('2026-12-26', 1, 1, 5, 3))).toEqual({ lastDate: '2026-12-26', streak: 5, best: 6, correct: 5, stars: 3 });
    expect(merge(d('2026-12-26', 1, 1, 5, 3), d('2026-12-25', 4, 6))).toMatchObject({ lastDate: '2026-12-26', streak: 5 });
    expect(merge(d('2026-12-20', 4, 6), d('2026-12-26', 2, 2))).toMatchObject({ streak: 2, best: 6 });
    expect(merge(d('2026-12-26', 3, 3, 2, 0), d('2026-12-26', 1, 1, 4, 2))).toMatchObject({ streak: 3, correct: 4, stars: 2 });
    expect(merge(d('2026-12-26', 1, 1), cleanSave(null))).toMatchObject({ lastDate: '2026-12-26' });
  });

  it('SAV-06: số trận cộng từ hai máy; đồng bộ lại hay mất phản hồi không cộng hai lần', () => {
    const db = server();
    const [a, b] = [store(), store()];
    play(a, 'won');
    play(a, 'won');
    sync(db, a);
    play(b, 'lost');
    sync(db, b);
    expect(loadRecord(b, KID_ID)).toMatchObject({ wins: 2, losses: 1 });
    sync(db, b);
    sync(db, a);
    expect(loadRecord(a, KID_ID)).toMatchObject({ wins: 2, losses: 1, best: 2 });
    play(a, 'draw');
    sync(db, a, { lost: true });
    sync(db, a, { lost: true });
    sync(db, a);
    sync(db, a);
    expect(loadRecord(a, KID_ID)).toMatchObject({ wins: 2, losses: 1, draws: 1 });
    expect(battleTotals(cleanSave(db.save))).toMatchObject({ wins: 2, losses: 1, draws: 1 });
  });

  it('SAV-06, SAV-03: máy mới nhận đủ mọi trò; bản trên máy đọc lại được bằng chính các trò', () => {
    const db = server();
    db.save = cleanSave({ code: { unlocked: 4, stars: [3, 3, 3, 1] }, best: { math: 70 }, daily: { lastDate: '2026-12-26', streak: 2, best: 2, correct: 5, stars: 3 }, math: { learned: ['neg.add'], marks: { 'neg.add': { tier: 3, history: [true] } } }, memory: { planets: { tier: 2, ones: 1 } }, warmup: 61000 });
    const s = store();
    sync(db, s);
    expect(JSON.parse(s.map.get(`kl_code_${KID_ID}`))).toEqual({ unlocked: 4, stars: [3, 3, 3, 1] });
    expect(JSON.parse(s.map.get(`kl_progress_${KID_ID}`))).toEqual({ learned: ['neg.add'], tiers: { 'neg.add': 3 }, history: { 'neg.add': [true] } });
    expect(readLocal(s, KID_ID).save).toEqual(db.save);
    expect(s.map.has(`kl_science_${KID_ID}`)).toBe(false);
  });

  it('SAV-18: kỷ lục 百ます riêng từng bé, dữ liệu hỏng thì coi như chưa có', () => {
    const s = store();
    saveWarmup(s, KID_ID, 72000);
    expect(loadWarmup(s, KID_ID)).toBe(72000);
    expect(loadWarmup(s, OTHER_ID)).toBeNull();
    s.setItem(`kl_hyakumasu_${KID_ID}`, 'abc');
    expect(loadWarmup(s, KID_ID)).toBeNull();
    expect(readFileSync(new URL('../../components/Warmup.tsx', import.meta.url), 'utf8')).not.toContain('kl_hyakumasu_best');
  });

  it('SAV-06: bản khớp lưu lại được đọc ra đã làm sạch', () => {
    const s = store();
    const l = readLocal(s, KID_ID);
    saveBase(s, KID_ID, l.meta, cleanSave({ warmup: 5 }));
    expect(readLocal(s, KID_ID).base.warmup).toBe(5);
    expect(readLocal(s, KID_ID).meta.device).toBe(l.meta.device);
  });
});

describe('/api/save', () => {
  const put = async (body, { id = KID_ID, ...over } = {}) => handleSavePut(req('/api/save', { method: 'PUT', body, cookie: await kid(id), ...over }), FAKE_ENV);

  it('SAV-07: GET trả bản của bé trong cookie, đã làm sạch; chưa có thì rev 0', async () => {
    let f = mockFetch(() => jsonRes([]));
    const get = async () => handleSaveGet(req('/api/save', { cookie: await kid() }), FAKE_ENV);
    expect(await (await get()).json()).toEqual({ id: KID_ID, rev: 0, save: null });
    expect(f.mock.calls[0][0]).toContain(`kid_progress?profile_id=eq.${KID_ID}&`);
    f = mockFetch(() => jsonRes([{ rev: 4, data: { warmup: 9000, name: 'Ken' } }]));
    const body = await (await get()).json();
    expect(body).toEqual({ id: KID_ID, rev: 4, save: cleanSave({ warmup: 9000 }) });
  });

  it('SAV-07: PUT lần đầu thì tạo, sau đó chỉ ghi khi rev khớp', async () => {
    let f = mockFetch(() => new Response(null, { status: 201 }));
    let res = await put({ id: KID_ID, rev: 0, save: { warmup: 9000, name: 'Ken' } });
    expect([res.status, await res.json()]).toEqual([200, { id: KID_ID, rev: 1 }]);
    expect(f.mock.calls[0][1].method).toBe('POST');
    expect(JSON.parse(f.mock.calls[0][1].body)).toEqual([{ profile_id: KID_ID, data: cleanSave({ warmup: 9000 }), rev: 1 }]);
    f = mockFetch(() => jsonRes([{ rev: 5 }]));
    res = await put({ id: KID_ID, rev: 4, save: { map: { items: [] }, robot: {}, cases: {} } }); // Sửa 12/2026 (MAP-10, MAP-29): thiếu map, vật phẩm, robot (RBT-12) hay vụ án (DET-11) là trang cũ, có test riêng
    expect(await res.json()).toEqual({ id: KID_ID, rev: 5 });
    expect(f.mock.calls[0][0]).toContain(`kid_progress?profile_id=eq.${KID_ID}&rev=eq.4&`);
    expect(f.mock.calls[0][1].method).toBe('PATCH');
    mockFetch(() => jsonRes([]));
    expect((await put({ id: KID_ID, rev: 4, save: {} })).status).toBe(409);
    mockFetch(() => jsonRes({ code: '23505' }, 409));
    expect((await put({ id: KID_ID, rev: 0, save: {} })).status).toBe(409);
  });

  it('SAV-12, SAV-08: id là bé khác với cookie thì 409 và không gọi Supabase', async () => {
    const f = mockFetch();
    expect((await put({ id: OTHER_ID, rev: 0, save: {} })).status).toBe(409);
    const b = await handleBattles(req('/api/battles', { method: 'POST', cookie: await kid(), body: { id: OTHER_ID, battles: [battle()] } }), FAKE_ENV);
    expect(b.status).toBe(409);
    expect(f).not.toHaveBeenCalled();
  });

  it('SAV-05: ngày Daily ở tương lai được ghi là hôm qua (giờ Nhật)', async () => {
    const f = mockFetch(() => new Response(null, { status: 201 }));
    await put({ id: KID_ID, rev: 0, save: { daily: { lastDate: '2999-01-01', streak: 3, best: 4, correct: 5, stars: 3 } } });
    expect(JSON.parse(f.mock.calls[0][1].body)[0].data.daily).toEqual({ lastDate: addDays(tokyoToday(), -1), streak: 3, best: 4, correct: 5, stars: 3 });
  });

  it('SAV-12: /api/attempts có id của bé khác với cookie thì 409, không ghi; đúng bé thì ghi theo cookie', async () => {
    const attempts = [{ game: 'battle', skill: 'battle.life', template: 'battle.science', tier: 1, params: {}, answer: '1', correct: true, time_ms: 5 }];
    const send = async (id) => handleAttempts(req('/api/attempts', { method: 'POST', cookie: await kid(), body: { id, attempts, ids: [U(1)] } }), FAKE_ENV);
    const f = mockFetch(() => new Response(null, { status: 201 }));
    expect((await send(OTHER_ID)).status).toBe(409);
    expect(f).not.toHaveBeenCalled();
    expect((await send(KID_ID)).status).toBe(200);
    expect(JSON.parse(f.mock.calls[0][1].body)[0]).toMatchObject({ profile_id: KID_ID, client_id: U(1) });
  });

  it('SAV-08: body sai hoặc quá dài → 400', async () => {
    const f = mockFetch();
    for (const b of [{}, { id: KID_ID, rev: -1, save: {} }, { id: KID_ID, rev: 1.5, save: {} }, { id: KID_ID, rev: 0 }, { id: KID_ID, rev: 0, save: [] }, { id: KID_ID, rev: 0, save: { x: 'a'.repeat(61000) } }]) expect((await put(b)).status).toBe(400);
    expect((await put(undefined, { raw: '{' })).status).toBe(400);
    expect(f).not.toHaveBeenCalled();
  });
});

const battle = (over = {}) => ({ id: U(1), subject: 'mix', level: 2, fighter: 'ren', foe: 'drago', result: 'won', hp: 60, foe_hp: 0, rounds: 9, correct: 8, best_streak: 6, played_at: '2026-12-26T03:00:00.000Z', ...over });

describe('/api/battles, /api/attempts, /api/history', () => {
  const post = async (battles, id = KID_ID) => handleBattles(req('/api/battles', { method: 'POST', body: { id, battles }, cookie: await kid(id) }), FAKE_ENV);

  it('SAV-08: không cookie 401, nguồn khác 403, Supabase lỗi 502 không lộ nội dung', async () => {
    const f = mockFetch();
    const all = [
      [handleSaveGet, '/api/save', 'GET'],
      [handleSavePut, '/api/save', 'PUT', { id: KID_ID, rev: 0, save: {} }],
      [handleBattles, '/api/battles', 'POST', { id: KID_ID, battles: [battle()] }],
      [handleHistory, '/api/history', 'GET'],
    ];
    for (const [h, path, method, body] of all) {
      expect((await h(req(path, { method, body }), FAKE_ENV)).status, path).toBe(401);
      expect((await h(req(path, { method, body, cookie: `kl_kid=${KID_ID}.9999999999.giả`.normalize('NFD').replace(/[^\x20-\x7e]/g, '') }), FAKE_ENV)).status, path).toBe(401);
      if (body) expect((await h(req(path, { method, body, cookie: await kid(), headers: { Origin: 'https://evil.example' } }), FAKE_ENV)).status, path).toBe(403);
    }
    expect(f).not.toHaveBeenCalled();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    mockFetch(() => new Response('secret detail', { status: 500 }));
    for (const [h, path, method, body] of all) {
      const res = await h(req(path, { method, body, cookie: await kid() }), FAKE_ENV);
      expect(res.status, path).toBe(502);
      expect(await res.text()).not.toMatch(/secret|sb_secret/);
    }
    vi.restoreAllMocks();
  });

  it('SAV-09: ghi trận của bé trong cookie, gửi lại thì bỏ qua, giờ tương lai thành hiện tại', async () => {
    const f = mockFetch(() => new Response(null, { status: 201 }));
    expect((await post([battle({ profile_id: OTHER_ID }), battle({ id: U(2), played_at: '2999-01-01T00:00:00Z' }), battle({ id: U(3), played_at: '0000-01-01T00:00:00Z' })])).status).toBe(200);
    const [url, init] = f.mock.calls[0];
    expect(url).toContain('/kid_battles?on_conflict=id');
    expect(init.headers.Prefer).toContain('ignore-duplicates');
    const rows = JSON.parse(init.body);
    expect(rows[0]).toEqual({ ...battle(), profile_id: KID_ID, stage: null }); // Sửa 12/2026: MAP-11
    for (const r of rows.slice(1)) expect(Math.abs(Date.parse(r.played_at) - Date.now())).toBeLessThan(60000);
    f.mockClear();
    for (const bad of [{ id: 'x' }, { level: 4 }, { hp: 101 }, { foe: '<b>' }, { result: 'win' }, { correct: 10 }, { played_at: 'hôm qua' }, { rounds: ROUNDS + 1 }]) expect((await post([battle(bad)])).status, JSON.stringify(bad)).toBe(400);
    expect((await post([])).status).toBe(400);
    expect((await post(Array.from({ length: 21 }, (_, i) => battle({ id: U(i) })))).status).toBe(400);
    expect(f).not.toHaveBeenCalled();
  });

  const fight = (status) => {
    let b = newBattle({ subject: 'mix', level: 3, seed: 5 });
    while (b.status === 'play') {
      if (b.phase === 'reveal') b = next(b);
      else if (status === 'won') b = answer(tick(b, 200).battle, b.questions[b.round].answer).battle;
      else if (b.round === 1) while (b.phase === 'ask') b = tick(b, 250).battle;
      else b = answer(b, (b.questions[b.round].answer + 1) % b.questions[b.round].choices.length).battle; // BTL-27: có câu 2 lựa chọn
    }
    return b;
  };

  it('SAV-13: mỗi câu đã hỏi thành một kết quả hợp lệ, câu Khoa học không gửi chữ', async () => {
    for (const status of ['won', 'lost']) {
      const b = fight(status);
      expect(b.status).toBe(status);
      const list = toAttempts(b);
      expect(list).toHaveLength(b.answers.length);
      expect(b.times).toHaveLength(b.answers.length);
      for (const [i, a] of list.entries()) {
        expect(a.skill).toMatch(/^battle\.(neg\.[a-z]+|life|matter|earth_space|body|energy|en_[a-z_]+|vi_[a-z_]+)$/); // Sửa 12/2026 (BTL-28): thêm en_, vi_
        if (a.template !== 'battle.math') expect(a.answer).toMatch(/^[0-3]?$/);
        else expect(a.answer).toMatch(/^([−-]?\d+)?$/);
        expect(a.correct).toBe(b.answers[i].correct);
      }
      const f = mockFetch(() => new Response(null, { status: 201 }));
      const res = await handleAttempts(req('/api/attempts', { method: 'POST', cookie: await kid(), body: { attempts: list } }), FAKE_ENV);
      expect(res.status).toBe(200);
      expect(f, 'không đụng lịch ôn').toHaveBeenCalledTimes(1);
      const row = toBattleRow(b, { id: U(3), subject: 'mix', fighter: 'yuki', foe: 'kongo', played_at: '2026-12-26T03:00:00.000Z' });
      expect(row).toMatchObject({ result: status, hp: b.hp, foe_hp: b.foeHp, rounds: b.answers.length });
      expect((await post([row])).status).toBe(200);
    }
    expect(toBattleRow(newBattle({ subject: 'mix', level: 1, seed: 1 }), {})).toBeNull();
    const lost = toAttempts(fight('lost'))[1];
    expect([lost.answer, lost.params.pick]).toEqual(['', -1]);
  });

  it('SAV-10: ids vào client_id và bỏ qua dòng trùng; ids sai thì 400; hàng đợi gắn mã', async () => {
    const attempts = toAttempts(fight('won')).slice(0, 2);
    const send = async (body) => handleAttempts(req('/api/attempts', { method: 'POST', cookie: await kid(), body }), FAKE_ENV);
    const f = mockFetch(() => new Response(null, { status: 201 }));
    expect((await send({ attempts, ids: [U(1), U(2)] })).status).toBe(200);
    expect(f.mock.calls[0][0]).toContain('kid_attempts?on_conflict=client_id');
    expect(f.mock.calls[0][1].headers.Prefer).toContain('ignore-duplicates');
    expect(JSON.parse(f.mock.calls[0][1].body).map((r) => r.client_id)).toEqual([U(1), U(2)]);
    for (const ids of [[U(1)], [U(1), U(1)], [U(1), 'x'], 'x']) expect((await send({ attempts, ids })).status).toBe(400);

    const q = createQueue(store(), 'k', true);
    q.add([{ a: 1 }, { a: 2 }]);
    const [x, y] = q.peek(2);
    expect(x.cid).toMatch(/^[0-9a-f-]{36}$/);
    expect(x.cid).not.toBe(y.cid);
    expect(q.peek(1)[0].cid, 'gửi lại vẫn cùng mã').toBe(x.cid);
  });

  it('SAV-13: hai lần gửi chồng nhau (hai tab) không làm mất kết quả thêm vào giữa chừng', async () => {
    const s = store();
    const [a, b] = [createQueue(s, 'k', true), createQueue(s, 'k', true)];
    a.add(Array.from({ length: 24 }, (_, i) => ({ i })));
    const waiting = [];
    let down = false;
    const server = new Map();
    const send = (batch) =>
      down
        ? Promise.resolve(false)
        : new Promise((done) => waiting.push(() => { for (const x of batch) server.set(x.cid, x.i); done(true); }));
    const both = [a.flush(send), b.flush(send)];
    a.add([{ i: 24 }]);
    down = true; // hai lô đầu tới nơi, rồi mất mạng
    waiting.forEach((go) => go());
    await Promise.all(both);
    const left = a.peek(200).map((x) => x.i);
    expect([...server.values(), ...left].sort((x, y) => x - y)).toEqual(Array.from({ length: 25 }, (_, i) => i));
    expect(left).toEqual([20, 21, 22, 23, 24]);
  });

  it('SAV-14: câu Brain Battle được tính vào thống kê', () => {
    const now = new Date('2026-12-26T05:00:00Z');
    const s = computeStats([{ game: 'battle', correct: true, created_at: '2026-12-26T03:00:00Z' }, { game: 'battle', correct: false, created_at: '2026-12-26T03:00:00Z' }], now);
    expect([s.byGame.battle, s.totalQuestions, s.totalPoints]).toEqual([2, 2, 10]);
  });

  it('SAV-15: lịch sử gom theo ngày giờ Nhật, bỏ dòng hỏng; chỉ đọc dữ liệu của bé trong cookie', async () => {
    const now = new Date('2026-12-26T05:00:00Z');
    const at = (game, created_at, correct = true) => ({ game, correct, created_at });
    expect(playsByDay([at('math', '2026-12-25T16:00:00Z'), at('math', '2026-12-26T01:00:00Z', false), at('battle', '2026-12-26T01:00:00Z'), at('spelling', '2026-12-24T01:00:00Z'), at('chess', '2026-12-26T01:00:00Z'), at('math', 'x'), null, at('math', '2026-12-01T00:00:00Z')], now)).toEqual([
      { date: '2026-12-26', game: 'math', questions: 2, correct: 1 },
      { date: '2026-12-26', game: 'battle', questions: 1, correct: 1 },
      { date: '2026-12-24', game: 'spelling', questions: 1, correct: 1 },
    ]);
    expect(cleanBattles([battle(), battle({ foe: '<b>' }), battle({ result: 'x' }), 5])).toHaveLength(1);
    expect(cleanBattles({})).toEqual([]);
    const f = mockFetch((url) => jsonRes(url.includes('kid_battles') ? [battle()] : url.includes('kid_progress') ? [{ rev: 1, data: { best: { math: 80 }, warmup: 61000, battle: { devices: { '0123abcd': { wins: 3, losses: 1, draws: 0 } }, streak: 2, best: 3 } } }] : []));
    const body = await (await handleHistory(req('/api/history', { cookie: await kid() }), FAKE_ENV)).json();
    expect(body.records).toMatchObject({ battle: { wins: 3, losses: 1, best: 3 }, best: { math: 80 }, daily: 0, warmup: 61000 });
    expect(body.battles[0]).toMatchObject({ foe: 'drago', result: 'won' });
    expect(f.mock.calls).toHaveLength(3);
    for (const [url, init] of f.mock.calls) {
      expect(url).toContain(`profile_id=eq.${KID_ID}`);
      expect(init.method ?? 'GET').toBe('GET');
    }
  });

  it('SAV-16: dạng hay sai: từ 3 câu, đúng dưới 70%, yếu nhất trước', () => {
    const rows = (skill, ok, n) => Array.from({ length: n }, (_, i) => ({ skill, correct: i < ok }));
    expect(battleWeakSpots([...rows('battle.neg.add', 1, 4), ...rows('battle.life', 0, 3), ...rows('battle.body', 0, 2), ...rows('battle.energy', 7, 10), ...rows('battle.<b>', 0, 9), ...rows('battle.constructor', 0, 3), null])).toEqual([
      { name: 'Sự sống', questions: 3, accuracy: 0 },
      { name: 'Cộng số âm', questions: 4, accuracy: 25 },
    ]);
  });
});

describe('SAV-16: khối Brain Battle ở trang quản trị', () => {
  const page = async (battles, attempts = []) => {
    mockFetch((url) => jsonRes(url.includes('kid_profiles') ? [{ id: KID_ID, display_name: 'Bé' }] : url.includes('kid_battles') ? battles : url.includes('game=eq.battle') ? attempts : []));
    const login = req('/admin', { method: 'POST', raw: 'action=login&password=test-password-123', headers: { 'Content-Type': 'application/x-www-form-urlencoded' } });
    const cookie = cookieFrom(await handleAdminPost({ request: login, env: FAKE_ENV }), 'kl_admin');
    const res = await handleAdminGet({ request: req(`/admin?kid=${KID_ID}`, { cookie }), env: FAKE_ENV });
    expect(res.status).toBe(200);
    return res.text();
  };

  it('SAV-16: bảng trận gần nhất và dạng hay sai; dòng lạ bị bỏ, không lọt HTML', async () => {
    const html = await page([battle(), battle({ subject: 'english' }), battle({ subject: 'vietnamese' }), battle({ foe: '<img src=x>' })], Array.from({ length: 4 }, () => ({ skill: 'battle.neg.add', correct: false })));
    for (const s of ['Brain Battle', 'Thắng', 'Drago', 'Trộn các môn', 'Tiếng Anh', 'Tiếng Việt', '8/9', 'Hay sai trong trận', 'Cộng số âm']) expect(html).toContain(s);
    expect(html).toContain('26/12 12:00');
    expect(html).not.toContain('<img');
    expect(await page([])).toContain('Bé chưa đấu trận nào.');
  });
});
