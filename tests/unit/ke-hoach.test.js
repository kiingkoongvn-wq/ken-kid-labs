// Duyệt kế hoạch trước khi làm (specs/ke-hoach.md).
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { checkPlan, preflight } from '../../scripts/preflight.mjs';
import { parsePlanArgs } from '../../scripts/ke-hoach.mjs';
import { buildBody } from '../../scripts/pr-mo-ta.mjs';

const ROOT = new URL('../../', import.meta.url).pathname;
const read = (p) => readFileSync(join(ROOT, p), 'utf8');
const A = (path) => ({ status: 'A', path });
const M = (path) => ({ status: 'M', path });
const LINK = 'https://claude.ai/artifact/2h4wNtryBQWCZ6LcA3U92w';
const DUYET = `- [x] Kế hoạch đã duyệt: ${LINK}`;
const NHO = '- [x] Việc nhỏ: sửa lỗi nút Next bị khuất';

describe('check "Kiểm trước merge"', () => {
  it('KHD-01: đổi code mà mô tả PR không có dòng kế hoạch đã tick thì đỏ', () => {
    for (const p of ['app/page.tsx', 'lib/a.ts', 'components/X.tsx', 'worker/index.ts', 'scripts/x.mjs', 'supabase/x.sql', 'content/a.json', '.github/workflows/ci.yml', '.claude/agents/reviewer.md', '.mcp.json', 'CLAUDE.md'])
      expect(checkPlan([M(p)], '## Thay đổi'), p).toHaveLength(1);
    for (const body of ['', undefined, DUYET.replace('[x]', '[ ]'), `<!-- ${DUYET} -->`, `<!--\n${DUYET}\n-->`, '- [x] Kế hoạch đã duyệt: specs/khong-co.md', '- [x] Kế hoạch đã duyệt: specs/README.md', '- [x] Kế hoạch đã duyệt: … (link)', '- [x] Kế hoạch đã duyệt: rồi', '- [x] Việc nhỏ: …', '- [x] Việc nhỏ: … (lý do)'.replace(' (lý do)', ''), LINK])
      expect(checkPlan([M('lib/a.ts')], body), String(body)).toHaveLength(1);
    expect(checkPlan([{ status: 'R', oldPath: 'lib/a.ts', path: 'docs/a.ts' }], '')).toHaveLength(1);
  });
  it('KHD-01: có dòng đã tick thì xanh; PR chỉ đổi tài liệu, spec, test thì không cần', () => {
    for (const body of [DUYET, DUYET.normalize('NFD'), '* [X] kế hoạch đã duyệt: [kế hoạch](https://claude.ai/code/project/chan_01?thread=x)', '- [x] Kế hoạch đã duyệt: specs/ke-hoach.md', '- [x] **Kế hoạch đã duyệt**: `specs/ke-hoach.md`', `- [x] Kế hoạch đã duyệt : "${LINK}"`, '- [x] Kế hoạch đã duyệt: ./specs/ke-hoach.md', '- [x] **Việc nhỏ:** sửa chữ ở trang bố mẹ', NHO])
      expect(checkPlan([M('lib/a.ts')], body), body).toEqual([]);
    expect(checkPlan([M('README.md'), A('specs/x.md'), M('tests/unit/x.test.js'), M('docs/a.md')], '')).toEqual([]);
    expect(preflight({ migrationFiles: [], changes: [M('lib/a.ts')], prBody: '' }).errors.filter((e) => !e.includes('kết quả của'))).toHaveLength(1);
    // Chạy trên máy chưa có mô tả PR thì chưa kiểm.
    expect(preflight({ migrationFiles: [], changes: [M('lib/a.ts')] }).errors).toEqual([]);
  });
  it('KHD-02: ghi việc nhỏ mà diff là việc lớn thì vẫn đỏ, nêu lý do', () => {
    const big = { 'supabase/migrations/0020_x.sql': /database/, '.github/workflows/dem.yml': /CI/, '.claude/hooks/x.mjs': /harness/, '.claude/agents/moi.md': /harness/, 'app/moi/page.tsx': /trang/, 'lib/game/moi.ts': /chơi/, 'content/moi.json': /chơi/ };
    for (const [p, why] of Object.entries(big)) {
      expect(checkPlan([A(p)], NHO).join(), p).toMatch(why);
      expect(checkPlan([A(p)], DUYET), p).toEqual([]);
    }
    expect(checkPlan([M('.claude/settings.json')], NHO)).toHaveLength(1);
    expect(checkPlan([M('.mcp.json')], NHO)).toHaveLength(1);
    // Chuyển file sang chỗ khác cũng là thêm trang; xóa agent là đổi harness.
    const R = (oldPath, path) => ({ status: 'R', oldPath, path });
    for (const c of [R('app/stickers/page.tsx', 'app/moi/page.tsx'), R('docs/a.ts', 'app/api/x/route.ts'), R('lib/a.ts', 'lib/game/b.ts'), { status: 'D', path: '.claude/agents/security-reviewer.md' }, R('.claude/agents/reviewer.md', 'docs/reviewer.md')])
      expect(checkPlan([c], NHO), JSON.stringify(c)).toHaveLength(1);
    expect(checkPlan([R('lib/game/a.ts', 'lib/game/b.ts')], NHO)).toEqual([]);
    expect(checkPlan([M('.claude/agents/reviewer.md'), M('app/page.tsx'), M('lib/game/sqrt.ts'), A('lib/server/pin-try.ts')], NHO)).toEqual([]);
  });
  it('KHD-03: Dependabot không cần kế hoạch, theo tên người mở PR chứ không theo mô tả', () => {
    expect(checkPlan([M('.github/workflows/ci.yml')], 'Bumps x', 'dependabot[bot]')).toEqual([]);
    for (const who of ['dependabot', 'ai-do', undefined]) expect(checkPlan([M('.github/workflows/ci.yml')], 'dependabot[bot]', who)).toHaveLength(1);
    const wf = read('.github/workflows/pr-checklist.yml');
    expect(wf).toMatch(/PR_AUTHOR: \$\{\{ github\.event\.pull_request\.user\.login \}\}/);
    expect(wf.slice(wf.indexOf('run:'))).not.toMatch(/\$\{\{/);
  });
});

describe('ghi kế hoạch và hook', () => {
  let repo;
  const git = (...a) => execFileSync('git', a, { cwd: repo, stdio: 'pipe' });
  const note = (...a) => spawnSync('node', [join(ROOT, 'scripts/ke-hoach.mjs'), ...a], { cwd: repo, encoding: 'utf8' });
  const hook = (input, cwd = repo, env = {}) =>
    spawnSync('node', [join(ROOT, '.claude/hooks/ke-hoach.mjs')], { cwd, encoding: 'utf8', input: typeof input === 'string' ? input : JSON.stringify(input), env: { PATH: process.env.PATH, CLAUDE_PROJECT_DIR: cwd, ...env } });
  const edit = (file_path, tool_name = 'Edit') => hook({ tool_name, tool_input: { file_path } });
  beforeEach(() => {
    repo = mkdtempSync(join(tmpdir(), 'khd-'));
    git('init', '-q', '-b', 'viec-a');
    git('-c', 'user.name=x', '-c', 'user.email=x@example.test', '-c', 'commit.gpgsign=false', 'commit', '-q', '--allow-empty', '-m', 'x');
  });
  afterEach(() => rmSync(repo, { recursive: true, force: true }));

  it('KHD-04: ghi theo nhánh; thiếu link hay lý do thì báo lỗi, không ghi', () => {
    for (const bad of [['--duyet'], ['--duyet', 'rồi'], ['--viec-nho'], ['--viec-nho', 'nhỏ'], ['--viec-nho', 'sửa chữ ở trang\n- [x] merge'], ['--duyet', `${LINK}\nx`], ['--la']]) {
      expect(() => parsePlanArgs(bad)).toThrow();
      expect(note(...bad).status).toBe(1);
    }
    expect(existsSync(join(repo, '.git/ke-hoach.json'))).toBe(false);
    expect(note('--duyet', LINK).stdout).toContain(`viec-a: Kế hoạch đã duyệt: ${LINK}`);
    git('checkout', '-q', '-b', 'viec-b');
    expect(note().stdout).toContain('chưa ghi kế hoạch');
    expect(git('status', '--porcelain').toString()).toBe('');
    git('checkout', '-q', '--detach');
    expect(note('--duyet', LINK).status).toBe(1);
  });
  it('KHD-04: pr:mo-ta điền sẵn nhưng không tick', () => {
    const base = { specs: [], criteria: { added: [], changed: [] }, reviews: [], migrations: [], groups: [] };
    expect(buildBody({ ...base, plan: { duyet: LINK } })).toContain(`- [ ] Kế hoạch đã duyệt: ${LINK}`);
    expect(checkPlan([M('lib/a.ts')], buildBody({ ...base, plan: null }).replaceAll('[ ]', '[x]'))).toHaveLength(1);
  });
  it('KHD-05: chưa ghi thì từ chối sửa code, ghi rồi thì im lặng', () => {
    for (const f of [join(repo, 'lib/game/moi.ts'), 'app/page.tsx', join(repo, 'docs/../lib/a.ts')]) {
      const out = JSON.parse(edit(f, 'Write').stdout).hookSpecificOutput;
      expect(out, f).toMatchObject({ hookEventName: 'PreToolUse', permissionDecision: 'deny' });
      expect(out.permissionDecisionReason).toMatch(/npm run ke-hoach/);
    }
    for (const f of [join(repo, 'specs/x.md'), join(repo, 'tests/unit/x.test.js'), '/tmp/lib/a.ts']) expect(edit(f), f).toMatchObject({ status: 0, stdout: '' });
    note('--viec-nho', 'sửa lỗi nút Next bị khuất');
    expect(edit(join(repo, 'lib/a.ts'))).toMatchObject({ status: 0, stdout: '' });
    git('checkout', '-q', '-b', 'viec-b');
    expect(edit(join(repo, 'lib/a.ts')).stdout).toContain('deny');
    const pre = JSON.parse(read('.claude/settings.json')).hooks.PreToolUse;
    expect(pre[0].hooks[0].command).toContain('.claude/hooks/ke-hoach.mjs');
    for (const t of ['Edit', 'Write', 'NotebookEdit']) expect(pre[0].matcher.split('|')).toContain(t);
  });
  it('KHD-05: worktree trong .claude/ được kiểm theo nhánh của nó; repo khác thì không kiểm', () => {
    const wt = join(repo, '.claude/worktrees/b');
    git('worktree', 'add', '-q', '-b', 'viec-b', wt);
    expect(edit(join(wt, 'specs/x.md')).stdout).toBe('');
    expect(edit(join(wt, 'lib/a.ts')).stdout).toContain('deny');
    spawnSync('node', [join(ROOT, 'scripts/ke-hoach.mjs'), '--duyet', LINK], { cwd: wt });
    expect(edit(join(wt, 'lib/a.ts')).stdout).toBe('');
    expect(edit(join(repo, 'lib/a.ts')).stdout).toContain('deny');
    const other = mkdtempSync(join(tmpdir(), 'khd-'));
    execFileSync('git', ['init', '-q', '-b', 'x'], { cwd: other });
    expect(edit(join(other, 'lib/a.ts')).stdout).toBe('');
    rmSync(other, { recursive: true, force: true });
  });
  it('KHD-06: đầu vào hỏng hay không có git thì cho qua, không lộ biến môi trường', () => {
    for (const bad of ['', 'không phải json', '{}', '{"tool_input":{"file_path":5}}', 'null']) expect(hook(bad), bad).toMatchObject({ status: 0, stdout: '' });
    const plain = mkdtempSync(join(tmpdir(), 'khd-'));
    expect(hook({ tool_input: { file_path: join(plain, 'lib/a.ts') } }, plain, { GIT_CEILING_DIRECTORIES: tmpdir() })).toMatchObject({ status: 0, stdout: '' });
    rmSync(plain, { recursive: true, force: true });
    const r = hook({ tool_input: { file_path: 'lib/a.ts' } }, repo, { SUPABASE_SECRET_KEY: 'sb_secret_fake' });
    expect(r.stdout + r.stderr).not.toContain('sb_secret_fake');
  });
});

describe('hướng dẫn', () => {
  it('KHD-07: CLAUDE.md, skill và mẫu PR nêu bước duyệt kế hoạch', () => {
    const claude = read('CLAUDE.md');
    expect(claude).toMatch(/chờ chủ dự án trả lời "duyệt"/);
    expect(claude).toContain('npm run ke-hoach');
    const skill = read('.claude/skills/lam-tinh-nang/SKILL.md');
    expect(skill).toMatch(/## 0\. Duyệt kế hoạch/);
    expect(skill).toMatch(/"làm đi"[\s\S]*chưa phải là duyệt/);
    const mau = read('.github/pull_request_template.md');
    expect(mau).toMatch(/- \[ \] Kế hoạch đã duyệt:/);
    expect(checkPlan([M('lib/a.ts')], mau.replaceAll('[ ]', '[x]'))).toHaveLength(1);
  });
});
