// Trình duyệt giả cho test hệ thống: giữ cookie, gửi Origin của chính trang.
import { inject } from 'vitest';
import { ARENA_ENV, KIDS } from '../../scripts/san-tap.mjs';

export { ARENA_ENV, KIDS };
export const arena = () => inject('arena');

export async function sql(text) {
  const out = await (await fetch(arena().sqlUrl, { method: 'POST', headers: { 'x-sql-token': arena().sqlToken }, body: text })).json();
  if (out.error) throw new Error(out.error);
  return out.rows;
}

export function client() {
  const jar = new Map();
  const call = async (path, { method = 'GET', body, headers = {} } = {}) => {
    const { url } = arena();
    const res = await fetch(url + path, {
      method,
      redirect: 'manual',
      headers: { Origin: url, Cookie: [...jar].map(([k, v]) => `${k}=${v}`).join('; '), ...(body === undefined ? {} : { 'Content-Type': 'application/json' }), ...headers },
      body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
    });
    for (const c of res.headers.getSetCookie()) {
      const [pair] = c.split(';');
      const i = pair.indexOf('=');
      if (/Max-Age=0/.test(c)) jar.delete(pair.slice(0, i));
      else jar.set(pair.slice(0, i), pair.slice(i + 1));
    }
    const text = await res.text();
    let data = text;
    try {
      data = JSON.parse(text);
    } catch {
      // trang HTML
    }
    return { status: res.status, data, headers: res.headers };
  };
  return { call, jar };
}

// Đăng nhập như một bé: mã gia đình rồi PIN.
export async function login(kid) {
  const c = client();
  await c.call('/api/session/family', { method: 'POST', body: { code: ARENA_ENV.FAMILY_CODE } });
  const res = await c.call('/api/session/login', { method: 'POST', body: { profileId: kid.id, pin: kid.pin } });
  if (res.status !== 200) throw new Error(`Đăng nhập ${kid.name} lỗi ${res.status}`);
  return c;
}
