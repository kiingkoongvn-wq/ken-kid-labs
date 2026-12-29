// Một chỗ duy nhất đếm số lần nhập sai PIN (PRF-23, GGL-12): giữ chỗ lượt thử trước rồi mới kiểm mã.
// Lệnh ghi chỉ trúng khi số đếm và hạn khóa vẫn như lúc đọc, nên gửi nhiều mã cùng lúc hay lệnh ghi đến muộn cũng không
// thử thêm được và không gỡ được khóa. Không chỗ nào khác được tự tăng failed_attempts (BHC-11).
import 'server-only';
import { sbJson, type SupabaseConfig } from './supabase.ts';

export const MAX_FAILED = 5;
export const LOCK_MINUTES = 15;

type Count = { failed_attempts: number | null; locked_until: string | null };
type Slot = { state: 'ok'; pin_hash: string; clear: () => Promise<unknown> } | { state: 'locked' | 'busy' };

// Chỉ số đếm và hạn khóa vào URL: URL có thể nằm trong log API, còn PIN 4–6 số dò ngược được từ mã băm.
const still = (c: Count) =>
  `failed_attempts=eq.${c.failed_attempts ?? 0}&locked_until=${c.locked_until ? `eq.${encodeURIComponent(c.locked_until)}` : 'is.null'}`;

// where: bộ lọc chọn đúng một dòng, ví dụ "kid_homes?home=eq.1". lockedCount: số đếm ghi lại khi khóa.
// Kiểm mã bằng pin_hash trả về (mã đang dùng lúc giữ chỗ), không dùng mã đọc trước đó: PIN có thể vừa được đổi.
// clear đặt lại số đếm khi mã đúng, và không làm gì nếu lượt khác vừa ghi tiếp, nên không gỡ khóa do lượt đó đặt.
export async function claimTry(cfg: SupabaseConfig, where: string, row: Count, lockedCount: number): Promise<Slot> {
  if (row.locked_until && Date.parse(row.locked_until) > Date.now()) return { state: 'locked' };
  const count = (row.failed_attempts ?? 0) + 1;
  const lock = count >= MAX_FAILED;
  const mine: Count = { failed_attempts: lock ? lockedCount : count, locked_until: lock ? new Date(Date.now() + LOCK_MINUTES * 60000).toISOString() : null };
  const taken = await sbJson<{ pin_hash: string | null }[]>(cfg, `${where}&${still(row)}&select=pin_hash`, {
    method: 'PATCH',
    headers: { Prefer: 'return=representation' },
    body: JSON.stringify(mine),
  });
  if (!taken?.length) return { state: 'busy' };
  const clear = () =>
    sbJson(cfg, `${where}&${still(mine)}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ failed_attempts: 0, locked_until: null }) });
  return { state: 'ok', pin_hash: String(taken[0].pin_hash), clear };
}
