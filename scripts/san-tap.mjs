#!/usr/bin/env node
// Sân tập: chạy Kids Lab thật với cơ sở dữ liệu thật nhưng rỗng, chỉ có hồ sơ giả (specs/test-he-thong.md, HTH-02..04).
// Dùng cho test hệ thống (npm run test:st) và cho các agent phá thử. Không bao giờ nối tới Supabase thật.
// Cần Docker. Postgres + PostgREST giống Supabase; mọi migration trong supabase/migrations/ chạy lại từ đầu.
//
//   npm run san-tap        mở sân, in địa chỉ và tài khoản giả, Ctrl+C để dọn
import { spawn, spawnSync } from 'node:child_process';
import { createHmac, pbkdf2Sync, randomBytes } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createServer, request as httpRequest } from 'node:http';
import { createServer as createTcp } from 'node:net';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildIfStale } from './e2e-cuc-bo.mjs';
import { dotenvKeys, safeEnv } from './chup-man-hinh.mjs';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const MIGRATIONS = join(ROOT, 'supabase/migrations');
// Ghim theo digest. Postgres 17 cùng bản lớn với project Supabase thật (17.12, xem ngày 29/12/2026).
export const IMAGES = {
  db: 'postgres:17-alpine@sha256:84962f84a57fd2e6333de040999ad81cb6497e10bbf428579955fec06c5db325',
  rest: 'postgrest/postgrest:v14.2@sha256:b2ea09cbdb66198476d536d575d30e1f685f137625931112102fe402b1b3e552',
};

// Mọi giá trị là giả, chỉ dùng trong sân tập.
export const ARENA_ENV = Object.freeze({
  SUPABASE_SECRET_KEY: 'sb_secret_fake',
  ADMIN_PASSWORD: 'test-password-123',
  SESSION_SECRET: 'fake-session-secret-0123456789abcdef',
  FAMILY_CODE: 'fake-family-code',
});
export const KIDS = Object.freeze({
  ken: { id: '11111111-2222-4333-8444-555555555555', name: 'Ken', pin: '2468', home: 1 },
  aya: { id: '99999999-8888-4777-8666-555555555555', name: 'Aya', pin: '1357', home: 1 },
  bo: { id: '22222222-3333-4444-8555-666666666666', name: 'Bo', pin: '8642', home: 2 }, // nhà khác
});

function docker(args, input) {
  const r = spawnSync('docker', args, { encoding: 'utf8', input, maxBuffer: 64 * 1024 * 1024 });
  if (r.error) throw new Error('Không chạy được Docker. Sân tập cần Docker đang mở.');
  if (r.status !== 0) throw new Error(`docker ${args[0]} lỗi: ${r.stderr.trim().slice(-800)}`);
  return r.stdout.trim();
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(what, check, seconds = 60) {
  for (const end = Date.now() + seconds * 1000; Date.now() < end; await sleep(250)) if (await check()) return;
  throw new Error(`${what} không sẵn sàng sau ${seconds} giây.`);
}

// Vai và quyền mặc định của Supabase: bảng mới tự mở cho anon, nên migration quên revoke thì lộ ngay ở đây.
const ROLES = (password) => `
create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
create role authenticator login noinherit password '${password}';
grant anon, authenticated, service_role to authenticator;
grant usage on schema public to anon, authenticated, service_role;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
alter default privileges in schema public grant all on functions to anon, authenticated, service_role;`;

const pinHash = (pin) => {
  const salt = randomBytes(16);
  return `pbkdf2-sha256$100000$${salt.toString('base64url')}$${pbkdf2Sync(pin, salt, 100000, 32, 'sha256').toString('base64url')}`;
};
export const seedSql = () => `
insert into public.kid_homes (home) values (2) on conflict do nothing;
${Object.values(KIDS).map((k) => `insert into public.kid_profiles (id, display_name, grade, color, pin_hash, home) values ('${k.id}', '${k.name}', 7, 'mint', '${pinHash(k.pin)}', ${k.home});`).join('\n')}`;

function jwt(secret, role) {
  const b = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const head = `${b({ alg: 'HS256', typ: 'JWT' })}.${b({ role, exp: Math.floor(Date.now() / 1000) + 86400 })}`;
  return `${head}.${createHmac('sha256', secret).update(head).digest('base64url')}`;
}

// Cổng API của Supabase: khóa bí mật thành service_role, còn lại là anon.
function gateway(restPort, secret) {
  return createServer((req, res) => {
    if (!req.url.startsWith('/rest/v1/')) return res.writeHead(404).end();
    const role = req.headers.apikey === ARENA_ENV.SUPABASE_SECRET_KEY ? 'service_role' : 'anon';
    const headers = { ...req.headers, authorization: `Bearer ${jwt(secret, role)}` };
    delete headers.apikey;
    const up = httpRequest({ host: '127.0.0.1', port: restPort, method: req.method, path: req.url.slice('/rest/v1'.length), headers }, (r) => {
      res.writeHead(r.statusCode, r.headers);
      r.pipe(res);
    });
    up.on('error', () => res.writeHead(502).end());
    req.pipe(up);
  });
}
const listen = (server) => new Promise((ok, no) => server.once('error', no).listen(0, '127.0.0.1', () => ok(server.address().port)));
async function freePort() {
  const s = createTcp();
  const port = await listen(s);
  await new Promise((r) => s.close(r));
  return port;
}

// Mở sân. Trả về { url, api, sql, stop }. sql chạy câu lệnh bằng quyền chủ cơ sở dữ liệu và trả từng dòng.
export async function startArena({ log = () => {}, app = true } = {}) {
  const name = `kl-san-tap-${process.pid}`;
  const password = randomBytes(12).toString('hex');
  const secret = randomBytes(32).toString('hex');
  const closers = [];
  // Xóa theo tên, kể cả khi bị ngắt giữa lúc Docker đang tạo. Chạy được trong sự kiện 'exit' vì không chờ gì.
  let server;
  const wipe = () => {
    server?.kill();
    spawnSync('docker', ['rm', '-f', '-v', `${name}-rest`, `${name}-db`], { stdio: 'ignore' });
    spawnSync('docker', ['network', 'rm', name], { stdio: 'ignore' });
  };
  process.once('exit', wipe);
  const stop = async () => {
    for (const c of closers.splice(0).reverse()) await c();
    wipe();
    process.removeListener('exit', wipe);
  };
  // Biến trong .env* của máy bị đặt rỗng, nên không khóa thật nào tới được sân tập, kể cả lúc build.
  const blank = readdirSync(ROOT).filter((f) => f.startsWith('.env')).flatMap((f) => dotenvKeys(readFileSync(join(ROOT, f), 'utf8')));
  const clean = safeEnv(process.env, blank);
  try {
    if (app && buildIfStale(clean)) throw new Error('Build Next.js lỗi.');
    docker(['network', 'create', name]);
    log('Mở Postgres…');
    docker(['run', '-d', '--rm', '--name', `${name}-db`, '--network', name, '-e', `POSTGRES_PASSWORD=${password}`, IMAGES.db]);
    // Qua TCP: lúc khởi tạo, Postgres chỉ mở socket nội bộ rồi khởi động lại.
    await until('Postgres', () => spawnSync('docker', ['exec', `${name}-db`, 'pg_isready', '-h', '127.0.0.1', '-U', 'postgres']).status === 0);
    const sql = (text) => docker(['exec', '-i', `${name}-db`, 'psql', '-U', 'postgres', '-v', 'ON_ERROR_STOP=1', '-qAt'], text).split('\n').filter(Boolean);
    sql(ROLES(password));
    for (const f of readdirSync(MIGRATIONS).filter((x) => x.endsWith('.sql')).sort()) {
      try {
        sql(`begin;\n${readFileSync(join(MIGRATIONS, f), 'utf8')}\ncommit;`);
      } catch (e) {
        throw new Error(`Migration ${f} không chạy được: ${e.message}`);
      }
    }
    sql(seedSql());

    log('Mở PostgREST…');
    docker(['run', '-d', '--rm', '--name', `${name}-rest`, '--network', name, '-p', '127.0.0.1::3000',
      '-e', `PGRST_DB_URI=postgres://authenticator:${password}@${name}-db:5432/postgres`, '-e', 'PGRST_DB_SCHEMAS=public',
      '-e', 'PGRST_DB_ANON_ROLE=anon', '-e', `PGRST_JWT_SECRET=${secret}`, IMAGES.rest]);
    const gate = gateway(Number(docker(['port', `${name}-rest`, '3000']).split('\n')[0].split(':').pop()), secret);
    const api = `http://127.0.0.1:${await listen(gate)}`;
    closers.push(() => new Promise((r) => { gate.closeAllConnections(); gate.close(r); }));
    await until('PostgREST', () => fetch(`${api}/rest/v1/kid_profiles?select=id&limit=1`, { headers: { apikey: ARENA_ENV.SUPABASE_SECRET_KEY } }).then((r) => r.ok, () => false));

    let url = null;
    if (app) {
      log('Mở Kids Lab…');
      const port = await freePort();
      // next start hiểu địa chỉ của mình là localhost, và kiểm Origin so với nó (PRF-08).
      url = `http://localhost:${port}`;
      server = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'start', '-H', '127.0.0.1', '-p', String(port)], {
        cwd: ROOT, env: { ...clean, ...ARENA_ENV, SUPABASE_URL: api }, stdio: ['ignore', 'ignore', 'inherit'],
      });
      const gone = () => server.exitCode !== null || server.signalCode !== null;
      closers.push(() => new Promise((r) => { if (gone()) r(); else { server.once('exit', r); server.kill(); } }));
      await until('Kids Lab', () => {
        if (gone()) throw new Error('Kids Lab tự tắt lúc đang mở.');
        return fetch(url).then((r) => r.ok, () => false);
      });
    }
    return { url, api, sql, stop };
  } catch (e) {
    await stop();
    throw e;
  }
}

// Mỗi agent phá thử một file, để ba sân mở cùng lúc không đè địa chỉ của nhau (APT-05). Không để trong test-results/: Playwright xóa thư mục đó mỗi lần chạy.
export function arenaFile(name) {
  if (name === undefined) return '.san-tap/san-tap.json';
  if (!/^[a-z][a-z-]{0,30}$/.test(name)) throw new Error('Tên sân tập chỉ gồm chữ thường và gạch nối.');
  return `.san-tap/${name}.json`;
}

async function main() {
  const file = arenaFile(process.argv[2]);
  // Bắt Ctrl+C trước khi mở: thoát lúc nào thì sự kiện 'exit' trong startArena cũng dọn.
  let arena;
  let ending = false;
  const end = async () => {
    if (ending) return;
    ending = true;
    await arena?.stop();
    process.exit(arena ? 0 : 130);
  };
  process.on('SIGINT', end);
  process.on('SIGTERM', end);
  arena = await startArena({ log: (m) => console.log(m) });
  // Agent phá thử đọc file này để biết địa chỉ và tài khoản.
  mkdirSync(join(ROOT, '.san-tap'), { recursive: true });
  writeFileSync(join(ROOT, file), JSON.stringify({ url: arena.url, api: arena.api, db: `kl-san-tap-${process.pid}-db`, familyCode: ARENA_ENV.FAMILY_CODE, adminPassword: ARENA_ENV.ADMIN_PASSWORD, kids: KIDS }, null, 2));
  console.log(`Sân tập: ${arena.url}\nTài khoản giả và địa chỉ: ${file}\nCtrl+C để dọn.`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1])
  main().catch((e) => {
    console.error(`Lỗi: ${e.message}`);
    process.exitCode = 1;
  });
