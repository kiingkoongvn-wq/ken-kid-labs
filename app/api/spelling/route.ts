// GET, PUT /api/spelling (QVT-26)
import { handleSpellingGet, handleSpellingPut } from '@/lib/server/spelling.ts';

export const dynamic = 'force-dynamic';
export const GET = (request: Request) => handleSpellingGet(request, process.env as Record<string, string | undefined>);
export const PUT = (request: Request) => handleSpellingPut(request, process.env as Record<string, string | undefined>);
