// Header bảo mật cho trang công khai qua headers() của next.config.ts (specs/security-headers.md).
import { describe, it, expect } from 'vitest';
import nextConfig from '../../next.config.ts';
import { PUBLIC_SOURCE } from '../../lib/security-headers.ts';

// Lấy bộ header Next.js áp cho trang công khai, dạng { 'tên-thường': giá trị }.
async function publicHeaders() {
  const rules = await nextConfig.headers();
  const rule = rules.find((r) => r.source === PUBLIC_SOURCE);
  expect(rule, 'thiếu luật header cho trang công khai').toBeTruthy();
  return Object.fromEntries(rule.headers.map((h) => [h.key.toLowerCase(), h.value]));
}

// Next.js dùng path-to-regexp; ở đây chỉ cần kiểm phần biểu thức chính quy trong ngoặc.
const matches = (path) => new RegExp(`^${PUBLIC_SOURCE}$`).test(path);

describe('header bảo mật trang công khai', () => {
  it('HDR-01: nosniff, chặn iframe, referrer, tắt camera/micro/vị trí', async () => {
    const h = await publicHeaders();
    expect(h['x-content-type-options']).toBe('nosniff');
    expect(h['x-frame-options']).toBe('DENY');
    expect(h['referrer-policy']).toBe('strict-origin-when-cross-origin');
    for (const f of ['camera', 'microphone', 'geolocation']) expect(h['permissions-policy']).toContain(`${f}=()`);
  });

  it('HDR-01: áp cho trang công khai, không áp cho /admin và /api', () => {
    for (const p of ['/', '/math', '/parents', '/robots.txt', '/administrator-guide', '/bo-meo']) expect(matches(p), p).toBe(true);
    for (const p of ['/bo-me', '/admin', '/api/attempts', '/api/session/login']) expect(matches(p), p).toBe(false);
  });

  it('HDR-02: CSP chặn nhúng, base, object, form lạ và không có unsafe-eval', async () => {
    const csp = (await publicHeaders())['content-security-policy'] ?? '';
    for (const d of ["frame-ancestors 'none'", "base-uri 'self'", "object-src 'none'", "form-action 'self'"]) expect(csp).toContain(d);
    expect(csp).not.toContain('unsafe-eval');
  });

  it('HDR-03: HSTS ít nhất 1 năm', async () => {
    const m = ((await publicHeaders())['strict-transport-security'] ?? '').match(/max-age=(\d+)/);
    expect(m).not.toBeNull();
    expect(Number(m[1])).toBeGreaterThanOrEqual(31536000);
  });
});
