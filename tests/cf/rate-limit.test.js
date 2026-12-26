// PRF-22: chạy bản build Cloudflare thật để chắc giới hạn đăng nhập khớp cách OpenNext định tuyến. Cần `npm run cf:build` trước.
// Mọi biến là giả; không POST nào có mật khẩu đúng.
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { readFileSync } from 'node:fs';
import { unstable_startWorker } from 'wrangler';

const ROOT = new URL('../../', import.meta.url).pathname;
// Đã chặn, hoặc không tới handler đăng nhập (chuyển hướng về đường dẫn đúng, không có trang).
const END = [429, 308, 404];
const PATHS = ['/admin', '/api/session/login', '/api/session/family', '/bo-me'];
const encode = (p) => p.replace(/[a-z]/, (c) => `%${c.charCodeAt(0).toString(16)}`);
const ALIASES = {
  'viết đúng': (p) => p,
  'mã hóa một lớp': encode,
  'mã hóa hai lớp': (p) => encode(p).replace('%', '%25'),
  'thừa dấu /': (p) => `/${p}/`,
  'đường dữ liệu': (p, id) => `/_next/data/${id}${p}.json`,
  'đường dữ liệu mã hóa': (p, id) => `/_next/d%61ta/${id}${encode(p)}.json`,
};

describe('giới hạn đăng nhập trên bản build thật', () => {
  let worker;
  let buildId;
  beforeAll(async () => {
    buildId = readFileSync(`${ROOT}.open-next/assets/BUILD_ID`, 'utf8').trim();
    const text = (value) => ({ type: 'plain_text', value });
    worker = await unstable_startWorker({
      config: `${ROOT}wrangler.jsonc`,
      bindings: { ADMIN_PASSWORD: text('mat-khau-gia-de-test'), SESSION_SECRET: text('chuoi-gia-de-test-0123456789abcdef'), FAMILY_CODE: text('ma-gia-de-test'),
        // GGL-15: đủ cấu hình Google giả thì /bo-me và lượt quay về mới tới handler (401, 400) thay vì 404 "chưa cài đặt". Không gọi mạng.
        SUPABASE_URL: text('https://fake-project.supabase.co'), SUPABASE_SECRET_KEY: text('sb_secret_fake'),
        GOOGLE_CLIENT_ID: text('fake-client'), GOOGLE_CLIENT_SECRET: text('fake'), GOOGLE_HOMES: text('1: me@gmail.com') },
      dev: { persist: false, watch: false, inspector: false, logLevel: 'error', server: { hostname: '127.0.0.1', port: 0 } },
    });
    await worker.ready;
  }, 60_000);
  afterAll(async () => {
    await worker?.dispose();
  });

  let ip = 0;
  const cases = [...PATHS.map((p) => [p, 'POST']), ['/api/session/google/callback', 'GET']].flatMap(([p, method]) => Object.keys(ALIASES).map((name) => [name, p, method]));
  it.each(cases)('PRF-22, GGL-15: %s của %s (%s)', async (name, p, method) => {
    ip += 1;
    const url = new URL(`http://localhost${ALIASES[name](p, buildId)}`);
    const seen = [];
    // 25 lần: đủ vượt giới hạn 10 lần kể cả khi vắt qua hai cửa sổ 60 giây.
    for (let i = 0; i < 25 && !END.includes(seen.at(-1)); i++) {
      const res = await worker.fetch(url, { method, redirect: 'manual', headers: { 'CF-Connecting-IP': `203.0.113.${ip}`, Origin: url.origin }, ...(method === 'POST' ? { body: 'password=sai' } : {}) });
      await res.arrayBuffer();
      seen.push(res.status);
    }
    // Hai cách này chắc chắn tới handler: 404 nghĩa là test đang dùng nhầm bản build.
    if (['viết đúng', 'đường dữ liệu'].includes(name)) expect(seen.at(-1), seen.join(' ')).toBe(429);
    else expect(END, seen.join(' ')).toContain(seen.at(-1));
  }, 30_000);
});
