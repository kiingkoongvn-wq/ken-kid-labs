// Tiện ích chung cho route handler: phản hồi JSON, chống CSRF, đọc body có giới hạn, cookie.
import 'server-only';

export const NO_STORE = { 'Cache-Control': 'no-store' };
export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const MAX_BODY = 32 * 1024;

export function json(status: number, data: unknown, headers: HeadersInit = {}) {
  const h = new Headers({ 'Content-Type': 'application/json; charset=utf-8', ...NO_STORE, 'X-Content-Type-Options': 'nosniff' });
  new Headers(headers).forEach((v, k) => h.append(k, v));
  return new Response(JSON.stringify(data), { status, headers: h });
}

export const fail = (status: number, error: string, headers?: HeadersInit) => json(status, { ok: false, error }, headers);

// PRF-08: từ chối request từ trang khác. Trình duyệt luôn gửi Origin hoặc Sec-Fetch-Site với POST.
export function isCrossSite(request: Request) {
  const origin = request.headers.get('Origin');
  const site = request.headers.get('Sec-Fetch-Site');
  const own = new URL(request.url).origin;
  return Boolean((origin && origin !== 'null' && origin !== own) || (site && site !== 'same-origin' && site !== 'none'));
}

// Đọc body dạng byte tối đa `max`; quá dài hoặc lỗi thì trả null (không đọc hết phần còn lại).
export async function readLimitedBytes(request: Request, max = MAX_BODY): Promise<Uint8Array | null> {
  if (Number(request.headers.get('Content-Length') || 0) > max) return null;
  if (!request.body) return new Uint8Array(0);
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > max) {
        await reader.cancel();
        return null;
      }
      chunks.push(value);
    }
  } catch {
    return null;
  }
  const all = new Uint8Array(size);
  let at = 0;
  for (const c of chunks) {
    all.set(c, at);
    at += c.byteLength;
  }
  return all;
}

// Đọc body tối đa MAX_BODY byte; quá dài hoặc lỗi thì trả null.
export async function readLimited(request: Request, max = MAX_BODY): Promise<string | null> {
  const all = await readLimitedBytes(request, max);
  return all === null ? null : new TextDecoder().decode(all);
}

// Body JSON là object; JSON hỏng, mảng hay quá dài thì null (→ 400).
export async function readJsonObject(request: Request): Promise<Record<string, unknown> | null> {
  const raw = await readLimited(request);
  if (raw === null) return null;
  try {
    const v = JSON.parse(raw);
    return v && typeof v === 'object' && !Array.isArray(v) ? v : null;
  } catch {
    return null;
  }
}

export function getCookie(request: Request, name: string): string | null {
  const header = request.headers.get('Cookie') || '';
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i < 0) continue;
    if (part.slice(0, i).trim() === name) return part.slice(i + 1).trim();
  }
  return null;
}

export const MAX_AGE = 30 * 86400;

export function cookie(name: string, value: string, { path = '/', maxAge = MAX_AGE, sameSite = 'Strict' } = {}) {
  return `${name}=${value}; HttpOnly; Secure; SameSite=${sameSite}; Path=${path}; Max-Age=${maxAge}`;
}

export const dropCookie = (name: string, path = '/') => cookie(name, '', { path, maxAge: 0 });

// Làm chậm khi đoán sai (mã gia đình, PIN, mật khẩu admin). Handler tạo hẹn giờ ngay khi nhận request
// và chỉ chờ nó khi sai, nên lần đúng không bị chậm.
export const slowDown = (ms = 800) => new Promise<void>((r) => setTimeout(r, ms));
