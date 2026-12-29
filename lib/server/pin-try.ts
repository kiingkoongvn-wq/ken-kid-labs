// Một chỗ duy nhất đếm số lần nhập sai PIN (PRF-23, GGL-12): giữ chỗ lượt thử trước rồi mới kiểm mã.
// Lệnh ghi chỉ trúng khi số đếm, hạn khóa và mã băm vẫn như lúc đọc, nên gửi nhiều mã cùng lúc hay lệnh ghi đến muộn
// cũng không thử thêm được và không gỡ được khóa. Không chỗ nào khác được tự tăng failed_attempts (BHC-11).
import 'server-only';
import { sbJson, type SupabaseConfig } from './supabase.ts';

export const MAX_FAILED = 5;
export const LOCK_MINUTES = 15;

export type TryRow = { pin_hash: string | null; failed_attempts: number | null; locked_until: string | null };

// where: bộ lọc chọn đúng một dòng, ví dụ "kid_homes?home=eq.1". lockedCount: số đếm ghi lại khi khóa.
export async function claimTry(cfg: SupabaseConfig, where: string, row: TryRow, select: string, lockedCount: number): Promise<'ok' | 'locked' | 'busy'> {
  if (row.locked_until && Date.parse(row.locked_until) > Date.now()) return 'locked';
  const before = row.failed_attempts ?? 0;
  const lock = before + 1 >= MAX_FAILED;
  const same = `failed_attempts=eq.${before}&pin_hash=eq.${encodeURIComponent(String(row.pin_hash))}&locked_until=${row.locked_until ? `eq.${encodeURIComponent(row.locked_until)}` : 'is.null'}`;
  const taken = await sbJson<unknown[]>(cfg, `${where}&${same}&select=${select}`, {
    method: 'PATCH',
    headers: { Prefer: 'return=representation' },
    body: JSON.stringify({ failed_attempts: lock ? lockedCount : before + 1, locked_until: lock ? new Date(Date.now() + LOCK_MINUTES * 60000).toISOString() : null }),
  });
  return taken?.length ? 'ok' : 'busy';
}
