// Dùng chung cho e2e: chặn mọi request ra ngoài và ghi lại để kiểm BLOG-18, SEC-05; ghi lỗi console cho BLOG-10.
import { test as base, expect } from '@playwright/test';

export const test = base.extend({
  external: async ({ page }, use) => {
    const calls = [];
    await page.route(/^https?:\/\/(?!127\.0\.0\.1[:/])/, (route) => {
      calls.push(route.request().url());
      return route.abort();
    });
    await use(calls);
  },
  consoleErrors: async ({ page }, use) => {
    const errors = [];
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    page.on('pageerror', (e) => errors.push(String(e)));
    await use(errors);
  },
});
export { expect };
