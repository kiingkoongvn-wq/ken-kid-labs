// POST /api/attempts
import { handleAttempts } from '@/lib/server/progress.ts';

export const dynamic = 'force-dynamic';
export const POST = (request: Request) => handleAttempts(request, process.env as Record<string, string | undefined>);
