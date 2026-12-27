// Bản đồ phiêu lưu của Brain Battle (specs/ban-do.md, MAP-01..06, MAP-10): vùng, luật từng chặng, sao, mở khóa, lưu trên máy.
// Chỉ import gear.ts: sảnh cũng dùng file này (qua save.ts) nên không được kéo theo kho câu hỏi. Câu của chặng ở stageBattle.ts.
import { cleanItems, cleanWorn, nextItem, type Worn } from './gear.ts';

export const STEPS = 11; // 10 chặng rồi trận cuối vùng
export const REGIONS = [
  { id: 'forest', name: 'Maple Forest', ja: '紅葉の森', grade: '小4' },
  { id: 'gorge', name: 'Windy Gorge', ja: '風の谷', grade: '小5' },
  { id: 'ice', name: 'Ice Mountain', ja: '氷の山', grade: '小6' },
  { id: 'peak', name: 'Thunder Peak', ja: '雷の峰', grade: '中1' },
  { id: 'castle', name: 'Fire Castle', ja: '炎の城', grade: '中2' },
] as const;
export const STAGES = REGIONS.length * STEPS;
export const NEED = 2; // số sao để đi tiếp
// Boss ra đòn thưa mà nặng (MAP-35): máu bé mất mỗi đòn và tỉ lệ câu có đòn, theo vùng.
const BOSS_DAMAGE = [14, 13, 12, 11, 10];
const BOSS_ACCURACY = [0.3, 0.25, 0.25, 0.2, 0.2];
const EXTRA_AFTER = 3;
const EXTRA_MS = 5000;
const MAX_LOSSES = 99;

export type Stage = {
  n: number;
  region: number;
  step: number; // 1..11, 11 là trận cuối vùng
  boss: boolean;
  questions: number;
  level: 1 | 2 | 3;
  foeMax: number; // máu quái vật
  damage: number; // máu bé mất mỗi đòn
  accuracy: number; // tỉ lệ câu quái vật ra đòn
  from: number; // khoảng thời gian (phần của giờ mỗi câu) quái vật bắt đầu vung tay
  to: number;
  windup: number; // vung tay bao lâu thì đòn tới (ms)
};
const isStage = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 1 && n <= STAGES;

export function stageInfo(n: number): Stage {
  if (!isStage(n)) throw new Error('chặng không hợp lệ');
  const region = Math.floor((n - 1) / STEPS);
  const step = ((n - 1) % STEPS) + 1;
  const boss = step === STEPS;
  const questions = boss ? 18 + 2 * region : 5 + 2 * region + step;
  const level = step <= 3 ? 1 : step <= 7 ? 2 : 3;
  const far = (n - 1) / (STAGES - 1); // 0 ở chặng đầu, 1 ở chặng cuối
  // Tổng đòn cả trận gần như nhau (nhẹ dần về cuối vì đòn tới sớm hơn) dù trận dài hay ngắn, nên bé không thua chỉ vì nhiều câu.
  return {
    n,
    region,
    step,
    boss,
    questions,
    level,
    foeMax: 11 * questions,
    damage: boss ? BOSS_DAMAGE[region] : Math.round((145 - 35 * far) / questions),
    accuracy: boss ? BOSS_ACCURACY[region] : [0.5, 0.6, 0.7][level - 1],
    from: 0.6 - 0.28 * far,
    to: 0.85 - 0.28 * far,
    windup: Math.round(1500 - 600 * far),
  };
}

// ---------- sao và mở chặng ----------
export function starsFor(status: string, correct: number, answered: number): number {
  if (status !== 'won' || answered < 1) return 0;
  return correct * 10 >= answered * 9 ? 3 : correct * 10 >= answered * 7 ? 2 : 1;
}

export const totalStars = (stars: readonly number[]) => stars.reduce((a, b) => a + b, 0);

// Vùng của lớp trong hồ sơ và các vùng thấp hơn mở sẵn; vùng cao hơn cần qua trận cuối vùng trước.
const regionOpen = (stars: readonly number[], region: number, grade: number) => region <= Math.max(4, Math.min(grade, 8)) - 4 || (stars[region * STEPS - 1] ?? 0) >= NEED;

export function isOpen(stars: readonly number[], n: number, grade: number): boolean {
  if (!isStage(n)) return false;
  const { region, step } = stageInfo(n);
  return step === 1 ? regionOpen(stars, region, grade) : (stars[n - 2] ?? 0) >= NEED;
}

// Chặng nên chơi tiếp: chặng chưa đủ sao đầu tiên của vùng cao nhất bé đã chơi; xong vùng đó thì sang vùng sau.
// from: vùng (theo lớp 4–8) bố mẹ đã đặt thì bắt đầu tìm từ đó (LVL-10).
export function currentStage(stars: readonly number[], grade: number, from?: number): number {
  const last = from ? (Math.min(from, 8) - 4) * STEPS : stars.reduce((m, s, i) => (s > 0 ? i : m), 0);
  for (let n = Math.floor(last / STEPS) * STEPS + 1; n <= STAGES; n++) if ((stars[n - 1] ?? 0) < NEED && isOpen(stars, n, grade)) return n;
  return last + 1;
}

// ---------- lưu trên máy ----------
// losses: số lần thua liền của từng chặng, chỉ ở máy này (MAP-06).
// items, worn: vật phẩm bé có và đồ đang đeo (MAP-29).
export type MapProgress = { stars: number[]; losses: Record<string, number>; items: number[]; worn: Worn };
export type SavedMap = Omit<MapProgress, 'losses'>; // phần được lưu trên máy chủ
type Storage = { getItem(k: string): string | null; setItem(k: string, v: string): void };
const mapKey = (profileId: string) => `kl_map_${profileId}`;

export function cleanStars(v: unknown): number[] {
  const list: unknown[] = Array.isArray(v) ? v : [];
  return Array.from({ length: STAGES }, (_, i) => {
    const s = list[i];
    return s === 1 || s === 2 || s === 3 ? s : 0;
  });
}

export function cleanMap(v: { stars?: unknown; items?: unknown; worn?: unknown }): SavedMap {
  const stars = cleanStars(v.stars);
  const items = cleanItems(v.items, REGIONS.map((_, r) => stars[(r + 1) * STEPS - 1] > 0));
  return { stars, items, worn: cleanWorn(v.worn, items) };
}

export function loadMap(storage: Storage, profileId: string): MapProgress {
  let raw: Parameters<typeof cleanMap>[0] & { losses?: unknown } = {};
  try {
    raw = JSON.parse(storage.getItem(mapKey(profileId)) ?? 'null') ?? {};
  } catch {
    // Dữ liệu hỏng hoặc bộ nhớ bị chặn: bắt đầu từ 0.
  }
  const losses = raw.losses && typeof raw.losses === 'object' ? Object.entries(raw.losses) : [];
  return {
    ...cleanMap(raw),
    losses: Object.fromEntries(losses.filter(([n, c]) => isStage(Number(n)) && Number.isInteger(c) && c >= 1 && c <= MAX_LOSSES)),
  };
}

export function saveMap(storage: Storage, profileId: string, map: MapProgress): void {
  try {
    storage.setItem(mapKey(profileId), JSON.stringify({ stars: map.stars, losses: map.losses, items: map.items, worn: map.worn }));
  } catch {
    // Bộ nhớ đầy hoặc bị chặn: vẫn chơi được.
  }
}

// Vật phẩm bé sẽ nhận nếu thắng chặng n; chặng thường hay đã đủ ba món thì không có.
export function prizeOf(map: Pick<MapProgress, 'items'>, n: number) {
  const { boss, region } = stageInfo(n);
  return boss ? nextItem(map.items, region) : null;
}

export function recordStage(map: MapProgress, n: number, status: string, earned: number): MapProgress {
  const stars = map.stars.map((s, i) => (i === n - 1 ? Math.max(s, earned) : s));
  const losses = { ...map.losses };
  if (status === 'won') delete losses[n];
  else if (status === 'lost') losses[n] = Math.min(MAX_LOSSES, (losses[n] ?? 0) + 1);
  // Hạ boss thì nhận món kế tiếp của vùng (MAP-27); chỗ đeo đang trống thì đeo luôn (MAP-31).
  const prize = status === 'won' ? prizeOf(map, n) : null;
  if (!prize) return { ...map, stars, losses };
  return { stars, losses, items: map.items.map((c, r) => (r === prize.region ? c + 1 : c)), worn: { ...map.worn, [prize.slot]: map.worn[prize.slot] ?? prize.id } };
}

export const extraMs = (map: MapProgress, n: number) => ((map.losses[n] ?? 0) >= EXTRA_AFTER ? EXTRA_MS : 0);
