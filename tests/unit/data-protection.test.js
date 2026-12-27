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
  /GOCSPX-[A-Za-z0-9_-]{20,}/, // khóa bí mật của Google (GGL-18)
  /^[ \t]*(SUPABASE_SECRET_KEY|ADMIN_PASSWORD|SESSION_SECRET|FAMILY_CODE|GOOGLE_CLIENT_SECRET|GOOGLE_HOMES)[ \t]*=[ \t]*\S+/m,
];
const SECRET_NAMES = /SUPABASE_SECRET_KEY|ADMIN_PASSWORD|SESSION_SECRET|FAMILY_CODE|GOOGLE_(CLIENT|HOMES)|service_role/;

describe('không lộ khóa bí mật', () => {
  it('SEC-01: mẫu quét bắt dòng biến bí mật có giá trị, không bắt khóa giả hay biến trống', () => {
    const hit = (s) => SECRET_PATTERNS.some((re) => re.test(s));
    expect(hit('SESSION_SECRET=' + 'x9Q7zW4kL2p')).toBe(true);
    expect(hit('FAMILY_CODE=' + 'x9Q7zW4kL2p')).toBe(true);
    expect(hit('sb_' + 'secret_' + 'A1b2C3d4E5f6G7h8I9j0K1l2')).toBe(true);
    expect(hit('GOCSPX' + '-A1b2C3d4E5f6G7h8I9j0K1l2')).toBe(true);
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

describe('nội dung và dữ liệu trên máy của Science Quiz, Daily Challenge', () => {
  it('SEC-09: không file nào trong content/ (mọi *.json) chứa liên kết hay mã: http, www., ://, <, >', () => {
    const dir = new URL('content/', ROOT);
    const files = readdirSync(dir).filter((f) => f.endsWith('.json'));
    expect(files).toEqual(expect.arrayContaining(['memory.json', 'science.json'])); // Giai đoạn 3a có thêm science.json (reading.json: xem SEC-12)
    const bad = /http|www\.|:\/\/|[<>]/i;
    const strings = (v) => (typeof v === 'string' ? [v] : Array.isArray(v) ? v.flatMap(strings) : v && typeof v === 'object' ? Object.entries(v).flatMap(([k, x]) => [k, ...strings(x)]) : []);
    const hits = files.flatMap((f) => strings(JSON.parse(readFileSync(new URL(f, dir), 'utf8'))).filter((s) => bad.test(s)).map((s) => `${f}: ${s}`));
    expect(hits).toEqual([]);
    expect(['<script>', 'http://x', 'www.x', 'a://b', 'x > y'].every((s) => bad.test(s))).toBe(true);
  });

  it('SEC-10: localStorage của Science Quiz và Daily chỉ có số, ngày YYYY-MM-DD, khóa chủ đề cố định; khóa chỉ có mã hồ sơ', async () => {
    const sci = await import('../../lib/game/science.ts');
    const dly = await import('../../lib/game/daily.ts');
    const m = new Map();
    const st = { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
    const kid = '11111111-2222-4333-8444-555555555555';
    let p = sci.loadProgress(st, kid);
    p = sci.afterStation(p, 'life', 1, { correct: 9, total: 10, stars: 2, wrongIds: ['life_1_x'] });
    sci.saveProgress(st, kid, p);
    dly.saveDaily(st, kid, { lastDate: '2026-03-04', streak: 3, best: 7, correct: 4, stars: 2 });
    expect([...m.keys()].sort()).toEqual([`kl_daily_${kid}`, `kl_science_${kid}`]);
    const topics = new Set(['life', 'matter', 'earth_space', 'body', 'energy']);
    const sciVal = JSON.parse(m.get(`kl_science_${kid}`));
    for (const [topic, v] of Object.entries(sciVal)) {
      expect(topics.has(topic), topic).toBe(true);
      expect(Object.keys(v).sort()).toEqual(['stars', 'unlocked']);
      expect(Number.isInteger(v.unlocked)).toBe(true);
      expect(v.stars.every((x) => Number.isInteger(x))).toBe(true);
    }
    const dlyVal = JSON.parse(m.get(`kl_daily_${kid}`));
    expect(Object.keys(dlyVal).sort()).toEqual(['best', 'correct', 'lastDate', 'stars', 'streak']);
    for (const [k, v] of Object.entries(dlyVal)) {
      if (k === 'lastDate') expect(v).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      else expect(Number.isInteger(v), k).toBe(true);
    }
    // Không có tên bé, mã gia đình hay PIN trong khóa hay giá trị.
    const all = [...m.entries()].flat().join('\n');
    for (const s of ['Ken', 'Aya', 'fake-family-code', '2468', 'display_name', 'pin']) expect(all.toLowerCase(), s).not.toContain(s.toLowerCase());
    // Khóa gồm tiền tố cố định và đúng một mã hồ sơ (UUID).
    for (const k of m.keys()) expect(k).toMatch(/^kl_(science|daily)_[0-9a-f-]{36}$/);
  });

  it('SEC-10: code của hai game không ghi tên bé hay PIN vào localStorage (đọc nguồn lib/game/science.ts, daily.ts, components)', () => {
    for (const f of ['lib/game/science.ts', 'lib/game/daily.ts']) {
      const text = read(f);
      expect(text, f).not.toMatch(/display_name|\bpin\b|family/i);
    }
  });
});

describe('dữ liệu trên máy của Logic Lab, Code Quest', () => {
  it('SEC-11: localStorage của hai game chỉ gồm unlocked (1–4) và stars (bốn số 0–3); khóa chỉ có mã hồ sơ', async () => {
    const lgl = await import('../../lib/game/logiclab.ts');
    const cq = await import('../../lib/game/codequest.ts');
    const m = new Map();
    const st = { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
    const kid = '11111111-2222-4333-8444-555555555555';
    lgl.saveProgress(st, kid, lgl.afterPuzzle(lgl.loadProgress(st, kid), 1, { solved: true, hint: false, stars: 3 }));
    cq.saveProgress(st, kid, cq.afterSession(cq.loadProgress(st, kid), 1, { correct: 4, total: 5, stars: 2 }));
    expect([...m.keys()].sort()).toEqual([`kl_code_${kid}`, `kl_logic_${kid}`]);
    for (const [k, raw] of m) {
      expect(k).toMatch(/^kl_(logic|code)_[0-9a-f-]{36}$/);
      const v = JSON.parse(raw);
      expect(Object.keys(v).sort(), k).toEqual(['stars', 'unlocked']);
      expect([1, 2, 3, 4], k).toContain(v.unlocked);
      expect(v.stars, k).toHaveLength(4);
      for (const x of v.stars) expect(Number.isInteger(x) && x >= 0 && x <= 3, k).toBe(true);
    }
    const everything = [...m.entries()].flat().join('\n');
    for (const s of ['Ken', 'Aya', 'fake-family-code', '2468', 'display_name', 'pin', 'clue', 'name']) expect(everything.toLowerCase(), s).not.toContain(s.toLowerCase());
    // Mọi tên nhân vật trong câu đố cũng không có mặt.
    for (const n of lgl.NAMES) expect(everything, n).not.toContain(n);
  });

  it('SEC-11: hai game không thêm file *.json vào content/ (ngoài memory, science và reading của game khác), code không nhắc tên bé, PIN, hay import lib/server/', () => {
    const files = readdirSync(new URL('content/', ROOT)).filter((f) => f.endsWith('.json')).sort();
    expect(files.filter((f) => !['memory.json', 'science.json', 'reading.json', 'spelling.json', 'science-5.json', 'spelling-2.json', 'memory-concepts.json', 'science-elementary.json'].includes(f))).toEqual([]); // giai đoạn 3c thêm reading.json (STEM Reading); Sửa 12/2026: spelling.json của Quái Vật Tiếng Việt (QVT-01); ba file của mùa 2 (MHA)
    expect(files).toEqual(expect.arrayContaining(['memory.json', 'science.json']));
    for (const f of ['lib/game/logiclab.ts', 'lib/game/codequest.ts', 'components/LogicLab.tsx', 'components/CodeQuest.tsx', 'app/logic/page.tsx', 'app/code/page.tsx']) {
      const text = read(f);
      expect(text, f).not.toMatch(/display_name|\bpin\b|family_?code|lib\/server|content\/.*\.json/i);
      expect(text, f).not.toMatch(/\beval\s*\(|new Function\s*\(|dangerouslySetInnerHTML/);
    }
  });
});

describe('nội dung và dữ liệu trên máy của STEM Reading', () => {
  it('SEC-12: content/reading.json tồn tại và không chuỗi nào (tiêu đề, đoạn văn, từ vựng, câu hỏi, lựa chọn, giải thích) chứa http, www., ://, <, >', () => {
    const files = readdirSync(new URL('content/', ROOT)).filter((f) => f.endsWith('.json'));
    expect(files).toContain('reading.json');
    const bad = /http|www\.|:\/\/|[<>]/i;
    const strings = (v) => (typeof v === 'string' ? [v] : Array.isArray(v) ? v.flatMap(strings) : v && typeof v === 'object' ? Object.entries(v).flatMap(([k, x]) => [k, ...strings(x)]) : []);
    const all = strings(JSON.parse(read('content/reading.json')));
    expect(all.length).toBeGreaterThan(100); // có nội dung thật: ít nhất 30 đoạn
    expect(all.filter((s) => bad.test(s))).toEqual([]);
    // Mỗi trường nội dung đều được quét: tiêu đề, đoạn văn, từ vựng, câu hỏi, lựa chọn, giải thích.
    const c = JSON.parse(read('content/reading.json'));
    const sample = Object.values(c).flatMap((t) => Object.values(t).flat())[0];
    for (const s of [sample.title, sample.text[0], sample.glossary[0]?.word ?? sample.title, sample.glossary[0]?.meaning ?? sample.title, sample.questions[0].question, sample.questions[0].choices[0], sample.questions[0].explanation]) expect(all).toContain(s);
    expect(['<script>', 'http://x', 'www.x', 'a://b', 'x > y'].every((s) => bad.test(s))).toBe(true);
  });

  it('SEC-13: localStorage của STEM Reading chỉ gồm topics (khóa chủ đề cố định, unlocked 1–3, stars ba số 0–3) và read (id có thật, tối đa 200); khóa chỉ có mã hồ sơ', async () => {
    const rd = await import('../../lib/game/reading.ts');
    const c = JSON.parse(read('content/reading.json'));
    const realIds = Object.values(c).flatMap((t) => Object.values(t).flat().map((p) => p.id));
    const m = new Map();
    const st = { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
    const kid = '11111111-2222-4333-8444-555555555555';
    const mk = (topic, level, p) => rd.buildSession(rd.passagesOf(topic, level)[p], 3);
    let prog = rd.loadProgress(st, kid);
    prog = rd.afterSession(prog, mk('space', 1, 0), { correct: 4, total: 4, stars: 3 });
    prog = rd.afterSession(prog, mk('body', 2, 1), { correct: 2, total: 4, stars: 1 });
    rd.saveProgress(st, kid, prog);
    expect([...m.keys()]).toEqual([`kl_reading_${kid}`]);
    const v = JSON.parse(m.get(`kl_reading_${kid}`));
    expect(Object.keys(v).sort()).toEqual(['read', 'topics']);
    const topics = ['space', 'technology', 'body', 'environment', 'math_logic'];
    for (const [topic, t] of Object.entries(v.topics)) {
      expect(topics, topic).toContain(topic);
      expect(Object.keys(t).sort(), topic).toEqual(['stars', 'unlocked']);
      expect([1, 2, 3], topic).toContain(t.unlocked);
      expect(t.stars, topic).toHaveLength(3);
      for (const x of t.stars) expect(Number.isInteger(x) && x >= 0 && x <= 3, topic).toBe(true);
    }
    expect(Array.isArray(v.read)).toBe(true);
    expect(v.read.length).toBeLessThanOrEqual(200);
    expect(v.read).toHaveLength(2);
    for (const id of v.read) expect(realIds).toContain(id);
    // Không có tên bé, mã gia đình, PIN, câu trả lời hay chữ đoạn văn trong khóa hay giá trị.
    const everything = [...m.entries()].flat().join('\n');
    expect(everything).not.toMatch(/display_name|\bpin\b|family|2468|fake-family-code|\bken\b|\baya\b|\bname\b/i);
    for (const p of [mk('space', 1, 0).passage, mk('body', 2, 1).passage]) {
      expect(everything).not.toContain(p.title);
      for (const para of p.text) expect(everything).not.toContain(para);
    }
    for (const k of m.keys()) expect(k).toMatch(/^kl_reading_[0-9a-f-]{36}$/);
  });

  it('SEC-13: code của game không nhắc tên bé, PIN, không import lib/server/ hay đọc content bằng đường ngoài, không dùng eval hay dangerouslySetInnerHTML', () => {
    for (const f of ['lib/game/reading.ts', 'components/Reading.tsx', 'app/reading/page.tsx']) {
      const text = read(f);
      expect(text, f).not.toMatch(/display_name|\bpin\b|family_?code|lib\/server/i);
      expect(text, f).not.toMatch(/\beval\s*\(|new Function\s*\(|dangerouslySetInnerHTML|innerHTML/);
      expect(text, f).not.toMatch(/https?:\/\//i);
    }
    // Thành phần giao diện là code trình duyệt: SEC-07 đã quét mọi file 'use client', ở đây khẳng định riêng file này.
    expect(read('components/Reading.tsx')).toMatch(/^['"]use client['"]/m);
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
    // Sửa 12/2026: 0009 thêm kid_stickers và kid_spelling, cũng xóa theo hồ sơ (STK-15, QVT-24): 2 → 4; 0011 thêm kid_progress và kid_battles (SAV-01): 4 → 6.
    expect((sql.match(/references public\.kid_profiles\s*\(id\)\s*on delete cascade/g) || []).length).toBe(10); // Sửa 12/2026: DAU-11 thêm 3 khóa ngoại ở 0017: 6 → 9; AUD-05 thêm một ở 0018: 10
    for (const c of [
      'check (char_length(display_name) between 1 and 20)',
      'check (grade between 7 and 9)',
      'check (char_length(answer) <= 40)',
      'check (time_ms between 0 and 3600000)',
      'check (level between 1 and 5)',
    ])
      expect(sql).toContain(c);
    expect(sql).toContain("check (skill ~ '^[a-z0-9_.]{1,40}$')");
    // Sửa ở giai đoạn Expert (EXP-27): ràng buộc `tier` bản cuối là 0007 (between 1 and 4); 0001 vẫn là bản đầu (between 1 and 3).
    const withTier = files.filter((f) => /check\s*\(\s*tier\s+between/i.test(readFileSync(new URL(f, dir), 'utf8')));
    expect(withTier[0]).toBe('0001_init.sql');
    // Sửa 12/2026 (MHA-11): bản cuối nay là 0010 (between 1 and 5).
    expect(withTier.slice(1)).toEqual(['0007_expert_tier.sql', '0010_tier_five.sql']);
    expect(readFileSync(new URL('0010_tier_five.sql', dir), 'utf8').toLowerCase()).toContain('check (tier between 1 and 5)');
    expect(readFileSync(new URL('0001_init.sql', dir), 'utf8').toLowerCase()).toContain('check (tier between 1 and 3)');
    expect(readFileSync(new URL('0007_expert_tier.sql', dir), 'utf8').toLowerCase()).toContain('check (tier between 1 and 4)');
    expect(sql).toContain('primary key (profile_id, skill)');
    // Sửa 12/2026 (AUD-05): chỉ nhật ký truy cập có IP và trình duyệt; không bảng nào có email hay ngày sinh.
    const others = files.filter((f) => f !== '0018_access_log.sql').map((f) => readFileSync(new URL(f, dir), 'utf8')).join('\n').toLowerCase();
    expect(others).not.toMatch(/\b(ip|user_agent)\b\s+(text|inet)/);
    expect(sql).not.toMatch(/\b(email|birthday)\b\s+(text|varchar|citext|inet|date)/);
  });

  // Sửa 12/2026 (QVT-24): 0009 thêm 'spelling'; (SAV-01) bản cuối là 0011, thêm 'battle'; 0006 vẫn là bản có reading.
  it('PRG-10: ràng buộc game bản cuối (migration sau cùng có nó là 0011) khớp PRG-02, QVT-27 và SAV-13: math, memory, science, daily, logic, code, reading, spelling, battle', () => {
    const withGame = files.filter((f) => /check\s*\(\s*game\s+in\s*\(/i.test(readFileSync(new URL(f, dir), 'utf8')));
    expect(withGame[0]).toBe('0001_init.sql');
    expect(withGame.at(-1)).toBe('0011_save_all.sql');
    expect(readFileSync(new URL('0009_stickers_spelling.sql', dir), 'utf8').toLowerCase()).toContain("check (game in ('math', 'memory', 'science', 'daily', 'logic', 'code', 'reading', 'spelling'))");
    const last = readFileSync(new URL(withGame.at(-1), dir), 'utf8').toLowerCase();
    expect(last).toContain("check (game in ('math', 'memory', 'science', 'daily', 'logic', 'code', 'reading', 'spelling', 'battle'))");
    expect(readFileSync(new URL('0006_reading.sql', dir), 'utf8').toLowerCase()).toContain("check (game in ('math', 'memory', 'science', 'daily', 'logic', 'code', 'reading'))");
    // Các bản cũ không đổi: 0001 chỉ math, 0003 math và memory, 0004 thêm science và daily, 0005 thêm logic và code.
    expect(readFileSync(new URL('0005_logic_code.sql', dir), 'utf8').toLowerCase()).toContain("check (game in ('math', 'memory', 'science', 'daily', 'logic', 'code'))");
    expect(readFileSync(new URL('0001_init.sql', dir), 'utf8').toLowerCase()).toMatch(/check\s*\(\s*game\s+in\s*\(\s*'math'\s*\)\s*\)/);
    expect(readFileSync(new URL('0003_memory_game.sql', dir), 'utf8').toLowerCase()).toContain("check (game in ('math', 'memory'))");
    expect(readFileSync(new URL('0004_science_daily.sql', dir), 'utf8').toLowerCase()).toContain("check (game in ('math', 'memory', 'science', 'daily'))");
  });

  it('PRG-13: 0003_memory_game.sql chỉ thay ràng buộc game của kid_attempts, giữ RLS và quyền', () => {
    expect(files).toContain('0003_memory_game.sql');
    const m = readFileSync(new URL('0003_memory_game.sql', dir), 'utf8').toLowerCase();
    // Bỏ chú thích để chỉ xét câu lệnh SQL.
    const code = m.replace(/--[^\n]*/g, '');
    expect(code).toMatch(/alter table (only )?public\.kid_attempts\s+drop constraint/);
    expect(code).toContain("check (game in ('math', 'memory'))");
    expect(code).not.toMatch(/disable row level security|no force row level security/);
    expect(code).not.toContain('create policy');
    expect(code).not.toMatch(/\bgrant\b[^;]*\bto\b[^;]*\b(anon|authenticated|public)\b/);
    const tables = [...code.matchAll(/\b(?:alter|create|drop|truncate)\s+table\s+(?:if\s+(?:not\s+)?exists\s+)?(?:only\s+)?([\w.]+)/g)].map((x) => x[1]);
    expect(tables.length).toBeGreaterThan(0);
    expect(tables.filter((t) => t !== 'public.kid_attempts')).toEqual([]);
    expect(code).not.toMatch(/kid_profiles|kid_reviews/);
    expect(code).not.toMatch(/\b(add|drop)\s+column\b/);
  });

  it('PRG-14: 0004_science_daily.sql bỏ rồi tạo lại ràng buộc game của kid_attempts, giữ RLS và quyền, không đổi bảng hay cột khác', () => {
    expect(files).toContain('0004_science_daily.sql');
    const m = readFileSync(new URL('0004_science_daily.sql', dir), 'utf8').toLowerCase();
    const code = m.replace(/--[^\n]*/g, '');
    expect(code).toMatch(/alter table (only )?public\.kid_attempts\s+drop constraint (if exists )?kid_attempts_game_check/);
    expect(code).toMatch(/alter table (only )?public\.kid_attempts\s+add constraint kid_attempts_game_check\s+check \(game in \('math', 'memory', 'science', 'daily'\)\)/);
    expect(code).not.toMatch(/disable row level security|no force row level security/);
    expect(code).not.toContain('create policy');
    expect(code).not.toMatch(/\bgrant\b[^;]*\bto\b[^;]*\b(anon|authenticated|public)\b/);
    const tables = [...code.matchAll(/\b(?:alter|create|drop|truncate)\s+table\s+(?:if\s+(?:not\s+)?exists\s+)?(?:only\s+)?([\w.]+)/g)].map((x) => x[1]);
    expect(tables.length).toBeGreaterThan(0);
    expect(tables.filter((t) => t !== 'public.kid_attempts')).toEqual([]);
    expect(code).not.toMatch(/kid_profiles|kid_reviews/);
    expect(code).not.toMatch(/\b(add|drop|alter)\s+column\b/);
    // Không còn cho phép giá trị ngoài danh sách: không có game khác trong ràng buộc.
    const list = code.match(/check \(game in \(([^)]*)\)\)/)[1].split(',').map((x) => x.trim());
    expect(list).toEqual(["'math'", "'memory'", "'science'", "'daily'"]);
  });

  it('PRG-16: 0005_logic_code.sql bỏ rồi tạo lại ràng buộc game của kid_attempts với logic và code, giữ RLS và quyền, không đổi bảng hay cột khác', () => {
    expect(files).toContain('0005_logic_code.sql');
    const m = readFileSync(new URL('0005_logic_code.sql', dir), 'utf8').toLowerCase();
    const code = m.replace(/--[^\n]*/g, '');
    expect(code).toMatch(/alter table (only )?public\.kid_attempts\s+drop constraint (if exists )?kid_attempts_game_check/);
    expect(code).toMatch(/alter table (only )?public\.kid_attempts\s+add constraint kid_attempts_game_check\s+check \(game in \('math', 'memory', 'science', 'daily', 'logic', 'code'\)\)/);
    expect(code).not.toMatch(/disable row level security|no force row level security/);
    expect(code).not.toContain('create policy');
    expect(code).not.toMatch(/\bgrant\b[^;]*\bto\b[^;]*\b(anon|authenticated|public)\b/);
    const tables = [...code.matchAll(/\b(?:alter|create|drop|truncate)\s+table\s+(?:if\s+(?:not\s+)?exists\s+)?(?:only\s+)?([\w.]+)/g)].map((x) => x[1]);
    expect(tables.length).toBeGreaterThan(0);
    expect(tables.filter((t) => t !== 'public.kid_attempts')).toEqual([]);
    expect(code).not.toMatch(/kid_profiles|kid_reviews/);
    expect(code).not.toMatch(/\b(add|drop|alter)\s+column\b/);
    // Không sửa 0001..0004: bản cũ vẫn đúng như PRG-13, PRG-14 mô tả.
    expect(readFileSync(new URL('0004_science_daily.sql', dir), 'utf8').toLowerCase()).not.toContain('logic');
    for (const f of ['0001_init.sql', '0002_grant_service_role.sql', '0003_memory_game.sql']) expect(readFileSync(new URL(f, dir), 'utf8').toLowerCase(), f).not.toMatch(/'logic'|'code'/);
  });
  it('PRG-18: 0006_reading.sql bỏ rồi tạo lại ràng buộc game của kid_attempts với reading, giữ RLS và quyền, không đổi bảng hay cột khác', () => {
    expect(files).toContain('0006_reading.sql');
    const m = readFileSync(new URL('0006_reading.sql', dir), 'utf8').toLowerCase();
    const code = m.replace(/--[^\n]*/g, '');
    expect(code).toMatch(/alter table (only )?public\.kid_attempts\s+drop constraint (if exists )?kid_attempts_game_check/);
    expect(code).toMatch(/alter table (only )?public\.kid_attempts\s+add constraint kid_attempts_game_check\s+check \(game in \('math', 'memory', 'science', 'daily', 'logic', 'code', 'reading'\)\)/);
    expect(code).not.toMatch(/disable row level security|no force row level security/);
    expect(code).not.toContain('create policy');
    expect(code).not.toMatch(/\bgrant\b[^;]*\bto\b[^;]*\b(anon|authenticated|public)\b/);
    const tables = [...code.matchAll(/\b(?:alter|create|drop|truncate)\s+table\s+(?:if\s+(?:not\s+)?exists\s+)?(?:only\s+)?([\w.]+)/g)].map((x) => x[1]);
    expect(tables.length).toBeGreaterThan(0);
    expect(tables.filter((t) => t !== 'public.kid_attempts')).toEqual([]);
    expect(code).not.toMatch(/kid_profiles|kid_reviews/);
    expect(code).not.toMatch(/\b(add|drop|alter)\s+column\b/);
    // Danh sách trong ràng buộc đúng bảy giá trị, không có game khác.
    const list = code.match(/check \(game in \(([^)]*)\)\)/)[1].split(',').map((x) => x.trim());
    expect(list).toEqual(["'math'", "'memory'", "'science'", "'daily'", "'logic'", "'code'", "'reading'"]);
    // Không sửa 0001..0005: bản cũ vẫn đúng như PRG-13, PRG-14, PRG-16 mô tả.
    for (const f of ['0001_init.sql', '0002_grant_service_role.sql', '0003_memory_game.sql', '0004_science_daily.sql', '0005_logic_code.sql']) expect(readFileSync(new URL(f, dir), 'utf8').toLowerCase(), f).not.toContain('reading');
  });
});

describe('robots.txt', () => {
  it('PRF-11: chặn công cụ tìm kiếm vào toàn bộ ứng dụng', () => {
    expect(read('public/robots.txt')).toMatch(/^Disallow: \/$/m);
  });
});
