// STK-01..04: sticker nhân vật, bốc thăm trong rương và bộ sưu tập theo hồ sơ (hàm thuần, không gọi mạng).
import { NAMES, STAGE_NAMES, isName, isStage, type Name, type Stage } from './companions.ts';

export type Rarity = 'common' | 'rare';
export type Sticker = { id: string; name: string; character: Name; stage: Stage; rarity: Rarity };
export type Collection = Record<string, number>;

export const RARE_CHANCE = 0.2;
export const MAX_COUNT = 999;

export const CATALOG: readonly Sticker[] = NAMES.flatMap((character) =>
  ([1, 2, 3] as const).map((stage) => ({ id: `${character}-${stage}`, name: STAGE_NAMES[character][stage - 1], character, stage, rarity: (stage === 3 ? 'rare' : 'common') as Rarity })),
);
const BY_ID = new Map(CATALOG.map((c) => [c.id, c]));
const RARE = CATALOG.filter((c) => c.rarity === 'rare');
const COMMON = CATALOG.filter((c) => c.rarity === 'common');

export const isSticker = (id: unknown): id is string => typeof id === 'string' && BY_ID.has(id);
export const stickerById = (id: string): Sticker | undefined => BY_ID.get(id);
export { isName, isStage };

// Câu khó có rương (STK-02): Science, Logic Lab, Code Quest từ tầng 3; STEM Reading từ B2.
export function isChestHard(game: unknown, level: unknown): boolean {
  if (typeof level !== 'number' || !Number.isInteger(level)) return false;
  if (game === 'science' || game === 'logic' || game === 'code') return level >= 3;
  if (game === 'reading') return level >= 2;
  return false;
}

// Sửa 12/2026 (STK-12): chuỗi đúng liên tiếp đạt 5, 10, 15 … cũng được mở rương, ở mọi tầng.
export const STREAK_CHEST_GAMES = ['science', 'reading', 'code', 'math', 'daily', 'spelling'] as const;
export const isStreakChest = (streak: unknown): boolean => typeof streak === 'number' && Number.isInteger(streak) && streak >= 5 && streak % 5 === 0;
export function earnsChest(game: unknown, level: unknown, streak: unknown): boolean {
  if (isChestHard(game, level)) return true;
  return (STREAK_CHEST_GAMES as readonly unknown[]).includes(game) && isStreakChest(streak);
}

const unit = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v < 1 ? v : 0);

// rand() lần đầu quyết định hiếm hay thường, lần hai chọn đều trong nhóm (STK-03).
export function rollSticker(rand: () => number): Sticker {
  const rare = unit(rand()) < RARE_CHANCE;
  const pool = rare ? RARE : COMMON;
  return pool[Math.floor(unit(rand()) * pool.length)];
}

export const stickerKey = (profileId: string) => `kl_stickers_${profileId}`;

type Store = { getItem(k: string): string | null; setItem(k: string, v: string): void } | null | undefined;

export function loadStickers(storage: Store, profileId: string): Collection {
  try {
    const raw = storage?.getItem(stickerKey(profileId));
    if (!raw) return {};
    const data = JSON.parse(raw) as unknown;
    if (!data || typeof data !== 'object' || Array.isArray(data)) return {};
    const out: Collection = {};
    for (const [id, n] of Object.entries(data as Record<string, unknown>)) {
      if (isSticker(id) && typeof n === 'number' && Number.isInteger(n) && n >= 1 && n <= MAX_COUNT) out[id] = n;
    }
    return out;
  } catch {
    return {};
  }
}

export function saveStickers(storage: Store, profileId: string, collection: Collection): void {
  try {
    storage?.setItem(stickerKey(profileId), JSON.stringify(collection));
  } catch {
    // localStorage đầy hoặc bị chặn: bỏ qua, game vẫn chơi bình thường.
  }
}

// STK-17: gộp hai bộ sưu tập (máy chủ và máy bé), mỗi mã lấy số lớn hơn; mã lạ hay số hỏng bị bỏ.
export function mergeCollections(a: unknown, b: unknown): Collection {
  const out: Collection = {};
  for (const src of [a, b]) {
    if (!src || typeof src !== 'object' || Array.isArray(src)) continue;
    for (const [id, n] of Object.entries(src as Record<string, unknown>)) {
      if (isSticker(id) && typeof n === 'number' && Number.isInteger(n) && n >= 1 && n <= MAX_COUNT) out[id] = Math.max(out[id] ?? 0, n);
    }
  }
  return out;
}

// SLP-05: sticker mở lúc mất mạng, chờ cộng vào số trên máy chủ. Máy mới đếm từ 0 nên chỉ lấy số lớn hơn thì mất lượt này.
const waitKey = (profileId: string) => `kl_sticker_wait_${profileId}`;
export function waitingStickers(storage: Store, profileId: string): Collection {
  try {
    return mergeCollections(JSON.parse(storage?.getItem(waitKey(profileId)) ?? '{}'), {});
  } catch {
    return {};
  }
}
export function holdSticker(storage: Store, profileId: string, id: string): void {
  try {
    storage?.setItem(waitKey(profileId), JSON.stringify(addSticker(waitingStickers(storage, profileId), id).collection));
  } catch {
    // bộ nhớ bị chặn: bỏ qua
  }
}
export function clearWaiting(storage: Store, profileId: string): void {
  try {
    storage?.setItem(waitKey(profileId), '{}');
  } catch {
    // bộ nhớ bị chặn: bỏ qua
  }
}
export const plusWaiting = (server: Collection, waiting: Collection): Collection => {
  const out = { ...server };
  for (const [id, n] of Object.entries(waiting)) out[id] = Math.min(MAX_COUNT, (out[id] ?? 0) + n);
  return out;
};

// Phần máy bé có nhiều hơn máy chủ: cần gửi lên (POST /api/stickers { merge }).
export function aheadOf(local: Collection, server: Collection): Collection {
  return Object.fromEntries(Object.entries(local).filter(([id, n]) => n > (server[id] ?? 0)));
}

export function addSticker(collection: Collection, id: string): { collection: Collection; isNew: boolean; count: number } {
  if (!isSticker(id)) return { collection: { ...collection }, isNew: false, count: 0 };
  const before = collection[id] ?? 0;
  const count = Math.min(MAX_COUNT, before + 1);
  return { collection: { ...collection, [id]: count }, isNew: before === 0, count };
}
