// Tầng của từng chủ đề khoa học tính từ kết quả đã ghi, và thông báo mở khóa ở sảnh (MHA-04, MHA-07). Hàm thuần.
import { DOWN_BELOW, UP_AT, WINDOW } from './tier.ts';
import type { Template } from './templates.ts';

// max: Vật chất có tầng 5 (MHA-08). Danh sách khớp TOPICS của science.ts (test giữ); không import để sảnh khỏi tải kho câu hỏi.
export const LEVEL_TOPICS = [
  { id: 'life', name: 'Sự sống', max: 4 },
  { id: 'matter', name: 'Vật chất', max: 5 },
  { id: 'earth_space', name: 'Trái Đất và vũ trụ', max: 4 },
  { id: 'body', name: 'Cơ thể người', max: 4 },
  { id: 'energy', name: 'Năng lượng', max: 4 },
] as const;
export type LevelTopic = (typeof LEVEL_TOPICS)[number]['id'];
export type Level = { level: number; top: number };
export type Levels = Record<LevelTopic, Level>;

export const MATH_NAMES: Record<Template, string> = {
  'neg.add': 'Cộng số âm',
  'neg.sub': 'Trừ số âm',
  'neg.mul': 'Nhân số âm',
  'neg.div': 'Chia số âm',
  'neg.order': 'Thứ tự phép tính',
  'neg.pow': 'Lũy thừa số âm',
  'eq.basic': 'Phương trình cơ bản',
  'eq.both': 'Phương trình có x hai vế',
  'eq.paren': 'Phương trình có ngoặc',
  'expr.simplify': 'Thu gọn biểu thức',
  'expr.distribute': 'Phá ngoặc',
  'expr.subst': 'Thay số vào x',
  'prop.direct': 'Tỉ lệ thuận',
  'prop.inverse': 'Tỉ lệ nghịch',
  'sqrt.basic': 'Căn bậc hai cơ bản',
  'sqrt.calc': 'Nhân, chia căn',
  'sqrt.mix': 'Cộng, trừ căn',
  'expr.xy': 'Biểu thức có x và y',
  'func.linear': 'Hàm số bậc nhất',
  'neg.mix': 'Số âm',
  'sqrt.simplify': 'Căn bậc hai',
};

const MAX_TIER = 5;
const isTier = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= MAX_TIER;

type Row = { correct: boolean; clean: boolean };

// rows: kết quả khoa học, mới trước cũ sau, chưa tin cậy. Mỗi tầng xét riêng các câu của tầng đó.
export function scienceLevels(rows: unknown): Levels {
  const byTier = new Map<string, Row[]>();
  for (const r of Array.isArray(rows) ? rows : []) {
    if (!r || typeof r !== 'object') continue;
    const { skill, tier, correct, hint_used: hint } = r as Record<string, unknown>;
    if (typeof skill !== 'string' || !isTier(tier) || typeof correct !== 'boolean') continue;
    const key = `${skill}:${tier}`;
    const list = byTier.get(key) ?? [];
    list.push({ correct, clean: correct && hint !== true });
    byTier.set(key, list);
  }
  const out = {} as Levels;
  for (const { id, max } of LEVEL_TOPICS) {
    const at = (tier: number) => byTier.get(`science.${id}:${tier}`) ?? [];
    let top = 1;
    for (let tier = 1; tier <= max; tier++) if (everPassed(at(tier))) top = Math.min(max, tier + 1);
    const recent = at(top).slice(0, WINDOW);
    const down = recent.length === WINDOW && recent.filter((x) => x.correct).length < DOWN_BELOW;
    out[id] = { level: down ? Math.max(1, top - 1) : top, top };
  }
  return out;
}

// Từng có 10 câu liền nhau với ít nhất 8 đúng sạch.
function everPassed(list: Row[]): boolean {
  let clean = 0;
  for (let i = 0; i < list.length; i++) {
    if (list[i].clean) clean++;
    if (i >= WINDOW && list[i - WINDOW].clean) clean--;
    if (i >= WINDOW - 1 && clean >= UP_AT) return true;
  }
  return false;
}

// Đọc trả lời của /api/levels ở trình duyệt; sai dạng thì null (không đánh dấu, không thông báo).
export function cleanLevels(data: unknown): Levels | null {
  const s = (data as { science?: unknown } | null)?.science;
  if (!s || typeof s !== 'object') return null;
  const one = (v: unknown): Level => {
    const { level, top } = (v ?? {}) as Record<string, unknown>;
    return { level: isTier(level) ? level : 1, top: isTier(top) ? top : 1 };
  };
  return Object.fromEntries(LEVEL_TOPICS.map((t) => [t.id, one((s as Record<string, unknown>)[t.id])])) as Levels;
}

// ---------- thông báo ở sảnh ----------
export type Seen = Record<string, number>;
export type Notice = { key: string; tier: number; text: string; href: string };
export const MAX_NOTICES = 3;

const textOf = (tier: number, name: string) => `Mở khóa tầng ${tier}${tier === MAX_TIER ? ' (Chuyên gia)' : ''}: ${name}`;

export function unlockNotices(levels: Levels | null, mathTiers: Record<string, unknown>, seen: Seen): Notice[] {
  const out: Notice[] = [];
  if (levels) {
    for (const { id, name } of LEVEL_TOPICS) {
      const { top } = levels[id];
      if (top > (seen[id] ?? 1)) out.push({ key: id, tier: top, text: textOf(top, name), href: `/science?topic=${id}&tier=${top}` });
    }
  }
  // Dạng toán: chỉ báo khi đã có mốc để so; lần đầu sảnh chỉ ghi nhớ tầng hiện có (mathBaseline).
  for (const [id, name] of Object.entries(MATH_NAMES)) {
    const tier = mathTiers[id];
    if (isTier(tier) && seen[id] !== undefined && tier > seen[id]) out.push({ key: id, tier, text: textOf(tier, name), href: `/math?skill=${id}` });
  }
  return out.sort((a, b) => b.tier - a.tier).slice(0, MAX_NOTICES);
}

// Mốc cho các dạng toán máy này chưa ghi nhớ lần nào.
export function mathBaseline(mathTiers: Record<string, unknown>, seen: Seen): Seen {
  const out = { ...seen };
  for (const id of Object.keys(MATH_NAMES)) {
    const tier = mathTiers[id];
    if (out[id] === undefined && isTier(tier)) out[id] = tier;
  }
  return out;
}

type Storage = { getItem(k: string): string | null; setItem(k: string, v: string): void };
const seenKey = (profileId: string) => `kl_levels_${profileId}`;
const KEYS = new Set<string>([...LEVEL_TOPICS.map((t) => t.id), ...Object.keys(MATH_NAMES)]);
const cleanSeen = (v: unknown): Seen => (v && typeof v === 'object' && !Array.isArray(v) ? (Object.fromEntries(Object.entries(v).filter(([k, n]) => KEYS.has(k) && isTier(n))) as Seen) : {});

export function loadSeen(storage: Pick<Storage, 'getItem'>, profileId: string): Seen {
  try {
    return cleanSeen(JSON.parse(storage.getItem(seenKey(profileId)) ?? 'null'));
  } catch {
    return {};
  }
}

export function saveSeen(storage: Pick<Storage, 'setItem'>, profileId: string, seen: Seen): void {
  try {
    storage.setItem(seenKey(profileId), JSON.stringify(cleanSeen(seen)));
  } catch {
    // Bộ nhớ bị chặn hoặc đầy: lần sau báo lại, không sao.
  }
}
