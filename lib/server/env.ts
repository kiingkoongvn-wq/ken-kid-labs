// Chỗ duy nhất đọc biến môi trường ở máy chủ (specs/api.md, API-09).
import 'server-only';

export type Env = Record<string, string | undefined>;

// Khóa dán từ trình duyệt hay dính xuống dòng hoặc ký tự ẩn (BH-32).
export const secretText = (env: Env, name: string) => String(env[name] ?? '').replace(/[\u200b-\u200d\ufeff]/g, '').trim();

// Giữ nguyên từng ký tự. Chỉ cho SESSION_SECRET: dấu nhận chủ nhà (GGL-24) tính từ nó, đổi một ký tự là các nhà mất liên kết.
export const rawSecret = (env: Env, name: string) => String(env[name] ?? '');
