// Kiểm trước khi mở PR và trước khi merge (specs/preflight.md, PFL-01..14).
// Các hàm trong scripts/ được gọi trực tiếp với dữ liệu giả; không gọi git, mạng hay Supabase thật.
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createServer } from 'node:net';
import {
  checkMigrationNames,
  checkMigrationChanges,
  checkPrBody,
  checkFrozenConfig,
  collectWarnings,
  requiredReviews,
  contentReviews,
  parseNameStatus,
  preflight, checkReviews } from '../../scripts/preflight.mjs';
import { analyzeJobs, parseTimeouts } from '../../scripts/ci-thoi-gian.mjs';
import { E2E_PORT, portFree, pickChromium, isStale, playwrightArgs } from '../../scripts/e2e-cuc-bo.mjs';

const ROOT = new URL('../../', import.meta.url);
const read = (rel) => readFileSync(new URL(rel, ROOT), 'utf8');
const exists = (rel) => existsSync(new URL(rel, ROOT));
const A = (path) => ({ status: 'A', path });
const M = (path) => ({ status: 'M', path });
const D = (path) => ({ status: 'D', path });
const R = (oldPath, path) => ({ status: 'R', oldPath, path });

describe('migration', () => {
  it('PFL-01: tên migration đúng dạng, không trùng số, số liên tục từ 0001', () => {
    expect(checkMigrationNames(['0001_init.sql', '0002_grant.sql'])).toEqual([]);
    expect(checkMigrationNames(['0001_init.sql', '0002_Grant-Role.sql']).join()).toMatch(/0002_Grant-Role\.sql/);
    expect(checkMigrationNames(['0001_init.sql', '0002_a.sql', '0002_b.sql']).join()).toMatch(/trùng số 0002/);
    expect(checkMigrationNames(['0001_init.sql', '0003_c.sql']).join()).toMatch(/thiếu 0002/);
    expect(checkMigrationNames(['0002_x.sql']).join()).toMatch(/thiếu 0001/);
    // README hay file khác trong thư mục không phải migration thì bỏ qua
    expect(checkMigrationNames(['0001_init.sql', 'README.md'])).toEqual([]);
  });

  it('PFL-01: danh sách migration thật của repo không có lỗi', () => {
    expect(checkMigrationNames(readdirSync(new URL('supabase/migrations/', ROOT)))).toEqual([]);
  });

  it('PFL-02: sửa, xóa hay đổi tên migration đã chạy là lỗi; trả về số migration mới', () => {
    const ok = checkMigrationChanges([A('supabase/migrations/0009_rewards.sql'), M('lib/x.ts')]);
    expect(ok.errors).toEqual([]);
    expect(ok.newMigrations).toEqual(['0009']);
    expect(checkMigrationChanges([M('supabase/migrations/0007_expert_tier.sql')]).errors.join()).toMatch(/0007_expert_tier\.sql.*đã chạy/);
    expect(checkMigrationChanges([D('supabase/migrations/0003_memory_game.sql')]).errors).toHaveLength(1);
    expect(checkMigrationChanges([R('supabase/migrations/0008_a.sql', 'supabase/migrations/0009_a.sql')]).errors).toHaveLength(1);
  });

  it('PFL-03: migration mới luôn có cảnh báo chạy trước khi merge', () => {
    const r = preflight({ migrationFiles: ['0001_a.sql', '0002_b.sql'], changes: [A('supabase/migrations/0002_b.sql')] });
    expect(r.warnings.join('\n')).toMatch(/0002.*Supabase TRƯỚC khi merge/);
    expect(r.errors).toEqual([]);
  });

  it('PFL-03: có mô tả PR thì mỗi migration mới phải có dòng đã tick', () => {
    expect(checkPrBody('- [x] Đã chạy migration 0009 trên Supabase', ['0009'])).toEqual([]);
    expect(checkPrBody('* [X] migration 0009, 0010 đã chạy trên Supabase', ['0009', '0010'])).toEqual([]);
    expect(checkPrBody('- [ ] Đã chạy migration 0009 trên Supabase', ['0009']).join()).toMatch(/0009/);
    expect(checkPrBody('Không có gì', ['0009'])).toHaveLength(1);
    expect(checkPrBody('- [x] Đã chạy migration 0009 trên Supabase', ['0009', '0010'])).toHaveLength(1);
    // chỉ nhắc số thôi chưa đủ: phải là dòng migration trên Supabase
    expect(checkPrBody('- [x] ảnh 0009', ['0009'])).toHaveLength(1);
    const r = preflight({ migrationFiles: ['0001_a.sql', '0002_b.sql'], changes: [A('supabase/migrations/0002_b.sql')], prBody: ['reviewer', 'security-reviewer', 'secrets-and-config-auditor'].map((a) => `- \`${a}\`: ĐẠT`).join('\n') + '\n- [x] Kế hoạch đã duyệt: specs/ke-hoach.md\n- [ ] migration 0002 Supabase' });
    expect(r.errors).toHaveLength(1);
  });
});

describe('cấu hình cố định', () => {
  it('PFL-04: đổi .env.example hay wrangler.jsonc là lỗi, nêu EXP-42/PLT-02 và cách đúng', () => {
    const e = checkFrozenConfig([M('.env.example'), M('wrangler.jsonc'), M('README.md')]);
    expect(e).toHaveLength(2);
    expect(e.join('\n')).toMatch(/EXP-42/);
    expect(e.join('\n')).toMatch(/PLT-02/);
    expect(e.join('\n')).toMatch(/Secret/);
    expect(checkFrozenConfig([M('README.md')])).toEqual([]);
  });

  it('PFL-04: chỉ bỏ qua khi mô tả PR có dòng đã tick nêu file kèm chữ "duyệt"', () => {
    expect(checkFrozenConfig([M('wrangler.jsonc')], '- [x] Chủ dự án đã duyệt đổi `wrangler.jsonc`')).toEqual([]);
    expect(checkFrozenConfig([M('wrangler.jsonc')], '- [ ] Chủ dự án đã duyệt đổi `wrangler.jsonc`')).toHaveLength(1);
    expect(checkFrozenConfig([M('wrangler.jsonc')], '- [x] Chủ dự án đã duyệt đổi `.env.example`')).toHaveLength(1);
    expect(checkFrozenConfig([M('wrangler.jsonc')], 'đã duyệt wrangler.jsonc')).toHaveLength(1);
  });
});

describe('cảnh báo bẫy cũ', () => {
  it('PFL-05: thêm migration nhắc STA-37 và EXP-42', () => {
    const w = collectWarnings([A('supabase/migrations/0009_x.sql'), A('specs/x.md'), A('tests/unit/x.test.js')]).join('\n');
    expect(w).toMatch(/STA-37/);
    expect(w).toMatch(/EXP-42/);
  });

  it('PFL-05: đổi spec mà không đổi test, đổi code mà không đổi spec thì cảnh báo', () => {
    expect(collectWarnings([M('specs/sqrt.md')]).join()).toMatch(/tests\//);
    expect(collectWarnings([M('lib/game/sqrt.ts')]).join()).toMatch(/specs\//);
    expect(collectWarnings([M('lib/game/sqrt.ts'), M('specs/sqrt.md'), M('tests/it/sqrt-math.test.js')])).toEqual([]);
    expect(collectWarnings([M('README.md')])).toEqual([]);
  });
});

describe('review bắt buộc', () => {
  it('PFL-06: chọn agent theo bảng trong CLAUDE.md', () => {
    expect(requiredReviews([M('app/page.tsx')])).toEqual(['security-reviewer']);
    expect(requiredReviews([M('components/X.tsx')])).toEqual(['security-reviewer']);
    expect(requiredReviews([M('wrangler.jsonc')])).toEqual(['secrets-and-config-auditor']);
    expect(requiredReviews([M('.github/workflows/ci.yml')])).toEqual(['secrets-and-config-auditor']);
    expect(requiredReviews([M('next.config.ts')])).toEqual(['secrets-and-config-auditor']);
    expect(requiredReviews([A('new-root.toml')])).toEqual(['secrets-and-config-auditor']);
    expect(requiredReviews([M('package.json')])).toEqual(['dependency-auditor']);
    expect(requiredReviews([M('package-lock.json')])).toEqual(['dependency-auditor']);
    expect(requiredReviews([A('supabase/migrations/0009_x.sql')])).toEqual(['security-reviewer', 'secrets-and-config-auditor']);
    expect(requiredReviews([M('lib/server/progress.ts')])).toEqual(['security-reviewer', 'secrets-and-config-auditor']);
    expect(requiredReviews([M('README.md'), M('specs/x.md')])).toEqual([]);
    // agent, skill và chính script preflight quyết định cách review: coi là cấu hình
    expect(requiredReviews([M('.claude/agents/security-reviewer.md')])).toEqual(['secrets-and-config-auditor']);
    expect(requiredReviews([M('scripts/preflight.mjs')])).toEqual(['security-reviewer', 'secrets-and-config-auditor']);
    for (const f of ['.gitleaks.toml', '.gitignore', '.npmrc', 'open-next.config.ts', 'vitest.config.js', 'tsconfig.json', 'CLAUDE.md', 'docs/checklist-bao-mat.md', '.mcp.json']) expect(requiredReviews([M(f)]), f).toEqual(['secrets-and-config-auditor']);
    for (const f of ['worker/index.ts', 'app/api/me/route.ts', 'app/admin/route.ts', 'components/api.ts']) expect(requiredReviews([M(f)]), f).toEqual(['security-reviewer', 'secrets-and-config-auditor']);
    expect(read('scripts/preflight.mjs')).toContain('core.quotePath=false');
  });
});

describe('kết quả review trong mô tả PR', () => {
  it('PFL-18: mỗi agent bắt buộc phải có dòng ĐẠT', () => {
    const need = ['reviewer', 'security-reviewer'];
    const ok = '- `reviewer`: ĐẠT\n- `security-reviewer`: ĐẠT (lần đầu CHƯA ĐẠT, đã sửa)';
    expect(checkReviews(ok, need)).toEqual([]);
    expect(checkReviews(ok.normalize('NFD'), need)).toEqual([]);
    expect(checkReviews('- **`reviewer`**: **ĐẠT**\n* `security-reviewer` (diff nhỏ): ✅ ĐẠT.\n\nXem ghi chú của `reviewer` ở dưới.', need)).toEqual([]);
    expect(checkReviews('- `security-reviewer`: ĐẠT', need).join()).toMatch(/`reviewer`/);
    for (const bad of ['CHƯA ĐẠT', 'CHƯA CHẠY', 'ĐẠT / CHƯA ĐẠT', 'chưa ĐẠT', 'ĐẠT hay CHƯA ĐẠT', 'ĐẠT | CHƯA ĐẠT', 'ĐẠT một phần, còn 2 lỗi', 'ĐẠT, nhưng CHƯA ĐẠT phần 2', '', 'xong', 'không cần: chỉ đổi chữ trên trang'])
      expect(checkReviews(`- \`reviewer\`: ${bad}\n- \`security-reviewer\`: ĐẠT`, need), bad).toHaveLength(1);
    expect(checkReviews(`<!-- ${ok} -->`, need)).toHaveLength(2);
    expect(checkReviews('- `reviewer` chưa chạy: ĐẠT', ['reviewer'])).toHaveLength(1);
    // Sửa mô tả trên web GitHub thì xuống dòng là \r\n
    expect(checkReviews('Kết quả\r\n- `reviewer`: ĐẠT\r\n- `ui-reviewer`: ĐẠT (2 ảnh)\r\n', ['reviewer', 'ui-reviewer'])).toEqual([]);
    for (const line of ['- `reviewer`: CHƯA ĐẠT\r', '1. `reviewer`: CHƯA ĐẠT', '+ `reviewer`: CHƯA ĐẠT', '- [ ] `reviewer`: CHƯA ĐẠT', '`reviewer`: CHƯA ĐẠT', '- `reviewer` (chưa chạy): ĐẠT', '- `reviewer` lần 1: CHƯA ĐẠT'])
      expect(checkReviews(`${line}\n- \`reviewer\`: ĐẠT`, ['reviewer']), line).toHaveLength(1);
    // Hai dòng cho một agent: dòng nào chưa đạt cũng chặn.
    expect(checkReviews(`${ok}\n- \`reviewer\`: CHƯA ĐẠT`, need)).toHaveLength(1);
    expect(checkReviews('- `security-reviewer`: không cần: chỉ đổi CSS của nút', ['security-reviewer'])).toEqual([]);
    for (const f of ['lib/server/pin.ts', 'supabase/x.sql', 'worker/app.ts', 'app/api/me/route.ts', 'app/admin/route.ts', 'app/bo-me/route.ts', 'components/saveSync.ts', 'scripts/preflight.mjs', 'lib/security-headers.ts'])
      expect(checkReviews('- `security-reviewer`: không cần: chỉ đổi chữ trên trang', ['security-reviewer'], [M(f)]), f).toHaveLength(1);
    expect(checkReviews('- `security-reviewer`: không cần', ['security-reviewer'])).toHaveLength(1);
  });

  it('PFL-18: preflight chỉ kiểm khi có mô tả PR, miễn cho Dependabot', () => {
    const run = (over) => preflight({ migrationFiles: [], changes: [M('package.json')], ...over }).errors;
    expect(run({})).toEqual([]);
    expect(run({ prBody: '' })).toHaveLength(1);
    expect(run({ prBody: '', prAuthor: 'dependabot[bot]' })).toEqual([]);
  });
});

describe('e2e trên máy', () => {
  it('PFL-17: biết cổng đang bận, và dừng khi cổng của e2e bận', async () => {
    const s = createServer();
    const port = await new Promise((r) => s.listen(0, '127.0.0.1', () => r(s.address().port)));
    expect(await portFree(port)).toBe(false);
    await new Promise((r) => s.close(r));
    expect(await portFree(port)).toBe(true);
    expect(read('playwright.config.js')).toContain(`const PORT = ${E2E_PORT};`);
    expect(read('scripts/e2e-cuc-bo.mjs')).toMatch(/if \(!\(await portFree\(E2E_PORT\)\)\) \{[\s\S]{0,300}return 1;[\s\S]*buildIfStale\(env\)/);
  });
});

describe('review nội dung và giao diện', () => {
  it('PFL-15: content-checker và ui-reviewer theo file đổi', () => {
    expect(contentReviews([M('content/science.json')])).toEqual(['content-checker']);
    expect(contentReviews([M('lib/game/sqrt.ts')])).toEqual(['content-checker']);
    expect(contentReviews([M('components/X.tsx'), D('app/page.tsx')])).toEqual(['ui-reviewer']);
    expect(contentReviews([R('content/a.json', 'docs/a.json')])).toEqual(['content-checker']);
    const all = (f) => preflight({ migrationFiles: [], changes: [M(f)] }).reviews;
    for (const f of ['lib/game/sqrt.ts', 'content/science.json', 'scripts/x.mjs', 'supabase/x.sql']) expect(all(f)[0], f).toBe('reviewer');
    expect(all('README.md')).toEqual([]);
    expect(contentReviews([M('app/api/me/route.ts'), M('lib/server/pin.ts')])).toEqual([]);
  });
});

describe('dòng lệnh', () => {
  it('PFL-07: parseNameStatus đọc kết quả git diff --name-status', () => {
    expect(parseNameStatus('A\tsupabase/migrations/0009_x.sql\nM\tlib/a.ts\nR100\told.md\tnew.md\nD\tb.js\n')).toEqual([
      A('supabase/migrations/0009_x.sql'), M('lib/a.ts'), R('old.md', 'new.md'), D('b.js'),
    ]);
    // PFL-02: copy từ migration cũ không bị báo là sửa migration
    expect(parseNameStatus('C90\tsupabase/migrations/0008_a.sql\tsupabase/migrations/0009_a.sql\n')).toEqual([A('supabase/migrations/0009_a.sql')]);
  });

  it('PFL-07: script chỉ dùng thư viện Node và git, không đọc khóa bí mật, không gọi mạng', () => {
    for (const f of ['scripts/preflight.mjs', 'scripts/e2e-cuc-bo.mjs', 'scripts/ci-thoi-gian.mjs']) {
      const text = read(f);
      for (const m of text.matchAll(/from\s+['"]([^'"]+)['"]/g)) expect(m[1], `${f}: ${m[1]}`).toMatch(/^node:/);
      expect(text, f).not.toMatch(/SUPABASE_SECRET_KEY|ADMIN_PASSWORD|SESSION_SECRET|FAMILY_CODE|SKIP_PIN|\.dev\.vars/);
      expect(text, f).not.toMatch(/\bfetch\s*\(|https?:\/\//);
      expect(text, f).not.toMatch(/shell:\s*true|\bexecSync\s*\(|\bexec\s*\(/);
    }
    expect(JSON.parse(read('package.json')).scripts.preflight).toBe('node scripts/preflight.mjs');
  });

  it('PFL-07: npm run preflight thoát 1 khi có lỗi, 0 khi chỉ cảnh báo, in agent review', () => {
    const run = (env) => {
      try {
        return { code: 0, out: execFileSync('node', ['scripts/preflight.mjs', '--base', 'HEAD'], { cwd: ROOT, env: { ...process.env, ...env }, encoding: 'utf8', stdio: 'pipe' }) };
      } catch (e) {
        return { code: e.status, out: String(e.stdout) + String(e.stderr) };
      }
    };
    // CI=false: máy CI tự đặt CI=true, mà script bỏ danh sách giả khi CI=true.
    const fake = (changes) => ({ PREFLIGHT_FAKE_CHANGES: JSON.stringify(changes), CI: 'false' });
    const ok = run(fake([M('app/page.tsx'), M('specs/hub.md'), M('tests/unit/x.test.js')]));
    expect(ok.code).toBe(0);
    expect(ok.out).toMatch(/security-reviewer/);
    expect(ok.out).toMatch(/ui-reviewer/);
    const warnOnly = run(fake([M('specs/hub.md')]));
    expect(warnOnly.code).toBe(0);
    expect(warnOnly.out).toMatch(/Cảnh báo/);
    const bad = run(fake([M('wrangler.jsonc')]));
    expect(bad.code).toBe(1);
    expect(bad.out).toMatch(/Lỗi/);
    // trên CI không nhận danh sách giả: so HEAD với HEAD thì không có file đổi
    const ci = run({ ...fake([M('wrangler.jsonc')]), CI: 'true' });
    expect(ci.out).not.toMatch(/wrangler\.jsonc bị đổi/);
    expect(ci.code).toBe(0);
  });
});

describe('CI', () => {
  const ci = () => read('.github/workflows/ci.yml');
  it('PFL-08: e2e tách ít nhất 3 phần song song, mọi job có timeout ≤ 30 phút, job tổng "Build và test" chờ tất cả', () => {
    const text = ci();
    const shards = text.match(/shard:\s*\[([^\]]+)\]/);
    expect(shards).not.toBeNull();
    const n = shards[1].split(',').length;
    expect(n).toBeGreaterThanOrEqual(3);
    expect(text).toMatch(new RegExp(`npm run test:e2e -- --shard=\\$\\{\\{ matrix\\.shard \\}\\}/${n}`));
    const timeouts = parseTimeouts(text);
    const jobCount = (text.slice(text.indexOf('\njobs:')).match(/^ {2}[a-z][\w-]*:\s*$/gm) || []).length;
    expect(Object.keys(timeouts)).toHaveLength(jobCount);
    for (const [name, t] of Object.entries(timeouts)) expect(t, name).toBeLessThanOrEqual(30);
    const gate = text.match(/name: Build và test\n([\s\S]*?)(?=\n {2}[a-z][\w-]*:\s*\n|$)/);
    expect(gate).not.toBeNull();
    expect(gate[1]).toMatch(/needs:\s*\[[^\]]*build[^\]]*e2e[^\]]*\]/);
    expect(gate[1]).toMatch(/if:\s*always\(\)/);
    expect(gate[1]).toMatch(/success/);
  });

  it('PFL-09: cảnh báo job dùng quá 70% thời gian, lỗi khi bị hủy vì hết giờ', () => {
    const timeouts = { 'Unit test và build': 20, 'Smoke test giao diện (phần': 25 };
    const r = analyzeJobs(
      [
        { name: 'Unit test và build', minutes: 4, conclusion: 'success' },
        { name: 'Smoke test giao diện (phần 1/4)', minutes: 19, conclusion: 'success' },
        { name: 'Smoke test giao diện (phần 2/4)', minutes: 25, conclusion: 'cancelled' },
        { name: 'Build và test', minutes: 0.1, conclusion: 'success' },
      ],
      timeouts,
    );
    expect(r.warnings.join()).toMatch(/phần 1\/4.*76%/);
    expect(r.errors.join()).toMatch(/phần 2\/4/);
    expect(r.warnings.join()).not.toMatch(/Unit test/);
    expect(analyzeJobs([{ name: 'Unit test và build', minutes: 14.5, conclusion: 'success' }], timeouts).warnings).toHaveLength(1);
  });

  it('PFL-09: parseTimeouts đọc timeout theo tên job, cả job có matrix trong tên', () => {
    const yml = 'jobs:\n  build:\n    name: Unit test và build\n    timeout-minutes: 20\n  e2e:\n    name: Smoke test giao diện (phần ${{ matrix.shard }}/4)\n    timeout-minutes: 25\n';
    expect(parseTimeouts(yml)).toEqual({ 'Unit test và build': 20, 'Smoke test giao diện (phần': 25 });
  });

  it('PFL-11: workflow "Kiểm trước merge" an toàn và nhanh', () => {
    expect(exists('.github/workflows/pr-checklist.yml')).toBe(true);
    const text = read('.github/workflows/pr-checklist.yml');
    expect(text).toMatch(/^name: Kiểm trước merge/m);
    expect(text).toMatch(/pull_request:\s*\n\s*types:\s*\[[^\]]*opened[^\]]*edited[^\]]*synchronize[^\]]*\]/);
    expect(text).not.toMatch(/pull_request_target/);
    expect(text).toMatch(/contents:\s*read/);
    expect(text).toMatch(/fetch-depth:\s*0/);
    expect(text).toMatch(/PR_BODY:\s*\$\{\{\s*github\.event\.pull_request\.body\s*\}\}/);
    // không nội suy mô tả PR trong lệnh shell
    for (const m of text.matchAll(/run:\s*([^\n]*(?:\n\s{10,}[^\n]*)*)/g)) expect(m[1]).not.toMatch(/\$\{\{[^}]*body/);
    expect(text).toMatch(/node scripts\/preflight\.mjs/);
    expect(text).not.toMatch(/npm ci/);
    const t = text.match(/timeout-minutes:\s*(\d+)/);
    expect(Number(t[1])).toBeLessThanOrEqual(5);
  });
});

describe('e2e cục bộ', () => {
  it('PFL-10: chọn Chromium: PW_CHROMIUM_PATH, rồi /opt/pw-browsers/chromium', () => {
    expect(pickChromium({ PW_CHROMIUM_PATH: '/x/chrome' }, () => true)).toBe('/x/chrome');
    expect(pickChromium({}, (p) => p === '/opt/pw-browsers/chromium')).toBe('/opt/pw-browsers/chromium');
    expect(pickChromium({}, () => false)).toBeNull();
  });

  it('PFL-10: bản build cũ hoặc chưa có thì build lại', () => {
    expect(isStale(null, [1, 2])).toBe(true);
    expect(isStale(100, [50, 120])).toBe(true);
    expect(isStale(100, [50, 99])).toBe(false);
    expect(isStale(100, [])).toBe(false);
  });

  it('PFL-10: lệnh Playwright luôn có --trace off; npm run test:e2e:local gọi script', () => {
    expect(JSON.parse(read('package.json')).scripts['test:all']).toBe('npm run build && npm run test:e2e:local');
    expect(playwrightArgs([])).toEqual(['playwright', 'test', '--trace', 'off']);
    expect(playwrightArgs(['tests/e2e/sqrt.spec.js'])).toEqual(['playwright', 'test', '--trace', 'off', 'tests/e2e/sqrt.spec.js']);
    expect(JSON.parse(read('package.json')).scripts['test:e2e:local']).toBe('node scripts/e2e-cuc-bo.mjs');
    expect(JSON.parse(read('package.json')).scripts['ci:thoi-gian']).toBe('node scripts/ci-thoi-gian.mjs');
  });
});

describe('quy trình PR', () => {
  it('PFL-12: mẫu PR có đủ mục kiểm', () => {
    expect(exists('.github/pull_request_template.md')).toBe(true);
    const t = read('.github/pull_request_template.md');
    for (const re of [/spec/i, /mã tiêu chí/i, /test:all|kết quả test/i, /review bảo mật/i, /ĐẠT/, /migration[^\n]*Supabase[^\n]*trước/i, /Secret/, /ảnh xem trước/i, /merge/i]) expect(t).toMatch(re);
  });

  it('PFL-13: skill phát hành PR có frontmatter và nêu các bước chống lỗi cũ; CLAUDE.md dẫn tới', () => {
    const p = '.claude/skills/phat-hanh-pr/SKILL.md';
    expect(exists(p)).toBe(true);
    const s = read(p);
    expect(s).toMatch(/^---\nname: phat-hanh-pr\ndescription: .+\n---/);
    for (const k of ['npm run preflight', 'npm run test:e2e:local', 'npm run ci:thoi-gian', 'security-reviewer', 'TRƯỚC khi merge']) expect(s).toContain(k);
    expect(s).toMatch(/merge[^\n]*(nói rõ|đồng ý)/i);
    const c = read('CLAUDE.md');
    expect(c).toContain('.claude/skills/phat-hanh-pr/SKILL.md');
    expect(c).toContain('docs/su-co-da-gap.md');
    expect(c).toContain('npm run preflight');
  });

  it('PFL-14: tài liệu sự cố có nguyên nhân gốc và cách chặn', () => {
    const d = read('docs/su-co-da-gap.md');
    for (const k of ['timeout', 'migration', 'wrangler.jsonc', 'PW_CHROMIUM_PATH', 'sticker']) expect(d).toMatch(new RegExp(k, 'i'));
    expect(d).toMatch(/nguyên nhân gốc/i);
    expect((d.match(/PFL-\d{2}/g) || []).length).toBeGreaterThanOrEqual(5);
  });
});
