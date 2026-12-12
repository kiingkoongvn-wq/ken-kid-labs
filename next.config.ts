import type { NextConfig } from 'next';
import { PUBLIC_SECURITY_HEADERS, PUBLIC_SOURCE } from './lib/security-headers.ts';

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Header bảo mật cho trang công khai (HDR-01..03). /admin và /api tự đặt header trong route handler.
  async headers() {
    return [{ source: PUBLIC_SOURCE, headers: PUBLIC_SECURITY_HEADERS }];
  },
};

export default nextConfig;

// Cho `next dev` dùng được biến môi trường và binding của Cloudflare (đọc từ .dev.vars).
if (process.env.NODE_ENV === 'development') {
  import('@opennextjs/cloudflare').then((m) => m.initOpenNextCloudflareForDev()).catch(() => {});
}
