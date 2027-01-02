// Công cụ cho việc lặp lại, CLAUDE.md và bộ agent/skill gọn (specs/cong-cu.md).
import { describe, it, expect } from 'vitest';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs, shotName, safeEnv, dotenvKeys, serverArgs, findProblems } from '../../scripts/chup-man-hinh.mjs';
import { buildBody, newCriteria, asAdded } from '../../scripts/pr-mo-ta.mjs';
import { bumpLevel, ciState, advice, cleanTitle } from '../../scripts/pr-dang-mo.mjs';
import { FAKE_ENV } from '../helpers/fake.js';

const ROOT = new URL('../../', import.meta.url).pathname;
const read = (p) => readFileSync(join(ROOT, p), 'utf8');
const SCRIPTS = ['scripts/chup-man-hinh.mjs', 'scripts/pr-mo-ta.mjs', 'scripts/pr-dang-mo.mjs'];
const AGENTS = readdirSync(join(ROOT, '.claude/agents')).filter((f) => f.endsWith('.md'));
const SKILLS = readdirSync(join(ROOT, '.claude/skills')).map((d) => `.claude/skills/${d}/SKILL.md`);
const GUIDES = ['CLAUDE.md', ...AGENTS.map((f) => `.claude/agents/${f}`), ...SKILLS];

describe('chụp ảnh màn hình', () => {
  it('TOL-01: nhận đường dẫn trong trang và --out', () => {
    expect(parseArgs(['/', '/abc?x=1', '--out', '/tmp/anh'])).toEqual({ paths: ['/', '/abc?x=1'], out: '/tmp/anh' });
    expect(parseArgs(['/abc']).out).toBeTruthy();
  });
  it.each([[[]], [['--out', '/tmp/x']], [['/a', '--out']], [['/a', '--la']], [['abc']], [['//evil.test/']], [['https://evil.test']], [['/a/../admin']], [['/\\evil.test']],
    [['/admin']], [['/admin/visitors']], [['/Admin']], [['/%61dmin']], [['/%2561dmin']], [['/%']], [['/api/me']], [['/./admin']], [['/a', '/admin?x=1']],
    [['/\t/admin']], [['/\n/admin']], [['/%09/admin']], [['/\t/evil.test']], [['/a b']]])('TOL-01: từ chối %j', (argv) => {
    expect(() => parseArgs(argv)).toThrow();
  });
  it('TOL-02: tên file gọn, có thiết bị', () => {
    expect(shotName('/', 'may-tinh')).toBe('trang-chu-may-tinh.png');
    expect(shotName('/Abc/x_y?t=1&k=ă', 'dien-thoai')).toMatch(/^abc-x-y-t-1-k-[a-z0-9-]*dien-thoai\.png$/);
  });
  it('TOL-03: env đã lọc, chỉ nghe ở 127.0.0.1', () => {
    const env = safeEnv({ ...FAKE_ENV, PATH: '/bin', HOME: '/h', GH_TOKEN: 'x', ANY_KEY: 'y' });
    expect(env).toEqual({ PATH: '/bin', HOME: '/h', NODE_ENV: 'production' });
    const a = serverArgs(3100);
    expect(a[a.indexOf('-H') + 1]).toBe('127.0.0.1');
  });
  it('TOL-03: biến trong .env* của repo bị đặt rỗng, không đè biến hệ thống', () => {
    expect(dotenvKeys('# chú thích\nABC=1\nexport DEF_2 = "x"\n\nsai dòng\nG_H: x\nexport I: x\nD.K=x\nE-K=x\n')).toEqual(['ABC', 'DEF_2', 'G_H', 'I', 'D.K', 'E-K']);
    expect(safeEnv({ PATH: '/bin', ABC: 'thật' }, ['ABC', 'PATH'])).toEqual({ ABC: '', PATH: '/bin', NODE_ENV: 'production' });
    expect(read('scripts/chup-man-hinh.mjs')).toMatch(/chromium\.launch\(\{ env: safeEnv\(/);
  });
  it('TOL-04: báo cuộn ngang, nút nhỏ, lỗi axe nặng', () => {
    const tot = { scrollWidth: 390, clientWidth: 390, buttons: [{ name: 'Next', width: 44, height: 44 }], violations: [{ id: 'x', impact: 'minor' }] };
    expect(findProblems(tot)).toEqual([]);
    const xau = findProblems({ scrollWidth: 420, clientWidth: 390, buttons: [{ name: 'Bé', width: 30, height: 44 }], violations: [{ id: 'color-contrast', impact: 'serious' }] });
    expect(xau).toHaveLength(3);
    expect(xau.join('\n')).toMatch(/cuộn ngang[\s\S]*Bé[\s\S]*color-contrast/);
  });
});

describe('mô tả PR', () => {
  it('TOL-05: chỉ lấy mã tiêu chí ở dòng mới thêm', () => {
    const diff = '+++ b/specs/x.md\n+| ABC-02 | Khi x | unit |\n-| ABC-03 | cũ | unit |\n-| ABC-04 | cũ | unit |\n+| ABC-04 | sửa | unit |\n | ABC-01 | giữ | unit |\n+chữ ABC-09\n';
    expect(newCriteria(diff)).toEqual({ added: ['ABC-02'], changed: ['ABC-04'] });
  });
  it('TOL-05: spec chưa git add được tính như dòng mới thêm', () => {
    expect(newCriteria(asAdded('# Spec\n| ABC-05 | Khi x | unit |\n'))).toEqual({ added: ['ABC-05'], changed: [] });
  });
  it('TOL-05: bản nháp không tự ghi ĐẠT, migration chưa tick', () => {
    const b = buildBody({ specs: ['specs/x.md'], criteria: { added: ['ABC-02'], changed: [] }, reviews: ['security-reviewer'], migrations: ['0010'], groups: ['scripts/: 2 file'] });
    expect(b).toContain('ABC-02');
    expect(b).toMatch(/`security-reviewer`: CHƯA CHẠY/);
    expect(b).not.toMatch(/(?<!CHƯA )ĐẠT/);
    expect(b).toMatch(/- \[ \] Đã chạy migration 0010 trên Supabase/);
    expect(b).not.toMatch(/\[x\]/i);
    expect(buildBody({ specs: [], criteria: { added: [], changed: [] }, reviews: [], migrations: [], groups: [] })).toMatch(/Không có migration/);
  });
});

describe('PR đang mở', () => {
  it('TOL-06: phân loại bản nâng của Dependabot', () => {
    expect(bumpLevel('Bump typescript from 5.9.3 to 7.0.2')).toBe('major');
    expect(bumpLevel('Bump actions/checkout from 4 to 7')).toBe('major');
    expect(bumpLevel('Bump zod from 4.6.6 to 4.6.7')).toBe('patch');
    expect(bumpLevel('Bump next from 16.5.1 to 16.6.0')).toBe('minor');
    expect(bumpLevel('Bump x from 0.4.1 to 0.5.0')).toBe('major'); // 0.x: minor có thể vỡ API
    expect(bumpLevel('Bump the ban-va-nho group with 8 updates')).toBe('nhóm');
    expect(bumpLevel('Thêm game mới')).toBeNull();
  });
  it('TOL-06: trạng thái CI', () => {
    const c = (conclusion, status = 'completed') => ({ conclusion, status });
    expect(ciState([])).toBe('chưa chạy');
    expect(ciState([c('success'), c('skipped')])).toBe('xanh');
    expect(ciState([c('success'), c(null, 'in_progress')])).toBe('đang chạy');
    for (const x of ['failure', 'timed_out', 'cancelled', 'action_required']) expect(ciState([c('success'), c(x), c(null, 'queued')])).toBe('đỏ');
  });
  it('TOL-06: mỗi job chỉ tính lần chạy mới nhất', () => {
    const run = (name, conclusion, started_at) => ({ name, conclusion, status: 'completed', started_at });
    expect(ciState([run('A', 'success', '2026-12-02T00:00:00Z'), run('A', 'cancelled', '2026-12-01T00:00:00Z'), run('B', 'success', '2026-12-01T00:00:00Z')])).toBe('xanh');
    expect(ciState([run('A', 'success', '2026-12-01T00:00:00Z'), run('A', 'failure', '2026-12-02T00:00:00Z')])).toBe('đỏ');
    expect(ciState([{ name: 'A', status: 'queued', conclusion: null, started_at: null }, run('A', 'success', '2026-12-01T00:00:00Z')])).toBe('đang chạy');
  });
  it('TOL-06: gợi ý việc tiếp theo; tiêu đề bỏ ký tự điều khiển', () => {
    expect(advice({ level: 'major', ci: 'xanh' })).toMatch(/changelog/);
    expect(advice({ level: 'patch', ci: 'xanh' })).toMatch(/dependency-auditor/);
    expect(advice({ level: 'patch', ci: 'đỏ' })).toMatch(/đỏ/);
    expect(advice({ level: null, ci: 'xanh' })).toMatch(/merge/);
    expect(cleanTitle('a\u001b[31m\u202eb')).toBe('a[31mb');
    expect(cleanTitle('a\u2028\u2029\u2060\u{e0041}\u{e007f}b ế')).toBe('ab ế');
    expect(advice({ level: null, ci: 'xanh', draft: true })).toMatch(/nháp/);
    expect(advice({ level: null, ci: 'xanh', draft: true })).not.toMatch(/merge/);
  });
  it('TOL-07: script an toàn, có lệnh npm', () => {
    for (const f of SCRIPTS) {
      const t = read(f);
      for (const m of t.matchAll(/from\s+['"]([^'"]+)['"]/g)) expect(m[1], f).toMatch(/^(node:|\.\/|@playwright\/test$|@axe-core\/playwright$)/);
      expect(t, f).not.toMatch(/shell:\s*true|\bexecSync\s*\(|\bexec\s*\(/);
      expect(t, f).not.toMatch(/SUPABASE_SECRET_KEY|ADMIN_PASSWORD|SESSION_SECRET|FAMILY_CODE|RESEND_API_KEY/);
    }
    expect(read('scripts/pr-dang-mo.mjs')).toMatch(/'-X', 'GET'/);
    expect(read('scripts/pr-dang-mo.mjs')).not.toMatch(/POST|PUT|PATCH|DELETE/);
    const { scripts } = JSON.parse(read('package.json'));
    expect(scripts.anh).toBe('node scripts/chup-man-hinh.mjs');
    expect(scripts['pr:mo-ta']).toBe('node scripts/pr-mo-ta.mjs');
    expect(scripts['pr:dang-mo']).toBe('node scripts/pr-dang-mo.mjs');
  });
});

describe('CLAUDE.md, agent và skill', () => {
  it('TOL-08: CLAUDE.md gọn; agent chỉ để review hoặc phá thử', () => {
    const c = read('CLAUDE.md');
    expect(c.split('\n').length).toBeLessThanOrEqual(120);
    expect(Buffer.byteLength(c)).toBeLessThanOrEqual(9000);
    for (const f of AGENTS) {
      expect(f).toMatch(/^(.*(reviewer|auditor|checker)|pha-(bao-mat|tro-choi|du-lieu))\.md$/);
      expect(read(`.claude/agents/${f}`).match(/^tools: (.+)$/m)[1], f).not.toMatch(f === 'dependency-auditor.md' ? /Write|NotebookEdit/ : /Write|Edit/);
    }
  });
  it('TOL-09: skill lam-tinh-nang giữ đủ luật của bước 1 tới 4', () => {
    const s = read('.claude/skills/lam-tinh-nang/SKILL.md');
    expect(s).toMatch(/^---\nname: lam-tinh-nang\ndescription: .{40,}\n---/);
    for (const k of ['specs/_template.md', 'đúng lý do', 'FAKE_ENV', 'trường hợp xấu', "import 'server-only'", 'npm run test:all', 'Câu hỏi còn mở', 'esc()', 'RLS']) expect(s).toContain(k);
    expect(s).toMatch(/không (sửa|nới|xóa)[^\n]*test/i);
    expect(read('CLAUDE.md')).toContain('`lam-tinh-nang`');
  });
  it.each(GUIDES)('TOL-10: %s chỉ nêu đường dẫn và lệnh có thật', (f) => {
    const t = read(f);
    const { scripts } = JSON.parse(read('package.json'));
    const paths = [...t.matchAll(/`([^`\s]+)`/g)].map((m) => m[1].replace(/[),.:;]+$/, ''))
      .filter((p) => /^(app|tests|lib|components|content|docs|specs|scripts|supabase|\.claude|\.github|worker|src|functions|public)\//.test(p) && !/[<>*{}…]|NNNN|\.\.\./.test(p));
    expect(paths.filter((p) => !existsSync(join(ROOT, p)))).toEqual([]);
    const cmds = [...t.matchAll(/npm run (?:--[a-z]+ )?([a-z][\w:-]*)/g)].map((m) => m[1]);
    expect(cmds.filter((c) => !scripts[c])).toEqual([]);
  });
});
