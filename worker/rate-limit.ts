// Giới hạn số lần đăng nhập theo IP (PRF-14) bằng binding Rate Limiting của Cloudflare (wrangler.jsonc).
// IP chỉ dùng làm khóa đếm trong bộ nhớ của Cloudflare, không được lưu hay ghi log.
type Limiter = { limit: (opts: { key: string }) => Promise<{ success: boolean }> };
export type LimiterEnv = { LOGIN_LIMITER?: Limiter };

const LOGIN_PATHS = new Set(['/api/session/family', '/api/session/login', '/admin', '/bo-me']);
// Lượt quay về từ Google là GET (GGL-15).
const LOGIN_GETS = new Set(['/api/session/google/callback']);
const HEADERS = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'Retry-After': '60' };

const reply = (status: number, error: string) => new Response(JSON.stringify({ ok: false, error }), { status, headers: HEADERS });

// Đường dẫn của route thật, giống cách OpenNext và Next.js định tuyến: /%61dmin cũng là /admin (PRF-21).
// Giải mã nhiều lớp hơn mức cần: đếm thừa thì vô hại, đếm sót thì dò được mật khẩu.
export function routePath(url: string): string {
  let path = new URL(url).pathname;
  try {
    for (let i = 0; i < 5; i++) path = decodeURIComponent(path);
  } catch {
    // Mã hóa sai: giữ phần đã giải mã được.
  }
  // new URL gộp "..", replace gộp dấu / thừa.
  const { pathname } = new URL(`http://x/${path.replace(/^[\\/]+/, '')}`);
  // OpenNext đổi /_next/data/<BUILD_ID>/admin.json thành /admin. BUILD_ID nào cũng đếm.
  return pathname.replace(/\/{2,}/g, '/').replace(/^\/_next\/data\/[^/]+(\/.*)\.json\/?$/, '$1').replace(/\/$/, '') || '/';
}

// Trả Response 429/503 khi phải chặn, null khi được đi tiếp.
export async function rateLimit(request: Request, env: LimiterEnv): Promise<Response | null> {
  // HEAD tới cùng handler với GET.
  const paths = request.method === 'POST' ? LOGIN_PATHS : request.method === 'GET' || request.method === 'HEAD' ? LOGIN_GETS : null;
  if (!paths?.has(routePath(request.url))) return null;
  const limiter = env.LOGIN_LIMITER;
  if (!limiter) {
    console.warn('[rate-limit] Thiếu binding LOGIN_LIMITER');
    return null;
  }
  const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
  try {
    const { success } = await limiter.limit({ key: `login:${ip}` });
    return success ? null : reply(429, 'Too many tries. Wait a minute and try again.');
  } catch (e) {
    // Chỉ ghi tên lỗi (nội dung có thể chứa khóa đếm có IP). Đăng nhập thì chặn lại cho an toàn.
    console.error('[rate-limit] lỗi:', e instanceof Error ? e.name : 'lỗi');
    return reply(503, 'Please try again in a minute.');
  }
}
