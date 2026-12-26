// Danh sách nhà được đăng nhập bằng Google (GGL-01, GGL-02) và việc đối chiếu email mà không lưu email (GGL-07, GGL-18).
import 'server-only';
import { hmac } from './crypto.ts';
import type { Env } from './supabase.ts';

export const FAMILY_HOME = 1; // nhà của mã gia đình (GGL-09)
export const MAX_HOME = 99;

export const parseHome = (v: unknown): number | null => (/^[1-9]\d?$/.test(String(v ?? '')) ? Number(v) : null);

// Gmail coi a.b@gmail.com và ab@gmail.com là một hộp thư.
export function normalEmail(email: string) {
  const e = email.trim().toLowerCase();
  const [name, host] = e.split('@');
  return host === 'gmail.com' ? `${name.replace(/\./g, '')}@gmail.com` : e;
}

const EMAIL_RE = /^[^\s@,;:]+@[^\s@,;:]+\.[^\s@,;:]+$/;

// GOOGLE_HOMES: mỗi dòng "số nhà: email, email". Trả về email → số nhà; email nằm ở hai nhà thì bỏ hẳn.
export function parseHomes(env: Env): Map<string, number> {
  const out = new Map<string, number>();
  const clash = new Set<string>();
  // Bỏ ký tự ẩn hay dính khi dán từ trình duyệt.
  const text = String(env.GOOGLE_HOMES || '').replace(/[\u200b-\u200d\ufeff]/g, '');
  for (const line of text.split(/[\r\n;]+/)) {
    const at = line.indexOf(':');
    const home = at < 0 ? null : parseHome(line.slice(0, at).trim());
    if (!home) continue;
    for (const raw of line.slice(at + 1).split(/[\s,]+/)) {
      if (!EMAIL_RE.test(raw)) continue;
      const email = normalEmail(raw);
      if (out.has(email) && out.get(email) !== home) clash.add(email);
      out.set(email, home);
    }
  }
  for (const email of clash) out.delete(email);
  return out;
}

export const googleReady = (env: Env) => Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET && parseHomes(env).size);

// Dấu đối chiếu của một email trong một nhà: tính bằng khóa bí mật, không suy ngược ra email được.
export const homeTag = (secret: string, home: number, email: string) => hmac(secret, `home-tag:${home}:${email}`);

// Dấu này còn khớp một email nào trong danh sách hiện tại của nhà đó không.
export async function tagAllowed(env: Env, secret: string, home: number, tag: string) {
  if (!googleReady(env)) return false;
  for (const [email, h] of parseHomes(env)) if (h === home && (await homeTag(secret, home, email)) === tag) return true;
  return false;
}
