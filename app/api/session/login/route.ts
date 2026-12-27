// POST /api/session/login
import { after } from 'next/server';
import { handleLogin } from '@/lib/server/profiles.ts';

export const dynamic = 'force-dynamic';
export const POST = (request: Request) => handleLogin(request, process.env as Record<string, string | undefined>, after);
