// Băm PIN bằng PBKDF2-SHA-256 (PRF-09). Chuỗi lưu: pbkdf2-sha256$<vòng>$<salt>$<hash> (base64url).
import 'server-only';
import { b64url, fromB64url, bytesEqual } from './crypto.ts';

export const PIN_ITERATIONS = 100000;
export const PIN_RE = /^\d{4,6}$/;

async function derive(pin: string, salt: Uint8Array<ArrayBuffer>, iterations: number) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, key, 256));
}

export async function hashPin(pin: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const hash = await derive(pin, salt, PIN_ITERATIONS);
  return `pbkdf2-sha256$${PIN_ITERATIONS}$${b64url(salt)}$${b64url(hash)}`;
}

export async function verifyPin(pin: string, stored: string): Promise<boolean> {
  const parts = String(stored || '').split('$');
  if (parts.length !== 4 || parts[0] !== 'pbkdf2-sha256' || parts[1] !== String(PIN_ITERATIONS)) return false;
  const salt = fromB64url(parts[2]);
  const expected = fromB64url(parts[3]);
  if (!salt || salt.length !== 16 || !expected || expected.length !== 32) return false;
  return bytesEqual(await derive(pin, salt, PIN_ITERATIONS), expected);
}
