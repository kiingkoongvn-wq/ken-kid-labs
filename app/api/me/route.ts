// GET /api/me
import { after } from 'next/server';
import { handleMe } from '@/lib/server/profiles.ts';

export const dynamic = 'force-dynamic';
export const GET = (request: Request) => handleMe(request, process.env as Record<string, string | undefined>, after);
