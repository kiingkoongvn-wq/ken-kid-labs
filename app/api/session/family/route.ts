// POST /api/session/family: lớp mỏng gọi lib/server/profiles.ts. Biến môi trường đọc lúc chạy (Cloudflare Secrets).
import { handleFamily } from '@/lib/server/profiles.ts';

export const dynamic = 'force-dynamic';
export const POST = (request: Request) => handleFamily(request, process.env as Record<string, string | undefined>);
