// GET /api/profiles
import { handleProfiles } from '@/lib/server/profiles.ts';

export const dynamic = 'force-dynamic';
export const GET = (request: Request) => handleProfiles(request, process.env as Record<string, string | undefined>);
