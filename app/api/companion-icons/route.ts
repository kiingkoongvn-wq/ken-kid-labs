// GET /api/companion-icons
import { handleIconList } from '@/lib/server/icons.ts';

export const dynamic = 'force-dynamic';
export const GET = (request: Request) => handleIconList(request, process.env as Record<string, string | undefined>);
