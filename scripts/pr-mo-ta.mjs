#!/usr/bin/env node
// In bản nháp mô tả PR từ diff (specs/cong-cu.md, TOL-05). Chỉ đọc git; không mở hay sửa PR.
// Kết quả test và review luôn để trống: người chạy điền theo output thật.
//
//   npm run --silent pr:mo-ta > /tmp/pr.md
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { changedFiles, planLine, preflight } from './preflight.mjs';
import { readPlan } from './ke-hoach.mjs';

const ID = /^\|\s*([A-Z]{2,5}-\d{2})\s*\|/;

// Mã tiêu chí trong diff của specs/: có ở cả dòng bỏ và dòng thêm là "sửa", chỉ ở dòng thêm là "mới".
export function newCriteria(diff) {
  const ids = (sign) => new Set(diff.split('\n').filter((l) => l.startsWith(sign)).map((l) => l.slice(1).match(ID)?.[1]).filter(Boolean));
  const removed = ids('-');
  const all = [...ids('+')];
  return { added: all.filter((i) => !removed.has(i)), changed: all.filter((i) => removed.has(i)) };
}

// `git diff` bỏ qua file chưa `git add`: coi mọi dòng của file đó là dòng mới.
export const asAdded = (text) => text.split('\n').map((l) => `+${l}`).join('\n');

export function buildBody({ specs, criteria, reviews, migrations, groups, plan }) {
  const list = (a) => (a.length ? a.join(', ') : 'không');
  return `## Kế hoạch

- [ ] ${planLine(plan)}

## Thay đổi

- … (nói rõ nếu phạm vi khác yêu cầu ban đầu)

File đổi: ${groups.join('; ') || 'không'}

## Spec và test

- Spec: ${list(specs)}
- Tiêu chí mới: ${list(criteria.added)}. Tiêu chí sửa: ${list(criteria.changed)}
- [ ] Test đỏ trước khi code
- [ ] Kết quả test (chép số từ output thật): …

## Review

${reviews.length ? reviews.map((r) => `- \`${r}\`: CHƯA CHẠY`).join('\n') : '- Không agent nào bắt buộc; CI bảo mật vẫn phải xanh'}

## Trước khi merge

${migrations.length ? migrations.map((m) => `- [ ] Đã chạy migration ${m} trên Supabase`).join('\n') : '- Không có migration'}
- [ ] Biến môi trường mới (nếu có) đã đặt làm Cloudflare Secret, không đổi \`.env.example\`/\`wrangler.jsonc\`
- [ ] Ảnh xem trước đã gửi (nếu đổi giao diện)
- [ ] Chủ dự án đã nói "merge"
`;
}

function groupFiles(changes) {
  const n = new Map();
  for (const { path } of changes) {
    const g = path.includes('/') ? `${path.split('/')[0]}/` : path;
    n.set(g, (n.get(g) ?? 0) + 1);
  }
  return [...n].map(([g, c]) => (g.endsWith('/') ? `${g} (${c})` : g));
}

function main() {
  const git = (...args) => execFileSync('git', ['-c', 'core.quotePath=false', ...args], { encoding: 'utf8' });
  const baseRef = 'origin/main';
  const changes = changedFiles(baseRef);
  const r = preflight({ migrationFiles: [], changes });
  const untracked = git('ls-files', '--others', '--exclude-standard', '--', 'specs/').split('\n').filter(Boolean);
  const diff = [git('diff', git('merge-base', baseRef, 'HEAD').trim(), '--', 'specs/'), ...untracked.map((f) => asAdded(readFileSync(f, 'utf8')))].join('\n');
  const specs = changes.filter((c) => c.status !== 'D' && /^specs\/(?!README|_)/.test(c.path)).map((c) => `\`${c.path}\``);
  process.stdout.write(buildBody({ specs, criteria: newCriteria(diff), reviews: r.reviews, migrations: r.newMigrations, groups: groupFiles(changes), plan: readPlan(process.cwd()) }));
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
