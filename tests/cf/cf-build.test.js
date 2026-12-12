// Chạy sau `npm run cf:build` (CI làm sẵn): kiểm bản build thật cho Cloudflare Workers.
import { describe, it, expect } from 'vitest';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';

const ROOT = new URL('../../', import.meta.url).pathname;
const walk = (dir) => readdirSync(dir).flatMap((f) => (statSync(join(dir, f)).isDirectory() ? walk(join(dir, f)) : [join(dir, f)]));

describe('bản build Cloudflare', () => {
  it('PLT-03: .open-next/assets không chứa trang HTML (mọi lượt xem đi qua worker)', () => {
    const dir = join(ROOT, '.open-next/assets');
    expect(existsSync(dir), 'chưa chạy npm run cf:build').toBe(true);
    const files = walk(dir);
    expect(files.some((f) => f.includes('/_next/static/'))).toBe(true);
    expect(files.filter((f) => f.endsWith('.html'))).toEqual([]);
  });

  it('PLT-04: worker đóng gói (gzip) nhỏ hơn 3 MiB', () => {
    const dir = join(ROOT, '.wrangler/dry-run');
    expect(existsSync(dir), 'chưa chạy npm run cf:build').toBe(true);
    const bytes = walk(dir)
      .filter((f) => /\.(m?js|wasm)$/.test(f))
      .reduce((n, f) => n + gzipSync(readFileSync(f)).length, 0);
    console.log(`Worker gzip: ${(bytes / 1024 / 1024).toFixed(2)} MiB`);
    expect(bytes).toBeGreaterThan(0);
    expect(bytes).toBeLessThan(3 * 1024 * 1024);
  });
});
