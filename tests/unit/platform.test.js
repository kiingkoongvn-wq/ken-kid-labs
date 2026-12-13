// Cấu hình build và deploy (Next.js + OpenNext trên Cloudflare Workers).
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');
// wrangler.jsonc cho phép chú thích // và /* */: bỏ đi trước khi đọc JSON.
const jsonc = (t) => JSON.parse(t.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/,(\s*[}\]])/g, '$1'));

describe('build', () => {
  it('PLT-01: build và cf:build chạy unit test trước', () => {
    const { scripts } = JSON.parse(read('package.json'));
    expect(scripts.build).toMatch(/^vitest run && next build$/);
    expect(scripts['cf:build']).toMatch(/^vitest run && opennextjs-cloudflare build/);
    expect(scripts.deploy).toMatch(/^npm run cf:build && /);
  });
});

describe('wrangler.jsonc', () => {
  const cfg = jsonc(read('wrangler.jsonc'));

  it('PLT-02: main là worker/index.ts, bật nodejs_compat, file tĩnh từ .open-next/assets', () => {
    expect(cfg.main).toBe('worker/index.ts');
    expect(cfg.compatibility_flags).toContain('nodejs_compat');
    expect(cfg.assets.directory).toBe('.open-next/assets');
    expect(cfg.assets.binding).toBe('ASSETS');
  });

  it('PLT-02: không có khóa bí mật trong wrangler.jsonc', () => {
    // Chỉ xét cấu hình thật (bỏ chú thích, vì chú thích có nhắc tên biến để hướng dẫn).
    expect(JSON.stringify(cfg)).not.toMatch(/SUPABASE_SECRET_KEY|ADMIN_PASSWORD|sb_secret_|eyJ/);
    expect(Object.keys(cfg.vars || {})).toEqual([]);
  });

  it('PLT-02: worker/index.ts bọc handler do OpenNext tạo ra', () => {
    const w = read('worker/index.ts');
    expect(w).toContain("from '../.open-next/worker.js'");
    expect(w).toMatch(/createWorker\(/);
  });
});

describe('CI', () => {
  it('PLT-05: CI chạy unit test, build, cf:build và kiểm bản build Cloudflare; Playwright chạy trên bản build Next.js', () => {
    const ci = read('.github/workflows/ci.yml');
    const order = ['npm ci', 'npm run build', 'npm run cf:build', 'npm run test:cf'].map((c) => ci.indexOf(`run: ${c}`));
    expect(order.every((i) => i > 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    // Job Playwright (PFL-08): cài thư viện, build Next.js, rồi mới chạy test giao diện.
    const e2e = ci.slice(ci.indexOf('\n  e2e:'));
    const e2eOrder = ['run: npm ci', 'run: npx next build', 'run: npm run test:e2e'].map((c) => e2e.indexOf(c));
    expect(e2eOrder.every((i) => i > 0)).toBe(true);
    expect([...e2eOrder].sort((a, b) => a - b)).toEqual(e2eOrder);
    expect(ci).toMatch(/pull_request:/);
  });
});
