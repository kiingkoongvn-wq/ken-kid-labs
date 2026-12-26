// GET /api/session/google: chuyển tới trang đăng nhập của Google.
import { handleGoogleStart } from '@/lib/server/google.ts';

export const dynamic = 'force-dynamic';
export const GET = (request: Request) => handleGoogleStart(request, process.env as Record<string, string | undefined>);
