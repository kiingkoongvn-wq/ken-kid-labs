// Ba agent phá thử, hook giữ chúng trong sân tập (specs/agent-pha.md).
import { describe, it, expect } from 'vitest';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { arenaFile } from '../../scripts/san-tap.mjs';
import { attackHints, preflight } from '../../scripts/preflight.mjs';

const ROOT = new URL('../../', import.meta.url).pathname;
const read = (p) => readFileSync(join(ROOT, p), 'utf8');
const AGENTS = ['pha-bao-mat', 'pha-tro-choi', 'pha-du-lieu'];
const run = (input) => spawnSync('node', [join(ROOT, '.claude/hooks/san-tap.mjs'), 'hook'], { encoding: 'utf8', input: typeof input === 'string' ? input : JSON.stringify(input) });
const bash = (command, agent_type = 'pha-bao-mat') => run({ agent_type, cwd: ROOT, tool_name: 'Bash', tool_input: { command } });

describe('agent phá thử', () => {
  it('APT-01: chỉ đọc và chạy lệnh, chỉ phá sân tập, lỗi phải chạy lại được', () => {
    for (const a of AGENTS) {
      const t = read(`.claude/agents/${a}.md`);
      expect(t).toMatch(/^tools: Read, Grep, Glob, Bash$/m);
      for (const k of ['sân tập', '**Không** gọi trang thật', '**Không** sửa code', 'không đưa gì lên GitHub', 'các bước chạy lại', 'kết quả thật']) expect(t, a).toContain(k);
    }
  });

  it('APT-02: chặn địa chỉ ngoài, khóa, lệnh ghi và công cụ khác', () => {
    for (const c of [
      'curl https://kids-lab.example.com/api/me', 'curl -s http://example.com', 'curl ten-gia.workers.dev', 'curl http://localhost@example.com/', 'curl http://127.0.0.1.example.com/',
      'curl example.com', 'wget example.com', 'cat .env', 'cat ./.dev.vars', 'cat .env.local', 'git push', 'git status && git commit -am x', 'git -C . checkout main', 'gh api user',
      'npx wrangler tail', 'cd /tmp && npx supabase db push', 'docker rm -f abc', 'docker exec -i khac psql', 'ssh a@b', 'node -e "fetch(\'https://x.supabase.co\')"',
      // Lệnh ghép: lệnh đầu hợp lệ không che cho lệnh sau.
      'docker ps; docker rm -f abc', 'docker ps && docker exec khac psql', 'git log; git -c x=y push', 'git log -1; git --no-pager push', 'curl http://localhost:1/; curl example.com', 'bash -c "git push"', "sh -c 'gh api user'",
      'echo "$(gh api user)"', 'bash <<E\ngit push\nE', 'curl localhost.evil.test', 'curl evil.test -H "x: localhost"', 'curl https://evil.example', 'curl -x evil.test:80 http://localhost:1/',
      // Khóa trong biến môi trường và file đăng nhập.
      'env', 'env | grep TOKEN', 'printenv', 'cat /proc/self/environ', 'cat ~/.netrc', 'cat ~/.aws/credentials', 'cat .en*',
      // Sửa code hay cài thêm.
      'echo x > lib/server/env.ts', 'echo x >> lib/a.ts', 'sed -i s/a/b/ lib/a.ts', 'rm -rf lib', 'cp /tmp/a lib/a', 'echo x | tee lib/a.ts', 'npm install x', 'npm publish', 'pkill node', 'echo $GH_TOKEN', 'export -p', 'set', 'declare -p', 'find . -delete', 'curl -o lib/a.ts http://localhost:1/', 'rm -rf $PWD', 'cd /tmp/a && cd .. && rm -rf x', 'cd /tmp/khong-co; rm -rf lib', 'cd /tmp/a && cd /home/user 2>/dev/null && rm -rf lib', 'cd /tmp/a && builtin cd /home/user && rm -rf lib', 'cd /tmp/a || rm -rf lib', '(cd /tmp/a && ls); rm -rf lib', 'cd /tmp/a && cd && rm -rf lib', 'cd /tmp/a && pushd /home/user && rm -rf lib', 'cd /tmp/a; cd /home/user; echo x > a.ts',
      `node -e "require('https').get({ host: 'kids-lab.vn' })"`,
      `echo ${';'.repeat(30000)}`,
    ]) expect(bash(c).status, c.slice(0, 80)).toBe(2);
    for (const tool_name of ['WebFetch', 'Write', 'Edit', 'Agent', 'mcp__Supabase__execute_sql']) expect(run({ agent_type: 'pha-du-lieu', tool_name, tool_input: {} }).status, tool_name).toBe(2);
    expect(run({ agent_type: 'pha-du-lieu', tool_name: 'Read', tool_input: { file_path: '/x/.dev.vars' } }).status).toBe(2);
    expect(run({ agent_type: 'pha-du-lieu', tool_name: 'Read', tool_input: { file_path: '/proc/self/environ' } }).status).toBe(2);
    const dir = mkdtempSync('/tmp/apt-');
    try {
      writeFileSync(join(dir, 'a.mjs'), "await fetch('https://kids-lab.example.com')");
      expect(bash(`node ${dir}/a.mjs`).status).toBe(2);
      expect(run({ agent_type: 'pha-bao-mat', cwd: dir, tool_name: 'Bash', tool_input: { command: 'node a.mjs' } }).status).toBe(2);
      writeFileSync(join(dir, 'b.mjs'), "await fetch('http://localhost:4000/api/me')");
      expect(bash(`node ${dir}/b.mjs`).status).toBe(0);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('APT-03: đánh sân tập và đọc code thì được; phiên chính và agent khác không bị động tới', () => {
    for (const c of [
      'curl -s http://localhost:41234/api/me', 'curl -s http://127.0.0.1:5000/rest/v1/kid_profiles', 'curl -s "$URL/api/me"', 'cat .san-tap/pha-bao-mat.json', 'git log --oneline -5', 'git diff origin/main...HEAD | head',
      'docker exec -i kl-san-tap-12-db psql -U postgres -c "select 1"', 'docker ps', 'grep -rn "process.env" lib', 'grep -rn "git push|gh api" .claude', 'curl -s http://localhost:4000/api/me -H "Origin: https://evil.example" -d "a=1; b > 2"', 'curl -s http://localhost:4000/x > /tmp/o.txt 2>&1',
      'for i in 1 2 3; do curl -s -X POST "$URL/api/session/login" & done; wait', 'node /tmp/khong-co.mjs 2>/dev/null | tail -5', 'rm -rf /tmp/pha', 'cd /tmp/pha && node a.mjs > out.txt && rm -f out.txt', 'set -e; export A=1; node /tmp/khong-co.mjs', 'curl -s -o /tmp/o http://localhost:1/', 'cat > /tmp/y.mjs <<\'E\'\nif (a > b) x = (y) => y;\nE\nnode /tmp/y.mjs', 'cat lib/server/env.ts', 'cat > /tmp/x.mjs <<E\nconst u = `http://localhost:${port}/`;\nE',
    ]) expect(bash(c), c).toMatchObject({ status: 0, stderr: '' });
    for (const who of ['reviewer', 'general-purpose', undefined]) expect(bash('git push && curl https://kids-lab.example.com', who ?? null), String(who)).toMatchObject({ status: 0, stderr: '' });
    const pre = JSON.parse(read('.claude/settings.json')).hooks.PreToolUse;
    const mine = pre.find((h) => h.hooks[0].command.includes('.claude/hooks/san-tap.mjs'));
    expect(mine.matcher).toBe('*');
    expect(mine.hooks[0].command).toMatch(/ hook$/);
  });

  it('APT-04: dữ liệu lạ thì chặn agent phá thử, không cản phiên khác', () => {
    expect(run('{"agent_type":"pha-bao-mat","tool_name":').status).toBe(2);
    expect(run({ agent_type: 'pha-bao-mat', tool_name: 'Bash' }).status).toBe(2);
    expect(run({ agent_type: 'pha-bao-mat', tool_name: 'Bash', tool_input: { command: 5 } }).status).toBe(2);
    for (const x of ['', 'hỏng', '{}', 'null']) expect(run(x).status, x).toBe(0);
  });

  it('APT-05: mỗi agent một file địa chỉ sân tập, tên lạ thì báo lỗi', () => {
    expect(arenaFile()).toBe('.san-tap/san-tap.json');
    expect(arenaFile('pha-du-lieu')).toBe('.san-tap/pha-du-lieu.json');
    for (const bad of ['../x', 'a b', 'A/b']) expect(() => arenaFile(bad)).toThrow();
  });

  it('APT-06: preflight nhắc đúng agent, không thành lỗi', () => {
    const M = (path, status = 'M') => ({ status, path });
    expect(attackHints([M('lib/server/session.ts')])).toEqual(['pha-bao-mat']);
    expect(attackHints([M('app/api/me/route.ts')])).toEqual(['pha-bao-mat']);
    expect(attackHints([M('supabase/migrations/0099_x.sql', 'A')])).toEqual(['pha-bao-mat', 'pha-du-lieu']);
    expect(attackHints([M('components/saveSync.ts')])).toEqual(['pha-du-lieu']);
    for (const f of ['progress', 'save', 'stickers', 'spelling']) expect(attackHints([M(`lib/server/${f}.ts`)])).toEqual(['pha-bao-mat', 'pha-du-lieu']);
    expect(attackHints([M('app/moi/page.tsx', 'A')])).toEqual(['pha-tro-choi']);
    expect(attackHints([M('README.md'), M('app/math/page.tsx'), M('lib/game/a.ts')])).toEqual([]);
    const r = preflight({ migrationFiles: [], changes: [M('lib/server/session.ts')] });
    expect(r.warnings.join()).toContain('pha-bao-mat');
    expect(r.errors).toEqual([]);
    expect(r.reviews).not.toContain('pha-bao-mat');
  });

  it('APT-07: skill pha-thu nêu đủ vòng và CLAUDE.md nêu khi nào chạy', () => {
    const s = read('.claude/skills/pha-thu/SKILL.md');
    for (const k of [...AGENTS, 'Tối đa 2 lượt', 'Chỉ tính lỗi chạy lại được', 'test đỏ', 'hỏi chủ dự án trước', 'lam-tinh-nang', 'rut-kinh-nghiem']) expect(s).toContain(k);
    expect(read('CLAUDE.md')).toContain('`pha-thu`');
  });
});
