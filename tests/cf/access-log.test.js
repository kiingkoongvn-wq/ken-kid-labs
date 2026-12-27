// AUD-01, AUD-03: trên bản build Cloudflare thật, việc ghi chạy sau khi trả lời (after) vẫn tới được Supabase.
// Supabase là một máy chủ giả trên máy này. Cần `npm run cf:build` trước.
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { createServer } from 'node:http';
import { unstable_startWorker } from 'wrangler';
import { FAKE_ENV, KID_ID } from '../helpers/fake.js';
import { signKid } from '../../lib/server/session.ts';

const ROOT = new URL('../../', import.meta.url).pathname;
const IP = '203.0.113.77';
const UA = 'Mozilla/5.0 (iPhone) Safari/604.1';

describe('nhật ký truy cập trên bản build thật', () => {
  let worker;
  let db;
  const rows = [];
  beforeAll(async () => {
    db = createServer((request, response) => {
      let body = '';
      request.on('data', (c) => (body += c));
      request.on('end', () => {
        if (request.url.includes('/kid_access')) {
          rows.push(JSON.parse(body));
          return response.writeHead(201).end();
        }
        response.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify([{ id: KID_ID, display_name: 'Test', grade: 7, color: 'mint' }]));
      });
    });
    await new Promise((ok) => db.listen(0, '127.0.0.1', ok));
    const env = { ...FAKE_ENV, SUPABASE_URL: `http://127.0.0.1:${db.address().port}` };
    worker = await unstable_startWorker({
      config: `${ROOT}wrangler.jsonc`,
      bindings: Object.fromEntries(Object.entries(env).map(([k, value]) => [k, { type: 'plain_text', value }])),
      dev: { persist: false, watch: false, inspector: false, logLevel: 'error', server: { hostname: '127.0.0.1', port: 0 } },
    });
    await worker.ready;
  }, 60_000);
  afterAll(async () => {
    await worker?.dispose();
    db?.close();
  });

  it('AUD-01, AUD-03: GET /api/me ghi đúng một dòng với IP và trình duyệt của máy gọi', async () => {
    const res = await worker.fetch('http://localhost/api/me', { headers: { Cookie: `kl_kid=${await signKid(FAKE_ENV, KID_ID)}`, 'CF-Connecting-IP': IP, 'User-Agent': UA } });
    expect(res.status).toBe(200);
    await res.arrayBuffer();
    await expect.poll(() => rows.length, { timeout: 10_000 }).toBe(1);
    expect(rows[0]).toMatchObject({ profile_id: KID_ID, ip: IP, user_agent: UA });
  }, 30_000);
});
