#!/usr/bin/env node
// Chạy e2e trên máy (specs/preflight.md, PFL-10), tránh hai lỗi đã gặp:
// - bản .next/ cũ làm test báo lỗi giả: build lại khi có file nguồn mới hơn bản build;
// - Playwright đòi tải Chromium khác phiên bản: dùng PW_CHROMIUM_PATH hoặc /opt/pw-browsers/chromium nếu có.
//
//   npm run test:e2e:local                               toàn bộ e2e
//   npm run test:e2e:local -- tests/e2e/sqrt.spec.js     một file (tham số chuyển thẳng cho Playwright)
import { spawnSync } from 'node:child_process';
import { existsSync, statSync, lstatSync, readdirSync } from 'node:fs';
import { createServer } from 'node:net';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const KNOWN_CHROMIUM = ['/opt/pw-browsers/chromium'];
const SOURCES = ['app', 'lib', 'components', 'content', 'public', 'next.config.ts', 'package-lock.json'];

export function pickChromium(env, exists) {
  if (env.PW_CHROMIUM_PATH) return env.PW_CHROMIUM_PATH;
  return KNOWN_CHROMIUM.find((p) => exists(p)) ?? null;
}

export function isStale(buildMtime, sourceMtimes) {
  if (buildMtime == null) return true;
  return sourceMtimes.some((t) => t > buildMtime);
}

export const playwrightArgs = (extra) => ['playwright', 'test', '--trace', 'off', ...extra];

function mtimes(path) {
  if (!existsSync(path)) return [];
  const st = lstatSync(path);
  if (st.isSymbolicLink()) return []; // bỏ qua symlink, tránh vòng lặp
  if (!st.isDirectory()) return [st.mtimeMs];
  return readdirSync(path).flatMap((f) => mtimes(join(path, f)));
}

function run(cmd, args, env) {
  console.log(`> ${cmd} ${args.join(' ')}`);
  return spawnSync(cmd, args, { stdio: 'inherit', env }).status ?? 1;
}

// Build lại Next.js khi bản build chưa có hoặc cũ hơn code. Trả mã thoát của lệnh build (0 nếu không cần build).
export function buildIfStale(env) {
  const buildId = '.next/BUILD_ID';
  const buildMtime = existsSync(buildId) ? statSync(buildId).mtimeMs : null;
  if (!isStale(buildMtime, SOURCES.flatMap(mtimes))) return 0;
  console.log(buildMtime == null ? 'Chưa có bản build: build Next.js.' : 'Bản build .next/ cũ hơn code: build lại để không kiểm nhầm bản cũ.');
  return run('npx', ['next', 'build'], env);
}

// Cổng của playwright.config.js. Máy chủ của lượt trước còn mở thì Playwright dùng lại nó và cả trăm test đỏ giả (PFL-17).
export const E2E_PORT = 4321;
export const portFree = (port) =>
  new Promise((resolve) => {
    const s = createServer().once('error', () => resolve(false));
    s.listen(port, '127.0.0.1', () => s.close(() => resolve(true)));
  });

async function main(argv) {
  const env = { ...process.env };
  const chromium = pickChromium(env, existsSync);
  if (chromium) {
    env.PW_CHROMIUM_PATH = chromium;
    console.log(`Dùng Chromium: ${chromium}`);
  } else {
    console.log('Không thấy Chromium có sẵn: lần đầu chạy `npx playwright install chromium` hoặc đặt PW_CHROMIUM_PATH.');
  }
  if (!(await portFree(E2E_PORT))) {
    console.error(`Lỗi: cổng ${E2E_PORT} đang có máy chủ chạy, thường là của lượt test trước. Tắt nó rồi chạy lại, nếu không test sẽ kiểm bản build cũ.`);
    return 1;
  }
  const code = buildIfStale(env);
  if (code) return code;
  return run('npx', playwrightArgs(argv), env);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) process.exitCode = await main(process.argv.slice(2));
