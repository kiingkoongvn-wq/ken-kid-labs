// GET /api/reviews
import { handleReviews } from '@/lib/server/progress.ts';

export const dynamic = 'force-dynamic';
export const GET = (request: Request) => handleReviews(request, process.env as Record<string, string | undefined>);
