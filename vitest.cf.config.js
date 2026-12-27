import { defineConfig } from 'vitest/config';
import { fileURLToPath } from 'node:url';

// Kiểm tra bản build cho Cloudflare (chạy sau `npm run cf:build`): PLT-03, PLT-04, PRF-22, AUD-01.
export default defineConfig({
  resolve: { alias: { 'server-only': fileURLToPath(new URL('./tests/helpers/server-only.js', import.meta.url)) } },
  test: { include: ['tests/cf/**/*.test.js'], environment: 'node' },
});
