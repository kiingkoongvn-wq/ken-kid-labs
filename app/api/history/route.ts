// GET /api/history (SAV-15)
import { after } from 'next/server';
import { handleHistory } from '@/lib/server/history.ts';

export const dynamic = 'force-dynamic';
export const GET = (request: Request) => handleHistory(request, process.env as Record<string, string | undefined>, after);
