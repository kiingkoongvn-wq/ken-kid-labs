import { defineConfig } from 'vitest/config';

// Kiểm tra bản build cho Cloudflare (chạy sau `npm run cf:build`): PLT-03, PLT-04, PRF-22.
export default defineConfig({
  test: { include: ['tests/cf/**/*.test.js'], environment: 'node' },
});
