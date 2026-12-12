// Dữ liệu và môi trường giả cho unit test. Không bao giờ gọi Supabase thật.
import { vi } from 'vitest';

export const FAKE_ENV = Object.freeze({
  SUPABASE_URL: 'https://fake-project.supabase.co',
  SUPABASE_SECRET_KEY: 'sb_secret_fake',
  ADMIN_PASSWORD: 'test-password-123',
  SESSION_SECRET: 'fake-session-secret-0123456789abcdef',
  FAMILY_CODE: 'fake-family-code',
});

export const ORIGIN = 'https://kids.example.test';
export const KID_ID = '11111111-2222-4333-8444-555555555555';
export const OTHER_ID = '99999999-8888-4777-8666-555555555555';

// Thay fetch toàn cục. handler(url, init) trả Response; mọi lần gọi được ghi lại.
export function mockFetch(handler = () => new Response('[]', { status: 200 })) {
  const fn = vi.fn(async (url, init = {}) => handler(String(url), init));
  vi.stubGlobal('fetch', fn);
  return fn;
}

export const jsonRes = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });

// Request cùng trang (có Origin của chính ứng dụng).
export function req(path, { method = 'GET', body, cookie, headers = {}, raw } = {}) {
  const h = { Origin: ORIGIN, ...headers };
  if (cookie) h.Cookie = cookie;
  if (body !== undefined && !raw) h['Content-Type'] = 'application/json';
  return new Request(`${ORIGIN}${path}`, { method, headers: h, body: raw ?? (body === undefined ? undefined : JSON.stringify(body)) });
}

// Lấy cặp tên=giá trị từ Set-Cookie để gửi lại.
export function cookieFrom(res, name) {
  const all = res.headers.getSetCookie ? res.headers.getSetCookie() : [res.headers.get('Set-Cookie') || ''];
  const line = all.find((c) => c.startsWith(`${name}=`));
  return line ? line.split(';')[0] : '';
}
export const setCookies = (res) => (res.headers.getSetCookie ? res.headers.getSetCookie() : [res.headers.get('Set-Cookie') || '']).join('\n');
