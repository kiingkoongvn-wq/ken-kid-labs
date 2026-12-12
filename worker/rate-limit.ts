// Giới hạn số lần đăng nhập theo IP (PRF-14) bằng binding Rate Limiting của Cloudflare (wrangler.jsonc).
// IP chỉ dùng làm khóa đếm trong bộ nhớ của Cloudflare, không được lưu hay ghi log.
type Limiter = { limit: (opts: { key: string }) => Promise<{ success: boolean }> };
export type LimiterEnv = { LOGIN_LIMITER?: Limiter };

const LOGIN_PATHS = new Set(['/api/session/family', '/api/session/login', '/admin']);
const HEADERS = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'Retry-After': '60' };

const reply = (status: number, error: string) => new Response(JSON.stringify({ ok: false, error }), { status, headers: HEADERS });

// Trả Response 429/503 khi phải chặn, null khi được đi tiếp.
export async function rateLimit(request: Request, env: LimiterEnv): Promise<Response | null> {
  if (request.method !== 'POST') return null;
  const path = new URL(request.url).pathname.replace(/\/+$/, '') || '/';
  if (!LOGIN_PATHS.has(path)) return null;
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
