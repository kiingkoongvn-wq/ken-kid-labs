// Cookie phiên ký HMAC bằng SESSION_SECRET (PRF-03, PRF-05, PRF-06).
// kl_family = <hạn>.<mac>; kl_kid = <id hồ sơ>.<hạn>.<mac>. Đổi SESSION_SECRET thì mọi phiên cũ hết hiệu lực.
// Máy đăng nhập bằng Google (GGL-07): kl_home = <số nhà>.<dấu của email>.<hạn>.<mac>; kl_kid = <id>.<hạn>.<số nhà>.<mac>,
// chỉ dùng được khi kl_home cùng nhà còn hiệu lực, nên bỏ email khỏi danh sách là máy đó và bé trên máy đó mất phiên.
import 'server-only';
import { hmac, safeEqual } from './crypto.ts';
import { rawSecret } from './env.ts';
import { getCookie, MAX_AGE, UUID_RE } from './http.ts';
import { FAMILY_HOME, googleReady, parseHome, tagAllowed } from './homes.ts';
import { supabaseConfig, type Env } from './supabase.ts';

export const MIN_SECRET = 32;
export const MIN_FAMILY_CODE = 8;

// Khóa phiên đủ dài và mã gia đình đủ dài; thiếu thì API đăng nhập trả 503.
export function sessionReady(env: Env) {
  return rawSecret(env, 'SESSION_SECRET').length >= MIN_SECRET && rawSecret(env, 'FAMILY_CODE').length >= MIN_FAMILY_CODE;
}
export const secretOf = (env: Env) => {
  const s = rawSecret(env, 'SESSION_SECRET');
  return s.length >= MIN_SECRET ? s : null;
};

export async function signFamily(env: Env, now = Date.now()) {
  const exp = Math.floor(now / 1000) + MAX_AGE;
  return `${exp}.${await hmac(secretOf(env) ?? '', `family:${exp}`)}`;
}

// Chế độ thử nhanh (PRF-16..20): chỉ đúng chuỗi "1" mới bật.
export const skipPin = (env: Env) => rawSecret(env, 'SKIP_PIN') === '1';
// Có đăng nhập Google thì phải đăng nhập mới chơi: mã gia đình tắt và bé không nhập PIN (GGL-32, GGL-33).
export const noKidPin = (env: Env) => skipPin(env) || googleLoginReady(env);

// noPin: cookie cấp khi không nhập PIN được ký với nhãn riêng, tắt SKIP_PIN là hết hiệu lực (PRF-20).
// home: có khi máy đăng nhập bằng Google, để phiên của bé gắn với nhà đó (GGL-07).
const kidMessage = (id: string, exp: string | number, noPin: boolean, home?: number) =>
  `${noPin ? 'kid-nopin' : 'kid'}${home ? `-home${home}` : ''}:${id}:${exp}`;
export async function signKid(env: Env, id: string, now = Date.now(), noPin = false, home?: number) {
  const exp = Math.floor(now / 1000) + MAX_AGE;
  return `${id}.${exp}.${home ? `${home}.` : ''}${await hmac(secretOf(env) ?? '', kidMessage(id, exp, noPin, home))}`;
}

export async function signHome(env: Env, home: number, tag: string, now = Date.now()) {
  const exp = Math.floor(now / 1000) + MAX_AGE;
  return `${home}.${tag}.${exp}.${await hmac(secretOf(env) ?? '', `home:${home}:${tag}:${exp}`)}`;
}

// Đủ mọi thứ để đăng nhập Google chạy được; trang đầu và đường đăng nhập dùng chung (GGL-01).
export const googleLoginReady = (env: Env) => googleReady(env) && sessionReady(env) && Boolean(supabaseConfig(env));

const fresh = (exp: string) => /^\d{1,12}$/.test(exp) && Number(exp) > Date.now() / 1000;

export async function readFamily(request: Request, env: Env): Promise<boolean> {
  const secret = secretOf(env);
  const v = getCookie(request, 'kl_family');
  if (!secret || !v || googleLoginReady(env)) return false;
  const [exp, mac, ...rest] = v.split('.');
  if (rest.length || !mac || !fresh(exp)) return false;
  return safeEqual(mac, await hmac(secret, `family:${exp}`));
}

export type GoogleHome = { home: number; tag: string };

// Nhà của máy đã đăng nhập bằng Google; email phải còn trong danh sách của đúng nhà đó (GGL-07).
export async function readGoogleHome(request: Request, env: Env): Promise<GoogleHome | null> {
  const secret = secretOf(env);
  const v = getCookie(request, 'kl_home');
  if (!secret || !v) return null;
  const [h, tag, exp, mac, ...rest] = v.split('.');
  const home = parseHome(h);
  if (rest.length || !mac || !home || !tag || !fresh(exp)) return null;
  if (!(await safeEqual(mac, await hmac(secret, `home:${home}:${tag}:${exp}`)))) return null;
  return (await tagAllowed(env, secret, home, tag)) ? { home, tag } : null;
}

// Nhà mà máy này được vào: Google trước, rồi tới mã gia đình (GGL-08, GGL-09).
export async function readHome(request: Request, env: Env): Promise<{ home: number; google: GoogleHome | null } | null> {
  const google = await readGoogleHome(request, env);
  if (google) return { home: google.home, google };
  return (await readFamily(request, env)) ? { home: FAMILY_HOME, google: null } : null;
}

export async function readKid(request: Request, env: Env): Promise<string | null> {
  const secret = secretOf(env);
  const v = getCookie(request, 'kl_kid');
  if (!secret || !v) return null;
  const parts = v.split('.');
  if (parts.length !== 3 && parts.length !== 4) return null;
  const [id, exp] = parts;
  const mac = parts[parts.length - 1];
  const home = parts.length === 4 ? parseHome(parts[2]) : undefined;
  if (!mac || home === null || !UUID_RE.test(id) || !fresh(exp)) return null;
  const signed = async (noPin: boolean) => safeEqual(mac, await hmac(secret, kidMessage(id, exp, noPin, home)));
  if (!(await signed(false)) && !(noKidPin(env) && (await signed(true)))) return null;
  if (!home && googleLoginReady(env)) return null;
  if (home && (await readGoogleHome(request, env))?.home !== home) return null;
  return id.toLowerCase();
}
