// GGL-xx: đăng nhập Gmail, mỗi email quản lý các con của nhà mình. Google và Supabase đều là giả.
import { describe, it, expect, vi, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { FAKE_ENV, KID_ID, OTHER_ID, ORIGIN, mockFetch, jsonRes, req, cookieFrom, setCookies } from '../helpers/fake.js';
import { parseHomes, handleGoogleStart, handleGoogleCallback } from '../../lib/server/google.ts';
import { handleFamilyPageGet, handleFamilyPagePost } from '../../lib/server/family-page.ts';
import { handleAdminGet, handleAdminPost } from '../../lib/server/admin.ts';
import { handleFamily, handleProfiles, handleLogin, handleMe, signFamily, signKid, readKid } from '../../lib/server/profiles.ts';
import { hashPin, verifyPin } from '../../lib/server/pin.ts';
import { rateLimit } from '../../worker/rate-limit.ts';

const read = (p) => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');
const ENV = {
  ...FAKE_ENV,
  GOOGLE_CLIENT_ID: 'fake-client.apps.googleusercontent.com',
  GOOGLE_CLIENT_SECRET: 'fake-google-secret',
  GOOGLE_HOMES: '1: me@gmail.com, bo@gmail.com\n2: hang.xom@gmail.com',
};
const CLOSED = { ...ENV, GOOGLE_OPEN: '0' };
const NEW_ID = 'aaaaaaaa-2222-4333-8444-555555555555';
const PIN = '246810';

afterEach(() => {
  vi.useRealTimers();
});

// Supabase giả giữ dữ liệu trong bộ nhớ và hiểu đúng các bộ lọc eq/is.null, để kiểm chuyện nhà này không đụng được nhà khác.
async function fakeDb({ parentPin = {} } = {}) {
  const kid = async (id, name, home) => ({ id, display_name: name, grade: 7, color: 'mint', pin_hash: await hashPin('2468'), failed_attempts: 0, locked_until: null, home, created_at: id });
  const db = {
    kid_homes: [{ home: 1, pin_hash: null, failed_attempts: 0, locked_until: null }],
    kid_profiles: [await kid(KID_ID, 'Bé Một', 1), await kid(OTHER_ID, 'Bé Hai', 2)],
    writes: [],
    google: null,
    tokenCalls: [],
  };
  for (const [home, pin] of Object.entries(parentPin)) {
    db.kid_homes = db.kid_homes.filter((h) => h.home !== Number(home));
    db.kid_homes.push({ home: Number(home), pin_hash: await hashPin(pin), failed_attempts: 0, locked_until: null });
  }
  const f = mockFetch((url, init) => {
    const u = new URL(url);
    if (u.host === 'oauth2.googleapis.com') {
      db.tokenCalls.push(new URLSearchParams(init.body));
      return db.google ? jsonRes(db.google) : jsonRes({ error: 'invalid_grant' }, 400);
    }
    const table = u.pathname.split('/').at(-1);
    if (!db[table]) return jsonRes([]);
    const filters = [...u.searchParams].filter(([k]) => !['select', 'order', 'limit', 'on_conflict'].includes(k));
    const hit = (r) => filters.every(([k, v]) => (v === 'is.null' ? r[k] == null : v.startsWith('gte.') ? r[k] >= Number(v.slice(4)) : v.startsWith('eq.') && String(r[k]) === v.slice(3)));
    const method = init.method ?? 'GET';
    if (method === 'GET') {
      const found = db[table].filter(hit);
      if (u.searchParams.get('order') === 'home.asc') found.sort((a, b) => a.home - b.home);
      return jsonRes(found.slice(0, Number(u.searchParams.get('limit') ?? found.length)));
    }
    const body = init.body ? JSON.parse(init.body) : null;
    db.writes.push({ method, table, url: u.search, body });
    const back = (rows) => (String(init.headers?.Prefer).includes('return=representation') ? jsonRes(rows) : new Response(null, { status: 204 }));
    if (method === 'POST') {
      const old = table === 'kid_homes' && db[table].find((r) => r.home === body.home);
      if (body.owner_tag && db[table].some((r) => r.owner_tag === body.owner_tag)) return jsonRes({}, 409);
      if (old && !u.searchParams.has('on_conflict')) return jsonRes({}, 409);
      if (old) {
        if (init.headers.Prefer.includes('merge-duplicates')) Object.assign(old, body);
        return back([]);
      }
      const row = { failed_attempts: 0, locked_until: null, home: 1, ...(table === 'kid_profiles' ? { id: NEW_ID } : { pin_hash: null }), ...body };
      db[table].push(row);
      return back([row]);
    }
    const rows = db[table].filter(hit);
    if (method === 'PATCH') rows.forEach((r) => Object.assign(r, body));
    if (method === 'DELETE') db[table] = db[table].filter((r) => !hit(r));
    return back(rows);
  });
  return Object.assign(db, { fetch: f });
}

const jwt = (claims) => ['e30', Buffer.from(JSON.stringify(claims)).toString('base64url'), 'sig'].join('.');

// Đi hết một lượt đăng nhập; đổi claims hay env để thử trường hợp xấu.
async function google(db, email, { env = ENV, claims = {}, query, cookie } = {}) {
  const start = await handleGoogleStart(req('/api/session/google'), env);
  const to = new URL(start.headers.get('Location'));
  db.google = {
    access_token: 'fake-access-token',
    id_token: jwt({ iss: 'https://accounts.google.com', aud: env.GOOGLE_CLIENT_ID, sub: '1234567890', exp: Date.now() / 1000 + 3600, nonce: to.searchParams.get('nonce'), email, email_verified: true, name: 'Tên Thật', ...claims }),
  };
  const res = await handleGoogleCallback(
    req(`/api/session/google/callback?${query ?? new URLSearchParams({ code: 'fake-code', state: to.searchParams.get('state') })}`, { cookie: cookie ?? cookieFrom(start, 'kl_google'), headers: { 'Sec-Fetch-Site': 'cross-site' } }),
    env,
  );
  return { start, to, res, home: cookieFrom(res, 'kl_home') };
}
const homeCookie = async (db, email) => (await google(db, email)).home;

const page = (cookie, path = '/bo-me', env = ENV) => handleFamilyPageGet({ request: req(path, { cookie }), env });
const post = (fields, cookie, { env = ENV, headers = {} } = {}) =>
  handleFamilyPagePost({ request: req('/bo-me', { method: 'POST', cookie, raw: new URLSearchParams(fields).toString(), headers: { 'Content-Type': 'application/x-www-form-urlencoded', ...headers } }), env });
// Vào thẳng tới lúc đã mở khóa trang bố mẹ.
async function parent(db, email) {
  const home = await homeCookie(db, email);
  const res = await post({ action: 'unlock', pin: PIN }, home);
  return `${home}; ${cookieFrom(res, 'kl_parent')}`;
}
const login = (cookie, profileId, pin = '2468', env = ENV) => handleLogin(req('/api/session/login', { method: 'POST', body: { profileId, pin }, cookie }), env);
const fast = () => vi.spyOn(globalThis, 'setTimeout').mockImplementation((fn) => (fn(), 0));

const HTML = (res) => {
  expect(res.headers.get('Content-Security-Policy')).toMatch(/^default-src 'none'/);
  expect(res.headers.get('Cache-Control')).toBe('no-store');
  expect(res.headers.get('X-Robots-Tag')).toContain('noindex');
  expect(res.headers.get('X-Frame-Options')).toBe('DENY');
};

describe('cấu hình', () => {
  it('GGL-01: thiếu Secret, hoặc đã đóng đăng ký mà danh sách rỗng, thì như cũ, không có google', async () => {
    await fakeDb();
    for (const over of [{ GOOGLE_CLIENT_ID: '' }, { GOOGLE_CLIENT_SECRET: undefined }, { GOOGLE_HOMES: '', GOOGLE_OPEN: '0' }, { GOOGLE_HOMES: 'linh tinh', GOOGLE_OPEN: '0' }, { SUPABASE_URL: '' }, { SESSION_SECRET: 'ngan' }]) {
      const env = { ...ENV, ...over };
      expect((await handleGoogleStart(req('/api/session/google'), env)).status).toBe(404);
      expect((await handleGoogleCallback(req('/api/session/google/callback?code=a&state=b'), env)).status).toBe(404);
      expect(await (await handleProfiles(req('/api/profiles'), env)).json()).not.toHaveProperty('google');
    }
    expect((await (await handleProfiles(req('/api/profiles'), ENV)).json()).google).toBe(true);
  });

  it('GGL-02: đọc danh sách nhà', () => {
    const map = (s) => Object.fromEntries(parseHomes({ GOOGLE_HOMES: s }));
    expect(map('1: Me@Gmail.com, bo@gmail.com ;2:c@gmail.com\r\n3 : d@congty.jp')).toEqual({ 'me@gmail.com': 1, 'bo@gmail.com': 1, 'c@gmail.com': 2, 'd@congty.jp': 3 });
    expect(map('1: a.b.c@gmail.com')).toEqual({ 'abc@gmail.com': 1 });
    expect(map('a@gmail.com\n0: b@gmail.com\n100: c@gmail.com\n-1: d@gmail.com\n2: khong-phai-email\n4:')).toEqual({});
    expect(map('1: a@gmail.com, b@gmail.com\n2: A@gmail.com\n3: a@gmail.com')).toEqual({ 'b@gmail.com': 1 });
    expect(map('1: a@gmail.com\n1: b@gmail.com')).toEqual({ 'a@gmail.com': 1, 'b@gmail.com': 1 });
    expect(map('1: me@gmail.com\u200b\n2:\u00a0c@gmail.com')).toEqual({ 'me@gmail.com': 1, 'c@gmail.com': 2 });
  });
});

describe('đi tới Google và quay về', () => {
  it('GGL-03: chuyển tới Google với state, nonce, PKCE; cookie tạm SameSite=Lax', async () => {
    const a = await handleGoogleStart(req('/api/session/google'), ENV);
    const b = await handleGoogleStart(req('/api/session/google'), ENV);
    expect(a.status).toBe(303);
    const u = new URL(a.headers.get('Location'));
    expect(u.origin + u.pathname).toBe('https://accounts.google.com/o/oauth2/v2/auth');
    expect(Object.fromEntries(u.searchParams)).toMatchObject({ response_type: 'code', scope: 'openid email', prompt: 'select_account', client_id: ENV.GOOGLE_CLIENT_ID, code_challenge_method: 'S256', redirect_uri: `${ORIGIN}/api/session/google/callback` });
    for (const k of ['state', 'nonce', 'code_challenge']) {
      expect(u.searchParams.get(k).length).toBeGreaterThanOrEqual(22);
      expect(new URL(b.headers.get('Location')).searchParams.get(k)).not.toBe(u.searchParams.get(k));
    }
    expect(u.href).not.toContain(ENV.GOOGLE_CLIENT_SECRET);
    const c = setCookies(a);
    for (const x of ['kl_google=', 'HttpOnly', 'Secure', 'SameSite=Lax', 'Max-Age=600', 'Path=/api/session/google']) expect(c).toContain(x);
  });

  it('GGL-04: đổi code trực tiếp với Google, kèm PKCE khớp với lúc đi', async () => {
    const db = await fakeDb();
    const { to, res } = await google(db, 'me@gmail.com');
    expect(res.status).toBe(200);
    const [url, init] = db.fetch.mock.calls.find(([x]) => x.includes('googleapis'));
    expect(url).toBe('https://oauth2.googleapis.com/token');
    expect(init.method).toBe('POST');
    const p = Object.fromEntries(db.tokenCalls[0]);
    expect(p).toMatchObject({ code: 'fake-code', grant_type: 'authorization_code', client_id: ENV.GOOGLE_CLIENT_ID, client_secret: ENV.GOOGLE_CLIENT_SECRET, redirect_uri: `${ORIGIN}/api/session/google/callback` });
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(p.code_verifier));
    expect(Buffer.from(digest).toString('base64url')).toBe(to.searchParams.get('code_challenge'));
  });

  it('GGL-04: thiếu, sai, bị sửa hay quá hạn state thì 400 và không gọi Google', async () => {
    const db = await fakeDb();
    const good = cookieFrom(await handleGoogleStart(req('/api/session/google'), ENV), 'kl_google');
    const state = good.split('=')[1].split('.')[0];
    const q = (s) => new URLSearchParams({ code: 'x', state: s });
    const cases = [
      { cookie: 'a=b', query: q(state) },
      { cookie: good, query: q('khac') },
      { cookie: good, query: q('') },
      { cookie: good, query: new URLSearchParams({ state }) },
      { cookie: `${good.slice(0, -2)}xx`, query: q(state) },
      { cookie: 'kl_google=....', query: q('') },
    ];
    for (const c of cases) {
      const { res } = await google(db, 'me@gmail.com', c);
      expect(res.status).toBe(400);
      expect(setCookies(res)).not.toMatch(/kl_home=\d/);
    }
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 11 * 60000 });
    expect((await google(db, 'me@gmail.com', { cookie: good, query: q(state) })).res.status).toBe(400);
    expect(db.tokenCalls).toEqual([]);
  });

  it('GGL-04: id_token sai iss, aud, exp, nonce hoặc hỏng thì không cho vào', async () => {
    const db = await fakeDb();
    const bad = [{ iss: 'https://evil.example' }, { aud: 'app-khac' }, { exp: Date.now() / 1000 - 10 }, { nonce: 'khac' }, { nonce: undefined }, { exp: undefined }];
    for (const claims of bad) {
      const { res } = await google(db, 'me@gmail.com', { claims });
      expect(res.status, JSON.stringify(claims)).toBe(400);
      expect(setCookies(res)).not.toMatch(/kl_home=\d/);
    }
    expect((await google(db, 'me@gmail.com', { claims: { iss: 'accounts.google.com' } })).res.status).toBe(200);
    expect(db.writes.length).toBe(1); // chỉ lần đúng mới ghi nhà
  });

  it('GGL-05: đúng email thì đặt kl_home, xóa phiên cũ, trả HTML 200; chưa có mã PIN bố mẹ thì mở /bo-me', async () => {
    const db = await fakeDb();
    const { res } = await google(db, 'ME@gmail.com');
    expect(res.status).toBe(200);
    HTML(res);
    const lines = setCookies(res).split('\n');
    const line = (n) => lines.find((l) => l.startsWith(`${n}=`));
    for (const x of ['HttpOnly', 'Secure', 'SameSite=Strict', 'Path=/', `Max-Age=${30 * 86400}`]) expect(line('kl_home')).toContain(x);
    for (const n of ['kl_family', 'kl_kid', 'kl_google']) expect(line(n), n).toMatch(/=; .*Max-Age=0/);
    expect(await res.text()).toContain('content="0;url=/bo-me"');
    const db2 = await fakeDb({ parentPin: { 1: PIN } });
    expect(await (await google(db2, 'bo@gmail.com')).res.text()).toContain('content="0;url=/"');
  });

  it('GGL-06: email lạ, chưa xác minh hay không do Google quản lý thì 403, không ghi gì, không in email', async () => {
    const db = await fakeDb();
    const env = { ...CLOSED, GOOGLE_HOMES: `${ENV.GOOGLE_HOMES}\n3: x@yahoo.co.jp, y@congty.jp` };
    const cases = [['la@gmail.com', {}], ['me@gmail.com', { email_verified: false }], ['me@gmail.com', { email_verified: undefined }], ['x@yahoo.co.jp', {}], [undefined, {}]];
    for (const [email, claims] of cases) {
      const { res } = await google(db, email, { claims, env });
      expect(res.status).toBe(403);
      HTML(res);
      expect(setCookies(res)).not.toMatch(/kl_home=\d/);
      const t = await res.text();
      if (email) expect(t).not.toContain(email);
      expect(t).toContain('href="/"');
    }
    expect(db.writes).toEqual([]);
    expect((await google(db, 'y@congty.jp', { claims: { hd: 'congty.jp' }, env })).res.status).toBe(200);
  });

  it('GGL-06: hủy ở Google hoặc Google lỗi thì có trang báo, không đặt phiên', async () => {
    const db = await fakeDb();
    const start = await handleGoogleStart(req('/api/session/google'), ENV);
    const cookie = cookieFrom(start, 'kl_google');
    const state = new URL(start.headers.get('Location')).searchParams.get('state');
    const cancel = await handleGoogleCallback(req(`/api/session/google/callback?error=access_denied&state=${state}&x=%3Cscript%3E`, { cookie }), ENV);
    expect(cancel.status).toBe(400);
    expect(await cancel.text()).not.toContain('<script');
    expect(db.tokenCalls).toEqual([]);
    const down = await handleGoogleCallback(req(`/api/session/google/callback?code=x&state=${state}`, { cookie }), ENV);
    expect(down.status).toBe(502);
    expect(setCookies(down)).not.toMatch(/kl_home=\d/);
  });
});

describe('mỗi nhà chỉ thấy con mình', () => {
  const names = async (cookie, env = ENV) => {
    const res = await handleProfiles(req('/api/profiles', { cookie }), env);
    return res.status === 200 ? (await res.json()).profiles.map((p) => p.name) : res.status;
  };

  it('GGL-08: danh sách hồ sơ lọc theo nhà; bố và mẹ cùng nhà thấy như nhau', async () => {
    const db = await fakeDb();
    expect(await names(await homeCookie(db, 'me@gmail.com'))).toEqual(['Bé Một']);
    expect(await names(await homeCookie(db, 'bo@gmail.com'))).toEqual(['Bé Một']);
    expect(await names(await homeCookie(db, 'hangxom@gmail.com'))).toEqual(['Bé Hai']);
    const res = await handleProfiles(req('/api/profiles', { cookie: await homeCookie(db, 'me@gmail.com') }), ENV);
    expect((await res.json()).google).toBe(true);
  });

  it('GGL-08: bé của nhà khác không đăng nhập được, không bị tăng số lần sai', async () => {
    fast();
    for (const env of [ENV, { ...ENV, SKIP_PIN: '1' }]) {
      const db = await fakeDb();
      const home = await homeCookie(db, 'me@gmail.com');
      const before = db.writes.length;
      const res = await login(home, OTHER_ID, '2468', env);
      expect(res.status).toBe(401);
      expect(setCookies(res)).not.toContain('kl_kid=');
      expect(db.writes.length).toBe(before);
      expect((await login(home, KID_ID, '2468', env)).status).toBe(200);
      expect((await login(`kl_family=${await signFamily(env)}`, OTHER_ID, '2468', env)).status).toBe(401);
    }
  });

  it('GGL-07: bỏ email hoặc chuyển nhà thì phiên của máy và của bé hết hiệu lực ngay', async () => {
    const db = await fakeDb();
    const home = await homeCookie(db, 'me@gmail.com');
    const ok = await login(home, KID_ID);
    const kid = `${home}; ${cookieFrom(ok, 'kl_kid')}`;
    expect(await readKid(req('/', { cookie: kid }), ENV)).toBe(KID_ID);
    expect((await handleMe(req('/api/me', { cookie: kid }), ENV)).status).toBe(200);
    for (const over of [{ GOOGLE_HOMES: '1: bo@gmail.com' }, { GOOGLE_HOMES: '1: bo@gmail.com\n2: me@gmail.com' }, { GOOGLE_HOMES: '' }, { SESSION_SECRET: 'another-session-secret-0123456789ab' }]) {
      const env = { ...ENV, ...over };
      expect(await names(home, env), JSON.stringify(over)).toBe(401);
      expect(await readKid(req('/', { cookie: kid }), env)).toBeNull();
      expect((await page(home, '/bo-me', env)).status).toBe(401);
    }
    // Cookie bé của lượt Google không dùng một mình được, kể cả với mã gia đình.
    expect(await readKid(req('/', { cookie: cookieFrom(ok, 'kl_kid') }), ENV)).toBeNull();
    expect(await readKid(req('/', { cookie: `${cookieFrom(ok, 'kl_kid')}; kl_family=${await signFamily(ENV)}` }), ENV)).toBeNull();
    // Đổi số nhà trong cookie thì hỏng chữ ký.
    expect(await names(home.replace('kl_home=1.', 'kl_home=2.'))).toBe(401);
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 31 * 86400000 });
    expect(await names(home)).toBe(401);
  });

  it('GGL-07: bé đăng nhập lại thì kl_home được gia hạn cùng lúc với kl_kid', async () => {
    const db = await fakeDb();
    const home = await homeCookie(db, 'me@gmail.com');
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 20 * 86400000 });
    const res = await login(home, KID_ID);
    vi.setSystemTime(Date.now() + 20 * 86400000);
    expect(await readKid(req('/', { cookie: `${cookieFrom(res, 'kl_home')}; ${cookieFrom(res, 'kl_kid')}` }), ENV)).toBe(KID_ID);
  });

  it('GGL-09: mã gia đình chỉ mở nhà 1; cookie cũ còn dùng; kl_home hỏng không thành nhà 1', async () => {
    await fakeDb();
    const OFF = { ...ENV, GOOGLE_CLIENT_ID: '' }; // Sửa 12/2026 (GGL-32): mã gia đình chỉ còn khi chưa cấu hình Google
    const res = await handleFamily(req('/api/session/family', { method: 'POST', body: { code: 'fake-family-code' } }), OFF);
    expect((await res.json()).profiles.map((p) => p.name)).toEqual(['Bé Một']);
    expect(setCookies(res)).toMatch(/^kl_home=; .*Max-Age=0/m);
    expect(setCookies(res)).toMatch(/^kl_kid=; .*Max-Age=0/m);
    expect(await names(`kl_family=${await signFamily(OFF)}`, OFF)).toEqual(['Bé Một']);
    expect(await readKid(req('/', { cookie: `kl_kid=${await signKid(OFF, KID_ID)}` }), OFF)).toBe(KID_ID);
    for (const v of ['1', '1.a.b.c', '1...', 'x']) expect(await names(`kl_home=${v}`)).toBe(401);
  });
});

describe('trang bố mẹ', () => {
  it('GGL-10, GGL-22: chưa đăng nhập Google thì chỉ có nút Google, không gọi Supabase', async () => {
    const db = await fakeDb();
    for (const cookie of [undefined, `kl_family=${await signFamily(ENV)}`, 'kl_home=1.a.b.c']) {
      const res = await page(cookie);
      expect(res.status).toBe(401);
      HTML(res);
      const t = await res.text();
      expect(t).toContain('href="/api/session/google"');
      expect(t).not.toContain('Bé Một');
      expect((await post({ action: 'set_pin', pin: PIN, again: PIN }, cookie)).status).toBe(401);
    }
    expect(db.fetch).not.toHaveBeenCalled();
  });

  it('GGL-11: lần đầu đặt mã 6 số, nhập hai lần, lưu dạng băm; chưa có mã thì không thấy tên bé', async () => {
    const db = await fakeDb();
    const home = await homeCookie(db, 'me@gmail.com');
    const first = await page(home);
    const t = await first.text();
    expect(t).toContain('value="set_pin"');
    expect(t).not.toContain('Bé Một');
    for (const [pin, again] of [['12345', '12345'], ['1234567', '1234567'], ['abcdef', 'abcdef'], [PIN, '246811'], ['', '']]) expect((await post({ action: 'set_pin', pin, again }, home)).status).toBe(400);
    expect(db.kid_homes[0].pin_hash).toBeNull();
    const ok = await post({ action: 'set_pin', pin: PIN, again: PIN }, home);
    expect(ok.status).toBe(303);
    expect(await verifyPin(PIN, db.kid_homes[0].pin_hash)).toBe(true);
    expect(JSON.stringify(db.writes)).not.toContain(PIN);
    const html = await (await page(`${home}; ${cookieFrom(ok, 'kl_parent')}`)).text();
    expect(html).toContain('Bé Một');
    expect(html).not.toContain('Bé Hai');
    expect(html).not.toContain('<script');
    // Có mã rồi thì không đặt đè được.
    const old = db.kid_homes[0].pin_hash;
    const again = await post({ action: 'set_pin', pin: '111111', again: '111111' }, home);
    expect(again.status).toBe(409);
    expect(cookieFrom(again, 'kl_parent')).toBe('');
    expect(db.kid_homes[0].pin_hash).toBe(old);
    expect(db.writes.filter((w) => w.method === 'PATCH').every((w) => w.url.includes('pin_hash=is.null'))).toBe(true);
  });

  it('GGL-11: có mã rồi thì phải nhập đúng mới thấy tên bé', async () => {
    fast();
    const db = await fakeDb({ parentPin: { 1: PIN } });
    const home = await homeCookie(db, 'me@gmail.com');
    const locked = await page(home);
    expect(locked.status).toBe(401);
    expect(await locked.text()).not.toContain('Bé Một');
    expect((await page(home, `/bo-me?kid=${KID_ID}`)).status).toBe(401);
    expect((await post({ action: 'delete', id: KID_ID, sure: '1' }, home)).status).toBe(401);
    expect((await post({ action: 'unlock', pin: '000000' }, home)).status).toBe(401);
    expect(db.kid_profiles).toHaveLength(2);
    expect(await (await page(await parent(db, 'me@gmail.com'))).text()).toContain('Bé Một');
  });

  it('GGL-12: sai 5 lần thì khóa 15 phút, đúng mã cũng không vào; hết hạn khóa thì vào được', async () => {
    fast();
    const db = await fakeDb({ parentPin: { 1: PIN } });
    const home = await homeCookie(db, 'me@gmail.com');
    for (let i = 0; i < 5; i++) expect((await post({ action: 'unlock', pin: '000000' }, home)).status).toBe(401);
    expect((await post({ action: 'unlock', pin: PIN }, home)).status).toBe(423);
    const mins = (Date.parse(db.kid_homes[0].locked_until) - Date.now()) / 60000;
    expect(mins).toBeGreaterThan(14);
    expect(mins).toBeLessThanOrEqual(15);
    db.kid_homes[0].locked_until = new Date(Date.now() - 1000).toISOString();
    expect((await post({ action: 'unlock', pin: PIN }, home)).status).toBe(303);
    expect(db.kid_homes[0]).toMatchObject({ failed_attempts: 0, locked_until: null });
  });

  it('GGL-12: gửi nhiều mã cùng lúc chỉ được kiểm 5 mã rồi khóa; lệnh ghi đến muộn không gỡ được khóa', async () => {
    fast();
    const db = await fakeDb({ parentPin: { 1: PIN } });
    const home = await homeCookie(db, 'me@gmail.com');
    let tried = 0;
    for (let i = 0; i < 8; i++) {
      const all = await Promise.all(Array.from({ length: 10 }, (_, n) => post({ action: 'unlock', pin: String(100000 + i * 10 + n) }, home)));
      tried += all.filter((r) => r.status === 401).length;
      expect(all.every((r) => [401, 409, 423].includes(r.status))).toBe(true);
    }
    expect(tried).toBe(5);
    expect(Date.parse(db.kid_homes[0].locked_until)).toBeGreaterThan(Date.now());
    expect((await post({ action: 'unlock', pin: PIN }, home)).status).toBe(423);
    const claims = db.writes.filter((w) => w.table === 'kid_homes' && w.method === 'PATCH');
    for (const w of claims) {
      for (const k of ['failed_attempts=eq.', 'locked_until=']) expect(w.url).toContain(k);
      expect(decodeURIComponent(w.url)).not.toContain('pbkdf2'); // URL có thể nằm trong log
    }
  });

  it('GGL-12: bé đăng nhập, nhập mã gia đình hay đăng nhập Google lại thì trang bố mẹ khóa', async () => {
    const db = await fakeDb({ parentPin: { 1: PIN } });
    const cookie = await parent(db, 'me@gmail.com');
    const gone = /^kl_parent=; .*Path=\/bo-me; Max-Age=0/m;
    expect(setCookies(await login(cookie, KID_ID))).toMatch(gone);
    expect(setCookies(await handleFamily(req('/api/session/family', { method: 'POST', body: { code: 'fake-family-code' } }), { ...ENV, GOOGLE_CLIENT_ID: '' }))).toMatch(gone);
    expect(setCookies((await google(db, 'me@gmail.com')).res)).toMatch(gone);
  });

  it('GGL-12: kl_parent chỉ gửi tới /bo-me, 30 phút, gắn với nhà và mã PIN đang dùng', async () => {
    const db = await fakeDb({ parentPin: { 1: PIN, 2: PIN } });
    const home = await homeCookie(db, 'me@gmail.com');
    const res = await post({ action: 'unlock', pin: PIN }, home);
    for (const x of ['HttpOnly', 'Secure', 'SameSite=Strict', 'Path=/bo-me', 'Max-Age=1800']) expect(setCookies(res)).toContain(x);
    const key = cookieFrom(res, 'kl_parent');
    expect((await page(`${home}; ${key}`)).status).toBe(200);
    const next = await homeCookie(db, 'hangxom@gmail.com');
    expect((await page(`${next}; ${key}`)).status).toBe(401);
    expect((await page(`${next}; ${key.replace('=1.', '=2.')}`)).status).toBe(401);
    const lock = await post({ action: 'lock' }, `${home}; ${key}`);
    expect(setCookies(lock)).toMatch(/^kl_parent=; .*Path=\/bo-me; Max-Age=0/m);
    expect(lock.headers.get('Location')).toBe('/');
    // Đổi mã: phiên cũ hết hiệu lực, máy đang đổi được cấp phiên mới.
    const changed = await post({ action: 'change_pin', old: PIN, pin: '135790', again: '135790' }, `${home}; ${key}`);
    expect(changed.status).toBe(303);
    expect((await page(`${home}; ${key}`)).status).toBe(401);
    expect((await page(`${home}; ${cookieFrom(changed, 'kl_parent')}`)).status).toBe(200);
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 31 * 60000 });
    expect((await page(`${home}; ${cookieFrom(changed, 'kl_parent')}`)).status).toBe(401);
  });

  it('GGL-12: đổi mã phải nhập đúng mã cũ, sai thì cũng tính vào 5 lần', async () => {
    fast();
    const db = await fakeDb({ parentPin: { 1: PIN } });
    const cookie = await parent(db, 'me@gmail.com');
    expect((await post({ action: 'change_pin', old: '000000', pin: '135790', again: '135790' }, cookie)).status).toBe(401);
    expect(db.kid_homes[0].failed_attempts).toBe(1);
    expect(await verifyPin(PIN, db.kid_homes[0].pin_hash)).toBe(true);
  });

  it('GGL-13: thêm con vào đúng nhà mình dù form ghi nhà khác; tối đa 10 con', async () => {
    const db = await fakeDb({ parentPin: { 2: PIN } });
    const cookie = await parent(db, 'hang.xom@gmail.com');
    expect((await post({ action: 'create', name: ' <b>Út</b> ', grade: '8', color: 'pink', pin: '1357', home: '1' }, cookie)).status).toBe(303);
    const row = db.kid_profiles.at(-1);
    expect(row).toMatchObject({ display_name: '<b>Út</b>', grade: 8, color: 'pink', home: 2 });
    expect(row.pin_hash).toMatch(/^pbkdf2-sha256\$/); // GGL-35: PIN tự đặt, không nhận từ form
    expect(await verifyPin('1357', row.pin_hash)).toBe(false);
    const html = await (await page(cookie)).text();
    expect(html).toContain('&lt;b&gt;Út&lt;/b&gt;');
    expect(html).not.toContain('<b>Út');
    const n = db.kid_profiles.length;
    for (const bad of [{ name: '' }, { name: 'x'.repeat(21) }, { grade: '0' }, { color: 'red' }]) expect((await post({ action: 'create', name: 'Út', grade: '8', color: 'pink', pin: '1357', ...bad }, cookie)).status).toBe(400);
    expect(db.kid_profiles).toHaveLength(n);
    while (db.kid_profiles.filter((k) => k.home === 2).length < 10) db.kid_profiles.push({ ...row, id: crypto.randomUUID() });
    const full = await post({ action: 'create', name: 'Mười Một', grade: '8', color: 'pink', pin: '1357' }, cookie);
    expect(full.status).toBe(400);
    expect(await full.text()).toContain('10');
    expect(db.kid_profiles.filter((k) => k.home === 2)).toHaveLength(10);
  });

  it('GGL-13: sửa tên và lớp, đổi PIN, mở khóa, xem tiến bộ, xóa có xác nhận', async () => {
    const db = await fakeDb({ parentPin: { 1: PIN } });
    const cookie = await parent(db, 'me@gmail.com');
    const kid = db.kid_profiles[0];
    Object.assign(kid, { failed_attempts: 5, locked_until: new Date(Date.now() + 60000).toISOString() });
    expect((await post({ action: 'unlock_kid', id: KID_ID }, cookie)).status).toBe(303);
    expect(kid).toMatchObject({ failed_attempts: 0, locked_until: null });
    expect((await post({ action: 'edit', id: KID_ID, name: 'Tên Mới', grade: '9' }, cookie)).status).toBe(303);
    expect(kid).toMatchObject({ display_name: 'Tên Mới', grade: 9, color: 'mint', home: 1 });
    expect((await post({ action: 'edit', id: KID_ID, name: 'Tên', grade: '12' }, cookie)).status).toBe(400);
    expect((await post({ action: 'edit', id: KID_ID, name: '\u0007', grade: '9' }, cookie)).status).toBe(400);
    kid.failed_attempts = 5;
    expect((await post({ action: 'reset_pin', id: KID_ID, pin: '9753' }, cookie)).status).toBe(303);
    expect(await verifyPin('9753', kid.pin_hash)).toBe(true);
    expect(kid.failed_attempts).toBe(0);
    const view = await page(cookie, `/bo-me?kid=${KID_ID}`);
    expect(view.status).toBe(200);
    const t = await view.text();
    expect(t).toContain('Tiến bộ của Tên Mới');
    expect(t).not.toContain('/admin');
    expect((await post({ action: 'delete', id: KID_ID }, cookie)).status).toBe(400);
    expect(db.kid_profiles).toHaveLength(2);
    expect((await post({ action: 'delete', id: KID_ID, sure: '1' }, cookie)).status).toBe(303);
    expect(db.kid_profiles.map((k) => k.id)).toEqual([OTHER_ID]);
    expect((await post({ action: 'la' }, cookie)).status).toBe(400);
    expect((await post({ action: 'edit', id: "x' or 1=1", name: 'A', grade: '7' }, cookie)).status).toBe(400);
  });

  it('GGL-14: không xem, sửa, xóa được bé của nhà khác', async () => {
    const db = await fakeDb({ parentPin: { 1: PIN } });
    const cookie = await parent(db, 'me@gmail.com');
    const before = JSON.stringify(db.kid_profiles);
    const view = await page(cookie, `/bo-me?kid=${OTHER_ID}`);
    expect(view.status).toBe(404);
    expect(await view.text()).not.toContain('Bé Hai');
    expect((await page(cookie, `/bo-me?kid=${OTHER_ID}&home=2`)).status).toBe(404);
    for (const f of [{ action: 'edit', name: 'Hack', grade: '7' }, { action: 'reset_pin', pin: '1111' }, { action: 'unlock_kid' }, { action: 'delete', sure: '1' }]) {
      db.writes.length = 0;
      expect((await post({ ...f, id: OTHER_ID, home: '2' }, cookie)).status, f.action).toBe(404);
      expect(db.writes.every((w) => w.url.includes('home=eq.1')), f.action).toBe(true);
    }
    expect(JSON.stringify(db.kid_profiles)).toBe(before);
    expect((await page(cookie, '/bo-me?kid=abc')).status).toBe(400);
  });

  it('GGL-15: request từ trang khác bị từ chối; body quá dài thì 400', async () => {
    const db = await fakeDb({ parentPin: { 1: PIN } });
    const cookie = await parent(db, 'me@gmail.com');
    expect((await post({ action: 'delete', id: KID_ID, sure: '1' }, cookie, { headers: { Origin: 'https://evil.example' } })).status).toBe(403);
    expect(db.kid_profiles).toHaveLength(2);
    expect((await post({ action: 'edit', name: 'x'.repeat(9000) }, cookie)).status).toBe(400);
  });

  it('GGL-15: worker đếm /bo-me và lượt quay về từ Google', async () => {
    const LOGIN_LIMITER = { limit: vi.fn(async () => ({ success: false })) };
    const hit = async (path, method) => (await rateLimit(new Request(`${ORIGIN}${path}`, { method }), { LOGIN_LIMITER }))?.status ?? null;
    expect(await hit('/bo-me', 'POST')).toBe(429);
    expect(await hit('/%62o-me', 'POST')).toBe(429);
    expect(await hit('/api/session/google/callback?code=1', 'GET')).toBe(429);
    expect(await hit('/api/session/google/c%61llback', 'GET')).toBe(429);
    expect(await hit('/bo-me', 'GET')).toBeNull();
    expect(await hit('/', 'GET')).toBeNull();
  });

  it('GGL-16: đăng xuất Google ngay ở /bo-me, kể cả khi chưa mở khóa', async () => {
    const db = await fakeDb({ parentPin: { 1: PIN } });
    const res = await post({ action: 'leave' }, await homeCookie(db, 'me@gmail.com'));
    expect(res.status).toBe(303);
    expect(res.headers.get('Location')).toBe('/');
    for (const n of ['kl_home', 'kl_family', 'kl_kid', 'kl_parent']) expect(setCookies(res)).toMatch(new RegExp(`^${n}=; .*Max-Age=0`, 'm'));
  });
});

describe('admin, dữ liệu và tài liệu', () => {
  const adminReq = (fields, cookie) => handleAdminPost({ request: req('/admin', { method: 'POST', cookie, raw: new URLSearchParams(fields).toString(), headers: { 'Content-Type': 'application/x-www-form-urlencoded' } }), env: ENV });

  it('GGL-17: thấy số nhà, thêm hồ sơ vào nhà chọn trước, đặt lại mã PIN bố mẹ', async () => {
    const db = await fakeDb({ parentPin: { 1: PIN } });
    Object.assign(db.kid_homes[0], { failed_attempts: 5, locked_until: new Date(Date.now() + 60000).toISOString() });
    const cookie = cookieFrom(await adminReq({ action: 'login', password: ENV.ADMIN_PASSWORD }), 'kl_admin');
    const html = await (await handleAdminGet({ request: req('/admin', { cookie }), env: ENV })).text();
    for (const s of ['Bé Một', 'Bé Hai', 'Nhà 1', 'Nhà 2']) expect(html).toContain(s);
    const kid = { action: 'create', name: 'Mới', grade: '7', color: 'mint', pin: '1357' };
    expect((await adminReq({ ...kid, home: '3' }, cookie)).status).toBe(303);
    expect(db.kid_profiles.at(-1).home).toBe(3);
    expect(db.kid_homes.some((h) => h.home === 3)).toBe(true);
    for (const home of ['0', '100', 'x', '1.5']) expect((await adminReq({ ...kid, home }, cookie)).status).toBe(400);
    expect((await adminReq({ action: 'reset_parent_pin', home: '1', pin: '12' }, cookie)).status).toBe(400);
    expect((await adminReq({ action: 'reset_parent_pin', home: '1', pin: '135790' }, cookie)).status).toBe(303);
    const h = db.kid_homes.find((x) => x.home === 1);
    expect(await verifyPin('135790', h.pin_hash)).toBe(true);
    expect(h).toMatchObject({ failed_attempts: 0, locked_until: null });
    expect((await adminReq({ action: 'reset_parent_pin', home: '1', pin: '135790' })).status).toBe(401);
  });

  it('GGL-18: email, tên, mã Google và token không vào Supabase, log, cookie hay trang', async () => {
    const logs = [];
    for (const k of ['log', 'warn', 'error', 'info']) vi.spyOn(console, k).mockImplementation((...a) => logs.push(a.join(' ')));
    const db = await fakeDb();
    const { res } = await google(db, 'me@gmail.com');
    await google(db, 'la@gmail.com');
    const supabase = db.fetch.mock.calls.filter(([u]) => u.includes('supabase')).map(([u, i]) => decodeURIComponent(u) + (i.body ?? ''));
    expect(supabase.length).toBeGreaterThan(0);
    const all = [...supabase, ...logs, setCookies(res), await res.text()].join('\n');
    for (const s of ['me@gmail', 'la@gmail', 'gmail.com', '1234567890', 'Tên Thật', 'fake-access-token', 'fake-google-secret']) expect(all, s).not.toContain(s);
  });

  it('GGL-19: migration 0014 chỉ thêm bảng nhà và cột home, hồ sơ cũ thuộc nhà 1', () => {
    const sql = read('supabase/migrations/0014_homes.sql').replace(/--.*$/gm, '').toLowerCase().replace(/\s+/g, ' ');
    for (const s of [
      'create table public.kid_homes',
      'check (home between 1 and 99)',
      'insert into public.kid_homes (home) values (1)',
      'add column home smallint not null default 1 references public.kid_homes (home)',
      'alter table public.kid_homes enable row level security',
      'revoke all on table public.kid_homes from anon, authenticated',
      'grant select, insert, update, delete on table public.kid_homes to service_role',
    ])
      expect(sql, s).toContain(s);
    expect(sql).not.toMatch(/create policy|\bdrop\b|\btruncate\b|\bdelete from\b|\bupdate public|email|google|cascade/);
  });

  it('GGL-21: README ghi tên ba Secret, cách khai nhà và việc không lưu email', () => {
    const t = read('README.md');
    for (const s of ['`GOOGLE_CLIENT_ID`', '`GOOGLE_CLIENT_SECRET`', '`GOOGLE_HOMES`', '0014_homes.sql', '/bo-me']) expect(t).toContain(s);
    expect(t).toMatch(/không lưu email/i);
  });
});

describe('mở cho mọi Gmail', () => {
  const addKid = async (db, cookie, name) => post({ action: 'create', name, grade: '7', color: 'mint', pin: '1357' }, cookie);
  const unlockedParent = async (db, email) => {
    const { home } = await google(db, email);
    const set = await post({ action: 'set_pin', pin: PIN, again: PIN }, home);
    return { home, cookie: `${home}; ${cookieFrom(set, 'kl_parent')}` };
  };

  it('GGL-06: đang mở vẫn từ chối email chưa xác minh hay không do Google quản lý', async () => {
    const db = await fakeDb();
    for (const [email, claims] of [['la@gmail.com', { email_verified: false }], ['la@yahoo.co.jp', {}], [undefined, {}]]) {
      const { res } = await google(db, email, { claims });
      expect(res.status).toBe(403);
      expect(setCookies(res)).not.toMatch(/kl_home=\d/);
    }
    expect(db.writes).toEqual([]);
  });

  it('GGL-23, GGL-26: hai nhà tự tạo không thấy, không đăng nhập, không xóa được con của nhau; phiên bé hết khi đóng đăng ký', async () => {
    fast();
    const db = await fakeDb();
    const a = await unlockedParent(db, 'a@gmail.com');
    expect((await addKid(db, a.cookie, 'Con A')).status).toBe(303);
    const b = await unlockedParent(db, 'b@gmail.com');
    expect(await names(b.home)).toEqual([]);
    expect((await login(b.home, NEW_ID, '1357')).status).toBe(401);
    expect((await post({ action: 'delete', id: NEW_ID, sure: '1' }, b.cookie)).status).toBe(404);
    const ok = await login(a.home, NEW_ID, '1357');
    expect(ok.status).toBe(200);
    const kid = `${a.home}; ${cookieFrom(ok, 'kl_kid')}`;
    expect(await readKid(req('/', { cookie: kid }), ENV)).toBe(NEW_ID);
    expect(await readKid(req('/', { cookie: kid }), CLOSED)).toBeNull();
  });

  it('GGL-30: nhà tự tạo xóa được cả nhà; nhà 1 thì không', async () => {
    fast();
    const db = await fakeDb();
    const a = await unlockedParent(db, 'a@gmail.com');
    await addKid(db, a.cookie, 'Con A');
    expect(await (await page(a.cookie)).text()).toContain('delete_home');
    expect((await post({ action: 'delete_home' }, a.cookie)).status).toBe(400);
    expect((await post({ action: 'delete_home', sure: '1' }, a.home)).status).toBe(401);
    expect(homesOf(db)).toHaveLength(1);
    const res = await post({ action: 'delete_home', sure: '1' }, a.cookie);
    expect(res.status).toBe(303);
    expect(setCookies(res)).toContain('kl_home=;');
    expect(homesOf(db)).toEqual([]);
    expect(db.kid_profiles.map((k) => k.home).sort()).toEqual([1, 2]);
    const fam = await parent(await fakeDb({ parentPin: { 1: PIN } }), 'me@gmail.com');
    expect(await (await page(fam)).text()).not.toContain('delete_home');
    expect((await post({ action: 'delete_home', sure: '1' }, fam)).status).toBe(400);
  });

  it('GGL-29: migration 0015 giới hạn lượng ghi của nhà tự tạo', () => {
    const sql = read('supabase/migrations/0015_open_signup.sql').replace(/--.*$/gm, '').toLowerCase().replace(/\s+/g, ' ');
    for (const s of ['create table public.kid_usage', 'alter table public.kid_usage enable row level security', 'revoke all on table public.kid_usage from anon, authenticated', 'h < 100', '> 1000', '> 300000', 'before insert on public.kid_attempts', 'before insert on public.kid_battles', 'before insert on public.kid_reviews'])
      expect(sql, s).toContain(s);
    expect(sql).not.toMatch(/security definer|to anon|to authenticated/);
  });

  const homesOf = (db) => db.kid_homes.filter((h) => h.home >= 100);
  const names = async (cookie, env = ENV) => {
    const res = await handleProfiles(req('/api/profiles', { cookie }), env);
    return res.status === 200 ? (await res.json()).profiles.map((p) => p.name) : res.status;
  };

  it('GGL-23: email lạ được nhà riêng từ số 100, lần sau vào đúng nhà đó, không thấy con nhà khác', async () => {
    const db = await fakeDb();
    const a = await google(db, 'la.a@gmail.com');
    expect(a.res.status).toBe(200);
    expect(await a.res.text()).toContain('url=/bo-me');
    expect(a.home).toMatch(/^kl_home=100\./);
    expect((await google(db, 'laa@gmail.com')).home).toMatch(/^kl_home=100\./);
    expect((await google(db, 'khac@gmail.com')).home).toMatch(/^kl_home=101\./);
    expect(homesOf(db).map((h) => h.home)).toEqual([100, 101]);
    expect(await names(a.home)).toEqual([]);
    expect((await login(a.home, KID_ID)).status).toBe(401);
    // Không khai danh sách nào vẫn đăng nhập được.
    expect((await google(db, 'moi@gmail.com', { env: { ...ENV, GOOGLE_HOMES: '' } })).res.status).toBe(200);
    // Lưu dấu, không lưu email.
    expect(JSON.stringify(db.kid_homes) + JSON.stringify(db.writes)).not.toMatch(/laa|la\.a|khac@|1234567890/);
  });

  it('GGL-24: migration 0015 chỉ nới số nhà và thêm owner_tag', () => {
    const sql = read('supabase/migrations/0015_open_signup.sql').replace(/--.*$/gm, '').toLowerCase().replace(/\s+/g, ' ');
    for (const s of ['check (home between 1 and 32767)', 'add column owner_tag text unique']) expect(sql).toContain(s);
    expect(sql).not.toMatch(/drop table|drop column|\btruncate\b|\bdelete from\b|\bupdate public|create policy/);
  });

  it('GGL-25: đủ 500 nhà tự tạo thì email mới bị từ chối, nhà cũ vẫn vào', async () => {
    const db = await fakeDb();
    const first = await google(db, 'cu@gmail.com');
    for (let h = 101; h < 600; h++) db.kid_homes.push({ home: h, pin_hash: null, owner_tag: `x${h}` });
    const before = db.writes.length;
    const full = await google(db, 'them@gmail.com');
    expect(full.res.status).toBe(403);
    expect(await full.res.text()).not.toContain('them@gmail.com');
    expect(db.writes.length).toBe(before);
    expect((await google(db, 'cu@gmail.com')).home.split('.')[0]).toBe(first.home.split('.')[0]);
  });

  it('GGL-25: số của nhà đã xóa được dùng lại, trần đếm theo số nhà đang có', async () => {
    const db = await fakeDb();
    db.kid_homes.push({ home: 599, pin_hash: null, owner_tag: 'x' });
    expect((await google(db, 'moi@gmail.com')).home).toMatch(/^kl_home=100\./);
    expect((await google(db, 'moi2@gmail.com')).home).toMatch(/^kl_home=101\./);
  });

  it('GGL-26: nhà tự tạo bị xóa, đổi chủ hoặc đóng đăng ký thì phiên hết hiệu lực', async () => {
    const db = await fakeDb();
    const { home } = await google(db, 'la@gmail.com');
    expect(await names(home)).toEqual([]);
    expect(await names(home, CLOSED)).toBe(401);
    const row = homesOf(db)[0];
    const tag = row.owner_tag;
    row.owner_tag = 'chu-khac';
    expect(await names(home)).toBe(401);
    row.owner_tag = tag;
    db.kid_homes = db.kid_homes.filter((h) => h.home !== 100);
    expect(await names(home)).toBe(401);
  });

  it('GGL-28: admin đặt lại mã PIN bố mẹ cho nhà tự tạo, thêm hồ sơ chỉ vào nhà 1–99', async () => {
    const db = await fakeDb();
    await google(db, 'la@gmail.com');
    const admin = async (fields, cookie) =>
      handleAdminPost({ request: req('/admin', { method: 'POST', cookie, raw: new URLSearchParams(fields).toString(), headers: { 'Content-Type': 'application/x-www-form-urlencoded' } }), env: ENV });
    fast();
    const signed = cookieFrom(await admin({ action: 'login', password: ENV.ADMIN_PASSWORD }), 'kl_admin');
    expect((await admin({ action: 'reset_parent_pin', home: '100', pin: PIN }, signed)).status).toBe(303);
    expect(await verifyPin(PIN, homesOf(db)[0].pin_hash)).toBe(true);
    expect(homesOf(db)[0].owner_tag).toBeTruthy();
    expect((await admin({ action: 'reset_parent_pin', home: '599', pin: PIN }, signed)).status).toBe(400);
    expect(homesOf(db).length).toBe(1);
    expect((await admin({ action: 'create', name: 'Ba', grade: '7', color: 'mint', pin: '1234', home: '100' }, signed)).status).toBe(400);
  });
});

describe('Secret dán dính ký tự thừa', () => {
  it('GGL-31: bỏ xuống dòng, khoảng trắng và ký tự ẩn trước khi gửi cho Google', async () => {
    const db = await fakeDb();
    const env = { ...ENV, GOOGLE_CLIENT_ID: ` ${ENV.GOOGLE_CLIENT_ID}\n`, GOOGLE_CLIENT_SECRET: `\u200b${ENV.GOOGLE_CLIENT_SECRET}\r\n` };
    const { to, res } = await google(db, 'me@gmail.com', { env, claims: { aud: ENV.GOOGLE_CLIENT_ID } });
    expect(to.searchParams.get('client_id')).toBe(ENV.GOOGLE_CLIENT_ID);
    expect(db.tokenCalls[0].get('client_id')).toBe(ENV.GOOGLE_CLIENT_ID);
    expect(db.tokenCalls[0].get('client_secret')).toBe(ENV.GOOGLE_CLIENT_SECRET);
    expect(res.status).toBe(200);
  });
});

describe('đăng nhập rồi mới chơi', () => {
  const OFF = { ...ENV, GOOGLE_CLIENT_ID: '' }; // chưa cấu hình Google
  const family = (env) => handleFamily(req('/api/session/family', { method: 'POST', body: { code: 'fake-family-code' } }), env);

  it('GGL-32: có Google thì mã gia đình tắt, cookie mã gia đình và phiên bé cũ hết giá trị', async () => {
    await fakeDb();
    expect((await family(ENV)).status).toBe(403);
    const cookie = `kl_family=${await signFamily(ENV)}; kl_kid=${await signKid(ENV, KID_ID)}`;
    const res = await handleProfiles(req('/api/profiles', { cookie }), ENV);
    expect(res.status).toBe(401);
    expect(await res.json()).toMatchObject({ google: true, familyCode: false });
    expect(await readKid(req('/', { cookie }), ENV)).toBeNull();
    expect((await family(OFF)).status).toBe(200);
    expect(await readKid(req('/', { cookie }), OFF)).toBe(KID_ID);
  });

  it('GGL-33: đã đăng nhập Google thì bé vào không cần PIN, không đọc pin_hash', async () => {
    const db = await fakeDb();
    const home = await homeCookie(db, 'me@gmail.com');
    expect(await (await handleProfiles(req('/api/profiles', { cookie: home }), ENV)).json()).toMatchObject({ pinRequired: false });
    const before = db.writes.length;
    const res = await handleLogin(req('/api/session/login', { method: 'POST', body: { profileId: KID_ID }, cookie: home }), ENV);
    expect(res.status).toBe(200);
    expect(db.writes.length).toBe(before);
    expect(db.fetch.mock.calls.some(([u]) => String(u).includes('kid_profiles') && String(u).includes('pin_hash'))).toBe(false);
    expect(await readKid(req('/', { cookie: `${home}; ${cookieFrom(res, 'kl_kid')}` }), ENV)).toBe(KID_ID);
  });

  it('GGL-34: nhà chưa có mã PIN bố mẹ thì danh sách báo setup', async () => {
    const list = async (db) => (await handleProfiles(req('/api/profiles', { cookie: await homeCookie(db, 'me@gmail.com') }), ENV)).json();
    expect((await list(await fakeDb())).setup).toBe(true);
    expect((await list(await fakeDb({ parentPin: { 1: PIN } }))).setup).toBeUndefined();
  });

  it('GGL-35: thêm con ở /bo-me không cần PIN; không còn chỗ đặt PIN bé', async () => {
    fast();
    const db = await fakeDb({ parentPin: { 1: PIN } });
    const cookie = await parent(db, 'me@gmail.com');
    const html = await (await page(cookie)).text();
    expect(html).not.toMatch(/reset_pin|unlock_kid|name="pin" inputmode="numeric" pattern="\[0-9\]\{4,6\}"/);
    expect((await post({ action: 'create', name: 'Út', grade: '7', color: 'mint' }, cookie)).status).toBe(303);
    expect(db.kid_profiles.at(-1).pin_hash).toMatch(/^pbkdf2-sha256\$/);
  });
});
