// Bộ agent đúng với Kids Lab, content-checker, ui-reviewer, codegraph (specs/agents.md).
import { describe, it, expect } from 'vitest';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';

const ROOT = new URL('../../', import.meta.url).pathname;
const read = (p) => readFileSync(join(ROOT, p), 'utf8');
const exists = (p) => existsSync(join(ROOT, p));

function frontmatter(text) {
  const m = text.match(/^---\n([\s\S]*?)\n---\n/);
  if (!m) return null;
  return Object.fromEntries(
    m[1].split('\n').filter((l) => /^[a-z_]+:/.test(l)).map((l) => [l.slice(0, l.indexOf(':')), l.slice(l.indexOf(':') + 1).trim()]),
  );
}

const AGENTS = readdirSync(join(ROOT, '.claude/agents')).filter((f) => f.endsWith('.md')).map((f) => f.slice(0, -3));
const agent = (name) => read(`.claude/agents/${name}.md`);
const tools = (name) => frontmatter(agent(name)).tools.split(',').map((t) => t.trim());

// Đường dẫn trong dấu ` ` trỏ vào repo (bỏ chỗ có ký hiệu mẫu như <tên>, *, NNNN).
const PREFIX = /^(tests|lib|components|content|docs|specs|scripts|supabase|\.claude|\.github|worker)\//;
export function repoPaths(text) {
  return [...text.matchAll(/`([^`\s]+)`/g)]
    .map((m) => m[1].replace(/[),.:;]+$/, ''))
    .filter((p) => PREFIX.test(p) && !/[<>*{}]|NNNN|\.\.\./.test(p));
}

describe('agent đúng với Kids Lab', () => {
  it('AGT-01: mọi agent có frontmatter name trùng tên file, description, tools có Read', () => {
    expect(AGENTS.length).toBeGreaterThanOrEqual(10);
    for (const name of AGENTS) {
      const fm = frontmatter(agent(name));
      expect(fm, name).not.toBeNull();
      expect(fm.name, name).toBe(name);
      expect(fm.description.length, name).toBeGreaterThan(40);
      expect(fm.tools, name).toMatch(/\bRead\b/);
    }
  });

  it('AGT-02: đường dẫn agent nêu đều có thật', () => {
    const missing = AGENTS.flatMap((name) => repoPaths(agent(name)).filter((p) => !exists(p)).map((p) => `${name}: ${p}`));
    expect(missing).toEqual([]);
  });

  it('AGT-02: không còn chỗ chép từ blog', () => {
    const stale = [/tests\/helpers\/cf\.js/, /onRequest/, /components\/ui/, /`functions\/`/, /schema\.sql/, /Astro/, /203\.0\.113/, /tin nhắn khách|dữ liệu khách/];
    for (const name of AGENTS) for (const re of stale) expect(agent(name), `${name} còn ${re}`).not.toMatch(re);
  });

  it('AGT-02: bộ tìm đường dẫn bỏ qua mẫu', () => {
    expect(repoPaths('xem `tests/helpers/fake.js`, `specs/<ten>.md`, `supabase/migrations/NNNN_x.sql`, `app/x`')).toEqual(['tests/helpers/fake.js']);
  });

  it('AGT-03: test-writer, secrets-and-config-auditor và các agent review nói đúng về Kids Lab', () => {
    const tw = agent('test-writer');
    for (const k of ['tests/helpers/fake.js', 'FAKE_ENV', 'mockFetch']) expect(tw).toContain(k);
    const sa = agent('secrets-and-config-auditor');
    expect(sa).toContain('supabase/migrations/');
    expect(sa).toMatch(/Cloudflare Secret/);
    expect(sa).not.toMatch(/phải có trong `\.env\.example`/);
    for (const name of ['reviewer', 'security-reviewer', 'secrets-and-config-auditor', 'spec-writer']) {
      const t = agent(name);
      for (const k of ['PIN', 'FAMILY_CODE', 'SESSION_SECRET', 'biệt danh', 'kết quả']) expect(t, `${name} thiếu ${k}`).toContain(k);
    }
    const sr = agent('security-reviewer');
    expect(sr.split('\n').find((l) => l.includes('**A09**'))).toMatch(/\bIP\b/);
    expect(sr.slice(sr.indexOf('## Không được'))).toMatch(/\bIP\b/);
  });

  it('AGT-04: content-checker chỉ đọc, soát nội dung bài', () => {
    expect(AGENTS).toContain('content-checker');
    for (const t of ['Write', 'Edit', 'NotebookEdit']) expect(tools('content-checker')).not.toContain(t);
    const text = agent('content-checker');
    for (const k of ['content/science.json', 'content/reading.json', 'content/spelling.json', 'lib/game/templates.ts', 'ĐẠT', 'CHƯA ĐẠT']) expect(text).toContain(k);
    for (const re of [/đáp án/i, /thuật ngữ Nhật/i, /chính tả/i]) expect(text).toMatch(re);
  });

  it('AGT-05: ui-reviewer chỉ đọc, soát giao diện trên máy tính và điện thoại', () => {
    expect(AGENTS).toContain('ui-reviewer');
    for (const t of ['Write', 'Edit', 'NotebookEdit']) expect(tools('ui-reviewer')).not.toContain(t);
    const text = agent('ui-reviewer');
    for (const k of ['390', 'axe', '/mnt/project-files/', 'ĐẠT', 'CHƯA ĐẠT']) expect(text).toContain(k);
    for (const re of [/máy tính/i, /điện thoại/i, /cuộn ngang/i, /nút/i]) expect(text).toMatch(re);
    expect(text).toContain('FAKE_ENV');
    expect(text).toMatch(/không chụp trang admin/i);
  });

  it('AGT-06: CLAUDE.md nêu khi nào chạy content-checker và ui-reviewer', () => {
    const c = read('CLAUDE.md');
    expect(c).toMatch(/`content-checker`[^\n]*`content\/`|`content\/`[^\n]*`content-checker`/);
    expect(c).toMatch(/`ui-reviewer`[^\n]*`components\/`|`components\/`[^\n]*`ui-reviewer`/);
  });
});

describe('codegraph', () => {
  it('AGT-07: .mcp.json có server codegraph tắt thống kê; .codegraph/ không vào git', () => {
    const mcp = JSON.parse(read('.mcp.json'));
    const cg = mcp.mcpServers?.codegraph;
    expect(cg.command).toBe('codegraph');
    expect(cg.args).toEqual(['serve', '--mcp']);
    expect(cg.env?.DO_NOT_TRACK).toBe('1');
    expect(read('.gitignore').split('\n').map((l) => l.trim())).toContain('.codegraph/');
    const tracked = execFileSync('git', ['ls-files', '.codegraph'], { cwd: ROOT, encoding: 'utf8' });
    expect(tracked).toBe('');
    const c = read('CLAUDE.md');
    expect(c).toContain('@colbymchenry/codegraph@1.6.7');
    expect(c).toMatch(/không chạy `codegraph upgrade`/i);
  });

  it.each(['spec-writer', 'test-writer', 'implementer', 'reviewer', 'security-reviewer', 'rut-kinh-nghiem', 'content-checker', 'ui-reviewer'])(
    'AGT-08: agent %s đọc graph trước, có cách dự phòng',
    (name) => {
      const t = agent(name);
      expect(t).toMatch(/codegraph explore|codegraph_explore/);
      expect(t).toContain('codegraph impact');
      expect(t).toMatch(/\.codegraph\//);
      expect(t).toMatch(/Grep/);
    },
  );

  it('AGT-08: CLAUDE.md dặn đọc graph trước', () => {
    const c = read('CLAUDE.md');
    for (const k of ['codegraph explore', 'codegraph impact', '.codegraph/', '.mcp.json']) expect(c).toContain(k);
  });
});
