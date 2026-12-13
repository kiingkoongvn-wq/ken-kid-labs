// ICO-11, ICO-12: địa chỉ ảnh icon nhân vật do bố mẹ tải lên. Logic thuần, không đụng DOM hay mạng.
import { isName, isStage, type Name, type Stage } from './companions.ts';

export const ICON_API = '/api/companion-icons';
export const iconUrl = (name: Name, stage: Stage, v: number) => `${ICON_API}/${name}/${stage}?v=${v}`;

const ICON_RE = /^\/api\/companion-icons\/(Aquo|Fuwa|Mebu|Pip)\/([123])\?v=([1-9][0-9]{0,15})$/;

// Chỉ nhận đúng dạng /api/companion-icons/<Tên>/<dạng>?v=<số> và đúng nhân vật, dạng đang hiện; còn lại là null.
export function safeIcon(icon: unknown, name: unknown, stage: unknown): string | null {
  if (typeof icon !== 'string' || !isName(name) || !isStage(stage)) return null;
  const m = ICON_RE.exec(icon);
  return m && m[1] === name && Number(m[2]) === stage ? icon : null;
}

// Dữ liệu từ GET /api/companion-icons -> bảng tra "Tên/dạng" -> địa chỉ ảnh. Sai dạng thì bỏ qua từng phần tử.
export function iconMap(data: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  const list = data && typeof data === 'object' ? (data as { icons?: unknown }).icons : null;
  if (!Array.isArray(list)) return out;
  for (const it of list) {
    if (!it || typeof it !== 'object') continue;
    const { name, stage, v } = it as Record<string, unknown>;
    if (isName(name) && isStage(stage) && typeof v === 'number' && Number.isSafeInteger(v) && v > 0) out[`${name}/${stage}`] = iconUrl(name, stage, v);
  }
  return out;
}
