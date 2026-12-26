// Thống kê tiến bộ theo ngày (STA-01..17, STA-38, STA-39): chỉ đọc ba cột của kid_attempts, trả số liệu đã gom.
// Mã hồ sơ chỉ lấy từ cookie đã ký (readKid); không ghi gì, không đặt cookie.
import 'server-only';
import { z } from 'zod';
import { supabaseConfig, sbJson, type Env, type SupabaseConfig } from './supabase.ts';
import { json, fail } from './http.ts';
import { readKid } from './session.ts';
import { computeStats, windowStartIso, ROW_LIMIT, STAT_GAMES, type Stats } from '../game/stats.ts';

const Int = z.number().int().min(0);
const Out = z.object({
  days: z
    .array(z.object({ date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), questions: Int, correct: Int, accuracy: Int.max(100).nullable(), points: Int.max(10000), games: Int.max(STAT_GAMES.length) }).strict())
    .length(14),
  streak: Int.max(14),
  totalPoints: Int.max(140000),
  totalQuestions: Int,
  byGame: z.object(Object.fromEntries(STAT_GAMES.map((g) => [g, Int])) as Record<(typeof STAT_GAMES)[number], typeof Int>).strict(),
  truncated: z.boolean(),
}).strict();

// Đọc và tính số liệu của một hồ sơ (mã đã kiểm UUID, chữ thường). Lỗi thì ném, người gọi trả 502.
export async function loadStats(cfg: SupabaseConfig, profileId: string, now = new Date()): Promise<Stats> {
  const since = encodeURIComponent(windowStartIso(now));
  const rows = await sbJson<unknown>(
    cfg,
    `kid_attempts?select=game,correct,created_at&profile_id=eq.${profileId}&created_at=gte.${since}&order=created_at.desc&limit=${ROW_LIMIT}`,
  );
  if (!Array.isArray(rows)) throw new Error('bad rows');
  return Out.parse(computeStats(rows, now));
}

// GET /api/stats
export async function handleStats(request: Request, env: Env) {
  if (request.method !== 'GET') return fail(405, 'Không hỗ trợ.', { Allow: 'GET' });
  const profileId = await readKid(request, env);
  if (!profileId) return fail(401, 'Chưa đăng nhập.');
  const cfg = supabaseConfig(env);
  if (!cfg) return fail(503, 'Kids Lab chưa được cấu hình xong.');
  try {
    return json(200, await loadStats(cfg, profileId));
  } catch {
    return fail(502, 'Tạm thời chưa đọc được tiến bộ.');
  }
}
