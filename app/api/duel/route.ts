// GET, POST /api/duel (specs/duel.md)
import { handleDuel } from '@/lib/server/duel.ts';

export const dynamic = 'force-dynamic';
const handler = (request: Request) => handleDuel(request, process.env as Record<string, string | undefined>);
export const GET = handler;
export const POST = handler;
