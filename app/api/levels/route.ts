// GET /api/levels (MHA-05)
import { handleLevels } from '@/lib/server/levels.ts';

export const dynamic = 'force-dynamic';
export const GET = (request: Request) => handleLevels(request, process.env as Record<string, string | undefined>);
