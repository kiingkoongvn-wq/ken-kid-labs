// QVT-24..27 (specs/quai-vat.md, mục "Lưu trên Supabase"): bảng kid_spelling, cleanProgress/mergeProgress, /api/spelling,
// kết quả từng câu gửi /api/attempts với game "spelling".
//
// Hợp đồng cho implementer:
//   lib/game/spelling.ts: cleanProgress(raw) => Progress, mergeProgress(a, b) => Progress,
//                         toAttempt(battleBefore, choice, correct, timeMs) => object gửi /api/attempts
//   lib/server/spelling.ts: handleSpellingGet(request, env), handleSpellingPut(request, env)
//   app/api/spelling/route.ts: GET, PUT
import { describe, it, expect, afterEach, vi } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { FAKE_ENV, KID_ID, OTHER_ID, mockFetch, jsonRes, req } from '../helpers/fake.js';
import { signKid } from '../../lib/server/profiles.ts';
import { handleAttempts } from '../../lib/server/progress.ts';
import { cleanProgress, mergeProgress, emptyProgress, toAttempt, newBattle, correctChoice, questionById, SCARVES, recordWin, usePotion, potionsLeft } from '../../lib/game/spelling.ts';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => readFileSync(new URL(p, ROOT), 'utf8');
const server = () => import('../../lib/server/spelling.ts');
const kid = async (id = KID_ID) => `kl_kid=${await signKid(FAKE_ENV, id)}`;

afterEach(() => vi.unstubAllGlobals());

describe('QVT-24: migration 0009', () => {
  const file = 'supabase/migrations/0009_stickers_spelling.sql';
  it('QVT-24: thêm spelling vào ràng buộc game; bảng kid_spelling có RLS, chỉ service_role', () => {
    expect(existsSync(new URL(file, ROOT))).toBe(true);
    const sql = read(file).toLowerCase().replace(/--[^\n]*/g, '');
    expect(sql).toMatch(/alter table public\.kid_attempts drop constraint if exists kid_attempts_game_check/);
    expect(sql).toContain("check (game in ('math', 'memory', 'science', 'daily', 'logic', 'code', 'reading', 'spelling'))");
    expect(sql).toContain('create table public.kid_spelling');
    expect(sql).toMatch(/profile_id uuid primary key references public\.kid_profiles\s*\(id\)\s*on delete cascade/);
    expect(sql).toContain("check (jsonb_typeof(progress) = 'object')");
    expect(sql).toContain('check (octet_length(progress::text) <= 8000)');
    expect(sql).toContain('alter table public.kid_spelling enable row level security');
    expect(sql).toContain('revoke all on table public.kid_spelling from anon, authenticated');
    expect(sql).toMatch(/grant [^;]*on table public\.kid_spelling to service_role/);
    expect(sql).not.toMatch(/grant[^;]*kid_spelling[^;]*to[^;]*\b(anon|authenticated|public)\b/);
    expect(sql).not.toContain('create policy');
    expect(sql).not.toMatch(/disable row level security/);
  });
});

describe('QVT-25: cleanProgress và mergeProgress', () => {
  it('QVT-25: cleanProgress làm sạch như loadProgress (QVT-13, QVT-22), giá trị lạ thì mặc định', () => {
    expect(cleanProgress(null)).toEqual(emptyProgress());
    expect(cleanProgress('x')).toEqual(emptyProgress());
    expect(cleanProgress([])).toEqual(emptyProgress());
    const p = cleanProgress({
      hero: { name: '  Bin\u202Eđẹp-traiquá  ', scarf: '#000000' },
      story: true,
      stars: { 'nong-noc': 3, 'sau-xu': 9, hack: 2 },
      coins: 50,
      cards: ['sau-xu', 'nong-noc', 'zzz'],
      potions: -1,
      missed: ['c1-01', 'nope', 'c2-02'],
      profileId: KID_ID,
    });
    expect(p.hero).toEqual({ name: 'Binđẹp-traiq', scarf: SCARVES[0] });
    expect(p.hero.name.length).toBeLessThanOrEqual(12);
    expect(p.story).toBe(true);
    expect(p.stars).toEqual({ 'nong-noc': 3, 'sau-xu': 3 });
    expect(p.coins).toBe(50);
    expect(p.cards).toEqual(['nong-noc', 'sau-xu']);
    expect(p.potions).toBe(0);
    expect(p.missed).toEqual(['c1-01', 'c2-02']);
    expect(Object.keys(p).sort()).toEqual(['cards', 'coins', 'hero', 'missed', 'potions', 'potionsUsed', 'stars', 'story']);
  });

  it('QVT-25: mergeProgress gộp hai bản: hero của a, sao/xu/bình lớn hơn, thẻ và chữ trượt hợp lại', () => {
    const a = { ...emptyProgress(), hero: { name: 'Ken', scarf: SCARVES[2] }, stars: { 'nong-noc': 2 }, coins: 20, cards: ['nong-noc'], potions: 0, missed: ['c1-01'] };
    const b = { ...emptyProgress(), hero: { name: 'Khác', scarf: SCARVES[1] }, story: true, stars: { 'nong-noc': 3, 'sau-xu': 1 }, coins: 40, cards: ['sau-xu', 'nong-noc'], potions: 2, missed: ['c2-01', 'c1-01'] };
    const m = mergeProgress(a, b);
    expect(m.hero).toEqual({ name: 'Ken', scarf: SCARVES[2] });
    expect(m.story).toBe(true);
    expect(m.stars).toEqual({ 'nong-noc': 3, 'sau-xu': 1 });
    expect(m.coins).toBe(40);
    expect(m.potions).toBe(2);
    expect(m.cards).toEqual(['nong-noc', 'sau-xu']);
    expect(m.missed).toEqual(['c1-01', 'c2-01']);
    expect(mergeProgress(emptyProgress(), b).hero).toEqual({ name: 'Khác', scarf: SCARVES[1] });
    expect(mergeProgress(null, undefined)).toEqual(emptyProgress());
    // Chữ trượt tối đa 30.
    const many = (n, off) => Array.from({ length: n }, (_, i) => `c1-0${(i + off) % 6 + 1}`);
    expect(mergeProgress({ ...a, missed: many(6, 0) }, { ...b, missed: many(6, 3) }).missed.length).toBeLessThanOrEqual(30);
  });
});

describe('QVT-32: Bình Tim không quay lại khi đồng bộ', () => {
  it('QVT-32: dùng bình rồi gộp với bản máy chủ cũ thì vẫn còn n-1; dữ liệu cũ không có potionsUsed', () => {
    let p = { ...emptyProgress(), hero: { name: 'Bin', scarf: SCARVES[0] } };
    p = recordWin(p, 'nong-noc', 3, []).progress;
    p = recordWin(p, 'sau-xu', 3, []).progress;
    expect(potionsLeft(p)).toBe(2);
    const server = cleanProgress(JSON.parse(JSON.stringify(p))); // bản máy chủ trước khi dùng bình
    const used = usePotion(p);
    expect(potionsLeft(used)).toBe(1);
    expect(used.potionsUsed).toBe(1);
    expect(potionsLeft(mergeProgress(used, server))).toBe(1); // máy chủ gộp (mới, cũ)
    expect(potionsLeft(mergeProgress(server, used))).toBe(1); // máy bé gộp (máy chủ, máy)
    const none = usePotion(usePotion(used));
    expect(potionsLeft(none)).toBe(0);
    expect(none.potionsUsed).toBe(2); // hết bình thì không trừ nữa
    expect(potionsLeft(cleanProgress({ potions: 3 }))).toBe(3);
    expect(potionsLeft(cleanProgress({ potions: 1, potionsUsed: 5 }))).toBe(0);
  });
});

describe('QVT-26: /api/spelling', () => {
  it('QVT-26: route GET và PUT gọi lib/server/spelling.ts (server-only)', () => {
    const route = read('app/api/spelling/route.ts');
    expect(route).toContain("from '@/lib/server/spelling.ts'");
    expect(route).toMatch(/export const GET/);
    expect(route).toMatch(/export const PUT/);
    expect(read('lib/server/spelling.ts')).toMatch(/^import 'server-only';/m);
  });

  it('QVT-26: GET trả tiến độ đã làm sạch hoặc null; chưa đăng nhập 401', async () => {
    const { handleSpellingGet } = await server();
    const f = mockFetch(() => jsonRes([{ progress: { hero: { name: 'Ken', scarf: SCARVES[1] }, stars: { 'nong-noc': 3, bad: 1 }, coins: 30, evil: '<script>' } }]));
    let r = await handleSpellingGet(req('/api/spelling', { cookie: await kid() }), FAKE_ENV);
    expect(r.status).toBe(200);
    const body = await r.json();
    expect(body.progress.hero).toEqual({ name: 'Ken', scarf: SCARVES[1] });
    expect(body.progress.stars).toEqual({ 'nong-noc': 3 });
    expect(body.progress).not.toHaveProperty('evil');
    expect(String(f.mock.calls[0][0])).toContain(`kid_spelling?profile_id=eq.${KID_ID}`);
    mockFetch(() => jsonRes([]));
    r = await handleSpellingGet(req('/api/spelling', { cookie: await kid() }), FAKE_ENV);
    expect(await r.json()).toEqual({ progress: null });
    expect((await handleSpellingGet(req('/api/spelling'), FAKE_ENV)).status).toBe(401);
  });

  it('QVT-26: PUT làm sạch, gộp với bản máy chủ, upsert theo profile_id của cookie', async () => {
    const { handleSpellingPut } = await server();
    const writes = [];
    mockFetch((url, init) => {
      if ((init.method ?? 'GET') === 'GET') return jsonRes([{ progress: { stars: { 'nong-noc': 3 }, coins: 30, cards: ['nong-noc'] } }]);
      writes.push({ url, body: JSON.parse(init.body), prefer: init.headers?.Prefer });
      return new Response(null, { status: 201 });
    });
    const progress = { hero: { name: 'Ken\u200B', scarf: SCARVES[3] }, story: true, stars: { 'nong-noc': 1, 'sau-xu': 2 }, coins: 20, cards: ['sau-xu'], potions: 1, missed: ['c2-01'], profile_id: OTHER_ID };
    const r = await handleSpellingPut(req('/api/spelling', { method: 'PUT', body: { progress }, cookie: await kid() }), FAKE_ENV);
    expect(r.status).toBe(200);
    const out = (await r.json()).progress;
    expect(out.hero).toEqual({ name: 'Ken', scarf: SCARVES[3] });
    expect(out.stars).toEqual({ 'nong-noc': 3, 'sau-xu': 2 });
    expect(out.coins).toBe(30);
    expect(out.cards).toEqual(['nong-noc', 'sau-xu']);
    expect(writes).toHaveLength(1);
    expect(writes[0].url).toContain('kid_spelling?on_conflict=profile_id');
    expect(writes[0].prefer).toContain('merge-duplicates');
    expect(writes[0].body).toEqual([{ profile_id: KID_ID, progress: out }]);
    expect(JSON.stringify(writes[0].body)).not.toContain(OTHER_ID);
  });

  it('QVT-26: body sai, quá lớn → 400 không gọi Supabase; khác nguồn 403; chưa đăng nhập 401; lỗi Supabase 502', async () => {
    const { handleSpellingPut } = await server();
    const f = mockFetch(() => jsonRes([]));
    const cookie = await kid();
    for (const body of [{}, { progress: 'x' }, { progress: [] }, { progress: null }, { progress: {}, extra: 1 }, { progress: { missed: 'x'.repeat(9000).split('') } }])
      expect((await handleSpellingPut(req('/api/spelling', { method: 'PUT', body, cookie }), FAKE_ENV)).status, JSON.stringify(body).slice(0, 40)).toBe(400);
    expect((await handleSpellingPut(req('/api/spelling', { method: 'PUT', raw: '{bad', cookie }), FAKE_ENV)).status).toBe(400);
    expect(f).not.toHaveBeenCalled();
    expect((await handleSpellingPut(req('/api/spelling', { method: 'PUT', body: { progress: {} }, cookie, headers: { Origin: 'https://evil.example' } }), FAKE_ENV)).status).toBe(403);
    expect((await handleSpellingPut(req('/api/spelling', { method: 'PUT', body: { progress: {} } }), FAKE_ENV)).status).toBe(401);
    expect(f).not.toHaveBeenCalled();
    mockFetch(() => new Response('secret', { status: 500 }));
    const r = await handleSpellingPut(req('/api/spelling', { method: 'PUT', body: { progress: {} }, cookie }), FAKE_ENV);
    expect(r.status).toBe(502);
    expect(await r.text()).not.toContain('secret');
  });
});

describe('QVT-27: kết quả từng câu gửi /api/attempts', () => {
  it('QVT-27: toAttempt tạo bản ghi game spelling đúng ràng buộc của /api/attempts', () => {
    const b = newBattle('rong-hai-dau', 3);
    const ok = toAttempt(b, correctChoice(b), true, 4200);
    expect(ok).toEqual({
      game: 'spelling',
      skill: 'spelling.rong_hai_dau',
      template: `spelling.${questionById(b.current).type}`,
      tier: 1,
      params: {},
      step: null,
      answer: b.current,
      correct: true,
      error_code: null,
      time_ms: 4200,
      hint_used: false,
    });
    const miss = toAttempt(b, 'xyz', false, 99999999);
    expect(miss.error_code).toBe('spelling_miss');
    expect(miss.time_ms).toBe(3600000);
    expect(miss.skill).toMatch(/^[a-z0-9_.]{1,40}$/);
    expect(miss.answer.length).toBeLessThanOrEqual(40);
    expect(toAttempt(newBattle('nong-noc', 1), 'a', true, -5).time_ms).toBe(0);
  });

  it('QVT-27: /api/attempts chấp nhận game spelling và ghi đúng hàng', async () => {
    const rows = [];
    mockFetch((url, init) => {
      if (init.method === 'POST') rows.push(...JSON.parse(init.body));
      return new Response(null, { status: 201 });
    });
    const b = newBattle('sau-xu', 2);
    const a = toAttempt(b, correctChoice(b), true, 3000);
    const r = await handleAttempts(req('/api/attempts', { method: 'POST', body: { attempts: [a] }, cookie: await kid() }), FAKE_ENV);
    expect(r.status).toBe(200);
    expect(rows[0]).toMatchObject({ profile_id: KID_ID, game: 'spelling', skill: 'spelling.sau_xu', answer: b.current });
  });

  it('QVT-27: SpellingMonsters gửi kết quả qua hàng đợi và đồng bộ tiến độ qua /api/spelling', () => {
    const src = read('components/SpellingMonsters.tsx');
    expect(src).toContain('createQueue');
    expect(src).toContain('kl_queue_');
    expect(src).toContain('toAttempt(');
    expect(src).toContain('api.attempts');
    expect(src).toMatch(/api\.spelling(Get|Put)|\/api\/spelling/);
    expect(src).toContain('mergeProgress(');
  });
});
