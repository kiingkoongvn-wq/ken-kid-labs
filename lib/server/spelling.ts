// Tiến độ Quái Vật Tiếng Việt trên máy chủ (QVT-26): GET bản đã lưu, PUT bản mới (làm sạch rồi gộp với bản cũ).
// Mã hồ sơ luôn lấy từ cookie đã ký, không bao giờ từ body. Dữ liệu được làm sạch bằng cleanProgress trước khi ghi và khi đọc.
import 'server-only';
import { supabaseConfig, sbJson, type Env, type SupabaseConfig } from './supabase.ts';
import { json, fail, isCrossSite, readLimited } from './http.ts';
import { readKid } from './session.ts';
import { cleanProgress, mergeProgress, type Progress } from '../game/spelling.ts';

export const MAX_PROGRESS = 8000; // ký tự JSON của progress, khớp ràng buộc bảng kid_spelling

const upstream = () => fail(502, 'Tạm thời chưa lưu được. Tiến độ vẫn còn trên máy của bé.');

async function readSaved(cfg: SupabaseConfig, profileId: string): Promise<Progress | null> {
  const rows = await sbJson<{ progress: unknown }[]>(cfg, `kid_spelling?profile_id=eq.${profileId}&select=progress&limit=1`);
  return rows && rows.length > 0 ? cleanProgress(rows[0]?.progress) : null;
}

// GET /api/spelling
export async function handleSpellingGet(request: Request, env: Env) {
  const profileId = await readKid(request, env);
  if (!profileId) return fail(401, 'Chưa đăng nhập.');
  const cfg = supabaseConfig(env);
  if (!cfg) return fail(503, 'Kids Lab chưa được cấu hình xong.');
  try {
    return json(200, { progress: await readSaved(cfg, profileId) });
  } catch {
    return upstream();
  }
}

// Body phải đúng { progress: object } và progress dưới MAX_PROGRESS ký tự; sai thì null (→ 400).
async function readBody(request: Request): Promise<Record<string, unknown> | null> {
  const raw = await readLimited(request, MAX_PROGRESS + 64);
  if (raw === null) return null;
  try {
    const v = JSON.parse(raw) as unknown;
    if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
    const keys = Object.keys(v);
    if (keys.length !== 1 || keys[0] !== 'progress') return null;
    const p = (v as { progress: unknown }).progress;
    if (!p || typeof p !== 'object' || Array.isArray(p)) return null;
    if (JSON.stringify(p).length > MAX_PROGRESS) return null;
    return p as Record<string, unknown>;
  } catch {
    return null;
  }
}

// PUT /api/spelling { progress }
export async function handleSpellingPut(request: Request, env: Env) {
  if (isCrossSite(request)) return fail(403, 'Không hợp lệ.');
  const profileId = await readKid(request, env);
  if (!profileId) return fail(401, 'Chưa đăng nhập.');
  const cfg = supabaseConfig(env);
  if (!cfg) return fail(503, 'Kids Lab chưa được cấu hình xong.');
  const body = await readBody(request);
  if (!body) return fail(400, 'Dữ liệu không hợp lệ.');
  try {
    const saved = await readSaved(cfg, profileId);
    const progress = mergeProgress(cleanProgress(body), saved);
    await sbJson(cfg, 'kid_spelling?on_conflict=profile_id', {
      method: 'POST',
      headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify([{ profile_id: profileId, progress }]),
    });
    return json(200, { progress });
  } catch {
    return upstream();
  }
}
