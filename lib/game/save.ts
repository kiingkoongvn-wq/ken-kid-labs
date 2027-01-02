// Bản lưu đầy đủ của một bé (specs/luu-db.md, SAV-02..06, SAV-18): làm sạch, gộp hai bản, đọc và ghi bản trên máy.
// Logic thuần, chạy ở cả trình duyệt và máy chủ. Mọi dữ liệu vào đều chưa tin cậy và phải qua cleanSave.
import { GAMES, type Best } from './celebration.ts';
import * as science from './science.ts';
import * as code from './codequest.ts';
import * as logic from './logiclab.ts';
import * as reading from './reading.ts';
import { loadDaily, saveDaily, type DailyRecord } from './daily.ts';
import { loadSeen, saveSeen, type Seen } from './levels.ts';
import { THEMES, loadTier, type Theme, type TierState } from './memory.ts';
import { TEMPLATES, tierRange, type Template } from './templates.ts';
import { WINDOW, type Mark } from './tier.ts';
import { loadRecord, saveRecord, type BattleRecord } from './battle.ts';
import { cleanMap, loadMap, saveMap, type SavedMap } from './adventure.ts';
import { SLOTS } from './gear.ts';
import { cleanRobot, loadRobot, saveRobot, type RobotSave } from './robot.ts';
import { cleanCases, keepBest, loadCases, saveCases, type CaseSave } from './cases.ts';
import { addDays, tokyoToday } from './schedule.ts';

export type Counts = { wins: number; losses: number; draws: number };
export type MathMark = { tier: number | null; history: Mark[] };
export type Save = {
  science: science.Progress;
  code: code.Progress;
  logic: logic.Progress;
  reading: reading.Progress;
  daily: DailyRecord | null;
  best: Best;
  levels: Seen;
  memory: Record<Theme, TierState>;
  math: { learned: Template[]; warmup: string | null; marks: Record<Template, MathMark> };
  battle: { devices: Record<string, Counts>; streak: number; best: number };
  map: SavedMap; // sao từng chặng, vật phẩm và đồ đang đeo (MAP-10, MAP-29)
  robot: RobotSave; // Code Quest: sao từng màn và trang phục robot (RBT-11)
  cases: CaseSave; // Logic Lab: sao từng vụ án (DET-11)
  warmup: number | null; // kỷ lục 百ます, mili giây
};
type Storage = { getItem(k: string): string | null; setItem(k: string, v: string): void };

const MAX_COUNT = 9999;
const MAX_DEVICES = 50;
const MAX_WARMUP = 3_600_000;
const MAX_READ = 200;
const DEVICE = /^[0-9a-f]{8}$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const COUNTS = ['wins', 'losses', 'draws'] as const;

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const count = (v: unknown, max = MAX_COUNT) => (typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= max ? v : 0);
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const fromKeys = <K extends string, V>(keys: readonly K[], f: (k: K) => V) => Object.fromEntries(keys.map((k) => [k, f(k)])) as Record<K, V>;

// Dùng lại hàm đọc của từng trò để chỉ có một chỗ kiểm dữ liệu: cho nó đọc một kho giả chứa đúng mục đó.
const only = (v: unknown): Storage => ({ getItem: () => JSON.stringify(v ?? null), setItem: () => {} });

function cleanMark(v: unknown, template: Template): MathMark {
  const { tier, history } = obj(v);
  const [min, max] = tierRange(template);
  return {
    tier: typeof tier === 'number' && Number.isInteger(tier) && tier >= min && tier <= max ? tier : null,
    history: Array.isArray(history) ? history.filter((m): m is Mark => typeof m === 'boolean' || m === 'hint').slice(-WINDOW) : [],
  };
}

function cleanDevices(v: unknown): Record<string, Counts> {
  const list = Object.entries(obj(v))
    .filter(([id]) => DEVICE.test(id))
    .map(([id, c]) => [id, fromKeys(COUNTS, (k) => count(obj(c)[k]))] as const)
    .filter(([, c]) => sum(c) > 0)
    .sort(([a, x], [b, y]) => sum(y) - sum(x) || (a < b ? -1 : 1))
    .slice(0, MAX_DEVICES);
  return Object.fromEntries(list.sort(([a], [b]) => (a < b ? -1 : 1)));
}
const sum = (c: Counts) => c.wins + c.losses + c.draws;

export function cleanSave(raw: unknown): Save {
  const r = obj(raw);
  const math = obj(r.math);
  const battle = obj(r.battle);
  const learned = Array.isArray(math.learned) ? math.learned : [];
  const read = reading.loadProgress(only(r.reading), '');
  return {
    science: science.loadProgress(only(r.science), ''),
    code: code.loadProgress(only(r.code), ''),
    logic: logic.loadProgress(only(r.logic), ''),
    reading: { topics: read.topics, read: [...new Set(read.read)].slice(-MAX_READ) },
    daily: loadDaily(only(r.daily), ''),
    best: fromKeys(GAMES, (g) => count(obj(r.best)[g], 10000)),
    levels: sortKeys(loadSeen(only(r.levels), '')),
    memory: fromKeys(THEMES, (t) => loadTier(only(r.memory), '', t)),
    math: {
      learned: TEMPLATES.filter((t) => learned.includes(t)),
      warmup: typeof math.warmup === 'string' && DATE.test(math.warmup) ? math.warmup : null,
      marks: fromKeys(TEMPLATES, (t) => cleanMark(obj(math.marks)[t], t)),
    },
    battle: { devices: cleanDevices(battle.devices), streak: count(battle.streak), best: count(battle.best) },
    map: cleanMap(obj(r.map)),
    robot: cleanRobot(r.robot),
    cases: cleanCases(r.cases),
    warmup: count(r.warmup, MAX_WARMUP) || null,
  };
}
const sortKeys = (s: Seen): Seen => Object.fromEntries(Object.entries(s).sort(([a], [b]) => (a < b ? -1 : 1)));

// ---------- gộp ----------
type Stars = { unlocked: number; stars: number[] };
const maxStars = <T extends Stars>(a: T, b: T): T => ({
  unlocked: Math.max(a.unlocked, b.unlocked),
  stars: Array.from({ length: Math.max(a.stars.length, b.stars.length) }, (_, i) => Math.max(a.stars[i] ?? 0, b.stars[i] ?? 0)),
}) as T;

// Giá trị có thể tăng hay giảm (SAV-04): lấy bên đã đổi so với bản khớp lần trước; cả hai cùng đổi thì `prefer` chọn.
function pick<T>(server: T, local: T, base: T, prefer: (server: T, local: T) => T): T {
  if (same(server, local) || same(local, base)) return server;
  if (same(server, base)) return local;
  return prefer(server, local);
}

// SAV-05: mỗi bản ghi là một đoạn ngày liền nhau; hai đoạn chạm hay chồng nhau thì nối thành một chuỗi.
export function mergeDaily(a: DailyRecord | null, b: DailyRecord | null): DailyRecord | null {
  if (!a || !b) return a ?? b;
  const [old, recent] = a.lastDate < b.lastDate ? [a, b] : [b, a];
  const best = Math.max(a.best, b.best);
  const start = (d: DailyRecord) => addDays(d.lastDate, 1 - Math.max(1, d.streak));
  const joined = addDays(old.lastDate, 1) >= start(recent);
  const from = joined && start(old) < start(recent) ? start(old) : start(recent);
  const streak = Math.max(recent.streak, Math.round((Date.parse(recent.lastDate) - Date.parse(from)) / 86400000) + 1);
  const top = old.lastDate === recent.lastDate && (old.correct > recent.correct || (old.correct === recent.correct && old.stars > recent.stars)) ? old : recent;
  return { lastDate: recent.lastDate, streak, best: Math.max(best, streak), correct: top.correct, stars: top.stars };
}

export function mergeSave(server: Save, local: Save, base: Save | null = null): Save {
  const b = base ?? cleanSave(null);
  const devices = fromKeys([...new Set([...Object.keys(server.battle.devices), ...Object.keys(local.battle.devices)])], (id) =>
    fromKeys(COUNTS, (k) => Math.max(server.battle.devices[id]?.[k] ?? 0, local.battle.devices[id]?.[k] ?? 0)),
  );
  const levels = { ...server.levels };
  for (const [k, n] of Object.entries(local.levels)) levels[k] = Math.max(levels[k] ?? 0, n);
  const times = [server.warmup, local.warmup].filter((n): n is number => n !== null);
  return {
    science: fromKeys(science.TOPICS, (t) => maxStars(server.science[t], local.science[t])),
    code: maxStars(server.code, local.code),
    logic: maxStars(server.logic, local.logic),
    reading: {
      topics: fromKeys(reading.TOPICS, (t) => maxStars(server.reading.topics[t], local.reading.topics[t])),
      // Đoạn vừa đọc trên máy này nằm cuối danh sách để được tránh lâu nhất; đã có đủ ở máy chủ thì giữ thứ tự cũ.
      read: local.reading.read.every((id) => server.reading.read.includes(id)) ? server.reading.read : [...server.reading.read.filter((id) => !local.reading.read.includes(id)), ...local.reading.read].slice(-MAX_READ),
    },
    daily: mergeDaily(server.daily, local.daily),
    best: fromKeys(GAMES, (g) => Math.max(server.best[g], local.best[g])),
    levels: sortKeys(levels),
    memory: fromKeys(THEMES, (t) => pick(server.memory[t], local.memory[t], b.memory[t], (s, l) => (s.tier > l.tier ? s : l))),
    math: {
      learned: TEMPLATES.filter((t) => server.math.learned.includes(t) || local.math.learned.includes(t)),
      warmup: [server.math.warmup, local.math.warmup].filter(Boolean).sort().at(-1) ?? null,
      marks: fromKeys(TEMPLATES, (t) => pick(server.math.marks[t], local.math.marks[t], b.math.marks[t], (s, l) => ((s.tier ?? 0) > (l.tier ?? 0) ? s : l))),
    },
    battle: {
      devices: cleanDevices(devices),
      streak: pick(server.battle.streak, local.battle.streak, b.battle.streak, (_, l) => l),
      best: Math.max(server.battle.best, local.battle.best),
    },
    map: {
      stars: server.map.stars.map((s, i) => Math.max(s, local.map.stars[i])),
      items: server.map.items.map((n, i) => Math.max(n, local.map.items[i])),
      worn: fromKeys(SLOTS, (k) => pick(server.map.worn[k], local.map.worn[k], b.map.worn[k], (_, l) => l)),
    },
    robot: {
      stars: server.robot.stars.map((s, i) => Math.max(s, local.robot.stars[i])),
      skin: pick(server.robot.skin, local.robot.skin, b.robot.skin, (_, l) => l),
    },
    cases: keepBest(server.cases, local.cases),
    warmup: times.length ? Math.min(...times) : null,
  };
}

// Sau khi máy chủ nhận bản gộp mà bản trên máy chưa được ghi lại (đang chơi dở): chỗ nào máy đã giống bản gộp thì coi là khớp.
export function settleBase(base: Save | null, local: Save, merged: Save): Save {
  const b = base ?? cleanSave(null);
  const next = <T>(old: T, l: T, m: T) => (same(l, m) ? m : old);
  return {
    ...merged,
    memory: fromKeys(THEMES, (t) => next(b.memory[t], local.memory[t], merged.memory[t])),
    math: { ...merged.math, marks: fromKeys(TEMPLATES, (t) => next(b.math.marks[t], local.math.marks[t], merged.math.marks[t])) },
    map: { ...merged.map, worn: fromKeys(SLOTS, (k) => next(b.map.worn[k], local.map.worn[k], merged.map.worn[k])) },
    robot: { ...merged.robot, skin: next(b.robot.skin, local.robot.skin, merged.robot.skin) },
    battle: { ...merged.battle, streak: next(b.battle.streak, local.battle.streak, merged.battle.streak) },
  };
}

export function battleTotals(s: Save): BattleRecord {
  const all = Object.values(s.battle.devices);
  const total = (k: keyof Counts) => Math.min(MAX_COUNT, all.reduce((n, c) => n + c[k], 0));
  return { wins: total('wins'), losses: total('losses'), draws: total('draws'), streak: s.battle.streak, best: s.battle.best };
}

// ---------- bản trên máy ----------
// kl_sync_<mã hồ sơ>: mã ngẫu nhiên của máy, số trận chơi ở chính máy này (own), tổng đã hiện lần trước (seen), bản đã khớp (base).
type Meta = { device: string; own: Counts; seen: Counts; base: Save | null };
const metaKey = (id: string) => `kl_sync_${id}`;
const warmupKey = (id: string) => `kl_hyakumasu_${id}`;
const mathKey = (id: string) => `kl_progress_${id}`;
const memoryKey = (id: string) => `kl_memory_${id}`;
const bestKey = (id: string) => `kl_best_${id}`;

const readJson = (storage: Storage, key: string): unknown => {
  try {
    return JSON.parse(storage.getItem(key) ?? 'null');
  } catch {
    return null;
  }
};
const write = (storage: Storage, key: string, v: unknown) => {
  try {
    storage.setItem(key, JSON.stringify(v));
  } catch {
    // Bộ nhớ đầy hoặc bị chặn: vẫn chơi được, bản ở máy chủ không mất.
  }
};
const newDevice = () => [...globalThis.crypto.getRandomValues(new Uint8Array(4))].map((n) => n.toString(16).padStart(2, '0')).join('');

function loadMeta(storage: Storage, id: string): Meta {
  const m = obj(readJson(storage, metaKey(id)));
  const counts = (v: unknown) => fromKeys(COUNTS, (k) => count(obj(v)[k]));
  return { device: typeof m.device === 'string' && DEVICE.test(m.device) ? m.device : newDevice(), own: counts(m.own), seen: counts(m.seen), base: m.base ? cleanSave(m.base) : null };
}

export const loadWarmup = (storage: Storage, id: string): number | null => count(readJson(storage, warmupKey(id)), MAX_WARMUP) || null;
export const saveWarmup = (storage: Storage, id: string, ms: number) => write(storage, warmupKey(id), ms);

export type LocalSave = { save: Save; base: Save | null; meta: Meta };

// Đọc bản trên máy. Trận mới chơi ở đây = tổng đang hiện trừ tổng lần trước, cộng vào `own` và ghi lại ngay (SAV-06).
export function readLocal(storage: Storage, id: string): LocalSave {
  const meta = loadMeta(storage, id);
  const record = loadRecord(storage, id);
  meta.own = fromKeys(COUNTS, (k) => Math.min(MAX_COUNT, meta.own[k] + Math.max(0, record[k] - meta.seen[k])));
  meta.seen = fromKeys(COUNTS, (k) => record[k]);
  write(storage, metaKey(id), meta);
  const math = obj(readJson(storage, mathKey(id)));
  const save = cleanSave({
    science: science.loadProgress(storage, id),
    code: code.loadProgress(storage, id),
    logic: logic.loadProgress(storage, id),
    reading: reading.loadProgress(storage, id),
    daily: loadDaily(storage, id),
    best: readJson(storage, bestKey(id)),
    levels: loadSeen(storage, id),
    memory: readJson(storage, memoryKey(id)),
    math: { learned: math.learned, warmup: math.warmup, marks: fromKeys(TEMPLATES, (t) => ({ tier: obj(math.tiers)[t], history: obj(math.history)[t] })) },
    battle: { devices: { [meta.device]: meta.own }, streak: record.streak, best: record.best },
    map: loadMap(storage, id),
    robot: loadRobot(storage, id),
    cases: loadCases(storage, id),
    warmup: loadWarmup(storage, id),
  });
  // Bản Daily ghi lúc đồng hồ máy còn chạy nhanh: để nguyên thì vài ngày sau nó thắng chuỗi thật (SLP-02).
  if (save.daily && save.daily.lastDate > tokyoToday()) save.daily = null;
  return { save, base: meta.base, meta };
}

export function saveBase(storage: Storage, id: string, meta: Meta, base: Save): void {
  write(storage, metaKey(id), { ...meta, base });
}

// Ghi bản gộp vào đúng các khóa mà từng trò đang đọc. Mục nào không đổi thì không ghi, để không tạo khóa thừa.
export function writeLocal(storage: Storage, id: string, before: LocalSave, merged: Save, agreed: boolean): void {
  const old = before.save;
  if (!same(old.science, merged.science)) science.saveProgress(storage, id, merged.science);
  if (!same(old.code, merged.code)) code.saveProgress(storage, id, merged.code);
  if (!same(old.logic, merged.logic)) logic.saveProgress(storage, id, merged.logic);
  if (!same(old.reading, merged.reading)) reading.saveProgress(storage, id, merged.reading);
  if (merged.daily && !same(old.daily, merged.daily)) saveDaily(storage, id, merged.daily);
  if (!same(old.best, merged.best)) write(storage, bestKey(id), merged.best);
  if (!same(old.levels, merged.levels)) saveSeen(storage, id, merged.levels);
  if (!same(old.memory, merged.memory)) write(storage, memoryKey(id), merged.memory);
  if (!same(old.math, merged.math)) {
    const { learned, warmup, marks } = merged.math;
    const tiers = Object.fromEntries(TEMPLATES.filter((t) => marks[t].tier !== null).map((t) => [t, marks[t].tier]));
    const history = Object.fromEntries(TEMPLATES.filter((t) => marks[t].history.length > 0).map((t) => [t, marks[t].history]));
    write(storage, mathKey(id), { learned, tiers, history, ...(warmup ? { warmup } : {}) });
  }
  if (merged.warmup !== null && old.warmup !== merged.warmup) saveWarmup(storage, id, merged.warmup);
  if (!same(old.map, merged.map)) saveMap(storage, id, { ...loadMap(storage, id), ...merged.map });
  if (!same(old.robot, merged.robot)) saveRobot(storage, id, merged.robot);
  if (!same(old.cases, merged.cases)) saveCases(storage, id, merged.cases);
  const total = battleTotals(merged);
  if (!same(loadRecord(storage, id), total)) saveRecord(storage, id, total);
  const seen = { wins: total.wins, losses: total.losses, draws: total.draws };
  write(storage, metaKey(id), { ...before.meta, seen, base: agreed ? merged : before.base });
}
