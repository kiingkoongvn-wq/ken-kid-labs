// Danh sách nhân vật của Brain Battle: bốn chiến binh cho bé chọn, năm quái vật do máy điều khiển, và chiêu của từng người
// (specs/battle.md, BTL-23, BTL-24). Chỉ có dữ liệu; hình 3D ở arena3d/, hình 2D ở Fighter.tsx và Monster.tsx.
import type { ItemId, Worn } from '@/lib/game/gear.ts';

export type FighterId = 'ren' | 'sora' | 'yuki' | 'tora';
export type BossId = 'kaede' | 'tengu' | 'setsuga' | 'narukami' | 'ryuo';
export type MonsterId = 'drago' | 'kongo' | 'raiju' | 'gale' | 'golmo' | BossId;
export type ActorId = FighterId | MonsterId;
export const FIGHTER_IDS: FighterId[] = ['ren', 'sora', 'yuki', 'tora'];
export const MONSTER_IDS: MonsterId[] = ['drago', 'kongo', 'raiju', 'gale', 'golmo'];
// Boss của năm vùng trên bản đồ, theo thứ tự vùng (specs/ban-do.md, MAP-21).
export const BOSS_IDS: BossId[] = ['kaede', 'tengu', 'setsuga', 'narukami', 'ryuo'];
export const isBoss = (v: unknown): v is BossId => BOSS_IDS.includes(v as BossId);
export const isFighter = (v: unknown): v is FighterId => FIGHTER_IDS.includes(v as FighterId);
export const isMonster = (v: unknown): v is MonsterId => MONSTER_IDS.includes(v as MonsterId) || isBoss(v);

export type Element = 'steel' | 'fire' | 'wind' | 'earth' | 'thunder' | 'ice' | 'seal';
// Hiệu ứng vẽ được (arena3d/magic.ts). Bốn cái cuối là cảnh dài của tuyệt chiêu đầu tiên.
export type Spell =
  | 'slash' | 'claws' | 'fireball' | 'pillar' | 'breath' | 'blades' | 'tornado' | 'spikes' | 'boulder' | 'roar' | 'bolt' | 'chain' | 'shards' | 'crystals' | 'seals' | 'feathers' | 'circle'
  | 'crimson' | 'storm' | 'moon' | 'drum';
export type Motion = 'attack' | 'sweep' | 'cast' | 'breath' | 'slam' | 'special' | 'throw' | 'summon';
export type Move = { name: string; ja: string; element: Element; motion: Motion; spells: Spell[]; end?: Spell[]; color?: string }; // end: nhịp kết liễu của tuyệt chiêu; color: màu của vũ khí đang cầm
export type Actor = { name: string; kind: string; ja: string; color: string; glow: string; moves: Move[]; ults: Move[] };

const m = (name: string, ja: string, element: Element, motion: Motion, spells: Spell[], end?: Spell[]): Move => ({ name, ja, element, motion, spells, end });

export const FIGHTERS: Record<FighterId, Actor> = {
  ren: {
    name: 'Ren', kind: 'Samurai', ja: '侍', color: '#ff7a45', glow: '#b3261e',
    moves: [m('Straight Cut', '一文字', 'steel', 'attack', ['slash']), m('Fireball', '火の玉', 'fire', 'cast', ['circle', 'fireball']), m('Swallow Cut', '燕返し', 'wind', 'sweep', ['slash', 'blades']), m('Fire Pillar', '火柱', 'fire', 'slam', ['circle', 'pillar'])],
    ults: [m('Crimson Slash', '紅蓮斬', 'fire', 'special', ['crimson']), m('Fire Tornado', '火炎竜巻', 'fire', 'summon', ['circle', 'tornado', 'fireball'], ['tornado', 'pillar'])],
  },
  sora: {
    name: 'Sora', kind: 'Ninja', ja: '忍者', color: '#7ff0c8', glow: '#4b3a9e',
    moves: [m('Kunai Strike', '苦無突き', 'steel', 'attack', ['slash']), m('Flying Seals', '飛び札', 'seal', 'cast', ['seals']), m('Wind Blades', '風の刃', 'wind', 'cast', ['circle', 'blades']), m('Whirlwind', '旋風', 'wind', 'sweep', ['tornado'])],
    ults: [m('Shuriken Storm', '手裏剣嵐', 'steel', 'throw', ['storm']), m('Thunder Seals', '雷の札', 'seal', 'summon', ['circle', 'seals'], ['circle', 'seals', 'bolt'])],
  },
  yuki: {
    name: 'Yuki', kind: 'Snow guard', ja: '雪の番人', color: '#a9e4ff', glow: '#2b7fb8',
    moves: [m('Wide Sweep', '薙ぎ払い', 'steel', 'sweep', ['slash']), m('Icicle Shot', '氷柱', 'ice', 'cast', ['circle', 'shards']), m('Ice Garden', '氷の庭', 'ice', 'slam', ['circle', 'crystals']), m('Blizzard', '吹雪', 'wind', 'cast', ['tornado', 'shards'])],
    ults: [m('Snow Moon', '雪月花', 'ice', 'special', ['moon']), m('Frozen World', '氷の世界', 'ice', 'summon', ['circle', 'tornado', 'shards'], ['circle', 'crystals', 'blades'])],
  },
  tora: {
    name: 'Tora', kind: 'Oni', ja: '鬼', color: '#ffe26b', glow: '#b86a00',
    moves: [m('Oni Smash', '鬼殴り', 'steel', 'attack', ['slash']), m('Lightning', '落雷', 'thunder', 'cast', ['circle', 'bolt']), m('Ground Break', '地割れ', 'earth', 'slam', ['spikes']), m('Rock Throw', '岩投げ', 'earth', 'cast', ['boulder'])],
    ults: [m('Thunder Drum', '雷神太鼓', 'thunder', 'special', ['drum']), m('Big Eruption', '大噴火', 'earth', 'summon', ['circle', 'spikes', 'boulder'], ['spikes', 'pillar'])],
  },
};

export const MONSTERS: Record<MonsterId, Actor> = {
  drago: {
    name: 'Drago', kind: 'Fire dragon', ja: '火竜', color: '#ff6a2c', glow: '#8e1f1f', ults: [m('Dragon Inferno', '竜炎獄', 'fire', 'summon', ['circle', 'fireball', 'pillar'], ['pillar', 'tornado'])],
    moves: [m('Fire Breath', '炎の息', 'fire', 'breath', ['breath']), m('Dragon Claw', '竜の爪', 'steel', 'sweep', ['claws']), m('Fireball', '火の玉', 'fire', 'cast', ['circle', 'fireball']), m('Fire Pillar', '火柱', 'fire', 'slam', ['circle', 'pillar'])],
  },
  kongo: {
    name: 'Kongo', kind: 'Giant ape', ja: '大猿', color: '#e0a060', glow: '#5a3a24', ults: [m('Mountain Fall', '山崩し', 'earth', 'summon', ['circle', 'boulder', 'spikes'], ['spikes', 'roar'])],
    moves: [m('Ground Pound', '地響き', 'earth', 'slam', ['spikes']), m('Rock Throw', '岩投げ', 'earth', 'cast', ['boulder']), m('Giant Fist', '巨大な拳', 'steel', 'attack', ['claws']), m('Mighty Roar', '雄叫び', 'wind', 'breath', ['roar'])],
  },
  raiju: {
    name: 'Raiju', kind: 'Thunder beast', ja: '雷獣', color: '#9ab8ff', glow: '#3a2f9e', ults: [m('Thousand Bolts', '千雷', 'thunder', 'summon', ['circle', 'chain', 'bolt'], ['bolt', 'chain'])],
    moves: [m('Lightning', '落雷', 'thunder', 'cast', ['circle', 'bolt']), m('Thunder Claw', '雷の爪', 'thunder', 'sweep', ['claws', 'chain']), m('Shock Wave', '電撃', 'thunder', 'breath', ['chain']), m('Thunder Roar', '雷の雄叫び', 'thunder', 'breath', ['roar', 'bolt'])],
  },
  gale: {
    name: 'Gale', kind: 'Storm bird', ja: '嵐の鳥', color: '#8ff0d8', glow: '#137a78', ults: [m('Hurricane', '大嵐', 'wind', 'summon', ['circle', 'tornado', 'feathers'], ['tornado', 'blades'])],
    moves: [m('Tornado', '竜巻', 'wind', 'cast', ['circle', 'tornado']), m('Feather Rain', '羽の雨', 'wind', 'cast', ['feathers']), m('Sky Dive', '急降下', 'steel', 'attack', ['claws']), m('Wind Blades', '風の刃', 'wind', 'sweep', ['blades'])],
  },
  golmo: {
    name: 'Golmo', kind: 'Ice giant', ja: '氷の巨人', color: '#9fe0ff', glow: '#2a5f9e', ults: [m('Ice Age', '氷河期', 'ice', 'summon', ['circle', 'crystals', 'shards'], ['crystals', 'tornado'])],
    moves: [m('Ice Garden', '氷の庭', 'ice', 'slam', ['circle', 'crystals']), m('Icicle Shot', '氷柱', 'ice', 'cast', ['shards']), m('Ice Fist', '氷の拳', 'steel', 'attack', ['claws']), m('Blizzard', '吹雪', 'wind', 'breath', ['tornado', 'shards'])],
  },
  // Năm boss (MAP-21).
  kaede: {
    name: 'Kaede', kind: 'Maple guardian', ja: '楓の大樹', color: '#ff9a3c', glow: '#7a2f1c',
    moves: [m('Root Rise', '根の突き上げ', 'earth', 'slam', ['spikes']), m('Leaf Blades', '紅葉の刃', 'wind', 'cast', ['circle', 'blades']), m('Log Punch', '丸太の拳', 'steel', 'attack', ['claws']), m('Leaf Storm', '紅葉嵐', 'wind', 'breath', ['feathers', 'tornado'])],
    ults: [m('Autumn Fire', '紅葉の炎', 'fire', 'summon', ['circle', 'feathers', 'pillar'], ['pillar', 'spikes'])],
  },
  tengu: {
    name: 'Tengu', kind: 'Wind master', ja: '大天狗', color: '#7dffd0', glow: '#14535a',
    moves: [m('Fan Gust', '団扇の風', 'wind', 'sweep', ['blades']), m('Wind Seals', '風の札', 'seal', 'cast', ['circle', 'seals']), m('Crow Dive', '烏の急降下', 'steel', 'attack', ['claws']), m('Twister', '竜巻', 'wind', 'cast', ['circle', 'tornado'])],
    ults: [m('Great Typhoon', '大台風', 'wind', 'summon', ['circle', 'tornado', 'seals'], ['tornado', 'blades', 'bolt'])],
  },
  setsuga: {
    name: 'Setsuga', kind: 'Ice yeti', ja: '雪男の王', color: '#8fe3ff', glow: '#1d4f9a',
    moves: [m('Avalanche', '雪崩', 'ice', 'slam', ['crystals', 'spikes']), m('Icicle Rain', '氷柱の雨', 'ice', 'cast', ['circle', 'shards']), m('Frost Punch', '霜の拳', 'steel', 'attack', ['claws']), m('Frozen Roar', '凍てつく雄叫び', 'ice', 'breath', ['roar', 'shards'])],
    ults: [m('Absolute Zero', '絶対零度', 'ice', 'summon', ['circle', 'tornado', 'crystals'], ['crystals', 'shards'])],
  },
  narukami: {
    name: 'Narukami', kind: 'Thunder general', ja: '雷将', color: '#ffe95c', glow: '#40247f',
    moves: [m('Drum Beat', '雷太鼓', 'thunder', 'slam', ['bolt', 'roar']), m('Chain Bolt', '連雷', 'thunder', 'cast', ['circle', 'chain']), m('Storm Fist', '嵐の拳', 'steel', 'attack', ['claws', 'chain']), m('Spark Wave', '火花の波', 'thunder', 'breath', ['chain', 'blades'])],
    ults: [m('Heaven Strike', '天雷', 'thunder', 'summon', ['circle', 'bolt', 'chain'], ['bolt', 'spikes'])],
  },
  ryuo: {
    name: 'Ryuo', kind: 'Dragon king', ja: '炎竜王', color: '#ff7a1f', glow: '#5c0f1c',
    moves: [m('Royal Breath', '王の息', 'fire', 'breath', ['breath']), m("King's Claw", '王の爪', 'steel', 'sweep', ['claws', 'blades']), m('Meteor', '隕石', 'fire', 'cast', ['circle', 'boulder', 'fireball']), m('Lava Pillar', '溶岩柱', 'fire', 'slam', ['circle', 'pillar', 'spikes'])],
    ults: [m("Dragon King's Wrath", '竜王の怒り', 'fire', 'summon', ['circle', 'fireball', 'tornado'], ['pillar', 'bolt', 'spikes'])],
  },
};
export const ACTORS: Record<ActorId, Actor> = { ...FIGHTERS, ...MONSTERS };

// Lần ra đòn thứ nth (từ 0) của một nhân vật dùng chiêu nào: lần lượt, để bé thấy hết các chiêu.
export function moveOf(who: ActorId, special: boolean, nth: number): Move {
  const { moves, ults } = ACTORS[who];
  const list = special && ults.length ? ults : moves;
  return list[Math.max(0, nth) % list.length];
}
// Vũ khí đang đeo đổi hẳn nguyên tố và màu của chiêu chém thường; chiêu có nguyên tố riêng chỉ thêm phép; tuyệt chiêu giữ nguyên (MAP-30).
const ARMS: Partial<Record<ItemId, { element: Element; color: string; spell: Spell }>> = {
  'maple-sword': { element: 'wind', color: '#ffa04a', spell: 'feathers' },
  'wind-bow': { element: 'wind', color: '#7dffd0', spell: 'blades' },
  'ice-spear': { element: 'ice', color: '#8fe3ff', spell: 'shards' },
  'thunder-hammer': { element: 'thunder', color: '#ffe95c', spell: 'bolt' },
  'dragon-sword': { element: 'fire', color: '#ff5a2c', spell: 'pillar' },
};
export function armed(move: Move, worn: Worn): Move {
  const arm = worn.weapon && ARMS[worn.weapon];
  if (!arm || move.motion === 'special' || move.motion === 'throw' || move.motion === 'summon') return move;
  const spells = [...new Set([...move.spells, arm.spell])];
  return move.element === 'steel' ? { ...move, element: arm.element, color: arm.color, spells } : { ...move, spells };
}
// Quái vật của từng chặng trên bản đồ (specs/ban-do.md): năm quái vật thay phiên, trận cuối vùng là boss.
export const stageMonster = (region: number, step: number): MonsterId => (step === 11 ? BOSS_IDS[region] : MONSTER_IDS[(region * 2 + step - 1) % MONSTER_IDS.length]);
export const pickMonster = (seed: number): MonsterId => MONSTER_IDS[seed % MONSTER_IDS.length];
