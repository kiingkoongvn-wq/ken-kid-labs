import { defineConfig } from 'vitest/config';
import { fileURLToPath } from 'node:url';

// Unit test: logic thuần, route handler và worker (chạy trên Node, fetch được giả lập).
export default defineConfig({
  resolve: {
    alias: {
      '@/': fileURLToPath(new URL('./', import.meta.url)),
      'server-only': fileURLToPath(new URL('./tests/helpers/server-only.js', import.meta.url)),
    },
  },
  test: {
    include: ['tests/unit/**/*.test.{js,ts}', 'tests/it/**/*.test.{js,ts}'], // UT rồi IT (HTH-01)
    environment: 'node',
    restoreMocks: true,
  },
});
