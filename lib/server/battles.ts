// Từng trận Brain Battle (SAV-09): ghi kid_battles và đọc các trận gần nhất cho /history và /admin.
import 'server-only';
import { z } from 'zod';
import { supabaseConfig, sbJson, type Env, type SupabaseConfig } from './supabase.ts';
import { json, fail, isCrossSite, readJsonObject } from './http.ts';
import { readKid } from './session.ts';
import { MAX_HP, ROUNDS, SUBJECTS } from '../game/battle.ts';
import { STAGES, stageInfo } from '../game/adventure.ts';
import { cleanBattles, type BattleItem } from '../game/history.ts';

export const BATTLE_LIMIT = 20;
const FIRST_DAY = Date.parse('2026-12-01T00:00:00Z');
const Name = z.string().regex(/^[a-z]{1,20}$/);
const Hp = z.number().int().min(0).max(MAX_HP);
const Few = z.number().int().min(0).max(30); // khớp ràng buộc rounds của kid_battles
const Row = z
  .object({
    id: z.uuid(),
    subject: z.enum(SUBJECTS),
    level: z.number().int().min(1).max(3),
    fighter: Name,
    foe: Name,
    result: z.enum(['won', 'lost', 'draw']),
    hp: Hp,
    foe_hp: Hp,
    rounds: Few.min(1),
    correct: Few,
    best_streak: Few,
    played_at: z.iso.datetime(),
    stage: z.number().int().min(1).max(STAGES).nullish(), // chặng trên bản đồ (MAP-11)
  })
  // zod vẫn chạy refine khi stage ngoài khoảng, nên phải hỏi khoảng trước khi gọi stageInfo.
  .refine((b) => (b.stage && b.stage >= 1 && b.stage <= STAGES && Number.isInteger(b.stage) ? b.subject === 'mix' && b.rounds <= stageInfo(b.stage).questions : b.rounds <= ROUNDS))
  .refine((b) => b.correct <= b.rounds && b.best_streak <= b.rounds);
const Body = z.object({ id: z.string(), battles: z.array(Row).min(1).max(20) });

// POST /api/battles { id, battles }
export async function handleBattles(request: Request, env: Env) {
  if (isCrossSite(request)) return fail(403, 'Không hợp lệ.');
  const profileId = await readKid(request, env);
  if (!profileId) return fail(401, 'Chưa đăng nhập.');
  const cfg = supabaseConfig(env);
  if (!cfg) return fail(503, 'Kids Lab chưa được cấu hình xong.');
  const parsed = Body.safeParse(await readJsonObject(request));
  if (!parsed.success) return fail(400, 'Dữ liệu không hợp lệ.');
  if (parsed.data.id !== profileId) return fail(409, 'Đã đổi người chơi.');
  // Đồng hồ máy bé sai (tương lai, hay trước khi có trò này) thì lấy giờ máy chủ, để không mất trận và không kẹt hàng đợi.
  const now = new Date().toISOString();
  const okTime = (t: string) => Date.parse(t) >= FIRST_DAY && Date.parse(t) <= Date.now();
  const rows = parsed.data.battles.map((b) => ({ ...b, stage: b.stage ?? null, profile_id: profileId, played_at: okTime(b.played_at) ? b.played_at : now }));
  try {
    await sbJson(cfg, 'kid_battles?on_conflict=id', { method: 'POST', headers: { Prefer: 'resolution=ignore-duplicates,return=minimal' }, body: JSON.stringify(rows) });
    return json(200, { ok: true });
  } catch {
    return fail(502, 'Tạm thời chưa lưu được. Kết quả sẽ được gửi lại sau.');
  }
}

export async function loadBattles(cfg: SupabaseConfig, profileId: string): Promise<BattleItem[]> {
  return cleanBattles(
    await sbJson<unknown>(cfg, `kid_battles?profile_id=eq.${profileId}&select=subject,level,foe,result,hp,foe_hp,rounds,correct,played_at,stage&order=played_at.desc&limit=${BATTLE_LIMIT}`),
  );
}
