// Đổi tầng dùng chung (MTH-07, MHA-01, MHA-02): xét 10 kết quả gần nhất, cũ trước mới sau.
// 'hint' là đúng nhưng có dùng gợi ý: tính là đúng khi xét xuống tầng, không tính khi xét lên tầng.
export type Mark = boolean | 'hint';
export const WINDOW = 10;
export const UP_AT = 8;
export const DOWN_BELOW = 5;

export function nextTier(tier: number, history: Mark[], min = 1, max = 3): number {
  const last = history.slice(-WINDOW);
  if (last.length < WINDOW) return tier;
  if (last.filter((m) => m === true).length >= UP_AT) return Math.min(max, tier + 1);
  if (last.filter(Boolean).length < DOWN_BELOW) return Math.max(min, tier - 1);
  return tier;
}

type Marks = { tiers: Partial<Record<string, number>>; history: Record<string, Mark[]> };

// Ghi một kết quả của dạng vào lịch sử rồi đổi tầng nếu đủ điều kiện (đổi tầng thì lịch sử về rỗng). Trả bản ghi mới.
export function recordMark(state: Marks, key: string, mark: Mark, min: number, max: number): Marks {
  const saved = state.tiers[key];
  const tier = typeof saved === 'number' && Number.isInteger(saved) && saved >= min && saved <= max ? saved : min;
  const old = Array.isArray(state.history[key]) ? state.history[key] : [];
  const history = [...old, mark].slice(-WINDOW);
  const next = nextTier(tier, history, min, max);
  return { tiers: { ...state.tiers, [key]: next }, history: { ...state.history, [key]: next === tier ? history : [] } };
}
