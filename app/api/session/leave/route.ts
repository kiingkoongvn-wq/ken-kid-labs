// POST /api/session/leave: đăng xuất Google, xóa mọi phiên trên máy này.
import { handleLeave } from '@/lib/server/profiles.ts';

export const dynamic = 'force-dynamic';
export const POST = (request: Request) => handleLeave(request);
