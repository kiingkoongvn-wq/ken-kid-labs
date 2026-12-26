// ICO-11, ICO-12: địa chỉ ảnh icon nhân vật do bố mẹ tải lên. Logic thuần, không đụng DOM hay mạng.
import { isName, isStage, stageName, type Name, type Stage } from './companions.ts';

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

export const MAX_LABEL = 20;
// Ký tự điều khiển, ký tự ẩn và ký tự đảo chiều chữ; ký tự trông như trống; riêng U+200D và U+FE0F được phép vì emoji cần.
const HIDDEN = /[\p{Cc}\p{Cs}\u00ad\u034f\u061c\u115f\u1160\u17b4\u17b5\u180b-\u180f\u200b\u200c\u200e\u200f\u2028-\u202e\u2060-\u206f\u2800\u3164\ufeff\uffa0\u{e0000}-\u{e0fff}]/u;
const VISIBLE = /[\p{L}\p{N}\p{P}\p{S}]/u;

// Tên tự đặt (ICO-15): gọn khoảng trắng, NFC, 1–20 ký tự; không hợp lệ thì null.
export function cleanLabel(label: unknown): string | null {
  if (typeof label !== 'string' || HIDDEN.test(label)) return null;
  const s = label.normalize('NFC').trim().replace(/\s+/g, ' ');
  return VISIBLE.test(s) && [...s].length <= MAX_LABEL ? s : null;
}

// Phần names của GET /api/companion-icons -> bảng tra "Tên/dạng" -> tên đã đặt. Sai dạng thì bỏ qua từng phần tử.
export function nameMap(data: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  const list = data && typeof data === 'object' ? (data as { names?: unknown }).names : null;
  if (!Array.isArray(list)) return out;
  for (const it of list) {
    if (!it || typeof it !== 'object') continue;
    const { name, stage, label } = it as Record<string, unknown>;
    const s = cleanLabel(label);
    if (isName(name) && isStage(stage) && s) out[`${name}/${stage}`] = s;
  }
  return out;
}

export const displayName = (names: Record<string, string>, name: Name, stage: Stage) => names[`${name}/${stage}`] ?? stageName(name, stage);
