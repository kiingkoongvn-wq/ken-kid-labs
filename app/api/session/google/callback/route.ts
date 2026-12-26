// GET /api/session/google/callback: Google đưa bố mẹ quay về đây.
import { handleGoogleCallback } from '@/lib/server/google.ts';

export const dynamic = 'force-dynamic';
export const GET = (request: Request) => handleGoogleCallback(request, process.env as Record<string, string | undefined>);
