// /admin: trang quản lý hồ sơ cho bố mẹ, lớp mỏng gọi lib/server/admin.ts.
import { handleAdminGet, handleAdminPost } from '@/lib/server/admin.ts';

export const dynamic = 'force-dynamic';
export const revalidate = 0;
export const fetchCache = 'force-no-store';

const env = () => process.env as Record<string, string | undefined>;
export const GET = (request: Request) => handleAdminGet({ request, env: env() });
export const POST = (request: Request) => handleAdminPost({ request, env: env() });
