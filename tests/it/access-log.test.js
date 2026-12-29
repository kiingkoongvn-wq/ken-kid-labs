// AUD-01..10: nhật ký truy cập (specs/nhat-ky-truy-cap.md).
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { FAKE_ENV, KID_ID, OTHER_ID, ORIGIN, mockFetch, jsonRes, req, cookieFrom } from '../helpers/fake.js';
import { handleLogin, handleMe, handleProfiles, signKid, signFamily } from '../../lib/server/profiles.ts';
import { signHome } from '../../lib/server/session.ts';
import { homeTag } from '../../lib/server/homes.ts';
import { handleAdminGet, handleAdminPost } from '../../lib/server/admin.ts';
import { handleFamilyPageGet, handleFamilyPagePost } from '../../lib/server/family-page.ts';
import { logAccess } from '../../lib/server/access-log.ts';
import { handleHistory } from '../../lib/server/history.ts';
import { hashPin } from '../../lib/server/pin.ts';

const jobs = vi.hoisted(() => []);
vi.mock('next/server', () => ({ after: (job) => jobs.push(job) }));

const IP = '203.0.113.9';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/150.0.0.0 Safari/537.36';
const HEAD = { 'CF-Connecting-IP': IP, 'User-Agent': UA };
const PROFILE = { id: KID_ID, display_name: 'Ken', grade: 7, color: 'mint' };
const read = (p) => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');
const kidCookie = async (id = KID_ID) => `kl_kid=${await signKid(FAKE_ENV, id)}`;
const writes = (f) => f.mock.calls.filter(([u]) => u.includes('/kid_access'));
const me = async (headers = HEAD, cookie) => {
  const later = [];
  const res = await handleMe(req('/api/me', { cookie: cookie ?? (await kidCookie()), headers }), FAKE_ENV, (job) => later.push(job));
  return { res, later };
};
// Gọi /api/me rồi chạy việc nền, trả các dòng đã ghi.
const logged = async (headers) => {
  const f = mockFetch((u) => (u.includes('kid_access') ? new Response(null, { status: 201 }) : jsonRes([PROFILE])));
  const { later } = await me(headers);
  for (const job of later) await job();
  return writes(f).map(([, init]) => JSON.parse(init.body));
};

beforeEach(() => {
  jobs.length = 0;
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-26T16:30:00Z')); // 01:30 ngày 27/12 giờ Nhật
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('ghi nhật ký', () => {
  it('AUD-01: mở Kids Lab ghi đúng một dòng theo bé, ngày giờ Nhật, IP, trình duyệt; mở lại thì cập nhật giờ cuối', async () => {
    const f = mockFetch((u) => (u.includes('kid_access') ? new Response(null, { status: 201 }) : jsonRes([PROFILE])));
    const { res, later } = await me();
    expect(res.status).toBe(200);
    expect(writes(f)).toHaveLength(0); // chưa ghi trước khi trả lời
    for (const job of later) await job();
    expect(writes(f)).toHaveLength(1);
    const [url, init] = writes(f)[0];
    expect(url).toContain('kid_access?on_conflict=profile_id,day,ip,user_agent');
    expect(init.method).toBe('POST');
    expect(init.headers.Prefer).toContain('resolution=merge-duplicates');
    // Không gửi first_at: dòng đã có thì giờ đầu giữ nguyên.
    expect(JSON.parse(init.body)).toEqual({ profile_id: KID_ID, day: '2026-12-27', ip: IP, user_agent: UA, last_at: '2026-12-26T16:30:00.000Z' });
  });

  it('AUD-01: chọn hồ sơ xong cũng ghi, theo hồ sơ vừa đăng nhập', async () => {
    const pin_hash = await hashPin('1234');
    const f = mockFetch((u) => (u.includes('kid_access') ? new Response(null, { status: 201 }) : jsonRes([{ id: KID_ID, pin_hash, failed_attempts: 0, locked_until: null }])));
    const later = [];
    const r = req('/api/session/login', { method: 'POST', body: { profileId: KID_ID, pin: '1234' }, cookie: `kl_family=${await signFamily(FAKE_ENV)}`, headers: HEAD });
    expect((await handleLogin(r, FAKE_ENV, (job) => later.push(job))).status).toBe(200);
    for (const job of later) await job();
    expect(writes(f).map(([, i]) => JSON.parse(i.body).profile_id)).toEqual([KID_ID]);
  });

  it('AUD-01: mở trang lịch sử cũng ghi; chưa đăng nhập thì không', async () => {
    const f = mockFetch((u) => (u.includes('kid_access') ? new Response(null, { status: 201 }) : jsonRes([])));
    const later = [];
    expect((await handleHistory(req('/api/history', { headers: HEAD }), FAKE_ENV, (j) => later.push(j))).status).toBe(401);
    expect(later).toEqual([]);
    expect((await handleHistory(req('/api/history', { headers: HEAD, cookie: await kidCookie() }), FAKE_ENV, (j) => later.push(j))).status).toBe(200);
    for (const job of later) await job();
    expect(writes(f).map(([, i]) => JSON.parse(i.body).profile_id)).toEqual([KID_ID]);
  });

  it('AUD-01, AUD-03: route thật đưa việc ghi cho after của Next.js', async () => {
    for (const [k, v] of Object.entries(FAKE_ENV)) vi.stubEnv(k, v);
    vi.stubEnv('SKIP_PIN', '1');
    const f = mockFetch((u) => (u.includes('kid_access') ? new Response(null, { status: 201 }) : jsonRes([PROFILE])));
    const { GET } = await import('../../app/api/me/route.ts');
    expect((await GET(req('/api/me', { cookie: await kidCookie(), headers: HEAD }))).status).toBe(200);
    const { POST } = await import('../../app/api/session/login/route.ts');
    expect((await POST(req('/api/session/login', { method: 'POST', body: { profileId: KID_ID }, cookie: `kl_family=${await signFamily(FAKE_ENV)}`, headers: HEAD }))).status).toBe(200);
    const history = await import('../../app/api/history/route.ts');
    expect((await history.GET(req('/api/history', { cookie: await kidCookie(), headers: HEAD }))).status).toBe(200);
    expect(jobs).toHaveLength(3);
    for (const job of jobs) await job();
    expect(writes(f)).toHaveLength(3);
  });

  it('AUD-02: chỉ tin CF-Connecting-IP; thiếu hay sai dạng thì không ghi; IPv6 ghi được', async () => {
    expect(await logged({ 'User-Agent': UA, 'X-Forwarded-For': IP, 'X-Real-IP': IP })).toEqual([]);
    for (const bad of ['abc', '<b>1</b>', '1'.repeat(60), '203.0.113.9, 198.51.100.1']) expect(await logged({ ...HEAD, 'CF-Connecting-IP': bad }), bad).toEqual([]);
    expect((await logged({ ...HEAD, 'CF-Connecting-IP': '2001:db8::1' }))[0].ip).toBe('2001:db8::1');
  });

  it('AUD-02: User-Agent bỏ ký tự điều khiển, cắt 300 ký tự; thiếu thì để trống; không ghi header khác', async () => {
    expect((await logged({ ...HEAD, 'User-Agent': `a\tb${'x'.repeat(500)}` }))[0].user_agent).toBe(`ab${'x'.repeat(298)}`);
    // Cloudflare giải mã header theo UTF-8, còn Headers của Node chỉ nhận latin1, nên dùng headers giả.
    let sent;
    const f = mockFetch(() => new Response(null, { status: 201 }));
    const headers = { get: (k) => (k === 'User-Agent' ? `${'x'.repeat(299)}😀` : IP) };
    logAccess({ headers }, { url: 'https://fake-project.supabase.co', key: 'k' }, KID_ID, (job) => (sent = job()));
    await sent;
    expect(JSON.parse(writes(f)[0][1].body).user_agent).toBe('x'.repeat(299));
    const [row] = await logged({ 'CF-Connecting-IP': IP, Referer: 'https://la.example/', 'Accept-Language': 'ja' });
    expect(row.user_agent).toBe('');
    expect(Object.keys(row).sort()).toEqual(['day', 'ip', 'last_at', 'profile_id', 'user_agent']);
  });

  it('AUD-03: Supabase lỗi hay mất mạng thì bé vẫn vào được, việc nền không ném lỗi, log không lộ gì', async () => {
    const logs = ['log', 'warn', 'error'].map((m) => vi.spyOn(console, m).mockImplementation(() => {}));
    for (const broken of [() => new Response(`lỗi ${IP}`, { status: 500 }), () => { throw new Error(`mất mạng ${IP}`); }]) {
      mockFetch((u) => (u.includes('kid_access') ? broken() : jsonRes([PROFILE])));
      const { res, later } = await me();
      expect(res.status).toBe(200);
      expect(later).toHaveLength(1);
      await expect(later[0]()).resolves.toBeUndefined();
    }
    const out = JSON.stringify(logs.flatMap((l) => l.mock.calls));
    for (const secret of [IP, 'Chrome', KID_ID]) expect(out).not.toContain(secret);
  });

  it('AUD-04: lượt bị từ chối thì không ghi', async () => {
    const f = mockFetch(() => jsonRes([]));
    const forged = (await signKid(FAKE_ENV, KID_ID)).replace(KID_ID, OTHER_ID);
    for (const cookie of ['', `kl_kid=${forged}`, await kidCookie()]) {
      const { res, later } = await me(HEAD, cookie); // cookie cuối đúng nhưng hồ sơ đã xóa
      expect(res.status).toBe(401);
      expect(later).toEqual([]);
    }
    const later = [];
    const login = async (over) => handleLogin(req('/api/session/login', { method: 'POST', body: { profileId: OTHER_ID, pin: '1234' }, cookie: `kl_family=${await signFamily(FAKE_ENV)}`, ...over }), FAKE_ENV, (j) => later.push(j));
    expect((await login({ headers: HEAD })).status).toBe(401); // không có trong nhà này
    expect((await login({ headers: { ...HEAD, Origin: 'https://la.example' } })).status).toBe(403);
    expect(later).toEqual([]);
    expect(writes(f)).toEqual([]);
  });
});

describe('migration', () => {
  const sql = read('supabase/migrations/0018_access_log.sql').replace(/--.*$/gm, '').replace(/\s+/g, ' ').toLowerCase();
  it('AUD-05: bảng mới bật RLS, chỉ service_role, xóa theo hồ sơ, không đụng bảng cũ', () => {
    expect(sql).toContain('create table public.kid_access');
    expect(sql).toContain('references public.kid_profiles (id) on delete cascade');
    expect(sql).toContain('primary key (profile_id, day, ip, user_agent)');
    expect(sql).toContain('alter table public.kid_access enable row level security');
    expect(sql).toContain('revoke all on table public.kid_access from anon, authenticated');
    expect(sql).toContain('grant select, insert, update, delete on table public.kid_access to service_role');
    expect(sql).not.toMatch(/create policy|security definer|drop |truncate|disable row level/);
    expect([...sql.matchAll(/alter table (\S+)/g)].map((m) => m[1])).toEqual(['public.kid_access']);
    expect([...new Set([...sql.matchAll(/delete from (\S+)/g)].map((m) => m[1]))]).toEqual(['public.kid_access']);
  });
  it('AUD-06, AUD-07: trigger xóa dòng quá 90 ngày và giữ tối đa 20 dòng mỗi bé mỗi ngày, có khóa theo bé', () => {
    expect(sql).toMatch(/delete from public\.kid_access where day <= \(now\(\) at time zone 'asia\/tokyo'\)::date - 90/);
    expect(sql).toMatch(/cron\.schedule\('kid_access_clean', '\d+ \d+ \* \* \*', \$job\$delete from public\.kid_access where day <= [^$]*- 90\$job\$\)/);
    expect(sql).toMatch(/pg_advisory_xact_lock\([^;]*new\.profile_id/);
    expect(sql).toMatch(/>= 20 then return null/);
    expect(sql).toContain('before insert on public.kid_access');
    expect(sql).toContain("set search_path = ''");
  });
});

describe('xem nhật ký', () => {
  const adminCookie = async () => {
    const r = new Request(`${ORIGIN}/admin`, { method: 'POST', headers: { Origin: ORIGIN }, body: new URLSearchParams({ action: 'login', password: FAKE_ENV.ADMIN_PASSWORD }) });
    return cookieFrom(await handleAdminPost({ request: r, env: FAKE_ENV }), 'kl_admin');
  };
  const db = (rows) => mockFetch((u) => (u.includes('/kid_access') ? (rows instanceof Response ? rows.clone() : jsonRes(rows)) : jsonRes(u.includes('/kid_profiles') ? [PROFILE] : [])));
  const kidPage = async () => (await handleAdminGet({ request: new Request(`${ORIGIN}/admin?kid=${KID_ID}`, { headers: { Cookie: await adminCookie() } }), env: FAKE_ENV })).text();
  const row = (over = {}) => ({ day: '2026-12-27', ip: IP, user_agent: UA, first_at: '2026-12-26T15:05:00+00:00', last_at: '2026-12-26T16:20:00+00:00', ...over });

  it('AUD-08, AUD-06: hiện ngày, giờ Nhật, IP, tên máy; lọc đúng bé, trong 90 ngày, mới nhất trước, tối đa 100', async () => {
    const f = db([row()]);
    const html = await kidPage();
    const block = html.slice(html.indexOf('data-testid="access-log"'));
    for (const s of ['Nhật ký truy cập', '27/12', '00:05', '01:20', IP, 'Chrome trên Windows', '90 ngày']) expect(block, s).toContain(s);
    const url = decodeURIComponent(writes(f)[0][0]);
    for (const s of [`profile_id=eq.${KID_ID}`, 'day=gt.2026-09-28', 'order=last_at.desc', 'limit=100']) expect(url, s).toContain(s);
  });

  it('AUD-08: khung cuộn có tên và vào được bằng bàn phím; cột IP có độ rộng tối thiểu; giờ cuối lệch đồng hồ thì không hiện ngược', async () => {
    db([row({ first_at: '2026-12-26T15:06:00Z', last_at: '2026-12-26T15:05:59Z' })]);
    const html = await kidPage();
    const block = html.slice(html.indexOf('data-testid="access-log"'));
    expect(block).toMatch(/<div class="scroll" tabindex="0" role="region" aria-label="Bảng nhật ký, vuốt ngang để xem hết">/);
    expect(html).toMatch(/\.access td:nth-child\(2\)\{min-width:9rem\}/);
    expect(block).toContain('27/12 00:06<');
  });

  it('AUD-08: nhận ra máy thường gặp; chuỗi lạ thì nói không rõ', async () => {
    const { deviceName } = await import('../../lib/server/access-log.ts');
    const cases = {
      'Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1': 'Safari trên iPhone',
      'Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/150.0 Mobile/15E148 Safari/604.1': 'Chrome trên iPad',
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15': 'Safari trên máy Mac hoặc iPad',
      'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/29.0 Chrome/136.0.0.0 Mobile Safari/537.36': 'Samsung Internet trên Android',
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/150.0.0.0 Safari/537.36 Edg/150.0.0.0': 'Edge trên Windows',
      'Mozilla/5.0 (X11; Linux x86_64; rv:150.0) Gecko/20100101 Firefox/150.0': 'Firefox trên Linux',
      'curl/8.0': 'Trình duyệt không rõ',
      '': 'Trình duyệt không rõ',
    };
    for (const [ua, name] of Object.entries(cases)) expect(deviceName(ua), ua).toBe(name);
  });

  it('AUD-08: chuỗi trình duyệt do người lạ gửi được escape', async () => {
    db([row({ user_agent: '<script>alert(1)</script>', ip: '"><img>' })]);
    const html = await kidPage();
    expect(html).not.toMatch(/<script|<img/);
    expect(html).toContain('&lt;script&gt;');
  });

  it('AUD-08: chưa có lượt nào hay đọc lỗi thì trang vẫn hiện', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    db([]);
    expect(await kidPage()).toContain('Chưa có lượt nào');
    db(new Response('x', { status: 500 }));
    const html = await kidPage();
    expect(html).toContain('Tiến bộ của Ken');
    expect(html).toContain('Chưa đọc được nhật ký');
  });

  it('AUD-09: chưa đăng nhập admin, trang bố mẹ và API của bé không đọc nhật ký', async () => {
    const f = db([row()]);
    await handleAdminGet({ request: new Request(`${ORIGIN}/admin?kid=${KID_ID}`), env: FAKE_ENV });
    await me();
    await handleProfiles(req('/api/profiles', { cookie: `kl_family=${await signFamily(FAKE_ENV)}` }), FAKE_ENV);
    expect(writes(f)).toEqual([]);

    const env = { ...FAKE_ENV, GOOGLE_CLIENT_ID: 'id', GOOGLE_CLIENT_SECRET: 'fake', GOOGLE_HOMES: '1: me@gmail.com' };
    const home = `kl_home=${await signHome(env, 1, await homeTag(env.SESSION_SECRET, 1, 'me@gmail.com'))}`;
    const pin_hash = await hashPin('123456');
    const g = mockFetch((u, i) => {
      if (u.includes('/kid_access')) return jsonRes([row()]);
      if (u.includes('/kid_homes')) return i.method === 'PATCH' ? jsonRes([{ pin_hash }]) : jsonRes([{ pin_hash, failed_attempts: 0, locked_until: null }]);
      return jsonRes(u.includes('/kid_profiles') ? [PROFILE] : []);
    });
    const open = await handleFamilyPagePost({ request: new Request(`${ORIGIN}/bo-me`, { method: 'POST', headers: { Origin: ORIGIN, Cookie: home }, body: new URLSearchParams({ action: 'unlock', pin: '123456' }) }), env });
    const page = await handleFamilyPageGet({ request: new Request(`${ORIGIN}/bo-me?kid=${KID_ID}`, { headers: { Cookie: `${home}; ${cookieFrom(open, 'kl_parent')}` } }), env });
    const html = await page.text();
    expect(html).toContain('Tiến bộ của Ken');
    expect(html).not.toMatch(/Nhật ký truy cập|203\.0\.113/);
    expect(writes(g)).toEqual([]);
  });

  it('AUD-10: /admin và README nói đúng là có ghi IP, giữ 90 ngày', async () => {
    db([]);
    const html = await (await handleAdminGet({ request: new Request(`${ORIGIN}/admin`, { headers: { Cookie: await adminCookie() } }), env: FAKE_ENV })).text();
    for (const text of [html, read('README.md')]) {
      expect(text).toMatch(/90 ngày/);
      expect(text).toMatch(/\bIP\b/);
      expect(text).not.toMatch(/không ghi:? IP/i);
    }
  });
});
