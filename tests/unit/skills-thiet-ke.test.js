// Skill thiết kế và video của bên thứ ba: ghi nguồn, nhẹ, không vào app, tắt thống kê (specs/skills-thiet-ke.md).
import { describe, it, expect } from 'vitest';
import { existsSync, lstatSync, readdirSync, readFileSync, statSync, openSync, readSync, closeSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = new URL('../../', import.meta.url).pathname;
const read = (p) => readFileSync(join(ROOT, p), 'utf8');
const exists = (p) => existsSync(join(ROOT, p));

const NGOAI = ['ui-ux-pro-max', 'impeccable', 'emil-design-eng', 'remotion-best-practices'];
const TU_VIET = ['phat-hanh-pr', 'rut-kinh-nghiem'];
const SKILLS = '.claude/skills';

function walk(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    const st = lstatSync(p);
    if (st.isDirectory()) out.push(...walk(p));
    else out.push(p);
  }
  return out;
}

function head(p, n = 4) {
  const fd = openSync(p, 'r');
  const buf = Buffer.alloc(n);
  readSync(fd, buf, 0, n, 0);
  closeSync(fd);
  return buf;
}

describe('skill thiết kế và video', () => {
  it('SKT-01: NGUON.md ghi repo, commit, license cho mỗi skill ngoài; skill có SKILL.md đúng tên và file license', () => {
    expect(exists(`${SKILLS}/NGUON.md`)).toBe(true);
    const nguon = read(`${SKILLS}/NGUON.md`);
    for (const s of NGOAI) {
      const line = nguon.split('\n').find((l) => l.startsWith('|') && l.includes(`\`${s}\``));
      expect(line, s).toBeTruthy();
      expect(line, s).toMatch(/github\.com\/[\w.-]+\/[\w.-]+/);
      expect(line, s).toMatch(/\b[0-9a-f]{7,40}\b/);
      expect(line, s).toMatch(/MIT|Apache-2\.0|Remotion License/);
      const skill = read(`${SKILLS}/${s}/SKILL.md`);
      expect(skill.match(/^---\n(?:[\s\S]*?\n)?name:\s*([\w-]+)/)?.[1], s).toBe(s);
      expect(readdirSync(join(ROOT, SKILLS, s)).some((f) => /^LICENSE/i.test(f)), `${s} thiếu LICENSE`).toBe(true);
    }
  });

  it('SKT-02: mọi thư mục skill là skill tự viết hoặc có trong NGUON.md', () => {
    const nguon = exists(`${SKILLS}/NGUON.md`) ? read(`${SKILLS}/NGUON.md`) : '';
    const dirs = readdirSync(join(ROOT, SKILLS)).filter((d) => statSync(join(ROOT, SKILLS, d)).isDirectory());
    for (const d of dirs) {
      expect(TU_VIET.includes(d) || nguon.includes(`\`${d}\``), `skill lạ chưa ghi nguồn: ${d}`).toBe(true);
    }
  });

  it('SKT-03: skill ngoài nhẹ, không symlink, không file nhị phân thực thi', () => {
    for (const s of NGOAI) {
      const dir = join(ROOT, SKILLS, s);
      expect(existsSync(dir), s).toBe(true);
      let total = 0;
      for (const f of walk(dir)) {
        const st = lstatSync(f);
        expect(st.isSymbolicLink(), f).toBe(false);
        expect(/__pycache__|\.pyc$/.test(f), `bytecode Python: ${f}`).toBe(false);
        expect(st.size, f).toBeLessThan(2 * 1024 * 1024);
        total += st.size;
        const h = head(f);
        const elf = h[0] === 0x7f && h.toString('latin1', 1, 4) === 'ELF';
        const macho = [0xfeedface, 0xfeedfacf, 0xcefaedfe, 0xcffaedfe, 0xcafebabe].includes(h.readUInt32BE(0));
        const pe = h.toString('latin1', 0, 2) === 'MZ';
        expect(elf || macho || pe, `file nhị phân: ${f}`).toBe(false);
      }
      expect(total, s).toBeLessThan(6 * 1024 * 1024);
    }
  });

  it('SKT-04: tsconfig.json loại .claude khỏi kiểm kiểu', () => {
    const ts = JSON.parse(read('tsconfig.json'));
    expect(ts.exclude).toContain('.claude');
  });

  it('SKT-05: package.json không có thư viện video/thiết kế của skill', () => {
    const pkg = JSON.parse(read('package.json'));
    const names = ['dependencies', 'devDependencies', 'optionalDependencies', 'peerDependencies']
      .flatMap((k) => Object.keys(pkg[k] ?? {}));
    for (const n of names) {
      expect(/^(remotion|@remotion\/.*|hyperframes|impeccable|uipro-cli)$/.test(n), n).toBe(false);
    }
  });

  it('SKT-06: settings.json tắt thống kê, kiểm bản mới, mời đăng nhập của impeccable và giữ hook', () => {
    const s = JSON.parse(read('.claude/settings.json'));
    expect(s.env?.DO_NOT_TRACK).toBe('1');
    expect(s.env?.IMPECCABLE_NO_TELEMETRY).toBe('1');
    expect(s.env?.IMPECCABLE_NO_UPDATE_CHECK).toBe('1');
    expect(s.env?.IMPECCABLE_NO_SIGN_IN_OFFER).toBe('1');
    expect(s.hooks?.SessionStart).toBeTruthy();
    expect(s.hooks?.UserPromptSubmit).toBeTruthy();
    expect(JSON.stringify(s.hooks)).not.toMatch(/impeccable|taste-skill|hyperframes/i);
    const gi = read('.gitignore').split('\n').map((l) => l.trim());
    expect(gi).toEqual(expect.arrayContaining(['__pycache__/', '.impeccable/config.local.json']));
  });

  it('SKT-07: CLAUDE.md có mục skill thiết kế và video', () => {
    const c = read('CLAUDE.md');
    for (const s of NGOAI) expect(c, s).toContain(s);
    expect(c).toContain('.claude/skills/NGUON.md');
    expect(c).toMatch(/không đăng nhập[^\n]*impeccable/i);
    expect(c).toMatch(/dữ liệu thật/);
    expect(c).toContain('dependency-auditor');
  });
});
