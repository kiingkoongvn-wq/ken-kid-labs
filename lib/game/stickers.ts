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

export function addSticker(collection: Collection, id: string): { collection: Collection; isNew: boolean; count: number } {
  if (!isSticker(id)) return { collection: { ...collection }, isNew: false, count: 0 };
  const before = collection[id] ?? 0;
  const count = Math.min(MAX_COUNT, before + 1);
  return { collection: { ...collection, [id]: count }, isNew: before === 0, count };
}
