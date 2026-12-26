// GET, PUT /api/save (SAV-07)
import { handleSaveGet, handleSavePut } from '@/lib/server/save.ts';

export const dynamic = 'force-dynamic';
export const GET = (request: Request) => handleSaveGet(request, process.env as Record<string, string | undefined>);
export const PUT = (request: Request) => handleSavePut(request, process.env as Record<string, string | undefined>);
