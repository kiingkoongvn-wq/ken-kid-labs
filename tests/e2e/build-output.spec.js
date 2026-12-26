// SEC-04, SEC-08, HDR-06: bản build gửi xuống trình duyệt không chứa khóa hay code máy chủ; header bảo mật thật.
import { test, expect } from '@playwright/test';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const NEXT = new URL('../../.next/', import.meta.url).pathname;
const walk = (dir) => (existsSync(dir) ? readdirSync(dir).flatMap((f) => (statSync(join(dir, f)).isDirectory() ? walk(join(dir, f)) : [join(dir, f)])) : []);
const browserFiles = () => [
  ...walk(join(NEXT, 'static')).filter((f) => /\.(js|css|json|txt|map)$/.test(f)),
  ...walk(join(NEXT, 'server/app')).filter((f) => /\.(html|rsc)$/.test(f)),
];

test('SEC-04: file gửi xuống trình duyệt không chứa khóa bí mật hay tên biến bí mật', async ({}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'chỉ cần chạy một lần');
  const files = browserFiles();
  expect(files.filter((f) => f.endsWith('.html')).length).toBeGreaterThan(0);
  const bad = [/SUPABASE_SECRET_KEY/, /ADMIN_PASSWORD/, /SESSION_SECRET/, /FAMILY_CODE/, /GOOGLE_(CLIENT|HOMES)/, /service_role/, /sb_secret_/, /eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}/];
  const hits = files.flatMap((f) => bad.filter((re) => re.test(readFileSync(f, 'utf8'))).map((re) => `${f}: ${re}`));
  expect(hits).toEqual([]);
});

test('SEC-08: code máy chủ không bị đóng gói vào .next/static', async ({}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'chỉ cần chạy một lần');
  const files = walk(join(NEXT, 'static')).filter((f) => f.endsWith('.js'));
  expect(files.length).toBeGreaterThan(0);
  const hits = files.flatMap((f) => ['kl_admin', 'pin_hash', '/rest/v1/', 'pbkdf2'].filter((s) => readFileSync(f, 'utf8').includes(s)).map((s) => `${f}: ${s}`));
  expect(hits).toEqual([]);
});

test('HDR-06: trang trả đủ header bảo mật, /admin giữ CSP riêng, /api không cache', async ({ request }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'chỉ cần chạy một lần');
  for (const path of ['/', '/math', '/parents']) {
    const h = (await request.get(path)).headers();
    expect(h['x-content-type-options'], path).toBe('nosniff');
    expect(h['x-frame-options'], path).toBe('DENY');
    expect(h['referrer-policy'], path).toBe('strict-origin-when-cross-origin');
    expect(h['permissions-policy'], path).toContain('microphone=()');
    expect(h['strict-transport-security'], path).toMatch(/max-age=31536000/);
    expect(h['content-security-policy'], path).toContain("frame-ancestors 'none'");
  }
  const admin = (await request.get('/admin')).headers();
  expect(admin['content-security-policy']).toMatch(/^default-src 'none'/);
  const api = (await request.get('/api/me')).headers();
  expect(api['cache-control']).toBe('no-store');
});
