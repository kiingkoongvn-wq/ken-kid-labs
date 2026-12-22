#!/usr/bin/env node
// Liệt kê PR đang mở, trạng thái CI và việc nên làm tiếp (specs/cong-cu.md, TOL-06). Cần `gh` đã đăng nhập; chỉ đọc.
//
//   npm run pr:dang-mo
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export function bumpLevel(title) {
  if (!/^Bump /.test(title)) return null;
  const m = title.match(/ from v?(\d+)(?:\.(\d+))?\S* to v?(\d+)(?:\.(\d+))?/);
  if (!m) return 'nhóm';
  const [, a, b = '0', c, d = '0'] = m;
  if (a !== c || (a === '0' && b !== d)) return 'major';
  return b !== d ? 'minor' : 'patch';
}

// Push mới hủy lần chạy cũ (concurrency), nên mỗi tên job chỉ giữ lần chạy mới nhất (chưa có giờ bắt đầu = đang xếp hàng, mới nhất).
export function latestRuns(checks) {
  const byName = new Map();
  for (const c of checks) {
    const key = c.name ?? c;
    const old = byName.get(key);
    if (!old || (c.started_at ?? '9') >= (old.started_at ?? '9')) byName.set(key, c);
  }
  return [...byName.values()];
}

export function ciState(allChecks) {
  const checks = latestRuns(allChecks);
  if (!checks.length) return 'chưa chạy';
  if (checks.some((c) => c.status === 'completed' && !['success', 'skipped', 'neutral'].includes(c.conclusion))) return 'đỏ';
  return checks.some((c) => c.status !== 'completed') ? 'đang chạy' : 'xanh';
}

export function advice({ level, ci, draft }) {
  if (ci === 'đỏ') return 'CI đỏ: xem job đỏ trước';
  if (ci !== 'xanh') return 'chờ CI';
  if (draft) return 'PR nháp: làm tiếp hoặc chuyển sang sẵn sàng review';
  if (level === 'major') return 'bản major: đọc changelog, chạy `dependency-auditor`, test đầy đủ';
  if (level) return 'chạy `dependency-auditor` rồi hỏi chủ dự án merge';
  return 'CI xanh: đủ review thì hỏi chủ dự án merge';
}

// Tiêu đề PR do người ngoài viết được: bỏ ký tự điều khiển và ký tự ẩn trước khi in ra terminal.
export const cleanTitle = (t) => t.replace(/[\p{Cc}\p{Cf}\u2028\u2029]/gu, '').slice(0, 100);

const gh = (path) => JSON.parse(execFileSync('gh', ['api', '-X', 'GET', path], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] }));

function main() {
  const url = execFileSync('git', ['remote', 'get-url', 'origin'], { encoding: 'utf8' }).trim();
  const repo = url.match(/([\w.-]+\/[\w.-]+?)(?:\.git)?$/)[1];
  const prs = gh(`repos/${repo}/pulls?state=open&per_page=100`);
  console.log(`${repo}: ${prs.length} PR đang mở`);
  for (const p of prs) {
    const level = p.user.login === 'dependabot[bot]' ? bumpLevel(p.title) : null;
    const { check_runs: checks } = gh(`repos/${repo}/commits/${p.head.sha}/check-runs?per_page=100`);
    const ci = ciState(checks);
    const days = Math.floor((Date.now() - Date.parse(p.created_at)) / 86400000);
    console.log(`#${p.number} "${cleanTitle(p.title)}"\n    CI ${ci}, mở ${days} ngày${level ? `, ${level}` : ''}${p.draft ? ', nháp' : ''}. Tiếp theo: ${advice({ level, ci, draft: p.draft })}`);
    const red = latestRuns(checks).filter((c) => ciState([c]) === 'đỏ').map((c) => cleanTitle(c.name));
    if (red.length) console.log(`    Job đỏ: ${red.join(', ')}`);
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
