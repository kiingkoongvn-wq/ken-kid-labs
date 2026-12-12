// POST /api/session/logout
import { handleLogout } from '@/lib/server/profiles.ts';

export const dynamic = 'force-dynamic';
export const POST = (request: Request) => handleLogout(request);
