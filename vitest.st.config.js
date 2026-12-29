import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

// Test hệ thống (ST): server thật, cơ sở dữ liệu thật trong Docker, hồ sơ giả (specs/test-he-thong.md). Chạy bằng npm run test:st.
export default defineConfig({
  resolve: { alias: { 'server-only': fileURLToPath(new URL('./tests/helpers/server-only.js', import.meta.url)) } },
  test: { include: ['tests/st/**/*.test.js'], environment: 'node', globalSetup: ['tests/st/setup.js'], fileParallelism: false, testTimeout: 30_000, hookTimeout: 60_000 },
});
