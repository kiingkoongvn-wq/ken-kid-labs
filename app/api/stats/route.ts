// GET /api/stats
import { handleStats } from '@/lib/server/stats.ts';

export const dynamic = 'force-dynamic';
export const GET = (request: Request) => handleStats(request, process.env as Record<string, string | undefined>);
