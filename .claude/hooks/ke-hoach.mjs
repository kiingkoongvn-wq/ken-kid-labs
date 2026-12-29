#!/usr/bin/env node
// Hook PreToolUse của Claude Code (specs/ke-hoach.md, KHD-05..06): chưa ghi kế hoạch đã duyệt hay việc nhỏ cho nhánh đang làm
// thì không cho sửa code. Chỉ đọc stdin, git và .git/ke-hoach.json; không ghi file, không gọi mạng.
// Đây là nhắc để khỏi quên, không phải khóa: Claude tự ghi được file đó. Chốt thật là chủ dự án nói "merge".
// Hook hỏng thì cho qua (thoát 0, im lặng), để không làm kẹt phiên làm việc.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { basename, dirname, join, relative, resolve, sep } from 'node:path';

// File mới chưa có trên đĩa: giải liên kết của thư mục gần nhất đã có.
function real(p) {
  try {
    return realpathSync(p);
  } catch {
    return dirname(p) === p ? p : join(real(dirname(p)), basename(p));
  }
}

// Gốc git của chính file đó, để worktree nằm trong .claude/worktrees/ được kiểm theo nhánh của nó.
function gitRoot(p) {
  let d = dirname(p);
  while (!existsSync(d)) d = dirname(d);
  return real(execFileSync('git', ['rev-parse', '--show-toplevel'], { cwd: d, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim());
}
const commonDir = (cwd) => real(resolve(cwd, execFileSync('git', ['rev-parse', '--git-common-dir'], { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim()));

try {
  const { needsPlan } = await import('../../scripts/preflight.mjs');
  const { readPlan } = await import('../../scripts/ke-hoach.mjs');
  const input = JSON.parse(readFileSync(0, 'utf8'));
  const project = real(process.env.CLAUDE_PROJECT_DIR || process.cwd());
  const target = input.tool_input?.file_path ?? input.tool_input?.notebook_path;
  if (typeof target === 'string') {
    const file = real(resolve(project, target));
    const root = gitRoot(file);
    const path = relative(root, file).split(sep).join('/');
    // Chỉ kiểm repo này (và worktree của nó), không kiểm repo khác.
    if (commonDir(root) === commonDir(project) && needsPlan(path) && !readPlan(root)) {
      process.stdout.write(
        JSON.stringify({
          hookSpecificOutput: {
            hookEventName: 'PreToolUse',
            permissionDecision: 'deny',
            permissionDecisionReason:
              'Nhánh này chưa ghi kế hoạch. Tính năng mới, đổi cách chơi, database, dữ liệu của bé, CI/harness hay việc từ 2 PR: viết yêu cầu, ' +
              'phần không làm và kế hoạch, chờ chủ dự án trả lời "duyệt", rồi chạy `npm run ke-hoach -- --duyet <link>`. ' +
              'Sửa chữ, CSS hay lỗi đã rõ kết quả đúng: `npm run ke-hoach -- --viec-nho "<lý do>"`. Không ghi "duyệt" khi chủ dự án chưa duyệt.',
          },
        }),
      );
    }
  }
} catch {
  // cho qua
}
