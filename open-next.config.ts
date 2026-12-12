import { defineCloudflareConfig } from '@opennextjs/cloudflare';

// Trang được dựng sẵn lúc build; không cần R2/KV cho cache vì Kids Lab không dùng ISR.
export default defineCloudflareConfig({});
