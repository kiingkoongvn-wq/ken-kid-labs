#!/usr/bin/env node
// Ghi việc đang làm trên nhánh này đã được chủ dự án duyệt kế hoạch, hay là việc nhỏ (specs/ke-hoach.md, KHD-04).
// Lưu trong .git/ke-hoach.json, không commit. Hook .claude/hooks/ke-hoach.mjs đọc trước khi cho sửa code.
//
//   npm run ke-hoach                              xem nhánh này đã ghi gì
//   npm run ke-hoach -- --duyet <link kế hoạch>   CHỈ khi chủ dự án đã trả lời "duyệt" cho đúng kế hoạch đó
//   npm run ke-hoach -- --viec-nho "<lý do>"      sửa chữ, CSS, hay lỗi đã rõ kết quả đúng
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { planLine, planLink, smallReason } from './preflight.mjs';

const git = (cwd, ...args) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
const place = (cwd) => ({ file: resolve(cwd, git(cwd, 'rev-parse', '--git-common-dir'), 'ke-hoach.json'), branch: git(cwd, 'rev-parse', '--abbrev-ref', 'HEAD') });

function load(file) {
  try {
    return JSON.parse(readFileSync(file, 'utf8')) ?? {};
  } catch {
    return {};
  }
}

// { duyet: link } | { viecNho: lý do } | null
export function readPlan(cwd) {
  const { file, branch } = place(cwd);
  if (branch === 'HEAD') return null; // không đứng ở nhánh nào
  const all = load(file);
  const p = Object.hasOwn(all, branch) ? all[branch] : null;
  return p && (planLink(p.duyet) || smallReason(p.viecNho)) ? p : null;
}

export function parsePlanArgs(argv) {
  const [flag, ...rest] = argv;
  const value = rest.join(' ').trim();
  if (flag === undefined) return null;
  if (flag === '--duyet') {
    if (!planLink(value)) throw new Error('Cần link tới kế hoạch đã duyệt (tài liệu hoặc thread trên claude.ai, hay file specs/….md).');
    return { duyet: value };
  }
  if (flag === '--viec-nho') {
    if (!smallReason(value)) throw new Error('Cần nói rõ vì sao là việc nhỏ (ít nhất 10 ký tự).');
    return { viecNho: value };
  }
  throw new Error(`Không hiểu ${flag}. Dùng --duyet <link> hoặc --viec-nho "<lý do>".`);
}

function main(argv) {
  const plan = parsePlanArgs(argv);
  const cwd = process.cwd();
  const { file, branch } = place(cwd);
  if (plan && branch === 'HEAD') throw new Error('Không đứng ở nhánh nào. Tạo nhánh cho việc này trước.');
  if (plan) writeFileSync(file, `${JSON.stringify({ ...load(file), [branch]: plan }, null, 2)}\n`);
  const now = readPlan(cwd);
  console.log(now ? `${branch}: ${planLine(now)}` : `${branch}: chưa ghi kế hoạch.`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  try {
    main(process.argv.slice(2));
  } catch (e) {
    console.error(`Lỗi: ${e.message}`);
    process.exitCode = 1;
  }
}
