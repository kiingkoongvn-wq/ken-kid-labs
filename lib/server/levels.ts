// GET /api/levels (MHA-05): tầng từng chủ đề khoa học của bé trong cookie, tính từ kết quả đã ghi. Chỉ đọc, chỉ trả số tầng.
import 'server-only';
import { supabaseConfig, sbJson, type Env } from './supabase.ts';
import { json, fail } from './http.ts';
import { readKid } from './session.ts';
import { scienceLevels } from '../game/levels.ts';

const ROW_LIMIT = 1000;

export async function handleLevels(request: Request, env: Env) {
  const profileId = await readKid(request, env);
  if (!profileId) return fail(401, 'Chưa đăng nhập.');
  const cfg = supabaseConfig(env);
  if (!cfg) return fail(503, 'Kids Lab chưa được cấu hình xong.');
  try {
    const rows = await sbJson<unknown>(
      cfg,
      `kid_attempts?select=skill,tier,correct,hint_used&profile_id=eq.${profileId}&game=eq.science&order=created_at.desc,id.desc&limit=${ROW_LIMIT}`,
    );
    return json(200, { science: scienceLevels(rows) });
  } catch {
    return fail(502, 'Tạm thời chưa đọc được tầng.');
  }
}
