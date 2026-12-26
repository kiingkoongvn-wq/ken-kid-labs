#!/usr/bin/env node
// Chụp ảnh máy tính + điện thoại và đo nhanh giao diện (specs/cong-cu.md, TOL-01..04).
// Dùng bản build .next/ (tự build lại khi cũ), hồ sơ giả, chặn mọi request ra ngoài.
//
//   npm run anh -- /math /stickers                     ảnh vào test-results/anh/
//   npm run anh -- / --out /mnt/project-files/ten-pr   ảnh vào thư mục khác
// Thoát mã 1 khi có trang cuộn ngang, nút dưới 44 px, lỗi axe nặng, lỗi JavaScript hoặc không mở được.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { pickChromium, buildIfStale } from './e2e-cuc-bo.mjs';

const DEVICES = [
  { name: 'may-tinh', viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 },
  { name: 'dien-thoai', viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
];
const MIN_TAP = 44;

// Khoảng trắng và ký tự điều khiển: URL tự bỏ tab, xuống dòng nên "/<tab>/admin" thành "//admin".
const HIDDEN = /[\u0000-\u0020\u007f]/;

function checkPath(p) {
  if (!/^\/(?!\/)/.test(p) || /\\|\.\./.test(p) || HIDDEN.test(p)) throw new Error(`Đường dẫn "${p}" không hợp lệ: phải là trang của web này, ví dụ /math.`);
  // Giải mã tới khi không đổi để /%61dmin không lọt qua.
  let plain = p;
  for (let prev = null; prev !== plain; ) {
    prev = plain;
    plain = decodeURIComponent(plain);
  }
  if (/\\|\.\./.test(plain) || HIDDEN.test(plain) || plain.startsWith('//')) throw new Error(`Đường dẫn "${p}" không hợp lệ.`);
  const { pathname } = new URL(plain, 'http://x');
  if (/^\/+(admin|bo-me|api)(\/|$)/i.test(pathname)) throw new Error(`Không chụp "${p}": trang admin và API có thể đọc dữ liệu thật.`);
}

export function parseArgs(argv) {
  const paths = [];
  let out = 'test-results/anh';
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--out') {
      out = argv[++i];
      if (!out) throw new Error('--out cần tên thư mục.');
    } else {
      checkPath(argv[i]);
      paths.push(argv[i]);
    }
  }
  if (!paths.length) throw new Error('Cần ít nhất một trang, ví dụ: npm run anh -- / /math');
  return { paths, out };
}

export function shotName(path, device) {
  const slug = path.normalize('NFD').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  return `${slug || 'trang-chu'}-${device}.png`;
}

export const dotenvKeys = (text) => [...text.matchAll(/^\s*(?:export\s+)?([\w.-]+)\s*[=:]/gm)].map((m) => m[1]);

// Chỉ giữ biến hệ thống: khóa trong shell không tới được server chụp ảnh. Next.js tự nạp file .env* nhưng không đè
// biến đã có, nên các tên trong đó (blank) được đặt rỗng sẵn.
export function safeEnv(env, blank = []) {
  const keep = ['PATH', 'HOME', 'TMPDIR', 'TEMP', 'TMP', 'SystemRoot', 'USERPROFILE', 'APPDATA', 'LOCALAPPDATA'];
  return { ...Object.fromEntries(blank.map((k) => [k, ''])), ...Object.fromEntries(keep.filter((k) => env[k]).map((k) => [k, env[k]])), NODE_ENV: 'production' };
}

export const serverArgs = (port) => ['node_modules/next/dist/bin/next', 'start', '-H', '127.0.0.1', '-p', String(port)];

export function findProblems({ scrollWidth, clientWidth, buttons, violations }) {
  const out = [];
  if (scrollWidth > clientWidth) out.push(`cuộn ngang: nội dung rộng ${scrollWidth} px trên màn ${clientWidth} px`);
  for (const b of buttons) if (b.width < MIN_TAP || b.height < MIN_TAP) out.push(`nút nhỏ hơn ${MIN_TAP} px: "${b.name}" ${Math.round(b.width)} × ${Math.round(b.height)}`);
  for (const v of violations) if (v.impact === 'serious' || v.impact === 'critical') out.push(`axe ${v.impact}: ${v.id}`);
  return out;
}

const freePort = () =>
  new Promise((resolve, reject) => {
    const s = createServer().once('error', reject);
    s.listen(0, '127.0.0.1', () => {
      const { port } = s.address();
      s.close(() => resolve(port));
    });
  });

async function waitReady(url, server) {
  for (let i = 0; i < 120; i++) {
    if (server.exitCode !== null) throw new Error('Server dừng trước khi sẵn sàng.');
    try {
      await fetch(url, { redirect: 'manual' });
      return;
    } catch {
      await new Promise((r) => setTimeout(r, 250));
    }
  }
  throw new Error('Server không trả lời sau 30 giây.');
}

const size = (page) => page.evaluate(() => ({ scrollWidth: document.documentElement.scrollWidth, clientWidth: document.documentElement.clientWidth }));

async function shoot({ browser, base, path, device, out, mockApi, AxeBuilder }) {
  const { name, ...options } = device;
  const context = await browser.newContext({ ...options, reducedMotion: 'reduce' });
  try {
    await context.route((url) => url.origin !== base, (r) => r.abort());
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(`lỗi JavaScript: ${e.message}`));
    if (mockApi) await mockApi(page, { loggedIn: true });
    else await page.route('**/api/**', (r) => r.fulfill({ status: 404, body: '' }));
    const res = await page.goto(base + path, { waitUntil: 'networkidle' });
    if (!res?.ok()) errors.push(`trang trả về ${res?.status()}`);
    // Chuyển hướng cũng không được dẫn tới trang admin.
    checkPath(new URL(page.url()).pathname);
    const file = join(out, shotName(path, name));
    await page.screenshot({ path: file, fullPage: true });
    const buttons = await page.locator('button:visible, [role="button"]:visible').evaluateAll((els) =>
      els.map((e) => {
        const r = e.getBoundingClientRect();
        return { name: (e.getAttribute('aria-label') || e.textContent || '').trim().slice(0, 40), width: r.width, height: r.height };
      }),
    );
    const { violations } = await new AxeBuilder({ page }).analyze();
    const problems = [...errors, ...findProblems({ ...(await size(page)), buttons, violations })];
    if (options.isMobile) {
      await page.setViewportSize({ width: 360, height: 800 });
      problems.push(...findProblems({ ...(await size(page)), buttons: [], violations: [] }));
    }
    return { file, problems };
  } finally {
    await context.close();
  }
}

async function main(argv) {
  const { paths, out } = parseArgs(argv);
  const code = buildIfStale(process.env);
  if (code) return code;
  const { chromium } = await import('@playwright/test');
  const { default: AxeBuilder } = await import('@axe-core/playwright');
  const mock = 'tests/e2e/api-mock.js';
  const { mockApi } = existsSync(mock) ? await import(pathToFileURL(mock).href) : {};
  mkdirSync(out, { recursive: true });
  const port = await freePort();
  const base = `http://127.0.0.1:${port}`;
  const blank = readdirSync('.').filter((f) => /^\.env/.test(f)).flatMap((f) => dotenvKeys(readFileSync(f, 'utf8')));
  const server = spawn(process.execPath, serverArgs(port), { env: safeEnv(process.env, blank), stdio: ['ignore', 'ignore', 'inherit'] });
  let browser;
  let bad = 0;
  try {
    await waitReady(base, server);
    browser = await chromium.launch({ env: safeEnv(process.env), executablePath: pickChromium(process.env, existsSync) ?? undefined });
    for (const path of paths)
      for (const device of DEVICES) {
        // Một trang lỗi không làm mất ảnh của các trang sau.
        const { file, problems } = await shoot({ browser, base, path, device, out, mockApi, AxeBuilder }).catch((e) => ({ file: `${path} (${device.name})`, problems: [`không chụp được: ${e.message}`] }));
        console.log(`${problems.length ? 'CẦN XEM' : 'ổn'}  ${file}`);
        for (const p of problems) console.log(`    - ${p}`);
        bad += problems.length;
      }
  } finally {
    await browser?.close();
    server.kill();
  }
  return bad ? 1 : 0;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  try {
    process.exitCode = await main(process.argv.slice(2));
  } catch (e) {
    console.error(`Lỗi: ${e.message}`);
    process.exitCode = 1;
  }
}
