// GET /api/companion-icons/<name>/<stage>
import { handleIconImage } from '@/lib/server/icons.ts';

export const dynamic = 'force-dynamic';
export const GET = async (request: Request, ctx: { params: Promise<{ name: string; stage: string }> }) => {
  const { name, stage } = await ctx.params;
  return handleIconImage(request, process.env as Record<string, string | undefined>, name, stage);
};
