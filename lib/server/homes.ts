// Danh sách nhà được đăng nhập bằng Google (GGL-01, GGL-02) và việc đối chiếu email mà không lưu email (GGL-07, GGL-18).
import 'server-only';
import { hmac } from './crypto.ts';
import { sbJson, supabaseConfig, UpstreamError, type Env, type SupabaseConfig } from './supabase.ts';

export const FAMILY_HOME = 1; // nhà của mã gia đình (GGL-09)
export const MAX_HOME = 99; // nhà khai tay trong GOOGLE_HOMES hay /admin
export const AUTO_FROM = 100; // nhà tự tạo khi mở đăng ký (GGL-23)
export const MAX_AUTO = 500; // trần số nhà tự tạo (GGL-25)

export const parseHome = (v: unknown): number | null => (/^[1-9]\d{0,4}$/.test(String(v ?? '')) && Number(v) <= 32767 ? Number(v) : null);

// Mở cho mọi Gmail, trừ khi đặt Secret GOOGLE_OPEN=0.
export const openSignup = (env: Env) => !['0', 'false', 'off', 'no'].includes(String(env.GOOGLE_OPEN ?? '').trim().toLowerCase());

// Gmail coi a.b@gmail.com và ab@gmail.com là một hộp thư.
export function normalEmail(email: string) {
  const e = email.trim().toLowerCase();
  const [name, host] = e.split('@');
  return host === 'gmail.com' ? `${name.replace(/\./g, '')}@gmail.com` : e;
}

const EMAIL_RE = /^[^\s@,;:]+@[^\s@,;:]+\.[^\s@,;:]+$/;

// GOOGLE_HOMES: mỗi dòng "số nhà: email, email". Trả về email → số nhà; email nằm ở hai nhà thì bỏ hẳn.
export function parseHomes(env: Env): Map<string, number> {
  const out = new Map<string, number>();
  const clash = new Set<string>();
  // Bỏ ký tự ẩn hay dính khi dán từ trình duyệt.
  const text = String(env.GOOGLE_HOMES || '').replace(/[\u200b-\u200d\ufeff]/g, '');
  for (const line of text.split(/[\r\n;]+/)) {
    const at = line.indexOf(':');
    const home = at < 0 ? null : parseHome(line.slice(0, at).trim());
    if (!home || home > MAX_HOME) continue;
    for (const raw of line.slice(at + 1).split(/[\s,]+/)) {
      if (!EMAIL_RE.test(raw)) continue;
      const email = normalEmail(raw);
      if (out.has(email) && out.get(email) !== home) clash.add(email);
      out.set(email, home);
    }
  }
  for (const email of clash) out.delete(email);
  return out;
}

// Mã dán từ trang của Google hay dính xuống dòng, khoảng trắng hoặc ký tự ẩn (GGL-31).
const pasted = (v: unknown) => String(v ?? '').replace(/[\s\u200b-\u200d\ufeff]+/g, '');
export const googleKeys = (env: Env) => ({ id: pasted(env.GOOGLE_CLIENT_ID), secret: pasted(env.GOOGLE_CLIENT_SECRET) });

export const googleReady = (env: Env) => Boolean(googleKeys(env).id && googleKeys(env).secret && (openSignup(env) || parseHomes(env).size));

// Dấu đối chiếu của một email trong một nhà: tính bằng khóa bí mật, không suy ngược ra email được.
export const homeTag = (secret: string, home: number, email: string) => hmac(secret, `home-tag:${home}:${email}`);

// Dấu nhận ra chủ của một nhà tự tạo; lưu trong kid_homes.owner_tag thay cho email (GGL-24).
export const ownerTag = (secret: string, email: string) => hmac(secret, `home-owner:${email}`);

const findOwner = async (cfg: SupabaseConfig, tag: string) =>
  (await sbJson<{ home: number }[]>(cfg, `kid_homes?owner_tag=eq.${encodeURIComponent(tag)}&select=home`))?.[0]?.home;

// Nhà của một email chưa khai: có rồi thì trả lại, chưa thì tạo mới. null là đã đủ số nhà (GGL-23, GGL-25).
export async function ownHome(cfg: SupabaseConfig, tag: string): Promise<number | null> {
  for (let i = 0; i < 3; i++) {
    const mine = await findOwner(cfg, tag);
    if (mine) return mine;
    const used = (await sbJson<{ home: number }[]>(cfg, `kid_homes?home=gte.${AUTO_FROM}&select=home&order=home.asc&limit=${MAX_AUTO}`)) ?? [];
    if (used.length >= MAX_AUTO) return null;
    // Số trống nhỏ nhất: số của nhà đã xóa được dùng lại, nên xóa rồi đăng ký mãi không làm cạn số (GGL-25).
    const taken = new Set(used.map((r) => r.home));
    let next = AUTO_FROM;
    while (taken.has(next)) next++;
    try {
      await sbJson(cfg, 'kid_homes', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ home: next, owner_tag: tag }) });
      return next;
    } catch (e) {
      // 409: người khác vừa lấy số này (hoặc cùng email gửi hai lượt), đọc lại.
      if (!(e instanceof UpstreamError && e.status === 409)) throw e;
    }
  }
  throw new UpstreamError(409);
}

// Phiên của một máy còn được vào nhà này không: nhà khai tay so với danh sách, nhà tự tạo so với cơ sở dữ liệu (GGL-07, GGL-26).
export async function tagAllowed(env: Env, secret: string, home: number, tag: string) {
  if (!googleReady(env)) return false;
  if (home >= AUTO_FROM) {
    const cfg = supabaseConfig(env);
    if (!cfg || !openSignup(env)) return false;
    try {
      return (await findOwner(cfg, tag)) === home;
    } catch {
      return false;
    }
  }
  for (const [email, h] of parseHomes(env)) if (h === home && (await homeTag(secret, home, email)) === tag) return true;
  return false;
}
