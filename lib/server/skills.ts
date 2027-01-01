// SKL-03: đọc kết quả 30 ngày của một bé để vẽ biểu đồ kỹ năng ở /admin. Chỉ GET, chỉ các cột cần để chấm, mã hồ sơ đã kiểm UUID.
import 'server-only';
import { sbJson, type SupabaseConfig } from './supabase.ts';
import { computeSkills, skillWindowStart, SKILL_ROW_LIMIT, type Skills } from '../game/skills.ts';

export async function loadSkills(cfg: SupabaseConfig, profileId: string, now = new Date()): Promise<Skills> {
  const since = encodeURIComponent(skillWindowStart(now));
  const rows = await sbJson<unknown>(
    cfg,
    `kid_attempts?select=game,tier,correct,created_at,template,time_ms,pick:params->>pick&profile_id=eq.${profileId}&created_at=gte.${since}&order=created_at.desc&limit=${SKILL_ROW_LIMIT}`,
  );
  if (!Array.isArray(rows)) throw new Error('bad rows');
  return computeSkills(rows, now);
}
