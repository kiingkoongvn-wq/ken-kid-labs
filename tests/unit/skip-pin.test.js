// PRF-16..18: chế độ thử nhanh không cần PIN (SKIP_PIN = "1"), mã gia đình vẫn giữ.
import { describe, it, expect, vi } from 'vitest';
import { FAKE_ENV, KID_ID, mockFetch, jsonRes, req, cookieFrom, setCookies } from '../helpers/fake.js';
import { handleFamily, handleProfiles, handleLogin, handleMe, signFamily, signKid, readKid } from '../../lib/server/profiles.ts';

const ON = { ...FAKE_ENV, SKIP_PIN: '1' };
const PROFILES = [{ id: KID_ID, display_name: 'Ken', grade: 7, color: 'mint' }];
const familyCookie = async () => `kl_family=${await signFamily(FAKE_ENV)}`;
const PUBLIC = [{ id: KID_ID, name: 'Ken', grade: 7, color: 'mint' }];

describe('PRF-16: báo cho trình duyệt biết có cần PIN không', () => {
  it('PRF-16: SKIP_PIN="1" thì mã gia đình đúng và /api/profiles trả thêm pinRequired: false', async () => {
    mockFetch(() => jsonRes(PROFILES));
    const fam = await handleFamily(req('/api/session/family', { method: 'POST', body: { code: 'fake-family-code' } }), ON);
    expect(fam.status).toBe(200);
    expect(await fam.json()).toEqual({ profiles: PUBLIC, pinRequired: false });
    const list = await handleProfiles(req('/api/profiles', { cookie: await familyCookie() }), ON);
    expect(await list.json()).toEqual({ profiles: PUBLIC, pinRequired: false });
  });

  it('PRF-16: SKIP_PIN vắng hoặc khác "1" thì phản hồi giữ nguyên, không có pinRequired', async () => {
    for (const v of [undefined, '0', 'true', '', ' 1']) {
      const env = { ...FAKE_ENV, SKIP_PIN: v };
      mockFetch(() => jsonRes(PROFILES));
      const fam = await handleFamily(req('/api/session/family', { method: 'POST', body: { code: 'fake-family-code' } }), env);
      expect(await fam.json(), String(v)).toEqual({ profiles: PUBLIC });
      const list = await handleProfiles(req('/api/profiles', { cookie: await familyCookie() }), env);
      expect(await list.json(), String(v)).toEqual({ profiles: PUBLIC });
    }
  });
});

describe('PRF-17: đăng nhập không cần PIN khi bật SKIP_PIN', () => {
  for (const body of [{ profileId: KID_ID }, { profileId: KID_ID, pin: '' }]) {
    it(`PRF-17: ${JSON.stringify(body)} vẫn đặt cookie kl_kid, không đọc pin_hash, không PATCH`, async () => {
      const f = mockFetch(() => jsonRes([{ id: KID_ID }]));
      const res = await handleLogin(req('/api/session/login', { method: 'POST', body, cookie: await familyCookie() }), ON);
      expect(res.status).toBe(200);
      const c = setCookies(res);
      for (const attr of ['HttpOnly', 'Secure', 'SameSite=Strict', 'Path=/', `Max-Age=${30 * 86400}`]) expect(c).toContain(attr);
      expect(await readKid(req('/api/me', { cookie: cookieFrom(res, 'kl_kid') }), ON)).toBe(KID_ID);
      for (const [url, init] of f.mock.calls) {
        expect(decodeURIComponent(url)).not.toContain('pin_hash');
        expect(init.method ?? 'GET').toBe('GET');
      }
    });
  }
});

describe('PRF-18: các lớp chặn khác vẫn còn khi bật SKIP_PIN', () => {
  it('PRF-18: thiếu cookie gia đình thì 401, không gọi Supabase', async () => {
    const f = mockFetch(() => jsonRes([{ id: KID_ID }]));
    const res = await handleLogin(req('/api/session/login', { method: 'POST', body: { profileId: KID_ID } }), ON);
    expect(res.status).toBe(401);
    expect(f).not.toHaveBeenCalled();
  });

  it('PRF-18: hồ sơ không tồn tại thì 401, không đặt cookie', async () => {
    const cookie = await familyCookie();
    vi.useFakeTimers({ toFake: ['setTimeout'] });
    mockFetch(() => jsonRes([]));
    const p = handleLogin(req('/api/session/login', { method: 'POST', body: { profileId: KID_ID }, cookie }), ON);
    await vi.runAllTimersAsync();
    const res = await p;
    vi.useRealTimers();
    expect(res.status).toBe(401);
    expect(setCookies(res)).not.toContain('kl_kid=');
  });

  it('PRF-18: profileId sai dạng thì 400; khác trang thì 403', async () => {
    const f = mockFetch();
    const bad = await handleLogin(req('/api/session/login', { method: 'POST', body: { profileId: "x' or 1=1" }, cookie: await familyCookie() }), ON);
    expect(bad.status).toBe(400);
    const cross = await handleLogin(
      req('/api/session/login', { method: 'POST', body: { profileId: KID_ID }, cookie: await familyCookie(), headers: { Origin: 'https://evil.example' } }),
      ON,
    );
    expect(cross.status).toBe(403);
    expect(f).not.toHaveBeenCalled();
  });

  it('PRF-18: SKIP_PIN tắt thì login thiếu PIN vẫn 400', async () => {
    const f = mockFetch();
    const res = await handleLogin(req('/api/session/login', { method: 'POST', body: { profileId: KID_ID }, cookie: await familyCookie() }), FAKE_ENV);
    expect(res.status).toBe(400);
    expect(f).not.toHaveBeenCalled();
  });
});

describe('PRF-20: tắt SKIP_PIN thì phiên vào không cần PIN hết hiệu lực', () => {
  it('PRF-20: cookie cấp khi không PIN bị /api/me từ chối sau khi tắt SKIP_PIN', async () => {
    mockFetch(() => jsonRes([{ id: KID_ID }]));
    const res = await handleLogin(req('/api/session/login', { method: 'POST', body: { profileId: KID_ID }, cookie: await familyCookie() }), ON);
    const kid = cookieFrom(res, 'kl_kid');
    expect(await readKid(req('/api/me', { cookie: kid }), ON)).toBe(KID_ID);
    expect(await readKid(req('/api/me', { cookie: kid }), FAKE_ENV)).toBeNull();
    const f = mockFetch(() => jsonRes(PROFILES));
    expect((await handleMe(req('/api/me', { cookie: kid }), FAKE_ENV)).status).toBe(401);
    expect(f).not.toHaveBeenCalled();
  });

  it('PRF-20: cookie cấp bằng PIN vẫn hợp lệ cả khi bật lẫn tắt SKIP_PIN', async () => {
    const kid = `kl_kid=${await signKid(FAKE_ENV, KID_ID)}`;
    expect(await readKid(req('/api/me', { cookie: kid }), ON)).toBe(KID_ID);
    expect(await readKid(req('/api/me', { cookie: kid }), FAKE_ENV)).toBe(KID_ID);
  });
});
