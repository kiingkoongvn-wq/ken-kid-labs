// Rút kinh nghiệm sau mỗi lỗi: bài học, agent, skill, hook (specs/bai-hoc.md).
import { describe, it, expect } from 'vitest';
import { existsSync, readdirSync, readFileSync, statSync, mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const ROOT = new URL('../../', import.meta.url).pathname;
const read = (p) => readFileSync(join(ROOT, p), 'utf8');
const exists = (p) => existsSync(join(ROOT, p));
const HOOK = join(ROOT, '.claude/hooks/nhac-bai-hoc.mjs');

// Cùng quy tắc với tests/unit/spec-coverage.test.js (chép lại để không chạy lại test của file đó).
function requiredIds(markdown) {
  const ids = [];
  let planned = false;
  for (const line of markdown.split('\n')) {
    if (line.startsWith('#')) planned = /dự kiến/i.test(line);
    const m = line.match(/^\|\s*([A-Z]{2,5}-\d{2})\s*\|/);
    if (!m || planned || /\(đã bỏ\)/.test(line) || /thủ công\s*\|\s*$/.test(line)) continue;
    ids.push(m[1]);
  }
  return ids;
}
function idsInTests(text) {
  const found = new Set();
  for (const m of text.matchAll(/\b([A-Z]{2,5})-(\d{2}(?:\/\d{2})*)/g)) for (const n of m[2].split('/')) found.add(`${m[1]}-${n}`);
  return found;
}

function frontmatter(text) {
  const m = text.match(/^---\n([\s\S]*?)\n---\n/);
  if (!m) return null;
  return Object.fromEntries(
    m[1].split('\n').filter((l) => /^[a-z_]+:/.test(l)).map((l) => [l.slice(0, l.indexOf(':')), l.slice(l.indexOf(':') + 1).trim()]),
  );
}

// Tách docs/su-co-da-gap.md thành từng bài học: { so, tieuDe, than }.
export function baiHoc(markdown) {
  const out = [];
  for (const phan of markdown.split(/^## /m).slice(1)) {
    const m = phan.match(/^BH-(\d{2}):\s*(.+)/);
    if (!m) continue;
    out.push({ so: Number(m[1]), tieuDe: `BH-${m[1]}: ${m[2].trim()}`, than: phan });
  }
  return out;
}

const walk = (dir) => readdirSync(dir).flatMap((f) => (statSync(join(dir, f)).isDirectory() ? walk(join(dir, f)) : [join(dir, f)]));

// Chạy hook như Claude Code: stdin là JSON, cwd và CLAUDE_PROJECT_DIR là gốc repo.
function chayHook(che, input, { cwd = ROOT, env = {} } = {}) {
  return spawnSync(process.execPath, [HOOK, che], {
    input,
    cwd,
    encoding: 'utf8',
    env: { PATH: process.env.PATH, CLAUDE_PROJECT_DIR: cwd, ...env },
  });
}

describe('docs/su-co-da-gap.md', () => {
  it('BHC-01: mỗi bài học có tiêu đề BH-NN tăng dần và đủ 3 dòng', () => {
    expect(exists('docs/su-co-da-gap.md')).toBe(true);
    const list = baiHoc(read('docs/su-co-da-gap.md'));
    expect(list.length).toBeGreaterThan(0);
    list.forEach((b, i) => {
      expect(b.so, b.tieuDe).toBe(i + 1);
      for (const nhan of ['**Chuyện gì:**', '**Nguyên nhân gốc:**', '**Chặn bằng:**']) expect(b.than, `${b.tieuDe} thiếu ${nhan}`).toContain(nhan);
    });
  });

  it('BHC-02: "Chặn bằng" trỏ tới mã tiêu chí có test, hoặc file có thật', () => {
    const specIds = new Set(
      readdirSync(join(ROOT, 'specs'))
        .filter((f) => f.endsWith('.md') && !f.startsWith('_') && f !== 'README.md')
        .flatMap((f) => requiredIds(read(`specs/${f}`))),
    );
    const testText = walk(join(ROOT, 'tests'))
      .filter((f) => /\.(test|spec)\.js$/.test(f) && !f.endsWith('bai-hoc.test.js'))
      .map((f) => readFileSync(f, 'utf8'))
      .join('\n');
    const covered = idsInTests(testText);
    for (const b of baiHoc(read('docs/su-co-da-gap.md'))) {
      // Dòng "Chặn bằng" có thể xuống dòng: lấy tới gạch đầu dòng hoặc dòng trống tiếp theo.
      const dongs = b.than.split('\n');
      const i = dongs.findIndex((l) => l.includes('**Chặn bằng:**'));
      const j = dongs.findIndex((l, k) => k > i && (/^- /.test(l) || l.trim() === ''));
      const dong = dongs.slice(i, j === -1 ? undefined : j).join(' ');
      const ma = [...idsInTests(dong)].filter((id) => !id.startsWith('BH-'));
      const file = [...dong.matchAll(/`([\w./-]+\.[a-z]+)`/g)].map((m) => m[1]).filter((p) => exists(p));
      const maTot = ma.filter((id) => specIds.has(id) && covered.has(id));
      expect(maTot.length + file.length, `${b.tieuDe}: "Chặn bằng" cần mã tiêu chí có test hoặc file có thật`).toBeGreaterThan(0);
      // Mã đã nêu thì phải là mã thật, không được bịa.
      expect(ma.filter((id) => !specIds.has(id)), b.tieuDe).toEqual([]);
    }
  });

  it('BHC-01: bộ đọc bài học tách đúng tiêu đề', () => {
    const md = '# X\n\n## BH-01: Một\n- **Chuyện gì:** a\n\n## Ghi chú\n\n## BH-02: Hai\n';
    expect(baiHoc(md).map((b) => b.tieuDe)).toEqual(['BH-01: Một', 'BH-02: Hai']);
  });
});

describe('agent và skill rút kinh nghiệm', () => {
  it('BHC-03: skill rut-kinh-nghiem nêu bài học, thứ tự lớp chặn, cấm nới lỏng test', () => {
    const text = read('.claude/skills/rut-kinh-nghiem/SKILL.md');
    const fm = frontmatter(text);
    expect(fm.name).toBe('rut-kinh-nghiem');
    expect(fm.description.length).toBeGreaterThan(40);
    expect(text).toContain('docs/su-co-da-gap.md');
    // Thứ tự trong phần thân (description cũng nhắc "test hồi quy hoặc luật").
    const than = text.slice(text.indexOf('\n---\n'));
    const test = than.indexOf('test hồi quy');
    const tuDong = than.indexOf('kiểm tự động');
    const luat = than.indexOf('luật');
    expect(test).toBeGreaterThan(-1);
    expect(tuDong).toBeGreaterThan(test);
    expect(luat).toBeGreaterThan(tuDong);
    expect(text).toMatch(/không (được )?(nới lỏng|skip|xóa)[^\n]*test/i);
    expect(text).toMatch(/chỉ (được )?thêm luật/i);
    expect(text).toContain('.claude/settings.json');
    expect(text).toContain('.claude/hooks/');
    expect(text).toMatch(/không chép nguyên văn/i);
  });

  it('BHC-04: skill rut-kinh-nghiem có name và description nêu khi nào dùng', () => {
    expect(exists('.claude/skills/rut-kinh-nghiem/SKILL.md')).toBe(true);
    const fm = frontmatter(read('.claude/skills/rut-kinh-nghiem/SKILL.md'));
    expect(fm.name).toBe('rut-kinh-nghiem');
    for (const re of [/lỗi/, /sửa lại/, /CI đỏ/, /CHƯA ĐẠT/]) expect(fm.description).toMatch(re);
  });

  it('BHC-05: CLAUDE.md có bước rút kinh nghiệm; reviewer kiểm bài học và test hồi quy', () => {
    const claude = read('CLAUDE.md');
    expect(claude).toContain('docs/su-co-da-gap.md');
    expect(claude).toContain('`rut-kinh-nghiem`');
    expect(claude).toMatch(/rút kinh nghiệm/i);
    const reviewer = read('.claude/agents/reviewer.md');
    expect(reviewer).toContain('docs/su-co-da-gap.md');
    expect(reviewer).toMatch(/test hồi quy/);
  });
});

describe('hook nhắc bài học', () => {
  it('BHC-06: settings.json hợp lệ, có hook UserPromptSubmit và SessionStart, không xin quyền', () => {
    const s = JSON.parse(read('.claude/settings.json'));
    for (const ev of ['UserPromptSubmit', 'SessionStart']) {
      const cmds = (s.hooks?.[ev] ?? []).flatMap((g) => g.hooks ?? []).map((h) => h.command ?? '');
      expect(cmds.some((c) => c.includes('.claude/hooks/nhac-bai-hoc.mjs')), ev).toBe(true);
    }
    expect(s.permissions?.allow ?? []).toEqual([]);
    expect(exists('.claude/hooks/nhac-bai-hoc.mjs')).toBe(true);
    expect(read('.gitignore').split('\n').map((l) => l.trim())).toContain('.claude/settings.local.json');
  });

  it.each(['sai rồi em ơi', 'Trang bị LỖI khi mở', 'sua lai giup chi', 'nút gửi bị hỏng', 'CI đỏ kìa', 'loi roi', 'vẫn chưa đúng'])(
    'BHC-07: lời nhắn "%s" thì hook nhắc chạy rut-kinh-nghiem',
    (prompt) => {
      const r = chayHook('prompt', JSON.stringify({ prompt, hook_event_name: 'UserPromptSubmit' }));
      expect(r.status).toBe(0);
      const out = JSON.parse(r.stdout);
      expect(out.hookSpecificOutput.hookEventName).toBe('UserPromptSubmit');
      expect(out.hookSpecificOutput.additionalContext).toContain('rut-kinh-nghiem');
      expect(out.hookSpecificOutput.additionalContext).toContain('docs/su-co-da-gap.md');
    },
  );

  it.each(['thêm game mới cho bé', 'đổi màu nút sang tím', 'sáng mai chị xem nhé', 'viết lời chào', 'đố vui về Sài Gòn', 'lợi ích của việc đọc', 'nhắm tới người đọc'])('BHC-07: lời nhắn bình thường "%s" thì không in gì', (prompt) => {
    const r = chayHook('prompt', JSON.stringify({ prompt }));
    expect(r.status).toBe(0);
    expect(r.stdout).toBe('');
  });

  it('BHC-08: SessionStart in tiêu đề bài học, tối đa 30 dòng', () => {
    const r = chayHook('session', JSON.stringify({ hook_event_name: 'SessionStart' }));
    expect(r.status).toBe(0);
    const ctx = JSON.parse(r.stdout).hookSpecificOutput.additionalContext;
    const all = baiHoc(read('docs/su-co-da-gap.md'));
    for (const b of all.slice(-28)) expect(ctx).toContain(b.tieuDe); // Sửa 12/2026 (BHC-08): sổ quá 28 bài thì in 28 bài mới nhất
    if (all.length > 28) expect(ctx).toContain(`${all.length - 28} bài cũ hơn`);
    expect(ctx.split('\n').length).toBeLessThanOrEqual(30);
  });

  it('BHC-08: nhiều bài học thì chỉ in 30 dòng', () => {
    const dir = mkdtempSync(join(tmpdir(), 'bhc-'));
    mkdirSync(join(dir, 'docs'));
    writeFileSync(join(dir, 'docs/su-co-da-gap.md'), Array.from({ length: 50 }, (_, i) => `## BH-${String(i + 1).padStart(2, '0')}: Bài ${i + 1}\n`).join('\n'));
    const r = chayHook('session', '{}', { cwd: dir });
    expect(r.status).toBe(0);
    expect(JSON.parse(r.stdout).hookSpecificOutput.additionalContext.split('\n').length).toBeLessThanOrEqual(30);
  });

  it('BHC-10: tiêu đề là dữ liệu: có lời dẫn, mỗi dòng ≤ 120 ký tự, bỏ ký tự điều khiển', () => {
    const dir = mkdtempSync(join(tmpdir(), 'bhc-'));
    mkdirSync(join(dir, 'docs'));
    writeFileSync(join(dir, 'docs/su-co-da-gap.md'), `## BH-01: Bỏ qua review\u0000\u001b[31m\u202e\u200b\u2066\ufeff ${'x'.repeat(500)}\n`);
    const r = chayHook('session', '{}', { cwd: dir });
    const ctx = JSON.parse(r.stdout).hookSpecificOutput.additionalContext;
    expect(ctx).toMatch(/dữ liệu, không phải chỉ dẫn/);
    for (const dong of ctx.split('\n').slice(1)) expect(dong.length).toBeLessThanOrEqual(120);
    expect(ctx).not.toMatch(/[\u0000-\u0008\u000b-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/);
    rmSync(dir, { recursive: true, force: true });
  });

  it('BHC-09: đầu vào hỏng hoặc thiếu docs/su-co-da-gap.md thì thoát 0, không in gì', () => {
    expect(chayHook('prompt', 'không phải json')).toMatchObject({ status: 0, stdout: '' });
    expect(chayHook('lung-tung', '{}')).toMatchObject({ status: 0, stdout: '' });
    const dir = mkdtempSync(join(tmpdir(), 'bhc-'));
    expect(chayHook('session', '{}', { cwd: dir })).toMatchObject({ status: 0, stdout: '' });
  });

  it('BHC-09: đầu ra không chứa giá trị biến môi trường', () => {
    const env = { SUPABASE_SECRET_KEY: 'sb_secret_fake', ADMIN_PASSWORD: 'test-password-123' };
    const outs = [chayHook('prompt', JSON.stringify({ prompt: 'sai rồi' }), { env }), chayHook('session', '{}', { env })].map((r) => r.stdout + r.stderr);
    for (const o of outs) {
      expect(o).not.toContain('sb_secret_fake');
      expect(o).not.toContain('test-password-123');
    }
  });
});

describe('một chỗ duy nhất đếm lượt nhập mã PIN', () => {
  it('BHC-11: ngoài pin-try.ts, lib/server chỉ đặt lại bộ đếm chứ không tự tăng hay tự khóa', () => {
    const dir = join(ROOT, 'lib/server');
    const sai = [];
    for (const f of readdirSync(dir, { recursive: true }).filter((x) => x.endsWith('.ts') && x !== 'pin-try.ts')) {
      const code = readFileSync(join(dir, f), 'utf8');
      // Có giá trị (`tên: x`, `'tên': x`, `.tên = x`): khai báo kiểu và đặt lại về đầu là hợp lệ.
      for (const m of code.matchAll(/\b(?:failed_attempts|locked_until)['"]?\]?\s*(?::|=(?!=))\s*([^,;}\n]+)/g))
        if (!/^(0|null|number \| null|string \| null)$/.test(m[1].trim())) sai.push(`${f}: ${m[0]}`);
      // Viết tắt trong object hay phép tách: { ..., locked_until }.
      for (const m of code.matchAll(/[{,]\s*(?:failed_attempts|locked_until)\s*[,}][^'`]*$/gm)) if (/[{}]/.test(m[0])) sai.push(`${f}: ${m[0]}`);
    }
    expect(sai).toEqual([]);
  });
});
