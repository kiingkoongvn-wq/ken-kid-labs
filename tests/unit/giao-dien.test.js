// Cỡ khung không đổi theo thanh địa chỉ của điện thoại (specs/giao-dien.md, GDN-13; BH-21).
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';

const read = (p) => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');

describe('cỡ khung của game', () => {
  it('GDN-13: khung cảnh, cột trả lời trong globals.css không dùng dvh', () => {
    const rules = [...read('app/globals.css').matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter(([, sel]) => /\.(kl-|qvt-)/.test(sel));
    expect(rules.filter(([, sel]) => /kl-sticky|qvt-scene/.test(sel)).length).toBeGreaterThanOrEqual(3);
    for (const [, sel, body] of rules) expect(body, sel.trim()).not.toMatch(/dvh/);
  });

  it('GDN-13: component game chỉ dùng dvh cho min-h-dvh của cả trang', () => {
    for (const f of readdirSync(new URL('../../components/', import.meta.url)).filter((x) => x.endsWith('.tsx')))
      expect(read(`components/${f}`).replaceAll('min-h-dvh', ''), f).not.toMatch(/\d+dvh/);
  });
});
