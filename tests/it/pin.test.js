// PRF-09: băm PIN bằng PBKDF2-SHA-256.
import { describe, it, expect } from 'vitest';
import { hashPin, verifyPin } from '../../lib/server/pin.ts';

describe('băm PIN', () => {
  it('PRF-09: PBKDF2 100000 vòng, salt 16 byte, không chứa PIN', async () => {
    const h = await hashPin('482913');
    const [alg, iter, salt, hash] = h.split('$');
    expect(alg).toBe('pbkdf2-sha256');
    expect(iter).toBe('100000');
    expect(Buffer.from(salt, 'base64url')).toHaveLength(16);
    expect(Buffer.from(hash, 'base64url')).toHaveLength(32);
    expect(h).not.toContain('482913');
  });

  it('PRF-09: cùng PIN băm hai lần ra khác nhau; kiểm đúng sai', async () => {
    const [a, b] = await Promise.all([hashPin('1234'), hashPin('1234')]);
    expect(a).not.toBe(b);
    expect(await verifyPin('1234', a)).toBe(true);
    expect(await verifyPin('1235', a)).toBe(false);
    expect(await verifyPin('1234', 'hỏng')).toBe(false);
    expect(await verifyPin('1234', '')).toBe(false);
  });
});
