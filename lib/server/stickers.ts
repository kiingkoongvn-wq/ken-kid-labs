// Sổ sticker trên máy chủ (STK-16): GET bộ sưu tập, POST cộng một sticker (add) hoặc gộp bộ sưu tập của máy bé (merge).
// Mã hồ sơ luôn lấy từ cookie đã ký, không bao giờ từ body. Chỉ lưu mã sticker và số lần, không tên bé, không PIN.
import 'server-only';
import { z } from 'zod';
import { supabaseConfig, sbJson, type Env, type SupabaseConfig } from './supabase.ts';
import { json, fail, isCrossSite, readJsonObject } from './http.ts';
import { readKid } from './session.ts';
import { isSticker, MAX_COUNT, type Collection } from '../game/stickers.ts';

const Id = z.string().refine((s) => isSticker(s));
const Count = z.number().int().min(1).max(MAX_COUNT);
// Bé mà trang nghĩ là đang chơi, chỉ để từ chối khi cookie đã là bé khác (SLP-01). Trang mở từ trước không gửi.
const Who = z.string().optional();
const Body = z.union([
  z.object({ id: Who, add: Id }).strict(),
  z
    .object({ id: Who, merge: z.record(z.string(), Count).refine((m) => Object.keys(m).length <= 12 && Object.keys(m).every((k) => isSticker(k))) })
    .strict(),
]);

const upstream = () => fail(502, 'Tạm thời chưa lưu được sticker. Sticker vẫn còn trên máy của bé.');

type Row = { sticker: string; count: number };

async function readAll(cfg: SupabaseConfig, profileId: string): Promise<Collection> {
  const rows = await sbJson<Row[]>(cfg, `kid_stickers?profile_id=eq.${profileId}&select=sticker,count`);
  const out: Collection = {};
  for (const r of rows || []) {
    if (isSticker(r?.sticker) && Number.isInteger(r.count) && r.count >= 1 && r.count <= MAX_COUNT) out[r.sticker] = r.count;
  }
  return out;
}

// GET /api/stickers
export async function handleStickersGet(request: Request, env: Env) {
  const profileId = await readKid(request, env);
  if (!profileId) return fail(401, 'Chưa đăng nhập.');
  const cfg = supabaseConfig(env);
  if (!cfg) return fail(503, 'Kids Lab chưa được cấu hình xong.');
  try {
    return json(200, { stickers: await readAll(cfg, profileId) });
  } catch {
    return upstream();
  }
}

// POST /api/stickers { id?, add: "<mã>" } | { id?, merge: { "<mã>": số } }
export async function handleStickersPost(request: Request, env: Env) {
  if (isCrossSite(request)) return fail(403, 'Không hợp lệ.');
  const profileId = await readKid(request, env);
  if (!profileId) return fail(401, 'Chưa đăng nhập.');
  const cfg = supabaseConfig(env);
  if (!cfg) return fail(503, 'Kids Lab chưa được cấu hình xong.');
  const parsed = Body.safeParse(await readJsonObject(request));
  if (!parsed.success) return fail(400, 'Dữ liệu không hợp lệ.');
  if (parsed.data.id !== undefined && parsed.data.id !== profileId) return fail(409, 'Đã đổi người chơi.');

  try {
    const current = await readAll(cfg, profileId);
    const want: Collection = 'add' in parsed.data ? { [parsed.data.add]: Math.min(MAX_COUNT, (current[parsed.data.add] ?? 0) + 1) } : parsed.data.merge;
    // Chỉ ghi mã cần tăng: mỗi mã lấy số lớn hơn giữa máy chủ và yêu cầu.
    const upserts = Object.entries(want)
      .filter(([id, n]) => n > (current[id] ?? 0))
      .map(([sticker, count]) => ({ profile_id: profileId, sticker, count }));
    if (upserts.length > 0) {
      await sbJson(cfg, 'kid_stickers?on_conflict=profile_id,sticker', {
        method: 'POST',
        headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
        body: JSON.stringify(upserts),
      });
    }
    const after: Collection = { ...current };
    for (const u of upserts) after[u.sticker] = u.count;
    return json(200, { stickers: after });
  } catch {
    return upstream();
  }
}
