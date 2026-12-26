// ICO-01, ICO-05..11: migration, trang admin icon, hai API, thành phần Companion (specs/companion-icons.md).
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { FAKE_ENV, ORIGIN, mockFetch, jsonRes, cookieFrom, req } from '../helpers/fake.js';
import { makePng, makeJpeg, has } from '../helpers/images.js';
import { handleAdminGet, handleAdminPost } from '../../lib/server/admin.ts';
import { handleIconList, handleIconImage } from '../../lib/server/icons.ts';
import { signFamily } from '../../lib/server/session.ts';

const ROOT = new URL('../../', import.meta.url);
const NAMES = ['Aquo', 'Fuwa', 'Mebu', 'Pip'];

const loginForm = () =>
  new Request(`${ORIGIN}/admin`, { method: 'POST', headers: { Origin: ORIGIN, 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'action=login&password=test-password-123' });
const adminCookie = async () => cookieFrom(await handleAdminPost({ request: loginForm(), env: FAKE_ENV }), 'kl_admin');
const familyCookie = async () => `kl_family=${await signFamily(FAKE_ENV)}`;
const getAdmin = (cookie, path = '/admin?view=icons') => new Request(`${ORIGIN}${path}`, { headers: cookie ? { Cookie: cookie } : {} });

function upload(fields, file, cookie, headers = {}) {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.append(k, v);
  if (file) fd.append('file', new File([file], 'ảnh-của-bé-IMG_0001.png', { type: 'image/png' }));
  return new Request(`${ORIGIN}/admin`, { method: 'POST', headers: { Origin: ORIGIN, ...(cookie ? { Cookie: cookie } : {}), ...headers }, body: fd });
}
const urlForm = (fields, cookie) =>
  new Request(`${ORIGIN}/admin`, { method: 'POST', headers: { Origin: ORIGIN, 'Content-Type': 'application/x-www-form-urlencoded', Cookie: cookie }, body: new URLSearchParams(fields).toString() });

describe('ICO-01: migration', () => {
  const sql = readFileSync(new URL('supabase/migrations/0008_companion_icons.sql', ROOT), 'utf8').toLowerCase();
  it('ICO-01: bảng, ràng buộc, RLS, quyền', () => {
    expect(sql).toContain('create table public.companion_icons');
    expect(sql).toMatch(/primary key\s*\(\s*name\s*,\s*stage\s*\)/);
    expect(sql).toMatch(/name\s+in\s*\(\s*'aquo'/i);
    for (const n of ['aquo', 'fuwa', 'mebu', 'pip']) expect(sql).toContain(`'${n}'`);
    expect(sql).toMatch(/stage\s+between\s+1\s+and\s+3/);
    for (const m of ['image/png', 'image/jpeg', 'image/webp']) expect(sql).toContain(`'${m}'`);
    expect(sql).not.toContain('image/svg');
    expect(sql).toMatch(/char_length\s*\(\s*data\s*\)\s*<=\s*300000/);
    expect(sql).toContain('alter table public.companion_icons enable row level security');
    expect(sql).toContain('revoke all on table public.companion_icons from anon, authenticated');
    expect(sql).toMatch(/grant[^;]*on table public\.companion_icons to service_role/);
    expect(sql).not.toContain('create policy');
    expect(sql).not.toMatch(/grant[^;]*public\.companion_icons[^;]*to[^;]*\b(anon|authenticated|public)\b/);
  });
});

describe('ICO-05: trang admin icon', () => {
  it('ICO-05: chưa đăng nhập thì 401 form đăng nhập, không gọi Supabase', async () => {
    const f = mockFetch();
    const res = await handleAdminGet({ request: getAdmin(), env: FAKE_ENV });
    expect(res.status).toBe(401);
    expect(await res.text()).toContain('type="password"');
    expect(f).not.toHaveBeenCalled();
  });

  it('ICO-05: đã đăng nhập thì 12 ô, ảnh đang dùng, form tải, nút Về mặc định; CSP có img-src self', async () => {
    const f = mockFetch((u) => jsonRes(String(u).includes('companion_names') ? [] : [{ name: 'Aquo', stage: 2, updated_at: '2026-12-13T08:00:00.000Z' }]));
    const res = await handleAdminGet({ request: getAdmin(await adminCookie()), env: FAKE_ENV });
    expect(res.status).toBe(200);
    const html = await res.text();
    expect(f).toHaveBeenCalledTimes(2); // Sửa 12/2026 (ICO-14): bảng icon và bảng tên
    expect(String(f.mock.calls[0][0])).toContain('companion_icons');
    for (const w of ['Aquo', 'Rippo', 'Tsunamo', 'Fuwa', 'Yurei', 'Phantomo', 'Mebu', 'Leafy', 'Sylvagon', 'Pip', 'Voltowl', 'Thundra']) expect(html).toContain(w);
    expect(html.match(/enctype="multipart\/form-data"/g)).toHaveLength(12);
    expect(html).toContain('accept="image/png,image/jpeg,image/webp"');
    const v = Date.parse('2026-12-13T08:00:00.000Z');
    expect(html).toContain(`<img src="/api/companion-icons/Aquo/2?v=${v}"`);
    expect(html.match(/<img /g)).toHaveLength(1);
    expect(html.match(/Hình mặc định/g)).toHaveLength(11);
    expect(html.match(/Về hình mặc định/g)).toHaveLength(1);
    expect(html).not.toContain('<script');
    expect(res.headers.get('Content-Security-Policy')).toBe("default-src 'none'; style-src 'unsafe-inline'; img-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'");
    expect(res.headers.get('Cache-Control')).toBe('no-store');
    expect(res.headers.get('X-Robots-Tag')).toContain('noindex');
  });

  it('ICO-05: trang bảng hồ sơ giữ CSP cũ (không có img-src)', async () => {
    mockFetch(() => jsonRes([]));
    const res = await handleAdminGet({ request: getAdmin(await adminCookie(), '/admin'), env: FAKE_ENV });
    expect(res.headers.get('Content-Security-Policy')).toBe("default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'");
  });

  it('ICO-05: dòng sai nhân vật hay dạng bị bỏ; Supabase lỗi thì 502', async () => {
    mockFetch(() => jsonRes([{ name: 'Mochi', stage: 1, updated_at: '2026-12-13T08:00:00.000Z' }, { name: 'Pip', stage: 9, updated_at: '2026-12-13T08:00:00.000Z' }]));
    const ok = await handleAdminGet({ request: getAdmin(await adminCookie()), env: FAKE_ENV });
    expect(await ok.text()).not.toContain('<img ');
    mockFetch(() => new Response('x', { status: 500 }));
    expect((await handleAdminGet({ request: getAdmin(await adminCookie()), env: FAKE_ENV })).status).toBe(502);
  });
});

describe('ICO-06: tải icon lên', () => {
  it('ICO-06: ảnh hợp lệ thì một yêu cầu upsert với ảnh đã làm sạch và 303 về trang icon', async () => {
    const f = mockFetch(() => new Response(null, { status: 201 }));
    const png = makePng({ extra: [['tEXt', Buffer.from('Comment\0GPS 35 139', 'latin1')]] });
    const res = await handleAdminPost({ request: upload({ action: 'upload_icon', name: 'Fuwa', stage: '2' }, png, await adminCookie()), env: FAKE_ENV });
    expect(res.status).toBe(303);
    expect(res.headers.get('Location')).toBe('/admin?view=icons');
    expect(f).toHaveBeenCalledTimes(1);
    const [url, init] = f.mock.calls[0];
    expect(String(url)).toContain('companion_icons');
    expect(String(url)).toContain('on_conflict=name,stage');
    expect(init.method).toBe('POST');
    expect(init.headers.Prefer).toContain('resolution=merge-duplicates');
    const body = JSON.parse(init.body);
    expect(body).toMatchObject({ name: 'Fuwa', stage: 2, mime: 'image/png' });
    expect(Object.keys(body).sort()).toEqual(['data', 'mime', 'name', 'stage', 'updated_at']);
    const stored = Buffer.from(body.data, 'base64');
    expect(has(stored, 'GPS')).toBe(false);
    expect(has(stored, 'ảnh-của-bé')).toBe(false);
    expect(init.body).not.toContain('IMG_0001');
  });

  it('ICO-06: mime do máy chủ xác định, không theo Content-Type của file', async () => {
    const f = mockFetch(() => new Response(null, { status: 201 }));
    const res = await handleAdminPost({ request: upload({ action: 'upload_icon', name: 'Pip', stage: '1' }, makeJpeg(), await adminCookie()), env: FAKE_ENV });
    expect(res.status).toBe(303);
    expect(JSON.parse(f.mock.calls[0][1].body).mime).toBe('image/jpeg');
  });

  it('ICO-06: tên, dạng sai, thiếu file, ảnh không hợp lệ thì 400 và không ghi', async () => {
    const f = mockFetch(() => new Response(null, { status: 201 }));
    const c = await adminCookie();
    const png = makePng();
    const bads = [
      upload({ action: 'upload_icon', name: 'Mochi', stage: '1' }, png, c),
      upload({ action: 'upload_icon', name: 'Aquo', stage: '4' }, png, c),
      upload({ action: 'upload_icon', name: 'Aquo', stage: '0' }, png, c),
      upload({ action: 'upload_icon', name: 'Aquo' }, png, c),
      upload({ action: 'upload_icon', name: 'Aquo', stage: '1' }, null, c),
      upload({ action: 'upload_icon', name: 'Aquo', stage: '1' }, Buffer.from('<svg><script>alert(1)</script></svg>'), c),
      upload({ action: 'upload_icon', name: 'Aquo', stage: '1' }, makePng({ w: 8, h: 8 }), c),
    ];
    for (const r of bads) expect((await handleAdminPost({ request: r, env: FAKE_ENV })).status).toBe(400);
    expect(f).not.toHaveBeenCalled();
  });

  it('ICO-06: body quá 300000 byte thì 400, không đọc hết, không ghi', async () => {
    const f = mockFetch();
    const big = Buffer.alloc(400000, 1);
    const r = upload({ action: 'upload_icon', name: 'Aquo', stage: '1' }, big, await adminCookie());
    expect((await handleAdminPost({ request: r, env: FAKE_ENV })).status).toBe(400);
    // Content-Length khai báo lớn thì không đọc body.
    let pulled = 0;
    const stream = new ReadableStream({ pull(c) { pulled++; c.enqueue(new Uint8Array(100000)); if (pulled > 50) c.close(); } });
    const r2 = new Request(`${ORIGIN}/admin`, { method: 'POST', duplex: 'half', headers: { Origin: ORIGIN, Cookie: await adminCookie(), 'Content-Type': 'multipart/form-data; boundary=x' }, body: stream });
    expect((await handleAdminPost({ request: r2, env: FAKE_ENV })).status).toBe(400);
    expect(pulled).toBeLessThan(10);
    expect(f).not.toHaveBeenCalled();
  });

  it('ICO-06: Supabase lỗi thì 502 thông báo chung', async () => {
    mockFetch(() => new Response('boom secret', { status: 500 }));
    const res = await handleAdminPost({ request: upload({ action: 'upload_icon', name: 'Aquo', stage: '1' }, makePng(), await adminCookie()), env: FAKE_ENV });
    expect(res.status).toBe(502);
    expect(await res.text()).not.toContain('boom');
  });
});

describe('ICO-07: Về mặc định', () => {
  it('ICO-07: xóa đúng một dòng theo name,stage rồi 303', async () => {
    const f = mockFetch(() => new Response(null, { status: 204 }));
    const res = await handleAdminPost({ request: urlForm({ action: 'reset_icon', name: 'Mebu', stage: '3' }, await adminCookie()), env: FAKE_ENV });
    expect(res.status).toBe(303);
    expect(res.headers.get('Location')).toBe('/admin?view=icons');
    expect(f).toHaveBeenCalledTimes(1);
    const [url, init] = f.mock.calls[0];
    expect(init.method).toBe('DELETE');
    expect(String(url)).toContain('companion_icons?name=eq.Mebu&stage=eq.3');
  });

  it('ICO-07: name hay stage sai thì 400 và không gọi Supabase', async () => {
    const f = mockFetch();
    const c = await adminCookie();
    for (const fields of [{ name: 'x', stage: '1' }, { name: 'Pip', stage: '5' }, { name: 'Pip' }, { name: 'Pip&x=1', stage: '1' }, { stage: '1' }])
      expect((await handleAdminPost({ request: urlForm({ action: 'reset_icon', ...fields }, c), env: FAKE_ENV })).status).toBe(400);
    expect(f).not.toHaveBeenCalled();
  });
});

describe('ICO-08: quyền và CSRF', () => {
  it('ICO-08: chưa đăng nhập thì form đăng nhập, không đọc body, không gọi Supabase', async () => {
    const f = mockFetch();
    let pulled = 0;
    const stream = new ReadableStream({ pull(c) { pulled++; c.enqueue(new Uint8Array(10)); if (pulled > 3) c.close(); } });
    const r = new Request(`${ORIGIN}/admin`, { method: 'POST', duplex: 'half', headers: { Origin: ORIGIN, 'Content-Type': 'multipart/form-data; boundary=x' }, body: stream });
    const res = await handleAdminPost({ request: r, env: FAKE_ENV });
    expect(res.status).toBe(401);
    expect(await res.text()).toContain('type="password"');
    expect(pulled).toBeLessThanOrEqual(1); // chỉ phần đọc trước của luồng, handler không đọc
    const res2 = await handleAdminPost({ request: upload({ action: 'upload_icon', name: 'Aquo', stage: '1' }, makePng(), 'kl_admin=1.abc'), env: FAKE_ENV });
    expect(res2.status).toBe(401);
    const res3 = await handleAdminPost({ request: new Request(`${ORIGIN}/admin`, { method: 'POST', headers: { Origin: ORIGIN, 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'action=reset_icon&name=Pip&stage=1' }), env: FAKE_ENV });
    expect(res3.status).toBe(401);
    expect(f).not.toHaveBeenCalled();
  });

  it('ICO-08: khác trang thì 403', async () => {
    const f = mockFetch();
    const c = await adminCookie();
    const r = upload({ action: 'upload_icon', name: 'Aquo', stage: '1' }, makePng(), c, { Origin: 'https://evil.example', 'Sec-Fetch-Site': 'cross-site' });
    expect((await handleAdminPost({ request: r, env: FAKE_ENV })).status).toBe(403);
    expect(f).not.toHaveBeenCalled();
  });
});

describe('ICO-09: GET /api/companion-icons', () => {
  it('ICO-09: không cookie gia đình thì 401, không gọi Supabase', async () => {
    const f = mockFetch();
    expect((await handleIconList(req('/api/companion-icons'), FAKE_ENV)).status).toBe(401);
    expect(f).not.toHaveBeenCalled();
  });

  it('ICO-09: chỉ metadata, v là mili giây, bỏ dòng sai, no-store', async () => {
    const f = mockFetch(() => jsonRes([
      { name: 'Aquo', stage: 1, updated_at: '2026-12-13T08:00:00.000Z', data: 'AAAA', mime: 'image/png' },
      { name: 'Mochi', stage: 1, updated_at: '2026-12-13T08:00:00.000Z' },
      { name: 'Pip', stage: 7, updated_at: '2026-12-13T08:00:00.000Z' },
      { name: 'Pip', stage: 3, updated_at: 'không phải ngày' },
    ]));
    const res = await handleIconList(req('/api/companion-icons', { cookie: await familyCookie() }), FAKE_ENV);
    expect(res.status).toBe(200);
    expect(res.headers.get('Cache-Control')).toBe('no-store');
    const data = await res.json();
    expect(data).toEqual({ icons: [{ name: 'Aquo', stage: 1, v: Date.parse('2026-12-13T08:00:00.000Z') }], names: [] }); // Sửa 12/2026 (ICO-16)
    expect(String(f.mock.calls[0][0])).not.toMatch(/select=[^&]*data/);
  });

  it('ICO-09: Supabase lỗi thì 502 thông báo chung', async () => {
    mockFetch(() => new Response('secret detail', { status: 500 }));
    const res = await handleIconList(req('/api/companion-icons', { cookie: await familyCookie() }), FAKE_ENV);
    expect(res.status).toBe(502);
    expect(await res.text()).not.toContain('secret');
  });
});

describe('ICO-10: GET /api/companion-icons/<name>/<stage>', () => {
  const b64 = (b) => Buffer.from(b).toString('base64');
  it('ICO-10: cần cookie gia đình', async () => {
    const f = mockFetch();
    expect((await handleIconImage(req('/x'), FAKE_ENV, 'Aquo', '1')).status).toBe(401);
    expect(f).not.toHaveBeenCalled();
  });

  it('ICO-10: name hay stage sai thì 404, không gọi Supabase', async () => {
    const f = mockFetch();
    const c = await familyCookie();
    for (const [n, s] of [['Mochi', '1'], ['Aquo', '0'], ['Aquo', '4'], ['Aquo', 'x'], ['aquo', '1'], ['Aquo', '1.5'], ['..', '1']])
      expect((await handleIconImage(req('/x', { cookie: c }), FAKE_ENV, n, s)).status, `${n}/${s}`).toBe(404);
    expect(f).not.toHaveBeenCalled();
  });

  it('ICO-10: có ảnh thì trả đúng byte và header an toàn', async () => {
    const png = makePng();
    const f = mockFetch(() => jsonRes([{ mime: 'image/png', data: b64(png) }]));
    const res = await handleIconImage(req('/x', { cookie: await familyCookie() }), FAKE_ENV, 'Aquo', '1');
    expect(res.status).toBe(200);
    expect(res.headers.get('Content-Type')).toBe('image/png');
    expect(res.headers.get('X-Content-Type-Options')).toBe('nosniff');
    expect(res.headers.get('Content-Security-Policy')).toBe("default-src 'none'; sandbox");
    expect(res.headers.get('Cache-Control')).toBe('private, max-age=3600');
    expect(Buffer.from(await res.arrayBuffer()).equals(png)).toBe(true);
    expect(String(f.mock.calls[0][0])).toContain('name=eq.Aquo&stage=eq.1');
  });

  it('ICO-10: không có dòng, mime lạ (kể cả SVG), dữ liệu không phải base64 thì 404', async () => {
    const c = await familyCookie();
    for (const rows of [[], [{ mime: 'image/svg+xml', data: b64('<svg onload=alert(1)>') }], [{ mime: 'text/html', data: b64('<b>') }], [{ mime: 'image/png', data: '***không phải base64***' }], [{ mime: 'image/png' }]]) {
      mockFetch(() => jsonRes(rows));
      expect((await handleIconImage(req('/x', { cookie: c }), FAKE_ENV, 'Pip', '2')).status).toBe(404);
    }
  });
});

describe('ICO-11: Companion nhận prop icon', () => {
  const html = async (props) => {
    const Companion = (await import('../../components/Companion.tsx')).default;
    return renderToStaticMarkup(createElement(Companion, { character: 'Aquo', stage: 2, expression: 'happy', ...props }));
  };
  it('ICO-11: không icon thì vẫn SVG như trước', async () => {
    const a = await html({});
    expect(a).toContain('<svg');
    expect(a).not.toContain('<img');
    expect(a).toContain('data-stage="2"');
  });
  it('ICO-11: icon đúng dạng thì thay SVG bằng img, vẫn giữ khung và thuộc tính', async () => {
    const a = await html({ icon: '/api/companion-icons/Aquo/2?v=1765612800000' });
    expect(a).toContain('<img');
    expect(a).toContain('src="/api/companion-icons/Aquo/2?v=1765612800000"');
    expect(a).toContain('alt=""');
    expect(a).toContain('aria-hidden="true"');
    expect(a).not.toContain('<svg');
    expect(a).toContain('data-testid="companion"');
    expect(a).toContain('data-companion="aquo"');
    expect(a).toContain('data-expression="happy"');
    expect(a).toContain('data-stage="2"');
  });
  it('ICO-11: icon dạng khác thì bỏ qua và vẽ SVG', async () => {
    for (const icon of ['https://evil.example/a.png', 'data:image/png;base64,AAAA', 'javascript:alert(1)', '/api/companion-icons/Pip/2?v=1', '/api/companion-icons/Aquo/3?v=1', '/api/companion-icons/Aquo/2', '/api/companion-icons/Aquo/2?v=0', '/api/companion-icons/Aquo/2?v=1&x=2', '//evil.example/api/companion-icons/Aquo/2?v=1', 42, null]) {
      const a = await html({ icon });
      expect(a, String(icon)).toContain('<svg');
      expect(a, String(icon)).not.toContain('<img');
    }
  });
});
