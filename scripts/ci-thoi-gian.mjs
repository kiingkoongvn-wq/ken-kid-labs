#!/usr/bin/env node
// Đo thời gian các job CI gần đây so với timeout-minutes trong ci.yml (specs/preflight.md, PFL-09).
// PR #18 từng bị hủy hai lần vì e2e chạy gần 19 phút, chạm giới hạn 20 phút.
//
//   npm run ci:thoi-gian              10 lần chạy CI gần nhất
//   npm run ci:thoi-gian -- 20        20 lần
// Cần `gh` đã đăng nhập; chỉ đọc (GET), không sửa gì trên GitHub.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const WARN_RATIO = 0.7;

// Đọc timeout-minutes theo tên job. Tên có ${{ ... }} chỉ lấy phần trước đó (làm tiền tố).
export function parseTimeouts(yml) {
  const out = {};
  for (const block of yml.split(/\n(?= {2}[a-z][\w-]*:\s*\n)/).slice(1)) {
    const name = block.match(/\n {4}name:\s*(.+)/);
    const t = block.match(/\n {4}timeout-minutes:\s*(\d+)/);
    if (!t) continue;
    const id = block.match(/^ {2}([a-z][\w-]*):/)[1];
    const label = name ? name[1].split('${{')[0].trim() : id;
    out[label] = Number(t[1]);
  }
  return out;
}

const limitFor = (name, timeouts) => {
  const key = Object.keys(timeouts).filter((k) => name === k || name.startsWith(k)).sort((a, b) => b.length - a.length)[0];
  return key ? timeouts[key] : undefined;
};

// jobs: [{ name, minutes, conclusion }]
export function analyzeJobs(jobs, timeouts) {
  const warnings = [];
  const errors = [];
  for (const j of jobs) {
    const limit = limitFor(j.name, timeouts);
    if (!limit) continue;
    const pct = Math.round((j.minutes / limit) * 100);
    if (j.conclusion === 'cancelled' && j.minutes >= limit * 0.95) errors.push(`${j.name}: bị hủy sau ${j.minutes.toFixed(1)} phút, chạm giới hạn ${limit} phút. Tách thêm phần e2e (shard) hoặc làm test nhanh hơn.`);
    else if (j.minutes > limit * WARN_RATIO) warnings.push(`${j.name}: ${j.minutes.toFixed(1)}/${limit} phút (${pct}%), gần giới hạn.`);
  }
  return { warnings, errors };
}

const gh = (path) => JSON.parse(execFileSync('gh', ['api', '-X', 'GET', path], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }));

function repoSlug() {
  const url = execFileSync('git', ['remote', 'get-url', 'origin'], { encoding: 'utf8' }).trim();
  const m = url.match(/([\w.-]+)\/([\w.-]+?)(?:\.git)?$/);
  return `${m[1]}/${m[2]}`;
}

function main(argv) {
  const n = Number(argv[0]) || 10;
  const timeouts = parseTimeouts(readFileSync('.github/workflows/ci.yml', 'utf8'));
  const repo = repoSlug();
  const runs = gh(`repos/${repo}/actions/workflows/ci.yml/runs?per_page=${n}`).workflow_runs;
  const jobs = [];
  for (const run of runs) {
    const runJobs = gh(`repos/${repo}/actions/runs/${run.id}/jobs?per_page=100`).jobs;
    // Lần chạy trước khi tách e2e chỉ có một job "Build và test" (giới hạn cũ 20/40 phút): in ra nhưng không so.
    const oldLayout = runJobs.length === 1;
    for (const j of runJobs) {
      if (!j.started_at || !j.completed_at) continue;
      const minutes = (Date.parse(j.completed_at) - Date.parse(j.started_at)) / 60000;
      if (!oldLayout) jobs.push({ name: j.name, minutes, conclusion: j.conclusion });
      console.log(`${run.head_branch.padEnd(32)} ${j.name.padEnd(40)} ${minutes.toFixed(1).padStart(5)} phút  ${j.conclusion}${oldLayout ? '  (bố cục cũ, không so)' : ''}`);
    }
  }
  const r = analyzeJobs(jobs, timeouts);
  for (const w of r.warnings) console.log(`Cảnh báo: ${w}`);
  for (const e of r.errors) console.error(`Lỗi: ${e}`);
  console.log(r.errors.length || r.warnings.length ? 'Thời gian CI cần xem lại.' : `Mọi job dưới ${WARN_RATIO * 100}% giới hạn.`);
  return r.errors.length ? 1 : 0;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) process.exitCode = main(process.argv.slice(2));
