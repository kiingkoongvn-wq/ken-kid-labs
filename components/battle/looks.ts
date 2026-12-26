// Quái vật lên cấp trên bản đồ (specs/ban-do.md, MAP-18, MAP-19, MAP-22): cấp, độ to, tên và chiêu theo chặng.
// Chỉ có dữ liệu và phép tính; hình 3D ở arena3d/gear.ts và aura.ts, hình 2D ở Monster.tsx.
import { ACTORS, isBoss, moveOf, type MonsterId, type Move } from './cast.ts';
import { stageInfo } from '@/lib/game/adventure.ts';

// rank 0 là Quick Fight; 1–5 là vùng 小4 … 中2. grow: 0 ở chặng 1, 1 ở chặng 10. rage: boss đã đổi dạng.
export type FoeLook = { rank: number; grow: number; rage: boolean; boss: boolean };
export const PLAIN: FoeLook = { rank: 0, grow: 0, rage: false, boss: false };
export function lookOf(stage: number, rage: boolean): FoeLook {
  const { region, step, boss } = stageInfo(stage);
  return { rank: region + 1, grow: boss ? 0 : (step - 1) / 9, rage: boss && rage, boss };
}

const SCALE = [1, 0.76, 0.88, 0.97, 1.03, 1.1];
export const scaleOf = ({ rank, grow, rage, boss }: FoeLook) => (boss ? (rage ? 1.1 : 1) : SCALE[rank] * (1 + 0.08 * grow));

const TITLE = ['', 'Baby ', 'Horned ', 'Armored ', 'Rune ', 'Titan '];
export const foeName = (who: MonsterId, look: FoeLook) => `${isBoss(who) ? '' : TITLE[look.rank]}${ACTORS[who].name}`;

// Lần ra đòn thứ nth: cấp thấp ít chiêu, 中2 bốn đòn có một tuyệt chiêu, boss đổi dạng thì cách một đòn lại ra tuyệt chiêu.
const MOVES = [4, 2, 3, 4, 4, 4];
export function foeMove(who: MonsterId, look: FoeLook, nth: number): Move {
  const { moves, ults } = ACTORS[who];
  const every = look.boss ? (look.rage ? 2 : 0) : look.rank === 5 ? 4 : 0;
  if (!look.rank) return moveOf(who, false, nth);
  if (every && nth % every === every - 1) return ults[0];
  const plain = every ? nth - Math.floor(nth / every) : nth;
  return moves[plain % (look.boss ? 4 : MOVES[look.rank])];
}
