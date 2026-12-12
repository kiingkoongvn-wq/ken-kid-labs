// Gọi Supabase REST API (PostgREST) từ phía máy chủ. Khóa bí mật chỉ dùng ở đây, không bao giờ xuống trình duyệt.
import 'server-only';

export type Env = Record<string, string | undefined>;
export type SupabaseConfig = { url: string; key: string };

export function supabaseConfig(env: Env): SupabaseConfig | null {
  // Bỏ khoảng trắng và ký tự ẩn: khóa dán từ trình duyệt hay dính xuống dòng.
  const clean = (v: unknown) => String(v || '').replace(/[\s​-‍﻿]+/g, '');
  const url = clean(env.SUPABASE_URL).replace(/\/+$/, '');
  const key = clean(env.SUPABASE_SECRET_KEY);
  return url && key ? { url, key } : null;
}

type Init = Omit<RequestInit, 'headers'> & { headers?: Record<string, string> };

export function sbFetch(cfg: SupabaseConfig, path: string, init: Init = {}) {
  const headers: Record<string, string> = { apikey: cfg.key, 'Content-Type': 'application/json', ...init.headers };
  // Khóa kiểu cũ (JWT "eyJ...") cần thêm Authorization; khóa sb_secret_ chỉ gửi qua apikey.
  if (cfg.key.startsWith('eyJ')) headers.Authorization = `Bearer ${cfg.key}`;
  return fetch(`${cfg.url}/rest/v1/${path}`, { ...init, headers });
}

// Lỗi khi gọi Supabase: route handler bắt và trả 502 với thông báo chung (PRG-09).
export class UpstreamError extends Error {
  constructor(public status: number) {
    super(`supabase ${status}`);
    this.name = 'UpstreamError';
  }
}

// Gọi và đọc JSON; lỗi thì ném UpstreamError (chỉ ghi mã trạng thái, không ghi nội dung lỗi).
export async function sbJson<T>(cfg: SupabaseConfig, path: string, init: Init = {}): Promise<T> {
  let res: Response;
  try {
    res = await sbFetch(cfg, path, init);
  } catch {
    throw new UpstreamError(0);
  }
  if (!res.ok) {
    console.error('[supabase] lỗi', res.status);
    throw new UpstreamError(res.status);
  }
  if (res.status === 204) return null as T;
  const text = await res.text();
  return (text ? JSON.parse(text) : null) as T;
}
