// Đổi tầng 基本 / 標準 / 応用 (MTH-07). history: kết quả ở tầng hiện tại, cũ trước mới sau.
import type { Tier } from './templates.ts';

export function nextTier(tier: Tier, history: boolean[]): Tier {
  const n = history.length;
  if (n >= 2 && !history[n - 1] && !history[n - 2]) return Math.max(1, tier - 1) as Tier;
  if (n >= 10 && history.slice(-10).filter(Boolean).length >= 8) return Math.min(3, tier + 1) as Tier;
  return tier;
}
