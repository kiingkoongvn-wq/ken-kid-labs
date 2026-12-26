// POST /api/battles (SAV-09)
import { handleBattles } from '@/lib/server/battles.ts';

export const dynamic = 'force-dynamic';
export const POST = (request: Request) => handleBattles(request, process.env as Record<string, string | undefined>);
