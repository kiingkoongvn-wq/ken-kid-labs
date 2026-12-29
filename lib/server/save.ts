// Tiến độ mọi trò của một bé trên máy chủ (SAV-07, SAV-08): GET bản đang lưu, PUT bản mới khi số bản (rev) còn khớp.
// Mã hồ sơ để đọc và ghi luôn lấy từ cookie đã ký. `id` trong body chỉ để từ chối khi cookie đã là của bé khác (SAV-12).
import 'server-only';
import { supabaseConfig, sbJson, UpstreamError, type Env, type SupabaseConfig } from './supabase.ts';
import { json, fail, isCrossSite, readLimited } from './http.ts';
import { readKid } from './session.ts';
import { cleanSave, type Save } from '../game/save.ts';
import { addDays, tokyoToday } from '../game/schedule.ts';

export const MAX_SAVE = 60000; // khớp ràng buộc của kid_progress
const MAX_REV = 2_000_000_000;

const upstream = () => fail(502, 'Tạm thời chưa lưu được. Tiến độ vẫn còn trên máy của bé.');
const conflict = () => fail(409, 'Có bản mới hơn.');

export async function readSave(cfg: SupabaseConfig, profileId: string): Promise<{ rev: number; save: Save | null }> {
  const rows = await sbJson<{ data: unknown; rev: number }[]>(cfg, `kid_progress?profile_id=eq.${profileId}&select=data,rev&limit=1`);
  const row = Array.isArray(rows) ? rows[0] : undefined;
  return row && Number.isInteger(row.rev) ? { rev: row.rev, save: cleanSave(row.data) } : { rev: 0, save: null };
}

// GET /api/save
export async function handleSaveGet(request: Request, env: Env) {
  const id = await readKid(request, env);
  if (!id) return fail(401, 'Chưa đăng nhập.');
  const cfg = supabaseConfig(env);
  if (!cfg) return fail(503, 'Kids Lab chưa được cấu hình xong.');
  try {
    return json(200, { id, ...(await readSave(cfg, id)) });
  } catch {
    return upstream();
  }
}

async function readBody(request: Request): Promise<{ id: string; rev: number; save: Save; old: 'map' | 'items' | null; noRobot: boolean; noCases: boolean } | null> {
  const raw = await readLimited(request, MAX_SAVE);
  if (raw === null) return null;
  try {
    const v = JSON.parse(raw) as Record<string, unknown> | null;
    if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
    const { id, rev, save } = v;
    if (typeof id !== 'string' || !Number.isInteger(rev) || (rev as number) < 0 || (rev as number) >= MAX_REV) return null;
    if (!save || typeof save !== 'object' || Array.isArray(save)) return null;
    return { id, rev: rev as number, save: cleanSave(save), old: !('map' in save) ? 'map' : !Array.isArray((save.map as { items?: unknown } | null)?.items) ? 'items' : null, noRobot: !('robot' in save), noCases: !('cases' in save) };
  } catch {
    return null;
  }
}

// PUT /api/save { id, rev, save }
export async function handleSavePut(request: Request, env: Env) {
  if (isCrossSite(request)) return fail(403, 'Không hợp lệ.');
  const id = await readKid(request, env);
  if (!id) return fail(401, 'Chưa đăng nhập.');
  const cfg = supabaseConfig(env);
  if (!cfg) return fail(503, 'Kids Lab chưa được cấu hình xong.');
  const body = await readBody(request);
  if (!body) return fail(400, 'Dữ liệu không hợp lệ.');
  if (body.id !== id) return conflict();
  // Đồng hồ máy bé chạy nhanh: ngày tương lai sẽ thắng ngày chơi thật ở mọi máy khi gộp (SAV-05). Ghi là hôm qua, và máy khác vẫn chơi được hôm nay.
  const daily = body.save.daily;
  const fast = !!daily && daily.lastDate > tokyoToday();
  if (fast) daily.lastDate = addDays(tokyoToday(), -1);
  const rev = body.rev + 1;
  try {
    // Trang mở từ trước còn dùng giờ của máy và đếm lại chuỗi từ 1: giữ bản đang lưu. Gộp thì mỗi ngày gửi lại sẽ cộng thêm một ngày (SLP-02).
    if (fast && body.rev > 0) body.save.daily = (await readSave(cfg, id)).save?.daily ?? daily;
    if (body.rev === 0) {
      // Bản đầu tiên: máy khác đã tạo trước thì Supabase trả 409 vì trùng khóa chính.
      await sbJson(cfg, 'kid_progress', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify([{ profile_id: id, data: body.save, rev }]) });
    } else {
      // Trang mở từ trước khi có bản đồ gửi lên thì không có mục map: giữ sao đang lưu, không ghi đè bằng số 0 (MAP-10).
      // PATCH bên dưới chỉ ghi khi rev chưa đổi, nên bản vừa đọc chính là bản bị thay.
      if (body.old || body.noRobot || body.noCases) {
        const now = await readSave(cfg, id);
        if (now.rev !== body.rev) return conflict();
        if (now.save && body.noRobot) body.save.robot = now.save.robot; // trang mở từ trước Code Quest mới (RBT-12)
        if (now.save && body.noCases) body.save.cases = now.save.cases; // trang mở từ trước Thám tử (DET-11)
        // Trang mở từ trước khi có trang bị thì gửi sao mà không có vật phẩm: giữ vật phẩm và đồ đang đeo (MAP-29).
        if (now.save && body.old) {
          const { map } = body.save;
          const kept = now.save.map;
          body.save.map = body.old === 'map' ? kept : { ...kept, stars: map.stars, items: kept.items.map((n, r) => Math.max(n, map.items[r])) };
        }
      }
      const rows = await sbJson<unknown[]>(cfg, `kid_progress?profile_id=eq.${id}&rev=eq.${body.rev}&select=rev`, {
        method: 'PATCH',
        headers: { Prefer: 'return=representation' },
        body: JSON.stringify({ data: body.save, rev, updated_at: new Date().toISOString() }),
      });
      if (!Array.isArray(rows) || rows.length === 0) return conflict();
    }
    return json(200, { id, rev });
  } catch (e) {
    return e instanceof UpstreamError && e.status === 409 ? conflict() : upstream();
  }
}
