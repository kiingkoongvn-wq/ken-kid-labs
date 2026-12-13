// Tiến độ tầng dùng chung cho Logic Lab và Code Quest (LGL-13, LGL-14, CQ-13, CQ-14, EXP-01..04): tầng đã mở và sao tốt nhất mỗi tầng.
// Chỉ nằm trong localStorage, theo mã hồ sơ; không có tên bé hay nội dung câu đố.
export type Tier = 1 | 2 | 3 | 4;
export type TierProgress = { unlocked: Tier; stars: [number, number, number, number] };
type Storage = { getItem(k: string): string | null; setItem(k: string, v: string): void };

// Mọi tầng mở sẵn, không cần mở khóa (OPN-01). Đặt false để quay lại luật mở khóa cũ (khi đó sửa lại test OPN, SCI-13...).
export const ALL_TIERS_OPEN = true;
export const isTierOpen = (tier: number, unlocked: unknown): boolean => ALL_TIERS_OPEN || (typeof unlocked === 'number' && tier <= unlocked);

export const freshTiers = (): TierProgress => ({ unlocked: 1, stars: [0, 0, 0, 0] });

export function loadTiers(storage: Storage, key: string): TierProgress {
  try {
    const v = JSON.parse(storage.getItem(key) ?? 'null');
    if (!v || typeof v !== 'object' || Array.isArray(v)) return freshTiers();
    const { unlocked, stars } = v as { unlocked?: unknown; stars?: unknown };
    if (![1, 2, 3, 4].includes(unlocked as number)) return freshTiers();
    // Bản ghi cũ có 3 sao: đệm thêm sao tầng 4 là 0.
    if (!Array.isArray(stars) || (stars.length !== 3 && stars.length !== 4)) return freshTiers();
    if (!stars.every((x) => Number.isInteger(x) && x >= 0 && x <= 3)) return freshTiers();
    return { unlocked: unlocked as Tier, stars: [stars[0], stars[1], stars[2], stars[3] ?? 0] };
  } catch {
    return freshTiers();
  }
}

export function saveTiers(storage: Storage, key: string, progress: TierProgress): void {
  try {
    storage.setItem(key, JSON.stringify({ unlocked: progress.unlocked, stars: progress.stars }));
  } catch {
    // Bộ nhớ bị chặn hoặc đầy: bỏ qua, lần sau dùng tầng mặc định.
  }
}

// Sao chỉ tăng; `opens` đúng ở tầng cao nhất đã mở thì mở tầng kế (tối đa 4); tầng không bao giờ giảm.
export function bumpTiers(progress: TierProgress, tier: Tier, stars: number, opens: boolean): TierProgress {
  const s = progress.stars.slice() as TierProgress['stars'];
  s[tier - 1] = Math.max(s[tier - 1], stars);
  const unlocked = opens && tier === progress.unlocked ? (Math.min(4, progress.unlocked + 1) as Tier) : progress.unlocked;
  return { unlocked, stars: s };
}
