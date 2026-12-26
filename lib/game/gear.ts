// Vật phẩm quý hiếm và trang bị của Brain Battle (specs/ban-do.md, MAP-26..31): 15 món, chỗ đeo, phần cộng thêm.
// Không import gì: adventure.ts dùng file này và sảnh cũng tải theo.
export const SLOTS = ['weapon', 'shield', 'clothes', 'hat', 'charm'] as const;
export type Slot = (typeof SLOTS)[number];
export type ItemId =
  | 'maple-sword' | 'wood-shield' | 'travel-coat' | 'wind-bow' | 'feather-hat' | 'wind-charm' | 'ice-spear' | 'crystal-shield' | 'snow-cloak'
  | 'thunder-hammer' | 'thunder-helmet' | 'bolt-charm' | 'dragon-sword' | 'dragon-shield' | 'dragon-armor';
export type Bonus = { attack: number; block: number; hp: number }; // attack, block: phần trăm; hp: máu cộng thêm
export type Item = { id: ItemId; name: string; ja: string; slot: Slot; region: number } & Partial<Bonus>;

export const PER_BOSS = 3;
// Ba món mỗi vùng, theo thứ tự boss trao. Mặc đồ tốt nhất ở cả năm chỗ được đúng 15% đánh, 15% đỡ, 15 máu.
export const ITEMS: readonly Item[] = [
  { id: 'maple-sword', name: 'Maple Leaf Sword', ja: '楓の剣', slot: 'weapon', region: 0, attack: 3 },
  { id: 'wood-shield', name: 'Sacred Wood Shield', ja: '神木の盾', slot: 'shield', region: 0, block: 5 },
  { id: 'travel-coat', name: "Traveler's Coat", ja: '旅の衣', slot: 'clothes', region: 0, hp: 4 },
  { id: 'wind-bow', name: 'Wind Bow', ja: '風の弓', slot: 'weapon', region: 1, attack: 5 },
  { id: 'feather-hat', name: 'Feather Hat', ja: '羽根の帽子', slot: 'hat', region: 1, hp: 3 },
  { id: 'wind-charm', name: 'Wind Charm', ja: '風のお守り', slot: 'charm', region: 1, attack: 2 },
  { id: 'ice-spear', name: 'Ice Spear', ja: '氷の槍', slot: 'weapon', region: 2, attack: 7 },
  { id: 'crystal-shield', name: 'Crystal Shield', ja: '水晶の盾', slot: 'shield', region: 2, block: 10 },
  { id: 'snow-cloak', name: 'Snow Cloak', ja: '雪のマント', slot: 'clothes', region: 2, hp: 7 },
  { id: 'thunder-hammer', name: 'Thunder Hammer', ja: '雷の槌', slot: 'weapon', region: 3, attack: 9 },
  { id: 'thunder-helmet', name: 'Thunder Helmet', ja: '雷の兜', slot: 'hat', region: 3, hp: 5 },
  { id: 'bolt-charm', name: 'Lightning Charm', ja: '雷のお守り', slot: 'charm', region: 3, attack: 4 },
  { id: 'dragon-sword', name: 'Fire Dragon Sword', ja: '炎竜の剣', slot: 'weapon', region: 4, attack: 11 },
  { id: 'dragon-shield', name: 'Dragon Shield', ja: '竜の盾', slot: 'shield', region: 4, block: 15 },
  { id: 'dragon-armor', name: 'Dragon Armor', ja: '竜の鎧', slot: 'clothes', region: 4, hp: 10 },
];
const LANDS = ITEMS.length / PER_BOSS;
export const itemOf = (id: ItemId): Item => ITEMS.find((x) => x.id === id) as Item;

// items: bé có mấy món của từng vùng. Boss trao theo thứ tự nên con số là đủ biết món nào.
export type Worn = Record<Slot, ItemId | null>;
export const BARE: Worn = { weapon: null, shield: null, clothes: null, hat: null, charm: null };
export const owns = (items: readonly number[], x: Item) => (items[x.region] ?? 0) > ITEMS.filter((y) => y.region === x.region).indexOf(x);
export const ownedCount = (items: readonly number[]) => items.reduce((a, b) => a + b, 0);
export const nextItem = (items: readonly number[], region: number): Item | null => ITEMS.find((x) => x.region === region && !owns(items, x)) ?? null;

// beaten: vùng nào bé đã hạ boss. Bé hạ boss từ trước khi có trang bị được nhận bù món đầu (MAP-27).
export function cleanItems(v: unknown, beaten: readonly boolean[]): number[] {
  const list: unknown[] = Array.isArray(v) ? v : [];
  return Array.from({ length: LANDS }, (_, r) => {
    const n = list[r];
    return Math.max(n === 1 || n === 2 || n === 3 ? n : 0, beaten[r] ? 1 : 0);
  });
}
// Chỉ đeo được món đang có và đúng chỗ.
export function cleanWorn(v: unknown, items: readonly number[]): Worn {
  const raw = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
  return Object.fromEntries(SLOTS.map((s) => [s, ITEMS.find((x) => x.id === raw[s] && x.slot === s && owns(items, x))?.id ?? null])) as Worn;
}
export const wear = (worn: Worn, id: ItemId): Worn => {
  const { slot } = itemOf(id);
  return { ...worn, [slot]: worn[slot] === id ? null : id };
};
export function bonusOf(worn: Worn): Bonus {
  const on = SLOTS.flatMap((s) => (worn[s] ? [itemOf(worn[s])] : []));
  const total = (k: keyof Bonus) => on.reduce((n, x) => n + (x[k] ?? 0), 0);
  return { attack: total('attack'), block: total('block'), hp: total('hp') };
}
