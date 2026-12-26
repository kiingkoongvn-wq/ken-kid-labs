// Đăng nhập bằng Google cho bố mẹ (GGL-03..06): OpenID Connect, đổi code trực tiếp từ máy chủ, có state, nonce và PKCE.
// Chỉ hỏi email để so với GOOGLE_HOMES rồi bỏ; không lưu email, tên, mã tài khoản hay token (GGL-18).
import 'server-only';
import { b64url, fromB64url, hmac, safeEqual } from './crypto.ts';
import { cookie, dropCookie, getCookie } from './http.ts';
import { googleReady, homeTag, normalEmail, parseHomes } from './homes.ts';
import { secretOf, sessionReady, signHome } from './session.ts';
import { supabaseConfig, sbJson, type Env } from './supabase.ts';
import { ADMIN_HEADERS, BRAND, ensureHome, shell } from './admin.ts';

export { parseHomes } from './homes.ts';

const AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const PATH = '/api/session/google';
const TEMP_AGE = 600;
const TIMEOUT_MS = 10000;

const ready = (env: Env) => googleReady(env) && sessionReady(env) && Boolean(supabaseConfig(env));
const random = () => b64url(crypto.getRandomValues(new Uint8Array(32)));
const callbackUrl = (request: Request) => `${new URL(request.url).origin}${PATH}/callback`;
const seal = (secret: string, parts: string[]) => hmac(secret, `google:${parts.join(':')}`);

function notice(status: number, title: string, text: string, { retry = true, head = '', link = '/' } = {}) {
  const res = shell(
    status,
    '',
    `<div class="login">${BRAND}<div class="panel"><h1>${title}</h1><p class="msg" role="${status === 200 ? 'status' : 'alert'}">${text}</p>
<div class="actions">${retry ? `<a class="btn" href="${PATH}">Đăng nhập lại</a>` : ''}<a class="btn ghost" href="${link}">${status === 200 ? 'Tiếp tục' : 'Về trang đầu'}</a></div></div></div>`,
    {},
    head,
  );
  res.headers.append('Set-Cookie', dropCookie('kl_google', PATH));
  return res;
}
const notSetUp = () => notice(404, 'Chưa bật đăng nhập Google', 'Trang này chưa được cài đặt đăng nhập Google. Dùng mã gia đình nhé.', { retry: false });
const expired = () => notice(400, 'Chưa đăng nhập được', 'Lượt đăng nhập đã hủy hoặc quá 10 phút. Bấm đăng nhập lại nhé.');
const down = () => notice(502, 'Chưa đăng nhập được', 'Tạm thời không kết nối được. Thử lại sau nhé.');

// GET /api/session/google
export async function handleGoogleStart(request: Request, env: Env) {
  const secret = secretOf(env);
  if (!secret || !ready(env)) return notSetUp();
  const [state, nonce, verifier] = [random(), random(), random()];
  const exp = String(Math.floor(Date.now() / 1000) + TEMP_AGE);
  const parts = [state, nonce, verifier, exp];
  const to = new URL(AUTH_URL);
  to.search = new URLSearchParams({
    response_type: 'code',
    client_id: String(env.GOOGLE_CLIENT_ID),
    redirect_uri: callbackUrl(request),
    scope: 'openid email',
    state,
    nonce,
    code_challenge: b64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))),
    code_challenge_method: 'S256',
    prompt: 'select_account',
  }).toString();
  // Lax: Google đưa người dùng quay về từ trang khác nên cookie Strict không được gửi.
  const temp = cookie('kl_google', [...parts, await seal(secret, parts)].join('.'), { path: PATH, maxAge: TEMP_AGE, sameSite: 'Lax' });
  return new Response(null, { status: 303, headers: { ...ADMIN_HEADERS, Location: to.href, 'Set-Cookie': temp } });
}

type Claims = { iss?: unknown; aud?: unknown; exp?: unknown; nonce?: unknown; email?: unknown; email_verified?: unknown; hd?: unknown };

// id_token lấy trực tiếp từ Google qua HTTPS kèm khóa bí mật của ứng dụng nên không cần kiểm chữ ký; vẫn kiểm mọi trường.
function readClaims(token: unknown, clientId: string, nonce: string): Claims | null {
  const bytes = typeof token === 'string' ? fromB64url(token.split('.')[1] ?? '') : null;
  if (!bytes) return null;
  let c: Claims | null;
  try {
    c = JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    return null;
  }
  if (!c || typeof c !== 'object') return null;
  if (c.iss !== 'https://accounts.google.com' && c.iss !== 'accounts.google.com') return null;
  if (c.aud !== clientId || c.nonce !== nonce) return null;
  return typeof c.exp === 'number' && c.exp > Date.now() / 1000 ? c : null;
}

// Google chỉ bảo đảm chủ của địa chỉ @gmail.com hoặc của tên miền dùng Google Workspace (có hd).
function trustedEmail(c: Claims): string | null {
  if (typeof c.email !== 'string' || c.email_verified !== true) return null;
  const email = normalEmail(c.email);
  return email.endsWith('@gmail.com') || (typeof c.hd === 'string' && c.hd) ? email : null;
}

// GET /api/session/google/callback
export async function handleGoogleCallback(request: Request, env: Env) {
  const secret = secretOf(env);
  const cfg = supabaseConfig(env);
  if (!secret || !cfg || !ready(env)) return notSetUp();
  const query = new URL(request.url).searchParams;
  const temp = (getCookie(request, 'kl_google') ?? '').split('.');
  const [state, nonce, verifier, exp, mac] = temp;
  if (temp.length !== 5 || !state || !(await safeEqual(mac, await seal(secret, [state, nonce, verifier, exp])))) return expired();
  if (Number(exp) < Date.now() / 1000 || !(await safeEqual(query.get('state') ?? '', state))) return expired();
  const code = query.get('code');
  if (!code) return expired();

  let token: { id_token?: unknown };
  try {
    const res = await fetch(TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        code,
        client_id: String(env.GOOGLE_CLIENT_ID),
        client_secret: String(env.GOOGLE_CLIENT_SECRET),
        redirect_uri: callbackUrl(request),
        code_verifier: verifier,
      }).toString(),
      redirect: 'manual',
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) {
      console.error('[google] lỗi', res.status); // chỉ mã trạng thái, không ghi nội dung
      return down();
    }
    token = await res.json();
  } catch {
    return down();
  }
  const claims = readClaims(token?.id_token, String(env.GOOGLE_CLIENT_ID), nonce);
  if (!claims) return expired();
  const email = trustedEmail(claims);
  const home = email ? parseHomes(env).get(email) : undefined;
  if (!email || !home) return notice(403, 'Email này chưa được vào', 'Email vừa chọn chưa có trong danh sách của Kids Lab. Chọn email khác, hoặc nhờ người quản lý thêm email này.');

  let first: boolean;
  try {
    await ensureHome(cfg, home);
    const rows = await sbJson<{ pin_hash: string | null }[]>(cfg, `kid_homes?home=eq.${home}&select=pin_hash`);
    first = !rows?.[0]?.pin_hash;
  } catch {
    return down();
  }
  // Trang 200 rồi mới sang trang sau: cookie Strict không đi theo chuỗi chuyển hướng bắt đầu từ Google (GGL-05).
  const to = first ? '/bo-me' : '/';
  const res = notice(200, 'Đã đăng nhập', 'Đang mở Kids Lab…', { retry: false, link: to, head: `<meta http-equiv="refresh" content="0;url=${to}">` });
  res.headers.append('Set-Cookie', cookie('kl_home', await signHome(env, home, await homeTag(secret, home, email))));
  for (const name of ['kl_family', 'kl_kid']) res.headers.append('Set-Cookie', dropCookie(name));
  return res;
}
