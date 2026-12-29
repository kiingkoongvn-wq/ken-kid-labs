// Ghi kết quả học và lịch ôn (PRG-01..04, PRG-06, PRG-07, PRG-09, PRG-11, PRG-12, PRG-15, PRG-17).
// Mã hồ sơ luôn lấy từ cookie đã ký, không bao giờ từ body hay query. Không ghi địa chỉ mạng hay thông tin trình duyệt.
import 'server-only';
import { z } from 'zod';
import { supabaseConfig, sbJson, type Env } from './supabase.ts';
import { json, fail, isCrossSite, readJsonObject } from './http.ts';
import { readKid } from './session.ts';
import { applyResult, tokyoToday, type Review } from '../game/schedule.ts';

const SLUG = /^[a-z0-9_.]{1,40}$/;

const Attempt = z.object({
  game: z.enum(['math', 'memory', 'science', 'daily', 'logic', 'code', 'reading', 'spelling', 'battle']), // Sửa 12/2026: spelling (QVT-27), battle (SAV-13)
  skill: z.string().regex(SLUG),
  template: z.string().regex(SLUG),
  tier: z.number().int().min(1).max(5),
  params: z
    .record(z.string().regex(/^[a-z]{1,10}$/), z.number().int().min(-10000).max(10000))
    .refine((p) => Object.keys(p).length <= 8),
  step: z.number().int().min(1).max(2).nullable().optional(),
  answer: z.string().max(40),
  correct: z.boolean(),
  error_code: z.string().regex(/^[a-z_]{1,40}$/).nullable().optional(),
  time_ms: z.number().int().min(0).max(3600000),
  hint_used: z.boolean().optional(),
});
// id (SAV-12): bé mà máy nghĩ là đang chơi, chỉ để từ chối khi cookie đã là bé khác; dòng ghi vẫn lấy mã từ cookie.
// ids (SAV-10): mã máy bé gắn cho từng kết quả, để gửi lại sau khi mất phản hồi không thành hai dòng.
const Body = z
  .object({ attempts: z.array(Attempt).min(1).max(20), ids: z.array(z.uuid()).optional(), id: z.string().optional() })
  .refine((b) => !b.ids || (b.ids.length === b.attempts.length && new Set(b.ids).size === b.ids.length));

const upstream = () => fail(502, 'Tạm thời chưa lưu được. Kết quả sẽ được gửi lại sau.');

// POST /api/attempts { attempts: [...] }
export async function handleAttempts(request: Request, env: Env) {
  if (isCrossSite(request)) return fail(403, 'Không hợp lệ.');
  const profileId = await readKid(request, env);
  if (!profileId) return fail(401, 'Chưa đăng nhập.');
  const cfg = supabaseConfig(env);
  if (!cfg) return fail(503, 'Kids Lab chưa được cấu hình xong.');
  const parsed = Body.safeParse(await readJsonObject(request));
  if (!parsed.success) return fail(400, 'Dữ liệu không hợp lệ.');
  if (parsed.data.id !== undefined && parsed.data.id !== profileId) return fail(409, 'Đã đổi người chơi.');

  const { ids } = parsed.data;
  const rows = parsed.data.attempts.map((a, i) => ({
    ...(ids ? { client_id: ids[i] } : ({} as { client_id?: string })),
    profile_id: profileId,
    game: a.game,
    skill: a.skill,
    template: a.template,
    tier: a.tier,
    params: a.params,
    step: a.step ?? null,
    answer: a.answer,
    correct: a.correct,
    error_code: a.error_code ?? null,
    time_ms: a.time_ms,
    hint_used: a.hint_used ?? false,
  }));

  try {
    await sbJson(cfg, ids ? 'kid_attempts?on_conflict=client_id' : 'kid_attempts', {
      method: 'POST',
      headers: { Prefer: ids ? 'resolution=ignore-duplicates,return=minimal' : 'return=minimal' },
      body: JSON.stringify(rows),
    });

    // Lịch ôn chỉ cho Math Dojo: kết quả memory, science, daily, logic, code, reading, spelling, battle chỉ được lưu, không đụng kid_reviews (PRG-11).
    const mathRows = rows.filter((r) => r.game === 'math');
    if (mathRows.length === 0) return json(200, { ok: true, saved: rows.length });

    // Lịch ôn: đọc mức hiện tại của các dạng trong lô, áp lần lượt từng kết quả, rồi upsert.
    const skills = [...new Set(mathRows.map((r) => r.skill))];
    const list = encodeURIComponent(`(${skills.map((s) => `"${s}"`).join(',')})`);
    const current = await sbJson<{ skill: string; level: number; due_on: string }[]>(
      cfg,
      `kid_reviews?profile_id=eq.${profileId}&skill=in.${list}&select=skill,level,due_on`,
    );
    const today = tokyoToday();
    // Gửi lại lô của hôm trước vì mất phản hồi: kết quả đã tính vào lịch ôn rồi, không tính lần nữa (SLP-06).
    // Chưa có lịch ôn của dạng đó thì vẫn tính: lần trước có thể hỏng đúng ở bước ghi lịch.
    const mathIds = mathRows.flatMap((r) => (r.client_id ? [r.client_id] : []));
    const old = mathIds.length
      ? await sbJson<{ client_id: string }[]>(cfg, `kid_attempts?profile_id=eq.${profileId}&client_id=in.(${mathIds.join(',')})&created_at=lt.${encodeURIComponent(`${today}T00:00:00+09:00`)}&select=client_id`)
      : [];
    const counted = new Set((Array.isArray(old) ? old : []).map((r) => r.client_id));
    const state = new Map<string, Review | null>(skills.map((s) => [s, null]));
    for (const r of current || []) state.set(r.skill, { level: r.level, due_on: r.due_on });
    for (const r of mathRows) {
      const prev = state.get(r.skill) ?? null;
      if (prev && r.client_id && counted.has(r.client_id)) continue;
      // Đúng khi chưa tới ngày ôn thì giữ nguyên: làm nhiều bài trong một ngày không nhảy mức.
      if (r.correct && prev && prev.due_on > today) continue;
      state.set(r.skill, applyResult(prev, r.correct, today));
    }
    const upserts = [...state].filter(([, v]) => v).map(([skill, v]) => ({ profile_id: profileId, skill, level: v!.level, due_on: v!.due_on }));
    await sbJson(cfg, 'kid_reviews?on_conflict=profile_id,skill', {
      method: 'POST',
      headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify(upserts),
    });
    return json(200, { ok: true, saved: rows.length });
  } catch {
    return upstream();
  }
}

// GET /api/reviews: các dạng đến hạn ôn hôm nay (giờ Nhật) của bé trong cookie.
export async function handleReviews(request: Request, env: Env) {
  const profileId = await readKid(request, env);
  if (!profileId) return fail(401, 'Chưa đăng nhập.');
  const cfg = supabaseConfig(env);
  if (!cfg) return fail(503, 'Kids Lab chưa được cấu hình xong.');
  try {
    const due = await sbJson<{ skill: string; level: number; due_on: string }[]>(
      cfg,
      `kid_reviews?profile_id=eq.${profileId}&due_on=lte.${tokyoToday()}&select=skill,level,due_on&order=due_on.asc&limit=50`,
    );
    return json(200, { due: (due || []).map((r) => ({ skill: r.skill, level: r.level, due_on: r.due_on })) });
  } catch {
    return upstream();
  }
}
