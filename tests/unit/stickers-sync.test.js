// STK-12..16 (specs/stickers.md, mục "Sửa 12/2026"): rương theo chuỗi đúng, bảng kid_stickers và /api/stickers.
//
// Hợp đồng cho implementer:
//   lib/game/stickers.ts: isStreakChest(streak), earnsChest(game, level, streak), STREAK_CHEST_GAMES
//   lib/server/stickers.ts: handleStickersGet(request, env), handleStickersPost(request, env)
//   app/api/stickers/route.ts: GET, POST
import { describe, it, expect, afterEach, vi } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { FAKE_ENV, KID_ID, OTHER_ID, mockFetch, jsonRes, req } from '../helpers/fake.js';
import { signKid } from '../../lib/server/profiles.ts';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => readFileSync(new URL(p, ROOT), 'utf8');
const game = () => import('../../lib/game/stickers.ts');
const server = () => import('../../lib/server/stickers.ts');
const kid = async (id = KID_ID) => `kl_kid=${await signKid(FAKE_ENV, id)}`;

afterEach(() => vi.unstubAllGlobals());

describe('STK-12: rương theo chuỗi đúng', () => {
  it('STK-12: isStreakChest đúng ở 5, 10, 15 …; sai ở số khác và giá trị hỏng', async () => {
    const { isStreakChest } = await game();
    for (const n of [5, 10, 15, 20, 100]) expect(isStreakChest(n), String(n)).toBe(true);
    for (const n of [0, 1, 2, 3, 4, 6, 7, 9, 11, 14, -5, -10, 5.5, NaN, Infinity, '5', null, undefined, {}]) expect(isStreakChest(n), String(n)).toBe(false);
  });

  it('STK-12: earnsChest = câu khó hoặc (game có chuỗi và mốc 5)', async () => {
    const { earnsChest, STREAK_CHEST_GAMES } = await game();
    expect([...STREAK_CHEST_GAMES].sort()).toEqual(['code', 'daily', 'math', 'reading', 'science', 'spelling']);
    // Câu khó vẫn có rương như cũ, chuỗi bao nhiêu cũng được.
    expect(earnsChest('science', 3, 1)).toBe(true);
    expect(earnsChest('logic', 4, 0)).toBe(true);
    expect(earnsChest('reading', 2, 2)).toBe(true);
    // Tầng dễ: chỉ khi chuỗi đạt mốc.
    expect(earnsChest('science', 1, 4)).toBe(false);
    expect(earnsChest('science', 1, 5)).toBe(true);
    expect(earnsChest('science', 2, 10)).toBe(true);
    expect(earnsChest('science', 2, 6)).toBe(false);
    expect(earnsChest('reading', 1, 5)).toBe(true);
    expect(earnsChest('code', 1, 5)).toBe(true);
    expect(earnsChest('math', 1, 5)).toBe(true);
    expect(earnsChest('math', 4, 3)).toBe(false); // Math Dojo không có rương câu khó (STK-02)
    expect(earnsChest('daily', 1, 5)).toBe(true);
    expect(earnsChest('spelling', 1, 5)).toBe(true);
    expect(earnsChest('spelling', 1, 4)).toBe(false);
    // Logic Lab và Memory không có rương theo chuỗi; game lạ không có.
    expect(earnsChest('logic', 1, 5)).toBe(false);
    expect(earnsChest('memory', 1, 5)).toBe(false);
    expect(earnsChest('chess', 1, 5)).toBe(false);
  });

  it('STK-13: năm game truyền chuỗi đúng của useBoost vào earnsChest; Quái Vật dùng chuỗi của trận', () => {
    for (const f of ['Science', 'Reading', 'CodeQuest', 'Daily', 'MathDojo']) {
      const src = read(`components/${f}.tsx`);
      expect(src, f).toMatch(/earnsChest\(\s*'(science|reading|code|daily|math)'/);
      expect(src, f).toMatch(/boost\.streak/);
      expect(src, f).toContain('<Chest');
    }
    const spell = read('components/SpellingMonsters.tsx');
    expect(spell).toMatch(/earnsChest\(\s*'spelling'/);
    expect(spell).toContain('<Chest');
  });
});

describe('STK-15: bảng kid_stickers', () => {
  const file = 'supabase/migrations/0009_stickers_spelling.sql';
  it('STK-15: migration 0009 tạo kid_stickers, RLS, không policy, chỉ service_role', () => {
    expect(existsSync(new URL(file, ROOT))).toBe(true);
    const sql = read(file).toLowerCase().replace(/--[^\n]*/g, '');
    expect(sql).toContain('create table public.kid_stickers');
    expect(sql).toMatch(/profile_id uuid not null references public\.kid_profiles\s*\(id\)\s*on delete cascade/);
    expect(sql).toContain('primary key (profile_id, sticker)');
    expect(sql).toContain('check (count between 1 and 999)');
    for (const n of ['aquo', 'fuwa', 'mebu', 'pip']) for (const s of [1, 2, 3]) expect(sql).toContain(`'${n}-${s}'`);
    expect(sql).toContain('alter table public.kid_stickers enable row level security');
    expect(sql).toContain('revoke all on table public.kid_stickers from anon, authenticated');
    expect(sql).toMatch(/grant [^;]*on table public\.kid_stickers to service_role/);
    expect(sql).not.toMatch(/grant[^;]*kid_stickers[^;]*to[^;]*\b(anon|authenticated|public)\b/);
    expect(sql).not.toContain('create policy');
  });
});

describe('STK-16: /api/stickers', () => {
  it('STK-16: route GET và POST gọi lib/server/stickers.ts (server-only)', () => {
    const route = read('app/api/stickers/route.ts');
    expect(route).toContain("from '@/lib/server/stickers.ts'");
    expect(route).toMatch(/export const GET/);
    expect(route).toMatch(/export const POST/);
    expect(read('lib/server/stickers.ts')).toMatch(/^import 'server-only';/m);
  });

  it('STK-16: GET trả bộ sưu tập của bé trong cookie; chưa đăng nhập 401', async () => {
    const { handleStickersGet } = await server();
    const f = mockFetch(() => jsonRes([{ sticker: 'Aquo-1', count: 2 }, { sticker: 'Pip-3', count: 1 }, { sticker: 'Bad-9', count: 4 }]));
    const r = await handleStickersGet(req('/api/stickers', { cookie: await kid() }), FAKE_ENV);
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ stickers: { 'Aquo-1': 2, 'Pip-3': 1 } });
    const url = String(f.mock.calls[0][0]);
    expect(url).toContain('kid_stickers');
    expect(url).toContain(`profile_id=eq.${KID_ID}`);
    expect((await handleStickersGet(req('/api/stickers'), FAKE_ENV)).status).toBe(401);
  });

  it('STK-16: POST add cộng 1 (tối đa 999), ghi profile_id từ cookie, trả bộ sưu tập', async () => {
    const { handleStickersPost } = await server();
    const writes = [];
    let rows = [{ sticker: 'Mebu-1', count: 4 }, { sticker: 'Pip-1', count: 999 }];
    mockFetch((url, init) => {
      if ((init.method ?? 'GET') === 'GET') return jsonRes(rows);
      const body = JSON.parse(init.body);
      writes.push({ url, body });
      for (const b of body) rows = [...rows.filter((x) => x.sticker !== b.sticker), { sticker: b.sticker, count: b.count }];
      return new Response(null, { status: 201 });
    });
    const cookie = await kid();
    let r = await handleStickersPost(req('/api/stickers', { method: 'POST', body: { add: 'Mebu-1', profile_id: OTHER_ID } , cookie }), FAKE_ENV);
    expect(r.status).toBe(400); // khóa thừa
    expect(writes).toHaveLength(0);
    r = await handleStickersPost(req('/api/stickers', { method: 'POST', body: { add: 'Mebu-1' }, cookie }), FAKE_ENV);
    expect(r.status).toBe(200);
    expect((await r.json()).stickers).toEqual({ 'Mebu-1': 5, 'Pip-1': 999 });
    expect(writes[0].url).toContain('kid_stickers');
    expect(writes[0].url).toContain('on_conflict=profile_id,sticker');
    expect(writes[0].body).toEqual([{ profile_id: KID_ID, sticker: 'Mebu-1', count: 5 }]);
    r = await handleStickersPost(req('/api/stickers', { method: 'POST', body: { add: 'Pip-1' }, cookie }), FAKE_ENV);
    expect((await r.json()).stickers['Pip-1']).toBe(999);
    r = await handleStickersPost(req('/api/stickers', { method: 'POST', body: { add: 'Aquo-2' }, cookie }), FAKE_ENV);
    expect((await r.json()).stickers['Aquo-2']).toBe(1);
  });

  it('STK-16: POST merge lấy số lớn hơn cho từng mã, chỉ ghi mã cần tăng', async () => {
    const { handleStickersPost } = await server();
    const writes = [];
    mockFetch((url, init) => {
      if ((init.method ?? 'GET') === 'GET') return jsonRes([{ sticker: 'Aquo-1', count: 3 }, { sticker: 'Fuwa-2', count: 1 }]);
      writes.push(JSON.parse(init.body));
      return new Response(null, { status: 201 });
    });
    const r = await handleStickersPost(req('/api/stickers', { method: 'POST', body: { merge: { 'Aquo-1': 2, 'Fuwa-2': 4, 'Pip-3': 1 } }, cookie: await kid() }), FAKE_ENV);
    expect(r.status).toBe(200);
    expect((await r.json()).stickers).toEqual({ 'Aquo-1': 3, 'Fuwa-2': 4, 'Pip-3': 1 });
    expect(writes).toHaveLength(1);
    expect(writes[0].sort((a, b) => a.sticker.localeCompare(b.sticker))).toEqual([
      { profile_id: KID_ID, sticker: 'Fuwa-2', count: 4 },
      { profile_id: KID_ID, sticker: 'Pip-3', count: 1 },
    ]);
  });

  it('STK-16: body sai thì 400 và không gọi Supabase; khác nguồn 403; chưa đăng nhập 401; Supabase lỗi 502', async () => {
    const { handleStickersPost } = await server();
    const f = mockFetch(() => jsonRes([]));
    const cookie = await kid();
    const bad = [
      {},
      { add: 'Nope-1' },
      { add: 'Aquo-1', merge: { 'Aquo-1': 1 } },
      { merge: { 'Aquo-1': 0 } },
      { merge: { 'Aquo-1': 1000 } },
      { merge: { 'Aquo-1': 1.5 } },
      { merge: { 'Hack-1': 1 } },
      { merge: { __proto__: null, constructor: 1 } },
      { merge: [] },
      { add: ['Aquo-1'] },
    ];
    for (const body of bad) expect((await handleStickersPost(req('/api/stickers', { method: 'POST', body, cookie }), FAKE_ENV)).status, JSON.stringify(body)).toBe(400);
    expect((await handleStickersPost(req('/api/stickers', { method: 'POST', raw: 'not json', cookie }), FAKE_ENV)).status).toBe(400);
    expect(f).not.toHaveBeenCalled();
    expect((await handleStickersPost(req('/api/stickers', { method: 'POST', body: { add: 'Aquo-1' }, cookie, headers: { Origin: 'https://evil.example' } }), FAKE_ENV)).status).toBe(403);
    expect((await handleStickersPost(req('/api/stickers', { method: 'POST', body: { add: 'Aquo-1' }, cookie, headers: { 'Sec-Fetch-Site': 'cross-site' } }), FAKE_ENV)).status).toBe(403);
    expect((await handleStickersPost(req('/api/stickers', { method: 'POST', body: { add: 'Aquo-1' } }), FAKE_ENV)).status).toBe(401);
    expect(f).not.toHaveBeenCalled();
    mockFetch(() => new Response('boom secret detail', { status: 500 }));
    const r = await handleStickersPost(req('/api/stickers', { method: 'POST', body: { add: 'Aquo-1' }, cookie }), FAKE_ENV);
    expect(r.status).toBe(502);
    expect(await r.text()).not.toContain('boom');
  });
});
