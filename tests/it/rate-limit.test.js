// PRF-14: giới hạn số lần đăng nhập theo IP ở worker.
import { describe, it, expect, vi } from 'vitest';
import { rateLimit } from '../../worker/rate-limit.ts';
import { createWorker } from '../../worker/app.ts';

const post = (path, ip = '198.51.100.7') => new Request(`https://kids.example.test${path}`, { method: 'POST', headers: { 'CF-Connecting-IP': ip } });
const limiter = (success) => ({ limit: vi.fn(async () => ({ success })) });

describe('giới hạn số lần', () => {
  it('PRF-14: các đường đăng nhập dùng LOGIN_LIMITER theo IP; vượt thì 429', async () => {
    for (const path of ['/api/session/family', '/api/session/login', '/admin', '/bo-me']) {
      const LOGIN_LIMITER = limiter(false);
      const res = await rateLimit(post(path), { LOGIN_LIMITER });
      expect(res?.status, path).toBe(429);
      expect(LOGIN_LIMITER.limit).toHaveBeenCalledWith({ key: 'login:198.51.100.7' });
    }
    expect(await rateLimit(post('/api/session/login'), { LOGIN_LIMITER: limiter(true) })).toBeNull();
  });

  it('PRF-14: đường khác và GET không bị giới hạn', async () => {
    const LOGIN_LIMITER = limiter(false);
    expect(await rateLimit(post('/api/attempts'), { LOGIN_LIMITER })).toBeNull();
    expect(await rateLimit(new Request('https://kids.example.test/admin'), { LOGIN_LIMITER })).toBeNull();
    expect(LOGIN_LIMITER.limit).not.toHaveBeenCalled();
  });

  it('PRF-14: limiter lỗi thì chặn đăng nhập (503)', async () => {
    const LOGIN_LIMITER = { limit: vi.fn(async () => { throw new Error('down'); }) };
    expect((await rateLimit(post('/api/session/login'), { LOGIN_LIMITER }))?.status).toBe(503);
  });

  it('PRF-14: worker trả 429 trước khi tới Next.js', async () => {
    const next = { fetch: vi.fn(async () => new Response('ok')) };
    const worker = createWorker(next);
    const res = await worker.fetch(post('/api/session/login'), { LOGIN_LIMITER: limiter(false) }, { waitUntil() {} });
    expect(res.status).toBe(429);
    expect(next.fetch).not.toHaveBeenCalled();
    const ok = await worker.fetch(new Request('https://kids.example.test/'), { LOGIN_LIMITER: limiter(false) }, { waitUntil() {} });
    expect(await ok.text()).toBe('ok');
  });

  it('PRF-21: đường dẫn mã hóa hay thừa dấu / vẫn bị đếm', async () => {
    for (const path of ['/%61dmin', '/%2561dmin', '/%252561dmin', '/admin/', '//admin', '/%2Fadmin', '/x%2f..%2fadmin', '/admin%2F', '/api/%73ession/family', '/api/session/%6Cogin', '/api%2Fsession/login',
      '/_next/data/abc/admin.json', '/_next/d%61ta/abc/%61dmin.json', '/_next/data/abc/api/session/login.json', '//_next/data/abc/api/session/family.json']) {
      expect((await rateLimit(post(path), { LOGIN_LIMITER: limiter(false) }))?.status, path).toBe(429);
    }
  });

  it('PRF-21: đường dẫn mã hóa sai không làm worker lỗi; đường khác vẫn đi tiếp', async () => {
    for (const path of ['/%', '/%E0%A4%A', '/%61dminx', '/b%C3%A9']) expect(await rateLimit(post(path), { LOGIN_LIMITER: limiter(false) }), path).toBeNull();
  });
});
