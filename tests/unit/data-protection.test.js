// Kiểm tra tĩnh: khóa bí mật không nằm trong repo, schema giữ đúng quyền truy cập.
import { describe, it, expect } from 'vitest';
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => readFileSync(new URL(p, ROOT), 'utf8');
const tracked = () =>
  execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], { cwd: ROOT })
    .toString()
    .split('\0')
    .filter((f) => f && !f.endsWith('package-lock.json') && !/\.(png|jpe?g|gif|webp|ico|woff2?)$/i.test(f));

// Mẫu khóa thật: đủ dài để không bắt nhầm khóa giả như "sb_secret_fake".
const SECRET_PATTERNS = [
  /sb_secret_[A-Za-z0-9_-]{20,}/,
  /eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{10,}/,
  /^[ \t]*(SUPABASE_SECRET_KEY|ADMIN_PASSWORD|SESSION_SECRET|FAMILY_CODE)[ \t]*=[ \t]*\S+/m,
];
const SECRET_NAMES = /SUPABASE_SECRET_KEY|ADMIN_PASSWORD|SESSION_SECRET|FAMILY_CODE|service_role/;

describe('không lộ khóa bí mật', () => {
  it('SEC-01: mẫu quét bắt dòng biến bí mật có giá trị, không bắt khóa giả hay biến trống', () => {
    const hit = (s) => SECRET_PATTERNS.some((re) => re.test(s));
    expect(hit('SESSION_SECRET=' + 'x9Q7zW4kL2p')).toBe(true);
    expect(hit('FAMILY_CODE=' + 'x9Q7zW4kL2p')).toBe(true);
    expect(hit('sb_' + 'secret_' + 'A1b2C3d4E5f6G7h8I9j0K1l2')).toBe(true);
    expect(hit('sb_secret_fake')).toBe(false);
    expect(hit('SESSION_SECRET=\nFAMILY_CODE=')).toBe(false);
  });

  it('SEC-01: không file nào trong repo chứa khóa thật', () => {
    const hits = [];
    for (const f of tracked()) {
      let text;
      try {
        text = read(f);
      } catch {
        continue;
      }
      for (const re of SECRET_PATTERNS) if (re.test(text)) hits.push(`${f}: ${re}`);
    }
    expect(hits).toEqual([]);
  });

  it('SEC-02: .gitignore chặn .env, .env.* và .dev.vars', () => {
    const gi = read('.gitignore').split('\n').map((l) => l.trim());
    expect(gi).toEqual(expect.arrayContaining(['.env', '.env.*', '!.env.example', '.dev.vars']));
    const check = (p) => {
      try {
        execFileSync('git', ['check-ignore', '-q', p], { cwd: ROOT });
        return true;
      } catch {
        return false;
      }
    };
    expect(check('.env')).toBe(true);
    expect(check('.env.production')).toBe(true);
    expect(check('.dev.vars')).toBe(true);
    expect(check('.env.example')).toBe(false);
  });

  it('SEC-03: .env.example không có giá trị thật', () => {
    const text = read('.env.example');
    for (const name of ['SUPABASE_URL', 'SUPABASE_SECRET_KEY', 'ADMIN_PASSWORD', 'SESSION_SECRET', 'FAMILY_CODE']) expect(text).toMatch(new RegExp(`^${name}=$`, 'm'));
    const assigned = text
      .split('\n')
      .filter((l) => /^\s*[A-Z_]+\s*=/.test(l))
      .filter((l) => l.split('=').slice(1).join('=').trim() !== '');
    expect(assigned).toEqual([]);
  });

  it('SEC-06: code giao diện không nhắc tới biến bí mật', () => {
    const ui = (f) => /^(app|components|content|lib)\//.test(f) && !f.startsWith('lib/server/');
    const files = tracked().filter(ui);
    expect(files.length).toBeGreaterThan(0);
    expect(files.filter((f) => SECRET_NAMES.test(read(f)))).toEqual([]);
  });

  it('SEC-07: lib/server/ có server-only, code trình duyệt không import lib/server/', () => {
    const server = tracked().filter((f) => f.startsWith('lib/server/') && /\.tsx?$/.test(f));
    expect(server.length).toBeGreaterThan(0);
    expect(server.filter((f) => !/^import 'server-only';$/m.test(read(f)))).toEqual([]);
    const client = tracked().filter((f) => /\.(tsx?|jsx?)$/.test(f) && /^['"]use client['"]/m.test(read(f)));
    expect(client.length).toBeGreaterThan(0);
    expect(client.filter((f) => /lib\/server/.test(read(f)))).toEqual([]);
  });
});

describe('quyền trong database (supabase/migrations)', () => {
  const dir = new URL('supabase/migrations/', ROOT);
  const files = readdirSync(dir).filter((f) => f.endsWith('.sql')).sort();
  const sql = files.map((f) => readFileSync(new URL(f, dir), 'utf8')).join('\n').toLowerCase();

  it('PRG-10: 3 bảng bật RLS, không có policy, thu hồi quyền anon/authenticated', () => {
    expect(files.length).toBeGreaterThan(0);
    for (const t of ['kid_profiles', 'kid_attempts', 'kid_reviews']) {
      expect(sql).toContain(`create table public.${t}`);
      expect(sql).toContain(`alter table public.${t} enable row level security`);
      expect(sql).toContain(`revoke all on table public.${t} from anon, authenticated`);
      expect(sql).not.toMatch(new RegExp(`grant[^;]*public\\.${t}[^;]*to[^;]*\\b(anon|authenticated|public)\\b`));
    }
    expect(sql).not.toContain('create policy');
  });

  it('PRG-10: khóa ngoại xóa theo hồ sơ; ràng buộc độ dài khớp API', () => {
    expect((sql.match(/references public\.kid_profiles\s*\(id\)\s*on delete cascade/g) || []).length).toBe(2);
    for (const c of [
      'check (char_length(display_name) between 1 and 20)',
      'check (grade between 7 and 9)',
      "check (game in ('math'))",
      'check (char_length(answer) <= 40)',
      'check (tier between 1 and 3)',
      'check (time_ms between 0 and 3600000)',
      'check (level between 1 and 5)',
    ])
      expect(sql).toContain(c);
    expect(sql).toContain("check (skill ~ '^[a-z0-9_.]{1,40}$')");
    expect(sql).toContain('primary key (profile_id, skill)');
    expect(sql).not.toMatch(/\b(ip|user_agent|email|birthday)\b\s+(text|inet)/);
  });
});

describe('robots.txt', () => {
  it('PRF-11: chặn công cụ tìm kiếm vào toàn bộ ứng dụng', () => {
    expect(read('public/robots.txt')).toMatch(/^Disallow: \/$/m);
  });
});
