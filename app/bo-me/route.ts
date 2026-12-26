// /bo-me: trang bố mẹ quản lý các con của nhà mình, lớp mỏng gọi lib/server/family-page.ts.
import { handleFamilyPageGet, handleFamilyPagePost } from '@/lib/server/family-page.ts';

export const dynamic = 'force-dynamic';
export const revalidate = 0;
export const fetchCache = 'force-no-store';

const env = () => process.env as Record<string, string | undefined>;
export const GET = (request: Request) => handleFamilyPageGet({ request, env: env() });
export const POST = (request: Request) => handleFamilyPagePost({ request, env: env() });
