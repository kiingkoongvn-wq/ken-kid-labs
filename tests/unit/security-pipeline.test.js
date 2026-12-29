// Kiểm tĩnh quy trình review bảo mật: agent, checklist, CLAUDE.md, CI, gitleaks, Dependabot (specs/security-pipeline.md).
import { describe, it, expect } from 'vitest';
import { existsSync, readdirSync, readFileSync } from 'node:fs';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => readFileSync(new URL(p, ROOT), 'utf8');
const exists = (p) => existsSync(new URL(p, ROOT));

// Đọc frontmatter YAML đơn giản (key: value một dòng) của file agent.
function frontmatter(text) {
  const m = text.match(/^---\n([\s\S]*?)\n---\n/);
  if (!m) return null;
  return Object.fromEntries(
    m[1].split('\n').filter((l) => /^[a-z_]+:/.test(l)).map((l) => [l.slice(0, l.indexOf(':')), l.slice(l.indexOf(':') + 1).trim()]),
  );
}

const SECURITY_AGENTS = ['security-reviewer', 'secrets-and-config-auditor', 'dependency-auditor'];
const agent = (name) => read(`.claude/agents/${name}.md`);
// Trả về danh sách vấn đề của một workflow (rỗng = ổn), dùng cho SCP-08.
export function workflowProblems(text) {
  const problems = [];
  const code = text.split('\n').filter((l) => !l.trim().startsWith('#')).map((l) => l.replace(/\s+#.*$/, '')).join('\n');
  if (!/^permissions:\s*\n\s+contents: read\s*$/m.test(code)) problems.push('thiếu permissions: contents: read ở mức trên cùng');
  // SCP-11: chỉ workflow CodeQL được xin security-events: write, đúng một lần, và chỉ ở mức job (thụt vào từ 6 dấu cách).
  const codeql = /uses:\s*github\/codeql-action\/analyze@/.test(code);
  const checked = codeql ? code.replace(/^ {6,}security-events:\s*write\s*$/m, '') : code;
  if (/(^|[\s{,])[\w-]+:\s*["']?write["']?\s*([,}]|$)/m.test(checked) || /write-all/.test(checked)) problems.push('xin quyền ghi');
  if (code.includes('pull_request_target')) problems.push('dùng pull_request_target');
  for (const [, ref] of code.matchAll(/uses:\s*[\w.-]+\/[\w./-]+@(\S+)/g)) {
    if (!/^(v\d+(\.\d+){0,2}|[0-9a-f]{40})$/.test(ref)) problems.push(`action không ghim phiên bản: @${ref}`);
  }
  return problems;
}

const OWASP = Array.from({ length: 10 }, (_, i) => `A${String(i + 1).padStart(2, '0')}`);

describe('agent bảo mật', () => {
  it.each(SECURITY_AGENTS)('SCP-01: agent %s có frontmatter name, description, tools', (name) => {
    expect(exists(`.claude/agents/${name}.md`)).toBe(true);
    const fm = frontmatter(agent(name));
    expect(fm).not.toBeNull();
    expect(fm.name).toBe(name);
    expect(fm.description.length).toBeGreaterThan(40);
    expect(fm.tools).toMatch(/\bRead\b/);
  });

  it.each(['security-reviewer', 'secrets-and-config-auditor'])('SCP-02: agent %s chỉ đọc, không có Write/Edit', (name) => {
    const tools = frontmatter(agent(name)).tools.split(',').map((t) => t.trim());
    for (const t of ['Write', 'Edit', 'NotebookEdit']) expect(tools).not.toContain(t);
  });

  it('SCP-03: security-reviewer dùng checklist và nêu đủ OWASP A01 tới A10', () => {
    const text = agent('security-reviewer');
    expect(text).toContain('docs/checklist-bao-mat.md');
    for (const a of OWASP) expect(text, a).toMatch(new RegExp(`\\b${a}\\b`));
  });
});

describe('checklist bảo mật', () => {
  it('SCP-04: có đủ OWASP A01 tới A10 và các mục riêng', () => {
    expect(exists('docs/checklist-bao-mat.md')).toBe(true);
    const text = read('docs/checklist-bao-mat.md');
    const headings = text.split('\n').filter((l) => l.startsWith('#')).join('\n');
    for (const a of OWASP) expect(headings, a).toMatch(new RegExp(`\\b${a}\\b`));
    const sections = [/Supabase/, /RLS/, /route handler/i, /Next\.js/, /Cloudflare/, /cookie/i, /phiên/i, /CSRF/, /XSS/, /khóa bí mật/i, /header/i, /APPI/, /GDPR/, /IP/, /phụ thuộc/i];
    for (const re of sections) expect(headings, String(re)).toMatch(re);
  });
});

describe('CLAUDE.md', () => {
  it('SCP-05: bước review bảo mật bắt buộc trước khi merge, nêu tên 3 agent', () => {
    const text = read('CLAUDE.md');
    for (const name of SECURITY_AGENTS) expect(text).toContain(`\`${name}\``);
    expect(text).toMatch(/review bảo mật[^\n]*bắt buộc|bắt buộc[^\n]*review bảo mật/i);
    expect(text).toContain('docs/checklist-bao-mat.md');
  });
});

describe('CI bảo mật', () => {
  const wfDir = new URL('.github/workflows/', ROOT);
  const workflows = () => readdirSync(wfDir).filter((f) => /\.ya?ml$/.test(f)).map((f) => [f, read(`.github/workflows/${f}`)]);
  const sec = () => read('.github/workflows/security.yml');

  it('SCP-06: workflow bảo mật chạy trên PR và main, có npm audit --audit-level=high', () => {
    expect(exists('.github/workflows/security.yml')).toBe(true);
    const text = sec();
    expect(text).toMatch(/^\s*pull_request:/m);
    expect(text).toMatch(/push:\s*\n\s*branches:\s*\[main\]/);
    expect(text).toMatch(/npm audit[^\n]*--audit-level=high/);
    // không được nuốt lỗi của npm audit
    expect(text).not.toMatch(/npm audit[^\n]*(\|\| true|continue-on-error)/);
  });

  it('SCP-07: gitleaks quét toàn bộ lịch sử, ghim phiên bản và kiểm sha256', () => {
    const text = sec();
    expect(text).toMatch(/fetch-depth:\s*0/);
    expect(text).toMatch(/GITLEAKS_VERSION:\s*['"]?\d+\.\d+\.\d+/);
    expect(text).toMatch(/GITLEAKS_SHA256:\s*['"]?[0-9a-f]{64}/);
    expect(text).toMatch(/sha256sum (-c|--check)/);
    expect(text).toMatch(/gitleaks git[^\n]*--redact/);
    expect(text).not.toMatch(/continue-on-error:\s*true/);
  });

  it('SCP-08: mọi workflow chỉ đọc, không pull_request_target, action ghim phiên bản', () => {
    const all = workflows();
    expect(all.length).toBeGreaterThanOrEqual(2);
    for (const [f, text] of all) expect(workflowProblems(text), f).toEqual([]);
  });

  it('SCP-08: bộ kiểm bắt được workflow xấu và không báo nhầm chú thích', () => {
    const ok = 'permissions:\n  contents: read\non:\n  pull_request:\n# ghi chú: write cache\nsteps:\n  - uses: actions/checkout@v4\n';
    expect(workflowProblems(ok)).toEqual([]);
    expect(workflowProblems(ok.replace('contents: read', 'contents: write'))).not.toEqual([]);
    expect(workflowProblems(ok + '    permissions:\n      pull-requests: write\n')).not.toEqual([]);
    expect(workflowProblems(ok.replace('pull_request:', 'pull_request_target:'))).not.toEqual([]);
    expect(workflowProblems(ok.replace('@v4', '@main'))).not.toEqual([]);
    expect(workflowProblems(ok.replace('permissions:\n  contents: read\n', ''))).not.toEqual([]);
  });

  it('SCP-08: security-events: write chỉ được phép ở job của workflow CodeQL', () => {
    const top = 'permissions:\n  contents: read\n';
    const job = '    permissions:\n      contents: read\n      security-events: write\n';
    const codeql = '      - uses: github/codeql-action/analyze@v4\n';
    expect(workflowProblems(top + job + codeql)).toEqual([]);
    expect(workflowProblems(top + job)).not.toEqual([]);
    expect(workflowProblems(top + '  security-events: write\n' + codeql)).not.toEqual([]);
    expect(workflowProblems(top + job + '      contents: write\n' + codeql)).not.toEqual([]);
    // Job khác trong cùng file CodeQL cũng không được xin thêm.
    expect(workflowProblems(top + job + codeql + job)).not.toEqual([]);
  });

  it.each(['contents: write # chú thích', 'contents: "write"', 'permissions: {contents: write}', 'permissions: { contents: read, issues: write }'])(
    'SCP-08: bắt được quyền ghi viết kiểu khác: %s',
    (line) => {
      expect(workflowProblems(`permissions:\n  contents: read\njobs:\n  a:\n    ${line}\n`)).toContain('xin quyền ghi');
    },
  );

  it('SCP-11: CodeQL chạy trên PR, main và hằng tuần, quét TypeScript và workflow', () => {
    expect(exists('.github/workflows/codeql.yml')).toBe(true);
    const text = read('.github/workflows/codeql.yml');
    expect(text).toMatch(/^  pull_request:/m);
    expect(text).toMatch(/push:\s*\n\s*branches:\s*\[main\]/);
    expect(text).toMatch(/schedule:\s*\n\s*- cron:/);
    expect(text).toMatch(/language:\s*\[javascript-typescript, actions\]/);
    expect(text).toMatch(/github\/codeql-action\/init@v\d/);
    expect(text).toMatch(/github\/codeql-action\/analyze@v\d/);
    expect(text).toMatch(/^ {6}security-events: write$/m);
    expect(text).not.toMatch(/continue-on-error:\s*true/);
  });
});

describe('cấu hình gitleaks', () => {
  it('SCP-09: dùng luật mặc định và có luật cho khóa Supabase sb_secret_', () => {
    expect(exists('.gitleaks.toml')).toBe(true);
    const toml = read('.gitleaks.toml');
    expect(toml).toMatch(/\[extend\]\s*\n\s*useDefault\s*=\s*true/);
    const m = toml.match(/id\s*=\s*"supabase-secret-key"[\s\S]*?regex\s*=\s*'''(.+?)'''/);
    expect(m).not.toBeNull();
    const re = new RegExp(m[1]);
    // Khóa giả lập dài được ghép lúc chạy để chính file test không bị quét nhầm.
    const longFake = 'sb_' + 'secret_' + 'A1b2C3d4E5f6G7h8I9j0K1l2M3n4';
    expect(re.test(longFake)).toBe(true);
    expect(re.test('sb_secret_fake')).toBe(false);
  });

  it('SCP-09: luật biến bí mật có giá trị không báo nhầm biến trống', () => {
    const toml = read('.gitleaks.toml');
    const m = toml.match(/id\s*=\s*"kids-env-secret"[\s\S]*?regex\s*=\s*'''(.+?)'''/);
    expect(m).not.toBeNull();
    // gitleaks (Go) viết cờ (?m) trong chuỗi; JS cần đặt cờ riêng.
    const re = new RegExp(m[1].replace(/^\(\?m\)/, ''), 'm');
    const fakeValue = 'x9' + 'Q7z' + 'W4k' + 'L2p';
    expect(re.test(`ADMIN_PASSWORD=${fakeValue}`)).toBe(true);
    expect(re.test(`SESSION_SECRET=${fakeValue}`)).toBe(true);
    expect(re.test(`FAMILY_CODE=${fakeValue}`)).toBe(true);
    expect(re.test(`  SUPABASE_SECRET_KEY = ${fakeValue}`)).toBe(true);
    expect(re.test('ADMIN_PASSWORD=\nSUPABASE_URL=https://fake-project.supabase.co')).toBe(false);
    expect(re.test('ADMIN_PASSWORD=   # đặt trên Cloudflare')).toBe(false);
  });
});

describe('Dependabot', () => {
  it('SCP-10: cập nhật hằng tuần cho npm và github-actions', () => {
    expect(exists('.github/dependabot.yml')).toBe(true);
    const text = read('.github/dependabot.yml');
    expect(text).toMatch(/package-ecosystem:\s*['"]?npm/);
    expect(text).toMatch(/package-ecosystem:\s*['"]?github-actions/);
    expect((text.match(/interval:\s*['"]?weekly/g) || []).length).toBeGreaterThanOrEqual(2);
  });
});
