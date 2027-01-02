// Gửi trùng và gửi cùng lúc vào mọi API ghi dữ liệu, trên cơ sở dữ liệu thật (specs/api.md, API-04..08, API-10).
// Không thêm hồ sơ và không đụng /api/save, /api/attempts: he-thong.test.js dùng chung sân tập và đếm các bảng đó.
import { describe, it, expect, beforeEach } from 'vitest';
import { randomUUID } from 'node:crypto';
import { ownHome } from '../../lib/server/homes.ts';
import { API } from '../helpers/api.js';
import { arena, client, login, sql, ARENA_ENV, KIDS } from './client.js';

const { ken, aya } = KIDS;
const post = (body) => ({ method: 'POST', body });
const many = (n, fn) => Promise.all(Array.from({ length: n }, (_, i) => fn(i)));
const statuses = (res) => res.map((r) => r.status);

beforeEach(() => sql('update kid_profiles set failed_attempts = 0, locked_until = null'));

describe('chưa đăng nhập', () => {
  it('API-04: mọi API cần đăng nhập trả 401', async () => {
    const c = client();
    for (const [key, a] of Object.entries(API)) {
      if (a.auth !== 'kid' && a.auth !== 'home') continue;
      const [method, path] = key.split(' ');
      const body = key === 'POST /api/session/login' ? { profileId: ken.id, pin: ken.pin } : {};
      expect((await c.call(path.replace('[name]', 'Pip').replace('[stage]', '1'), method === 'GET' ? {} : { method, body })).status, key).toBe(401);
    }
  });
});

describe('gửi cùng lúc', () => {
  it('API-05: cùng một trận gửi 6 lần cùng lúc chỉ ghi một dòng', async () => {
    const c = await login(ken);
    const battle = { id: randomUUID(), subject: 'math', level: 1, fighter: 'ren', foe: 'yuki', result: 'won', hp: 80, foe_hp: 0, rounds: 5, correct: 4, best_streak: 3, played_at: new Date().toISOString() };
    expect(statuses(await many(6, () => c.call('/api/battles', post({ id: ken.id, battles: [battle] }))))).toEqual(Array(6).fill(200));
    expect(await sql(`select count(*) from kid_battles where id = '${battle.id}'`)).toEqual(['1']);
  });

  it('API-06: tạo 5 phòng cùng lúc chỉ còn một phòng chờ; một câu trả lời gửi 6 lần chỉ ghi một dòng', async () => {
    const [host, guest] = [await login(ken), await login(aya)];
    const create = post({ action: 'create', subject: 'math', level: 1, fighter: 'ren' });
    const made = await many(5, () => host.call('/api/duel', create));
    expect(made.some((r) => r.status === 200)).toBe(true);
    expect(Number((await sql(`select count(*) from duel_rooms where profile_id = '${ken.id}' and guest_id is null and winner is null`))[0])).toBe(1);

    const { room } = (await host.call('/api/duel', create)).data;
    expect((await guest.call('/api/duel', post({ action: 'join', room, level: 1, fighter: 'ren' }))).status).toBe(200);
    // Bỏ qua phần đếm ngược.
    await sql(`update duel_rooms set start_at = now() - interval '1 second' where id = '${room}'`);
    const sent = await many(6, (i) => host.call('/api/duel', post({ action: 'answer', room, round: 0, pick: i % 4 })));
    expect(statuses(sent).filter((s) => s === 200).length).toBeGreaterThan(0);
    expect(statuses(sent).filter((s) => s !== 200 && s !== 409)).toEqual([]);
    expect(await sql(`select count(*) from duel_answers where room_id = '${room}'`)).toEqual(['1']);
  });

  it('API-07: cộng sticker 6 lần cùng lúc không lỗi, gộp sau đó thì đủ số', async () => {
    const c = await login(ken);
    expect(statuses(await many(6, () => c.call('/api/stickers', post({ add: 'Pip-1' }))))).toEqual(Array(6).fill(200));
    const n = Number((await sql(`select count from kid_stickers where profile_id = '${ken.id}' and sticker = 'Pip-1'`))[0]);
    expect(n).toBeGreaterThanOrEqual(1);
    expect(n).toBeLessThanOrEqual(6);
    expect((await c.call('/api/stickers', post({ merge: { 'Pip-1': 6 } }))).data.stickers['Pip-1']).toBe(6);
  });

  it('API-08: hai máy gửi tiến độ Quái Vật cùng lúc, gửi lại thì đủ cả hai', async () => {
    const [a, b] = [await login(ken), await login(ken)];
    const put = (c, id) => c.call('/api/spelling', { method: 'PUT', body: { progress: { stars: { [id]: 3 } } } });
    expect(statuses(await Promise.all([put(a, 'nong-noc'), put(b, 'sau-xu')]))).toEqual([200, 200]);
    await put(a, 'nong-noc');
    await put(b, 'sau-xu');
    expect((await a.call('/api/spelling')).data.progress.stars).toEqual({ 'nong-noc': 3, 'sau-xu': 3 });
  });
  it('API-10: một email mới quay về từ Google 4 lần cùng lúc chỉ tạo một nhà', async () => {
    const cfg = { url: arena().api, key: ARENA_ENV.SUPABASE_SECRET_KEY };
    const homes = await many(4, () => ownHome(cfg, 'dau-gia-cua-test'));
    expect(new Set(homes).size).toBe(1);
    expect(await sql("select count(*) from kid_homes where owner_tag = 'dau-gia-cua-test'")).toEqual(['1']);
    await sql("delete from kid_homes where owner_tag = 'dau-gia-cua-test'"); // HTH-12 tự tạo nhà 100
  });
});
