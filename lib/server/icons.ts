// ICO-09, ICO-10: hai API cho game (danh sách icon, ảnh một ô) và các hàm dùng chung với trang /admin.
import 'server-only';
import { supabaseConfig, sbJson, type Env } from './supabase.ts';
import { json, fail } from './http.ts';
import { readHome } from './session.ts';
import { isName, isStage, NAMES } from '../game/companions.ts';
import { nameMap } from '../game/companion-icons.ts';
import { ICON_MIMES } from './icon-image.ts';

export { NAMES };
export const parseSlot = (name: unknown, stage: unknown) => {
  const st = typeof stage === 'string' && /^[123]$/.test(stage) ? Number(stage) : null;
  return isName(name) && st !== null && isStage(st) ? { name, stage: st } : null;
};

type MetaRow = { name?: unknown; stage?: unknown; updated_at?: unknown };
// Dòng metadata hợp lệ -> { name, stage, v }; sai nhân vật, dạng hay ngày thì null.
export function metaOf(r: MetaRow | null | undefined) {
  if (!r || !isName(r.name) || !isStage(r.stage) || typeof r.updated_at !== 'string') return null;
  const v = Date.parse(r.updated_at);
  return Number.isSafeInteger(v) && v > 0 ? { name: r.name, stage: r.stage, v } : null;
}
export async function listMeta(env: Env) {
  const cfg = supabaseConfig(env);
  if (!cfg) throw new Error('chưa cấu hình');
  const rows = await sbJson<MetaRow[]>(cfg, 'companion_icons?select=name,stage,updated_at&limit=12');
  return (Array.isArray(rows) ? rows : []).map(metaOf).filter((x): x is NonNullable<ReturnType<typeof metaOf>> => x !== null);
}

// Tên tự đặt (ICO-16): bảng tra "Tên/dạng" -> tên; dòng sai bị bỏ.
export async function listNames(env: Env) {
  const cfg = supabaseConfig(env);
  if (!cfg) throw new Error('chưa cấu hình');
  return nameMap({ names: await sbJson(cfg, 'companion_names?select=name,stage,label&limit=12') });
}

const upstream = () => fail(502, 'Tạm thời không kết nối được. Thử lại sau nhé.');
const BASE64 = /^[A-Za-z0-9+/]+={0,2}$/;

// GET /api/companion-icons
export async function handleIconList(request: Request, env: Env) {
  if (!(await readHome(request, env))) return fail(401, 'Cần đăng nhập Google hoặc mã gia đình.');
  try {
    const [icons, labels] = await Promise.all([listMeta(env), listNames(env).catch(() => ({}))]);
    const names = Object.entries(labels).map(([slot, label]) => {
      const [name, stage] = slot.split('/');
      return { name, stage: Number(stage), label };
    });
    return json(200, { icons, names });
  } catch {
    return upstream();
  }
}

const NOT_FOUND = () => new Response(null, { status: 404, headers: { 'Cache-Control': 'no-store' } });

// GET /api/companion-icons/<name>/<stage>
export async function handleIconImage(request: Request, env: Env, name: string, stage: string) {
  if (!(await readHome(request, env))) return fail(401, 'Cần đăng nhập Google hoặc mã gia đình.');
  const slot = parseSlot(name, stage);
  if (!slot) return NOT_FOUND();
  const cfg = supabaseConfig(env);
  if (!cfg) return upstream();
  try {
    const rows = await sbJson<{ mime?: unknown; data?: unknown }[]>(cfg, `companion_icons?select=mime,data&name=eq.${slot.name}&stage=eq.${slot.stage}&limit=1`);
    const row = Array.isArray(rows) ? rows[0] : null;
    if (!row || typeof row.mime !== 'string' || typeof row.data !== 'string') return NOT_FOUND();
    const mime = (ICON_MIMES as readonly string[]).find((m) => m === row.mime);
    if (!mime || row.data.length > 300000 || row.data.length % 4 !== 0 || !BASE64.test(row.data)) return NOT_FOUND();
    const bytes = Uint8Array.from(atob(row.data), (c) => c.charCodeAt(0));
    return new Response(bytes, {
      status: 200,
      headers: {
        'Content-Type': mime,
        'X-Content-Type-Options': 'nosniff',
        'Content-Security-Policy': "default-src 'none'; sandbox",
        'Cache-Control': 'private, max-age=3600',
      },
    });
  } catch {
    return upstream();
  }
}
