// GET, POST /api/stickers (STK-16)
import { handleStickersGet, handleStickersPost } from '@/lib/server/stickers.ts';

export const dynamic = 'force-dynamic';
export const GET = (request: Request) => handleStickersGet(request, process.env as Record<string, string | undefined>);
export const POST = (request: Request) => handleStickersPost(request, process.env as Record<string, string | undefined>);
