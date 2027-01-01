// Cách chia mức test, sân tập và workflow chọn test (specs/test-he-thong.md).
import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { ARENA_ENV, IMAGES, KIDS, seedSql } from '../../scripts/san-tap.mjs';
import { FAKE_ENV } from '../helpers/fake.js';

const read = (p) => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');
const tests = (dir) => readdirSync(new URL(`../../tests/${dir}/`, import.meta.url)).filter((f) => f.endsWith('.test.js'));
// import tĩnh, import động, vi.mock... tới code chạy trên server.
const usesServer = (text) => /(?:from|import\(|import)\s*['"`](?:(?:\.\.\/)+|@\/)(?:lib\/server|app|worker)\//.test(text);

describe('chia mức test', () => {
  it('HTH-01: test gọi server nằm ở tests/it, còn lại ở tests/unit', () => {
    // Ghép chuỗi để chính file này không bị tính là có import.
    const line = (path) => `import { x } from '${'../../'}${path}';`;
    expect(usesServer(line('lib/server/x.ts'))).toBe(true);
    expect(usesServer(`await import(${"'@/"}app/api/x/route.ts')`)).toBe(true);
    expect(usesServer(line('lib/game/x.ts'))).toBe(false);
    expect(tests('unit').filter((f) => usesServer(read(`tests/unit/${f}`)))).toEqual([]);
    expect(tests('it').filter((f) => !usesServer(read(`tests/it/${f}`)))).toEqual([]);
    expect(read('vitest.config.js')).toMatch(/include: \['tests\/unit\/[^']*', 'tests\/it\/[^']*'\]/);
  });

  it('HTH-15: mỗi mức có lệnh riêng, npm test vẫn chạy cả UT và IT', () => {
    const { scripts } = JSON.parse(read('package.json'));
    expect(scripts).toMatchObject({
      test: 'vitest run', 'test:ut': 'vitest run tests/unit', 'test:it': 'vitest run tests/it',
      'test:st': 'vitest run --config vitest.st.config.js', 'san-tap': 'node scripts/san-tap.mjs',
    });
  });
});

describe('sân tập', () => {
  it('HTH-02: khóa và hồ sơ đều là giả, không nhắc tới địa chỉ thật nào', () => {
    for (const [k, v] of Object.entries(ARENA_ENV)) expect(FAKE_ENV[k], k).toBe(v);
    for (const k of Object.values(KIDS)) expect(seedSql()).toContain(k.id);
    const text = read('scripts/san-tap.mjs');
    expect(text).not.toMatch(/supabase\.co|workers\.dev|kids-lab\.org/);
    expect(text).toContain("'127.0.0.1::3000'");
  });

  it('HTH-03: ảnh Docker ghim theo digest, Postgres 17 như Supabase', () => {
    expect(IMAGES.db).toMatch(/^postgres:17-alpine@sha256:[0-9a-f]{64}$/);
    expect(IMAGES.rest).toMatch(/^postgrest\/postgrest:v\d+\.\d+@sha256:[0-9a-f]{64}$/);
  });
});

describe('workflow chọn test', () => {
  const text = read('.github/workflows/chon-test.yml');
  const jobNames = (yml) => [...yml.slice(yml.indexOf('\njobs:')).matchAll(/\n    name: (.+)/g)].map((m) => m[1]);

  it('HTH-13: ST chạy 3:00 giờ Nhật mỗi đêm, không dùng secret', () => {
    expect(text).toContain("cron: '0 18 * * *'");
    expect(text).toMatch(/if: github\.event_name == 'schedule' \|\| inputs\.st\n[\s\S]*npm run test:st/);
    expect(text).not.toMatch(/\$\{\{\s*(secrets|vars)\b/);
  });

  it('HTH-14: bốn ô tick, và không job nào trùng tên check của workflow khác', () => {
    const jobs = text.slice(text.indexOf('\njobs:'));
    for (const id of ['ut', 'it', 'st', 'e2e']) {
      expect(text).toMatch(new RegExp(`\\n      ${id}:\\n        description: .+\\n        type: boolean`));
      expect(jobs).toMatch(new RegExp(`\\n  ${id}:\\n    name: .+\\n    if: .*inputs\\.${id}\\n`));
    }
    const mine = jobNames(text);
    expect(mine).toHaveLength(4);
    const others = readdirSync(new URL('../../.github/workflows/', import.meta.url)).filter((f) => f !== 'chon-test.yml').flatMap((f) => jobNames(read(`.github/workflows/${f}`)));
    expect(others).toContain('Build và test');
    expect(mine.filter((n) => others.includes(n))).toEqual([]);
  });
});
