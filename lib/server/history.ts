// GET /api/history (SAV-15): các trò đã chơi theo ngày, trận Brain Battle gần nhất và kỷ lục của bé trong cookie. Chỉ đọc.
import 'server-only';
import { supabaseConfig, sbJson, type Env, type SupabaseConfig } from './supabase.ts';
import { json, fail } from './http.ts';
import { readKid } from './session.ts';
import { logAccess, type Later } from './access-log.ts';
import { readSave } from './save.ts';
import { loadBattles } from './battles.ts';
import { cleanSave } from '../game/save.ts';
import { battleWeakSpots, playsByDay, recordsOf, type WeakSpot } from '../game/history.ts';
import { ROW_LIMIT, windowStartIso } from '../game/stats.ts';
import { skillWindowStart } from '../game/skills.ts';

export async function handleHistory(request: Request, env: Env, later?: Later) {
  const id = await readKid(request, env);
  if (!id) return fail(401, 'Chưa đăng nhập.');
  const cfg = supabaseConfig(env);
  if (!cfg) return fail(503, 'Kids Lab chưa được cấu hình xong.');
  const now = new Date();
  try {
    const [rows, battles, saved] = await Promise.all([
      sbJson<unknown>(cfg, `kid_attempts?select=game,correct,created_at&profile_id=eq.${id}&created_at=gte.${encodeURIComponent(windowStartIso(now))}&order=created_at.desc&limit=${ROW_LIMIT}`),
      loadBattles(cfg, id),
      readSave(cfg, id),
    ]);
    logAccess(request, cfg, id, later);
    return json(200, { days: playsByDay(rows, now), battles, records: recordsOf(saved.save ?? cleanSave(null)) });
  } catch {
    return fail(502, 'Tạm thời chưa đọc được lịch sử.');
  }
}

// Dạng câu hay sai trong trận, 30 ngày gần nhất, cho /admin (SAV-16).
export async function loadWeakSpots(cfg: SupabaseConfig, profileId: string, now = new Date()): Promise<WeakSpot[]> {
  const since = encodeURIComponent(skillWindowStart(now));
  return battleWeakSpots(await sbJson<unknown>(cfg, `kid_attempts?select=skill,correct&profile_id=eq.${profileId}&game=eq.battle&created_at=gte.${since}&order=created_at.desc&limit=${ROW_LIMIT}`));
}
