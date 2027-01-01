// PRF-11..13: trang /admin quản lý hồ sơ của các bé.
import { describe, it, expect, vi } from 'vitest';
import { FAKE_ENV, KID_ID, ORIGIN, mockFetch, jsonRes, cookieFrom } from '../helpers/fake.js';
import { handleAdminGet, handleAdminPost } from '../../lib/server/admin.ts';
import { verifyPin } from '../../lib/server/pin.ts';

const form = (fields, cookie, headers = {}) =>
  new Request(`${ORIGIN}/admin`, {
    method: 'POST',
    headers: { Origin: ORIGIN, 'Content-Type': 'application/x-www-form-urlencoded', ...(cookie ? { Cookie: cookie } : {}), ...headers },
    body: new URLSearchParams(fields).toString(),
  });
const get = (cookie, path = '/admin') => new Request(`${ORIGIN}${path}`, { headers: cookie ? { Cookie: cookie } : {} });

async function adminCookie() {
  const res = await handleAdminPost({ request: form({ action: 'login', password: 'test-password-123' }), env: FAKE_ENV });
  return cookieFrom(res, 'kl_admin');
}

function expectAdminHeaders(res) {
  expect(res.headers.get('Cache-Control')).toBe('no-store');
  expect(res.headers.get('X-Robots-Tag')).toContain('noindex');
  expect(res.headers.get('Content-Security-Policy')).toMatch(/^default-src 'none'/);
}

describe('đăng nhập admin', () => {
  it('PRF-11: chưa đăng nhập thì thấy form, không gọi Supabase', async () => {
    const f = mockFetch();
    const res = await handleAdminGet({ request: get(), env: FAKE_ENV });
    expect(res.status).toBe(401);
    expect(await res.text()).toContain('type="password"');
    expectAdminHeaders(res);
    expect(f).not.toHaveBeenCalled();
  });

  it('PRF-11: thiếu hoặc ngắn ADMIN_PASSWORD thì 503', async () => {
    const env = { ...FAKE_ENV, ADMIN_PASSWORD: 'short' };
    expect((await handleAdminGet({ request: get(), env })).status).toBe(503);
    expect((await handleAdminPost({ request: form({ action: 'login', password: 'short' }), env })).status).toBe(503);
  });

  it('PRF-11: sai mật khẩu thì 401; đúng thì cookie Path=/admin và vào được', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout'] });
    const p = handleAdminPost({ request: form({ action: 'login', password: 'nope-nope-nope' }), env: FAKE_ENV });
    await vi.runAllTimersAsync();
    const bad = await p;
    vi.useRealTimers();
    expect(bad.status).toBe(401);
    expectAdminHeaders(bad);
    const ok = await handleAdminPost({ request: form({ action: 'login', password: 'test-password-123' }), env: FAKE_ENV });
    expect(ok.status).toBe(303);
    const sc = ok.headers.get('Set-Cookie');
    for (const a of ['kl_admin=', 'Path=/admin', 'HttpOnly', 'Secure', 'SameSite=Strict']) expect(sc).toContain(a);
    mockFetch(() => jsonRes([{ id: KID_ID, display_name: '<b>Ken</b>', grade: 7, color: 'mint', failed_attempts: 0, locked_until: null }]));
    const page = await handleAdminGet({ request: get(cookieFrom(ok, 'kl_admin')), env: FAKE_ENV });
    expect(page.status).toBe(200);
    expectAdminHeaders(page);
    const html = await page.text();
    expect(html).toContain('&lt;b&gt;Ken&lt;/b&gt;');
    expect(html).not.toContain('<b>Ken</b>');
  });

  it('PRF-11: cookie admin giả thì không vào được', async () => {
    mockFetch();
    const res = await handleAdminGet({ request: get(`kl_admin=${Date.now() + 99999}.abc`), env: FAKE_ENV });
    expect(res.status).toBe(401);
  });
});

describe('tạo hồ sơ', () => {
  it('PRF-12: dữ liệu đúng thì ghi một dòng có PIN đã băm', async () => {
    const cookie = await adminCookie();
    const f = mockFetch(() => new Response(null, { status: 201 }));
    const res = await handleAdminPost({ request: form({ action: 'create', name: '  Ken  ', grade: '7', color: 'mint', pin: '2468' }, cookie), env: FAKE_ENV });
    expect(res.status).toBe(303);
    const [url, init] = f.mock.calls[0];
    expect(url).toBe('https://fake-project.supabase.co/rest/v1/kid_profiles');
    expect(init.method).toBe('POST');
    const row = JSON.parse(init.body);
    expect(row).toMatchObject({ display_name: 'Ken', grade: 7, color: 'mint' });
    expect(Object.keys(row).sort()).toEqual(['color', 'display_name', 'grade', 'pin_hash']);
    expect(row.pin_hash).not.toContain('2468');
    expect(await verifyPin('2468', row.pin_hash)).toBe(true);
  });

  it('PRF-12: dữ liệu sai thì 400 và không ghi gì', async () => {
    const cookie = await adminCookie();
    const f = mockFetch();
    const bad = [
      { name: '', grade: '7', color: 'mint', pin: '2468' },
      { name: 'x'.repeat(21), grade: '7', color: 'mint', pin: '2468' },
      { name: 'Ken\u0007', grade: '7', color: 'mint', pin: '2468' },
      { name: 'Ken', grade: '10', color: 'mint', pin: '2468' },
      { name: 'Ken', grade: '7', color: 'black', pin: '2468' },
      { name: 'Ken', grade: '7', color: 'mint', pin: '123' },
      { name: 'Ken', grade: '7', color: 'mint', pin: '1234567' },
      { name: 'Ken', grade: '7', color: 'mint', pin: '12a4' },
    ];
    for (const fields of bad) {
      const res = await handleAdminPost({ request: form({ action: 'create', ...fields }, cookie), env: FAKE_ENV });
      expect(res.status, JSON.stringify(fields)).toBe(400);
    }
    expect(f).not.toHaveBeenCalled();
  });

  it('PRF-12: chưa đăng nhập admin thì không tạo được', async () => {
    const f = mockFetch();
    const res = await handleAdminPost({ request: form({ action: 'create', name: 'Ken', grade: '7', color: 'mint', pin: '2468' }), env: FAKE_ENV });
    expect(res.status).toBe(401);
    expect(f).not.toHaveBeenCalled();
  });
});

describe('đổi PIN, xóa hồ sơ', () => {
  it('PRF-13: đổi PIN thì ghi PIN mới đã băm và mở khóa', async () => {
    const cookie = await adminCookie();
    const f = mockFetch(() => new Response(null, { status: 204 }));
    const res = await handleAdminPost({ request: form({ action: 'reset_pin', id: KID_ID, pin: '97531' }, cookie), env: FAKE_ENV });
    expect(res.status).toBe(303);
    const [url, init] = f.mock.calls[0];
    expect(init.method).toBe('PATCH');
    expect(decodeURIComponent(url)).toContain(`kid_profiles?id=eq.${KID_ID}`);
    const body = JSON.parse(init.body);
    expect(body.failed_attempts).toBe(0);
    expect(body.locked_until).toBeNull();
    expect(await verifyPin('97531', body.pin_hash)).toBe(true);
  });

  it('PRF-13: xóa hồ sơ gọi DELETE đúng id; id lạ thì 400', async () => {
    const cookie = await adminCookie();
    const f = mockFetch(() => new Response(null, { status: 204 }));
    const res = await handleAdminPost({ request: form({ action: 'delete', id: KID_ID }, cookie), env: FAKE_ENV });
    expect(res.status).toBe(303);
    expect(f.mock.calls[0][1].method).toBe('DELETE');
    expect(decodeURIComponent(f.mock.calls[0][0])).toContain(`kid_profiles?id=eq.${KID_ID}`);
    const bad = await handleAdminPost({ request: form({ action: 'delete', id: 'not-a-uuid' }, cookie), env: FAKE_ENV });
    expect(bad.status).toBe(400);
    expect(f).toHaveBeenCalledTimes(1);
  });

  it('PRF-13: form admin gửi từ trang khác bị 403', async () => {
    const cookie = await adminCookie();
    const f = mockFetch();
    const res = await handleAdminPost({ request: form({ action: 'delete', id: KID_ID }, cookie, { Origin: 'https://evil.example' }), env: FAKE_ENV });
    expect(res.status).toBe(403);
    expect(f).not.toHaveBeenCalled();
  });
});
