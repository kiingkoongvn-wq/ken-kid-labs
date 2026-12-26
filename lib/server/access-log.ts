// Nhật ký truy cập: hồ sơ của bé được mở từ IP nào, trình duyệt nào (specs/nhat-ky-truy-cap.md).
// Nơi duy nhất trong lib/server đọc IP. Chỉ /admin xem; giữ RETENTION_DAYS ngày, trigger của kid_access lo xóa và giới hạn số dòng.
import 'server-only';
import { addDays, tokyoToday } from '../game/schedule.ts';
import { sbJson, type SupabaseConfig } from './supabase.ts';

export const RETENTION_DAYS = 90;
const MAX_SHOWN = 100;
const MAX_UA = 300;
const IP_RE = /^(?:\d{1,3}(?:\.\d{1,3}){3}|(?=.*:)[0-9a-f:.]{2,45})$/i;
const CONTROL = /[\u0000-\u001f\u007f-\u009f]/g;

// Việc chạy sau khi đã trả lời; route truyền `after` của Next.js (AUD-03).
export type Later = (job: () => Promise<void>) => void;

// Hẹn ghi một lượt vào của bé. Không bao giờ ném lỗi: nhật ký hỏng không được chặn bé vào chơi.
export function logAccess(request: Request, cfg: SupabaseConfig, profileId: string, later?: Later) {
  const ip = request.headers.get('CF-Connecting-IP') ?? '';
  if (!later || !IP_RE.test(ip)) return;
  const now = new Date();
  // Không gửi first_at: dòng mới lấy giờ mặc định, dòng đã có thì giữ giờ đầu (AUD-01).
  const row = {
    profile_id: profileId,
    day: tokyoToday(now),
    ip,
    user_agent: (request.headers.get('User-Agent') ?? '').replace(CONTROL, '').slice(0, MAX_UA).replace(/[\ud800-\udbff]$/, ''), // không để nửa emoji ở cuối: Postgres từ chối cả dòng
    last_at: now.toISOString(),
  };
  later(async () => {
    try {
      await sbJson(cfg, 'kid_access?on_conflict=profile_id,day,ip,user_agent', {
        method: 'POST',
        headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
        body: JSON.stringify(row),
      });
    } catch {
      console.error('[access-log] không ghi được');
    }
  });
}

export type AccessRow = { day: string; ip: string; user_agent: string; first_at: string; last_at: string };

// Nhật ký của một bé cho /admin; null là đọc lỗi (AUD-08).
export async function loadAccess(cfg: SupabaseConfig, profileId: string): Promise<AccessRow[] | null> {
  try {
    const oldest = addDays(tokyoToday(), -RETENTION_DAYS);
    const rows = await sbJson<AccessRow[]>(cfg, `kid_access?profile_id=eq.${profileId}&day=gt.${oldest}&select=day,ip,user_agent,first_at,last_at&order=last_at.desc&limit=${MAX_SHOWN}`);
    return Array.isArray(rows) ? rows.filter((r) => typeof r?.ip === 'string' && Date.parse(r.first_at) && Date.parse(r.last_at)) : [];
  } catch {
    return null;
  }
}

// Thứ tự quan trọng: Edge, Opera, Samsung Internet đều tự xưng là Chrome; Chrome tự xưng là Safari.
const BROWSERS: [RegExp, string][] = [
  [/Edg(?:e|A|iOS)?\//, 'Edge'],
  [/OPR\/|OPiOS\//, 'Opera'],
  [/SamsungBrowser\//, 'Samsung Internet'],
  [/Firefox\/|FxiOS\//, 'Firefox'],
  [/Chrome\/|CriOS\//, 'Chrome'],
  [/Safari\//, 'Safari'],
];
const SYSTEMS: [RegExp, string][] = [
  [/iPhone/, 'iPhone'],
  [/iPad/, 'iPad'],
  [/Android/, 'Android'],
  [/Windows/, 'Windows'],
  [/CrOS/, 'Chromebook'],
  [/Macintosh/, 'máy Mac hoặc iPad'], // iPad mặc định tự xưng là máy Mac
  [/Linux/, 'Linux'],
];

export function deviceName(ua: string) {
  const browser = BROWSERS.find(([re]) => re.test(ua))?.[1];
  const system = SYSTEMS.find(([re]) => re.test(ua))?.[1];
  if (!browser && !system) return 'Trình duyệt không rõ';
  return `${browser ?? 'Trình duyệt không rõ'} trên ${system ?? 'máy không rõ'}`;
}
