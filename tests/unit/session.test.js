// PRF-01..08, PRF-10: mã gia đình, chọn hồ sơ, PIN, phiên của bé.
import { describe, it, expect, vi } from 'vitest';
import { FAKE_ENV, KID_ID, OTHER_ID, mockFetch, jsonRes, req, cookieFrom, setCookies } from '../helpers/fake.js';
import { handleFamily, handleProfiles, handleLogin, handleLogout, handleMe, signKid, signFamily, readKid } from '../../lib/server/profiles.ts';
import { hashPin } from '../../lib/server/pin.ts';

const PROFILES = [{ id: KID_ID, display_name: 'Ken', grade: 7, color: 'mint' }];
const familyCookie = async (env = FAKE_ENV) => `kl_family=${await signFamily(env)}`;
const kidCookie = async (id = KID_ID, env = FAKE_ENV) => `kl_kid=${await signKid(env, id)}`;

describe('mã gia đình', () => {
  it('PRF-01: mã đúng thì đặt cookie gia đình và trả danh sách hồ sơ', async () => {
    mockFetch(() => jsonRes(PROFILES));
    const res = await handleFamily(req('/api/session/family', { method: 'POST', body: { code: 'fake-family-code' } }), FAKE_ENV);
    expect(res.status).toBe(200);
    const c = setCookies(res);
    expect(c).toMatch(/^kl_family=/m);
    for (const attr of ['HttpOnly', 'Secure', 'SameSite=Strict', 'Path=/', `Max-Age=${30 * 86400}`]) expect(c).toContain(attr);
    expect(await res.json()).toEqual({ profiles: [{ id: KID_ID, name: 'Ken', grade: 7, color: 'mint' }] });
  });

  it('PRF-01: mã sai thì 401, không đặt cookie, không gọi Supabase', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout'] });
    const f = mockFetch();
    const p = handleFamily(req('/api/session/family', { method: 'POST', body: { code: 'wrong-code-x' } }), FAKE_ENV);
    await vi.runAllTimersAsync();
    const res = await p;
    vi.useRealTimers();
    expect(res.status).toBe(401);
    expect(setCookies(res)).not.toContain('kl_family=');
    expect(f).not.toHaveBeenCalled();
  });
});

describe('danh sách hồ sơ', () => {
  it('PRF-02: không có cookie gia đình thì 401 và không gọi Supabase', async () => {
    const f = mockFetch();
    expect((await handleProfiles(req('/api/profiles'), FAKE_ENV)).status).toBe(401);
    expect((await handleProfiles(req('/api/profiles', { cookie: 'kl_family=123.abc' }), FAKE_ENV)).status).toBe(401);
    expect(f).not.toHaveBeenCalled();
  });

  it('PRF-02: có cookie thì chỉ trả id, name, grade, color', async () => {
    const f = mockFetch(() => jsonRes(PROFILES.map((p) => ({ ...p, pin_hash: 'x', failed_attempts: 2 }))));
    const res = await handleProfiles(req('/api/profiles', { cookie: await familyCookie() }), FAKE_ENV);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ profiles: [{ id: KID_ID, name: 'Ken', grade: 7, color: 'mint' }] });
    const url = decodeURIComponent(f.mock.calls[0][0]);
    expect(url).toContain('/rest/v1/kid_profiles?');
    expect(url).toContain('select=id,display_name,grade,color');
    expect(url).not.toContain('pin_hash');
  });
});

describe('đăng nhập bằng PIN', () => {
  async function profileRow(over = {}) {
    return { id: KID_ID, pin_hash: await hashPin('2468'), failed_attempts: 0, locked_until: null, ...over };
  }
  const login = async (pin, cookie) =>
    handleLogin(req('/api/session/login', { method: 'POST', body: { profileId: KID_ID, pin }, cookie: cookie ?? (await familyCookie()) }), FAKE_ENV);

  it('PRF-03: PIN đúng thì đặt cookie phiên bé và đặt lại số lần sai', async () => {
    const row = await profileRow({ failed_attempts: 3 });
    const f = mockFetch((url, init) => (init.method === 'PATCH' ? jsonRes([{ pin_hash: row.pin_hash }]) : jsonRes([row])));
    const res = await login('2468');
    expect(res.status).toBe(200);
    const c = setCookies(res);
    expect(c).toMatch(/^kl_kid=/m);
    for (const attr of ['HttpOnly', 'Secure', 'SameSite=Strict', 'Path=/', `Max-Age=${30 * 86400}`]) expect(c).toContain(attr);
    // PRF-23: lượt ghi đầu là giữ chỗ, lượt cuối đặt lại số lần sai.
    const patch = f.mock.calls.findLast(([, init]) => init.method === 'PATCH');
    expect(decodeURIComponent(patch[0])).toContain(`id=eq.${KID_ID}`);
    expect(JSON.parse(patch[1].body)).toEqual({ failed_attempts: 0, locked_until: null });
    expect(await readKid(req('/api/me', { cookie: cookieFrom(res, 'kl_kid') }), FAKE_ENV)).toBe(KID_ID);
  });

  it('PRF-03: không có cookie gia đình hoặc profileId không phải UUID thì không đăng nhập', async () => {
    const f = mockFetch();
    expect((await login('2468', '')).status).toBe(401);
    const bad = await handleLogin(req('/api/session/login', { method: 'POST', body: { profileId: "x' or 1=1", pin: '2468' }, cookie: await familyCookie() }), FAKE_ENV);
    expect(bad.status).toBe(400);
    expect(f).not.toHaveBeenCalled();
  });

  it('PRF-04: PIN sai thì 401 và tăng số lần sai; lần thứ 5 khóa 15 phút', async () => {
    const row = await profileRow({ failed_attempts: 4 });
    const cookie = await familyCookie(); // ký trước, để hẹn giờ làm chậm được tạo sau khi bật giờ giả
    vi.useFakeTimers({ toFake: ['setTimeout'] });
    const f = mockFetch((url, init) => (init.method === 'PATCH' ? jsonRes([{ pin_hash: row.pin_hash }]) : jsonRes([row])));
    const p = login('1111', cookie);
    await vi.runAllTimersAsync();
    const res = await p;
    vi.useRealTimers();
    expect(res.status).toBe(401);
    expect(setCookies(res)).not.toContain('kl_kid=');
    const body = JSON.parse(f.mock.calls.find(([, init]) => init.method === 'PATCH')[1].body);
    expect(body.failed_attempts).toBe(5);
    const mins = (Date.parse(body.locked_until) - Date.now()) / 60000;
    expect(mins).toBeGreaterThan(14);
    expect(mins).toBeLessThanOrEqual(15);
  });

  it('PRF-04: lần sai đầu chỉ tăng đếm, chưa khóa', async () => {
    const row = await profileRow();
    const cookie = await familyCookie();
    vi.useFakeTimers({ toFake: ['setTimeout'] });
    const f = mockFetch((url, init) => (init.method === 'PATCH' ? jsonRes([{ pin_hash: row.pin_hash }]) : jsonRes([row])));
    const p = login('1111', cookie);
    await vi.runAllTimersAsync();
    await p;
    vi.useRealTimers();
    expect(JSON.parse(f.mock.calls.find(([, init]) => init.method === 'PATCH')[1].body)).toEqual({ failed_attempts: 1, locked_until: null });
  });

  it('PRF-23: không giữ được chỗ thì 409 và không vào được, kể cả khi mã đúng', async () => {
    const row = await profileRow({ failed_attempts: 2 });
    const f = mockFetch(() => jsonRes([row]));
    f.mockImplementation(async (url, init = {}) => (init.method === 'PATCH' ? jsonRes([]) : jsonRes([row])));
    const res = await login('2468');
    expect(res.status).toBe(409);
    expect(setCookies(res)).not.toContain('kl_kid=');
    const patches = f.mock.calls.filter(([, init]) => init?.method === 'PATCH');
    expect(patches).toHaveLength(1);
    for (const k of ['failed_attempts=eq.2', 'locked_until=is.null']) expect(patches[0][0]).toContain(k);
    for (const [url] of f.mock.calls) expect(decodeURIComponent(url)).not.toContain('pbkdf2'); // URL có thể nằm trong log
  });

  // Cơ sở dữ liệu giả hiểu điều kiện trong lệnh ghi như PostgREST: so hạn khóa theo thời điểm, không khớp thì không ghi gì.
  const fakeRow = (row, before = () => {}) =>
    mockFetch((url, init) => {
      if (init.method !== 'PATCH') return jsonRes([{ ...row }]);
      const body = JSON.parse(init.body);
      before(body);
      const q = new URL(url).searchParams;
      const same = (k, v) => (v === 'is.null' ? row[k] === null : k === 'locked_until' ? row[k] !== null && Date.parse(v.slice(3)) === Date.parse(row[k]) : v === `eq.${row[k]}`);
      const hit = ['failed_attempts', 'locked_until'].every((k) => !q.has(k) || same(k, q.get(k)));
      if (hit) Object.assign(row, body);
      return jsonRes(hit ? [{ pin_hash: row.pin_hash }] : []);
    });

  it('PRF-23: khóa đã hết hạn, giờ có múi giờ như Postgres trả về, thì PIN đúng vào được và đặt lại số đếm', async () => {
    const row = await profileRow({ failed_attempts: 2, locked_until: '2026-01-01T00:00:00.123456+00:00' });
    const f = fakeRow(row);
    expect((await login('2468')).status).toBe(200);
    expect(f.mock.calls.find(([, init]) => init.method === 'PATCH')[0]).toContain('%2B00%3A00');
    expect(row).toMatchObject({ failed_attempts: 0, locked_until: null });
  });

  it('PRF-23: lượt khác vừa làm khóa trong lúc đang kiểm PIN đúng thì khóa đó còn nguyên', async () => {
    const row = await profileRow({ failed_attempts: 1 });
    const lock = new Date(Date.now() + 15 * 60000).toISOString();
    fakeRow(row, (body) => {
      if (body.failed_attempts === 0) Object.assign(row, { failed_attempts: 5, locked_until: lock });
    });
    expect((await login('2468')).status).toBe(200);
    expect(row).toMatchObject({ failed_attempts: 5, locked_until: lock });
  });

  it('PRF-23: PIN vừa được đổi thì kiểm theo mã mới, mã cũ không vào được', async () => {
    const old = await profileRow();
    const cookie = await familyCookie();
    const fresh = await hashPin('9753');
    mockFetch((url, init) => jsonRes([init.method === 'PATCH' ? { pin_hash: fresh } : old]));
    expect((await login('2468', cookie)).status).toBe(401);
    expect((await login('9753', cookie)).status).toBe(200);
  });

  it('PRF-23: gửi nhiều mã cùng lúc, nhiều đợt, chỉ được kiểm 5 mã rồi khóa', async () => {
    const row = await profileRow();
    const cookie = await familyCookie();
    fakeRow(row);
    vi.useFakeTimers({ toFake: ['setTimeout'] });
    let tried = 0;
    for (let i = 0; i < 8; i++) {
      const wave = Promise.all(Array.from({ length: 12 }, (_, n) => login(String(1000 + i * 12 + n), cookie)));
      // Kiểm mã băm mất thời gian thật, nên đẩy đồng hồ giả tới khi cả đợt xong.
      let done = false;
      wave.finally(() => (done = true));
      while (!done) {
        await new Promise((r) => setImmediate(r));
        await vi.runAllTimersAsync();
      }
      const all = await wave;
      expect(all.every((r) => [401, 409, 423].includes(r.status))).toBe(true);
      tried += all.filter((r) => r.status === 401).length;
    }
    vi.useRealTimers();
    expect(tried).toBe(5);
    expect(Date.parse(row.locked_until)).toBeGreaterThan(Date.now());
    expect((await login('2468', cookie)).status).toBe(423);
  });

  it('PRF-04: đang khóa thì 423 kể cả PIN đúng', async () => {
    const row = await profileRow({ failed_attempts: 5, locked_until: new Date(Date.now() + 5 * 60000).toISOString() });
    mockFetch(() => jsonRes([row]));
    const res = await login('2468');
    expect(res.status).toBe(423);
    expect(setCookies(res)).not.toContain('kl_kid=');
  });
});

describe('cookie phiên', () => {
  it('PRF-05: cookie bị sửa hoặc hết hạn thì coi như chưa đăng nhập', async () => {
    const good = await signKid(FAKE_ENV, KID_ID);
    const [, exp, mac] = good.split('.');
    const forged = `${OTHER_ID}.${exp}.${mac}`;
    const badMac = `${KID_ID}.${exp}.${mac.slice(0, -2)}xx`;
    const expired = await signKid(FAKE_ENV, KID_ID, Date.now() - 31 * 86400000);
    for (const v of [forged, badMac, expired, 'rác', '']) expect(await readKid(req('/', { cookie: `kl_kid=${v}` }), FAKE_ENV), v).toBeNull();
    expect(await readKid(req('/', { cookie: `a=1; kl_kid=${good}` }), FAKE_ENV)).toBe(KID_ID);
    const f = mockFetch();
    expect((await handleMe(req('/api/me', { cookie: `kl_kid=${forged}` }), FAKE_ENV)).status).toBe(401);
    expect((await handleProfiles(req('/api/profiles', { cookie: `kl_family=${(await signFamily(FAKE_ENV, Date.now() - 31 * 86400000))}` }), FAKE_ENV)).status).toBe(401);
    expect(f).not.toHaveBeenCalled();
  });

  it('PRF-06: đổi SESSION_SECRET thì phiên cũ mất hiệu lực', async () => {
    const cookie = await kidCookie();
    const env2 = { ...FAKE_ENV, SESSION_SECRET: 'another-session-secret-0123456789ab' };
    expect(await readKid(req('/', { cookie }), env2)).toBeNull();
  });

  it('PRF-06: thiếu hoặc quá ngắn SESSION_SECRET / FAMILY_CODE thì 503', async () => {
    const f = mockFetch();
    const body = { code: 'fake-family-code' };
    for (const env of [{ ...FAKE_ENV, SESSION_SECRET: 'short' }, { ...FAKE_ENV, SESSION_SECRET: '' }, { ...FAKE_ENV, FAMILY_CODE: 'abc' }]) {
      expect((await handleFamily(req('/api/session/family', { method: 'POST', body }), env)).status).toBe(503);
      expect((await handleLogin(req('/api/session/login', { method: 'POST', body: { profileId: KID_ID, pin: '1234' } }), env)).status).toBe(503);
    }
    expect(f).not.toHaveBeenCalled();
  });

  it('PRF-07: đăng xuất xóa cookie bé, giữ cookie gia đình', async () => {
    const res = await handleLogout(req('/api/session/logout', { method: 'POST', body: {} }));
    expect(res.status).toBe(200);
    const c = setCookies(res);
    expect(c).toMatch(/kl_kid=;[^\n]*Max-Age=0/);
    expect(c).not.toContain('kl_family');
  });
});

describe('chống CSRF và dữ liệu lạ', () => {
  it('PRF-08: request khác trang bị 403', async () => {
    const f = mockFetch();
    const cross = [{ Origin: 'https://evil.example' }, { Origin: '', 'Sec-Fetch-Site': 'cross-site' }];
    for (const headers of cross) {
      const r = new Request('https://kids.example.test/api/session/family', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({ code: 'fake-family-code' }),
      });
      expect((await handleFamily(r, FAKE_ENV)).status).toBe(403);
    }
    expect(f).not.toHaveBeenCalled();
  });

  it('PRF-08: JSON hỏng, sai kiểu hay quá dài thì 400, không 500', async () => {
    mockFetch();
    const cookie = await familyCookie();
    const cases = [
      req('/api/session/family', { method: 'POST', raw: '{hỏng', headers: { 'Content-Type': 'application/json' } }),
      req('/api/session/family', { method: 'POST', body: { code: 123 } }),
      req('/api/session/family', { method: 'POST', body: { code: 'x'.repeat(500) } }),
      req('/api/session/login', { method: 'POST', body: { profileId: KID_ID, pin: '12ab' }, cookie }),
      req('/api/session/login', { method: 'POST', body: { profileId: KID_ID, pin: '1'.repeat(30) }, cookie }),
      req('/api/session/login', { method: 'POST', body: [1, 2], cookie }),
    ];
    for (const r of cases) {
      const res = r.url.endsWith('/family') ? await handleFamily(r, FAKE_ENV) : await handleLogin(r, FAKE_ENV);
      expect(res.status, r.url).toBe(400);
    }
  });
});

describe('/api/me', () => {
  it('PRF-10: trả đúng hồ sơ trong cookie', async () => {
    const f = mockFetch(() => jsonRes(PROFILES));
    const res = await handleMe(req('/api/me', { cookie: await kidCookie() }), FAKE_ENV);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ id: KID_ID, name: 'Ken', grade: 7, color: 'mint' });
    expect(decodeURIComponent(f.mock.calls[0][0])).toContain(`id=eq.${KID_ID}`);
    expect(res.headers.get('Cache-Control')).toBe('no-store');
  });

  it('PRF-10: không có phiên thì 401', async () => {
    expect((await handleMe(req('/api/me'), FAKE_ENV)).status).toBe(401);
  });
});
