// Cookie phiên ký HMAC bằng SESSION_SECRET (PRF-03, PRF-05, PRF-06).
// kl_family = <hạn>.<mac>; kl_kid = <id hồ sơ>.<hạn>.<mac>. Đổi SESSION_SECRET thì mọi phiên cũ hết hiệu lực.
import 'server-only';
import { hmac, safeEqual } from './crypto.ts';
import { getCookie, MAX_AGE, UUID_RE } from './http.ts';
import type { Env } from './supabase.ts';

export const MIN_SECRET = 32;
export const MIN_FAMILY_CODE = 8;

// Khóa phiên đủ dài và mã gia đình đủ dài; thiếu thì API đăng nhập trả 503.
export function sessionReady(env: Env) {
  return String(env.SESSION_SECRET || '').length >= MIN_SECRET && String(env.FAMILY_CODE || '').length >= MIN_FAMILY_CODE;
}
const secretOf = (env: Env) => {
  const s = String(env.SESSION_SECRET || '');
  return s.length >= MIN_SECRET ? s : null;
};

export async function signFamily(env: Env, now = Date.now()) {
  const exp = Math.floor(now / 1000) + MAX_AGE;
  return `${exp}.${await hmac(secretOf(env) ?? '', `family:${exp}`)}`;
}

export async function signKid(env: Env, id: string, now = Date.now()) {
  const exp = Math.floor(now / 1000) + MAX_AGE;
  return `${id}.${exp}.${await hmac(secretOf(env) ?? '', `kid:${id}:${exp}`)}`;
}

const fresh = (exp: string) => /^\d{1,12}$/.test(exp) && Number(exp) > Date.now() / 1000;

export async function readFamily(request: Request, env: Env): Promise<boolean> {
  const secret = secretOf(env);
  const v = getCookie(request, 'kl_family');
  if (!secret || !v) return false;
  const [exp, mac, ...rest] = v.split('.');
  if (rest.length || !mac || !fresh(exp)) return false;
  return safeEqual(mac, await hmac(secret, `family:${exp}`));
}

export async function readKid(request: Request, env: Env): Promise<string | null> {
  const secret = secretOf(env);
  const v = getCookie(request, 'kl_kid');
  if (!secret || !v) return null;
  const [id, exp, mac, ...rest] = v.split('.');
  if (rest.length || !mac || !UUID_RE.test(id) || !fresh(exp)) return null;
  return (await safeEqual(mac, await hmac(secret, `kid:${id}:${exp}`))) ? id.toLowerCase() : null;
}
