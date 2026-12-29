// Test hệ thống: server và cơ sở dữ liệu thật (specs/test-he-thong.md, HTH-02, HTH-04..12).
import { describe, it, expect, beforeEach } from 'vitest';
import { execFileSync, spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { startArena } from '../../scripts/san-tap.mjs';
import { arena, client, login, sql, ARENA_ENV, KIDS } from './client.js';

const { ken, aya, bo } = KIDS;
// Mọi API trong app/api, đọc từ thư mục để API mới tự được kiểm.
const apiRoutes = () =>
  readdirSync('app/api', { recursive: true }).filter((f) => f.endsWith('route.ts')).flatMap((f) => {
    const methods = [...readFileSync(`app/api/${f}`, 'utf8').matchAll(/export (?:const|(?:async )?function) (GET|POST|PUT|PATCH|DELETE)\b/g)];
    if (!methods.length) throw new Error(`Không đọc được method của app/api/${f}`);
    return methods.map((m) => ({ method: m[1], path: `/api/${f.replace(/\/route\.ts$/, '').replace('[name]', 'ren').replace('[stage]', '1')}` }));
  });
const attempt = (over = {}) => ({ game: 'science', skill: 'life', template: 'life.1', tier: 1, params: {}, answer: 'a', correct: true, time_ms: 900, ...over });
const post = (body) => ({ method: 'POST', body });
const many = (n, fn) => Promise.all(Array.from({ length: n }, (_, i) => fn(i)));

beforeEach(() => sql("update kid_profiles set failed_attempts = 0, locked_until = null"));

describe('sân tập', () => {
  it('HTH-02: chỉ nghe trong máy này, chỉ có hồ sơ giả', async () => {
    expect(arena().url).toMatch(/^http:\/\/localhost:\d+$/);
    expect(arena().api).toMatch(/^http:\/\/127\.0\.0\.1:\d+$/);
    const names = await sql('select display_name from kid_profiles');
    expect(names).toEqual(expect.arrayContaining([ken, aya, bo].map((k) => k.name)));
    expect(names).toHaveLength(3);
    expect((await fetch(arena().sqlUrl, { method: 'POST', body: 'select 1' })).status).toBe(403);
  });

  it('HTH-04: đóng sân thì container và mạng của nó mất hết, sân khác còn nguyên', async () => {
    const docker = (...a) => execFileSync('docker', a, { encoding: 'utf8' }).split('\n').filter(Boolean).sort();
    const all = () => [docker('ps', '-a', '--format', '{{.Names}}'), docker('network', 'ls', '--format', '{{.Name}}')].map((l) => l.filter((n) => n.startsWith('kl-san-tap-')));
    const before = all();
    const second = await startArena({ app: false });
    expect(all()[0]).toHaveLength(before[0].length + 2);
    await second.stop();
    expect(all()).toEqual(before);
    // Bị ngắt lúc đang mở dở: ở bước cơ sở dữ liệu, rồi ở bước server.
    const servers = () => execFileSync('ps', ['-eo', 'args'], { encoding: 'utf8' }).split('\n').filter((l) => /next(-server|\/dist\/bin\/next start)/.test(l)).length;
    const running = servers();
    expect(running).toBeGreaterThan(0);
    for (const [step, signal] of [[/PostgREST/, 'SIGINT'], [/Kids Lab/, 'SIGTERM']]) {
      const half = spawn(process.execPath, ['scripts/san-tap.mjs']);
      await new Promise((ok) => half.stdout.on('data', (d) => step.test(d) && ok()));
      expect(all()[0].length).toBeGreaterThan(before[0].length);
      await new Promise((r) => setTimeout(r, 300)); // để server kịp được mở
      half.kill(signal);
      await new Promise((ok) => half.once('exit', ok));
      expect(all()).toEqual(before);
      await expect.poll(servers, { timeout: 5000 }).toBe(running);
    }
  }, 60_000);
});

describe('cơ sở dữ liệu sau mọi migration', () => {
  it('HTH-05: mọi bảng bật RLS, anon và authenticated không có quyền nào', async () => {
    expect(await sql("select relname from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and not relrowsecurity")).toEqual([]);
    expect(await sql("select table_name || ' ' || grantee || ' ' || privilege_type from information_schema.role_table_grants where table_schema = 'public' and grantee in ('anon', 'authenticated', 'PUBLIC')")).toEqual([]);
    const tables = await sql("select relname from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r'");
    expect(tables.length).toBeGreaterThan(5);
    for (const t of tables) {
      const res = await fetch(`${arena().api}/rest/v1/${t}?limit=1`, { headers: { apikey: 'khoa-cong-khai' } });
      expect(res.ok, t).toBe(false);
    }
  });
});

describe('luồng của bé', () => {
  it('HTH-06: đăng nhập, ghi kết quả, đọc lại lịch sử và thống kê', async () => {
    const c = await login(ken);
    expect((await c.call('/api/me')).data.name).toBe('Ken');
    const id = randomUUID();
    expect((await c.call('/api/attempts', post({ attempts: [attempt()], ids: [id] }))).status).toBe(200);
    expect(await sql(`select profile_id || ' ' || skill from kid_attempts where client_id = '${id}'`)).toEqual([`${ken.id} life`]);
    for (const p of ['/api/history', '/api/stats', '/api/levels', '/api/reviews', '/api/stickers', '/api/spelling', '/api/save', '/api/duel']) expect((await c.call(p)).status, p).toBe(200);
  });

  it('HTH-07: không đăng nhập thì không đọc được gì; bé không vào được hồ sơ nhà khác; ghi luôn vào đúng bé trong cookie', async () => {
    const stranger = client();
    const apis = apiRoutes().filter((r) => !r.path.startsWith('/api/session/'));
    expect(apis.length).toBeGreaterThan(14);
    for (const { path, method } of apis) expect((await stranger.call(path, method === 'GET' ? {} : { method, body: {} })).status, `${method} ${path}`).toBe(401);
    const c = await login(ken);
    expect((await c.call('/api/session/login', post({ profileId: bo.id, pin: bo.pin }))).status).toBe(401);
    expect(JSON.stringify((await c.call('/api/profiles')).data)).not.toContain('Bo');
    expect((await c.call('/api/attempts', post({ id: aya.id, attempts: [attempt()] }))).status).toBe(409);
    expect((await c.call('/api/save', { method: 'PUT', body: { id: aya.id, rev: 0, save: {} } })).status).toBe(409);
    expect(await sql(`select count(*) from kid_attempts where profile_id <> '${ken.id}'`)).toEqual(['0']);
  });
});

describe('nhiều lượt cùng lúc', () => {
  it('HTH-08: gửi 12 mã PIN sai song song rồi mã đúng: không thử được quá 5 mã, hồ sơ bị khóa', async () => {
    const c = client();
    await c.call('/api/session/family', post({ code: ARENA_ENV.FAMILY_CODE }));
    const tried = await many(12, (i) => c.call('/api/session/login', post({ profileId: aya.id, pin: String(4000 + i) })));
    expect(tried.filter((r) => r.status === 401).length).toBeLessThanOrEqual(5);
    // Gửi tiếp tới khi khóa: tổng số mã được kiểm không quá 5.
    let checked = tried.filter((r) => r.status === 401).length;
    for (let i = 0; i < 6; i++) if ((await c.call('/api/session/login', post({ profileId: aya.id, pin: '5000' }))).status === 401) checked++;
    expect(checked).toBe(5);
    expect((await c.call('/api/session/login', post({ profileId: aya.id, pin: aya.pin }))).status).toBe(423);
  });

  it('HTH-09: cùng một kết quả gửi 6 lần song song chỉ ghi một dòng', async () => {
    const c = await login(ken);
    const id = randomUUID();
    const res = await many(6, () => c.call('/api/attempts', post({ attempts: [attempt()], ids: [id] })));
    expect(res.map((r) => r.status)).toEqual(Array(6).fill(200));
    expect(await sql(`select count(*) from kid_attempts where client_id = '${id}'`)).toEqual(['1']);
  });

  it('HTH-10: hai máy lưu tiến độ cùng số bản thì đúng một máy được, máy kia nhận 409', async () => {
    const c = await login(aya);
    for (const rev of [0, 1]) {
      const res = await many(5, () => c.call('/api/save', { method: 'PUT', body: { id: aya.id, rev, save: {} } }));
      expect(res.map((r) => r.status).sort()).toEqual([200, 409, 409, 409, 409]);
    }
  });

  it('HTH-11: hai bé cùng vào một phòng đấu thì chỉ một bé vào được', async () => {
    await sql(`insert into kid_profiles (display_name, grade, color, pin_hash, home) select 'Kid' || g, 7, 'sky', pin_hash, 1 from kid_profiles, generate_series(1, 3) g where id = '${ken.id}'`);
    const rest = (await sql("select id from kid_profiles where display_name like 'Kid%'")).map((id) => ({ id, name: id, pin: ken.pin }));
    const host = await login(ken);
    const { data } = await host.call('/api/duel', post({ action: 'create', subject: 'math', level: 1, fighter: 'ren' }));
    expect(data.room).toBeTruthy();
    const guests = await Promise.all(rest.map(login));
    const res = await Promise.all(guests.map((g) => g.call('/api/duel', post({ action: 'join', room: data.room, level: 1, fighter: 'ren' }))));
    expect(res.map((r) => r.status).sort()).toEqual([200, 404, 404]);
  });

  it('HTH-12: nhà tự đăng ký chỉ ghi được 1.000 dòng mỗi ngày', async () => {
    await sql(`insert into kid_homes (home) values (100); insert into kid_profiles (id, display_name, grade, color, pin_hash, home) select '33333333-3333-4333-8333-333333333333', 'Xa', 7, 'sky', pin_hash, 100 from kid_profiles where id = '${ken.id}'`);
    const add = (n) => sql(`insert into kid_attempts (profile_id, game, skill, template, tier, answer, correct, time_ms) select '33333333-3333-4333-8333-333333333333', 'math', 'a', 'a', 1, 'x', true, 1 from generate_series(1, ${n})`);
    await add(1000);
    await expect(add(1)).rejects.toThrow(/kl_quota/);
  });
});
