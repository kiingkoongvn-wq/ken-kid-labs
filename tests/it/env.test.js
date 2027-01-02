// Đọc khóa qua một chỗ, và worker đếm đúng các đường đăng nhập (specs/api.md).
import { describe, it, expect, vi } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { secretText, rawSecret } from '../../lib/server/env.ts';
import { handleFamily } from '../../lib/server/profiles.ts';
import { handleAdminPost } from '../../lib/server/admin.ts';
import { rateLimit } from '../../worker/rate-limit.ts';
import { API } from '../helpers/api.js';
import { FAKE_ENV, mockFetch, ORIGIN, req } from '../helpers/fake.js';

const ROOT = new URL('../../', import.meta.url).pathname;

describe('đọc biến môi trường', () => {
  it('API-09: secretText bỏ xuống dòng và ký tự ẩn, giữ khoảng trắng ở giữa; rawSecret giữ nguyên', () => {
    const env = { A: ' \uFEFFmat\u200B khau\r\n' };
    expect(secretText(env, 'A')).toBe('mat khau');
    expect(rawSecret(env, 'A')).toBe(env.A);
    expect(secretText(env, 'B')).toBe('');
    expect(rawSecret(env, 'B')).toBe('');
  });

  it('API-09: không file nào khác đọc thẳng biến môi trường', () => {
    const bad = [];
    for (const dir of ['lib', 'app', 'worker', 'components'])
      for (const f of readdirSync(ROOT + dir, { recursive: true }).filter((x) => /\.tsx?$/.test(x))) {
        const path = `${dir}/${f}`;
        if (path === 'lib/server/env.ts') continue;
        for (const m of readFileSync(ROOT + path, 'utf8').matchAll(/\benv(?:\(\))?(?:\?\.|\.|\[['"]?)([A-Z][A-Z0-9_]+)|\{[^}\n]*\b([A-Z][A-Z0-9_]{3,})\b[^}\n]*\}\s*=\s*(?:process\.)?env\b/g)) {
          const name = m[1] ?? m[2];
          if (name !== 'LOGIN_LIMITER' && name !== 'NODE_ENV') bad.push(`${path}: ${name}`);
        }
      }
    expect(bad).toEqual([]);
  });

  it('API-09: mã gia đình và mật khẩu admin dán dính xuống dòng vẫn đăng nhập được; mã rỗng hay quá ngắn thì 503', async () => {
    mockFetch();
    const env = { ...FAKE_ENV, FAMILY_CODE: `${FAKE_ENV.FAMILY_CODE}\n`, ADMIN_PASSWORD: `${FAKE_ENV.ADMIN_PASSWORD}\r\n` };
    expect((await handleFamily(req('/api/session/family', { method: 'POST', body: { code: FAKE_ENV.FAMILY_CODE } }), env)).status).toBe(200);
    for (const bad of [' '.repeat(9), `12${'\n'.repeat(8)}`, `${FAKE_ENV.FAMILY_CODE.slice(0, 7)} `]) {
      const res = await handleFamily(req('/api/session/family', { method: 'POST', body: { code: bad.trim() || ' ' } }), { ...env, FAMILY_CODE: bad });
      expect(res.status, JSON.stringify(bad)).toBe(503);
    }
    const form = new Request(`${ORIGIN}/admin`, { method: 'POST', headers: { Origin: ORIGIN, 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ action: 'login', password: FAKE_ENV.ADMIN_PASSWORD }) });
    const res = await handleAdminPost({ request: form, env });
    expect(res.headers.get('Set-Cookie')).toMatch(/^kl_admin=\d/);
  });
});

describe('giới hạn đăng nhập', () => {
  it('API-02: worker đếm đúng những API khai báo login', async () => {
    for (const [key, a] of Object.entries(API)) {
      const [method, path] = key.split(' ');
      const limit = vi.fn(async () => ({ success: false }));
      const res = await rateLimit(new Request(ORIGIN + path.replace('[name]', 'Pip').replace('[stage]', '1'), { method }), { LOGIN_LIMITER: { limit } });
      expect(res?.status ?? null, key).toBe(a.login ? 429 : null);
    }
    for (const k of ['POST /admin', 'POST /bo-me', 'POST /api/session/family', 'POST /api/session/login', 'GET /api/session/google/callback']) expect(API[k].login, k).toBe(true);
  });
});
