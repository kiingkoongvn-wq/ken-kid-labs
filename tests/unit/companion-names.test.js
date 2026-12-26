// ICO-13..17: đặt tên tự do cho 12 nhân vật (specs/companion-icons.md).
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { FAKE_ENV, ORIGIN, mockFetch, jsonRes, cookieFrom, req } from '../helpers/fake.js';
import { handleAdminGet, handleAdminPost } from '../../lib/server/admin.ts';
import { handleIconList } from '../../lib/server/icons.ts';
import { signFamily } from '../../lib/server/session.ts';

const form = (fields, cookie, headers = {}) =>
  new Request(`${ORIGIN}/admin`, { method: 'POST', headers: { Origin: ORIGIN, 'Content-Type': 'application/x-www-form-urlencoded', ...(cookie ? { Cookie: cookie } : {}), ...headers }, body: new URLSearchParams(fields).toString() });
const adminCookie = async () => cookieFrom(await handleAdminPost({ request: form({ action: 'login', password: 'test-password-123' }), env: FAKE_ENV }), 'kl_admin');
const rename = async (fields) => handleAdminPost({ request: form({ action: 'rename_icon', ...fields }, await adminCookie()), env: FAKE_ENV });
const page = async (names, icons = []) => {
  mockFetch((u) => jsonRes(String(u).includes('companion_names') ? names : icons));
  const res = await handleAdminGet({ request: new Request(`${ORIGIN}/admin?view=icons`, { headers: { Cookie: await adminCookie() } }), env: FAKE_ENV });
  expect(res.status).toBe(200);
  return res.text();
};

describe('ICO-13: migration 0016', () => {
  it('ICO-13: bảng tên, ràng buộc, RLS, quyền; không đụng bảng khác', () => {
    const sql = readFileSync(new URL('../../supabase/migrations/0016_companion_names.sql', import.meta.url), 'utf8').replace(/--.*$/gm, '').toLowerCase();
    expect(sql).toContain('create table public.companion_names');
    expect(sql).toMatch(/primary key\s*\(\s*name\s*,\s*stage\s*\)/);
    expect(sql).toMatch(/name\s+in\s*\(\s*'aquo',\s*'fuwa',\s*'mebu',\s*'pip'\s*\)/);
    expect(sql).toMatch(/stage\s+between\s+1\s+and\s+3/);
    expect(sql).toMatch(/char_length\s*\(\s*label\s*\)\s+between\s+1\s+and\s+20/);
    expect(sql).toContain('alter table public.companion_names enable row level security');
    expect(sql).toContain('revoke all on table public.companion_names from anon, authenticated');
    expect(sql).toMatch(/grant[^;]*on table public\.companion_names to service_role/);
    expect(sql).not.toContain('create policy');
    expect([...new Set(sql.match(/public\.\w+/g))]).toEqual(['public.companion_names']);
  });
});

describe('ICO-14: trang admin', () => {
  it('ICO-14: 12 nhân vật ngang hàng, tên đang dùng, nơi xuất hiện, form Lưu tên', async () => {
    const html = await page([{ name: 'Aquo', stage: 2, label: 'Rồng Bự' }]);
    expect(html).not.toMatch(/tiến hóa|dạng/i);
    expect(html.match(/value="rename_icon"/g)).toHaveLength(12);
    expect(html.match(/>Lưu tên</g)).toHaveLength(12);
    expect(html).toContain('<legend>Rồng Bự</legend>');
    expect(html).toMatch(/name="label"[^>]*value="Rồng Bự"/);
    expect(html).toMatch(/name="label"[^>]*value="Fuwa"/);
    expect(html).toContain('Tên mặc định: Rippo');
    for (const g of ['Math Dojo', 'Memory Match', 'Science Quiz', 'STEM Reading', 'Logic Lab', 'Code Quest', 'Daily Challenge']) expect(html).toContain(g);
    expect(html).toContain('tên thật');
  });
  it('ICO-14: tên có thẻ HTML được escape', async () => {
    const html = await page([{ name: 'Pip', stage: 1, label: '"><b>x</b>' }]);
    expect(html).not.toContain('<b>x');
    expect(html).toContain('&quot;&gt;&lt;b&gt;x&lt;/b&gt;');
  });
});

describe('ICO-15: đổi tên', () => {
  it('ICO-15: tên hợp lệ thì một upsert và 303 về đúng ô', async () => {
    for (const [label, want] of [['  Rồng   Bự ', 'Rồng Bự'], ['ピカ 7', 'ピカ 7'], ['🐉 Lửa', '🐉 Lửa'], ['👨‍🚀', '👨‍🚀'], ['❤️', '❤️'], ['Ro\u0302\u0300ng', 'Rồng'], ['🐉'.repeat(20), '🐉'.repeat(20)]]) {
      const f = mockFetch(() => new Response(null, { status: 201 }));
      const res = await rename({ name: 'Fuwa', stage: '2', label });
      expect(res.status, label).toBe(303);
      expect(res.headers.get('Location')).toBe('/admin?view=icons#Fuwa-2');
      expect(f).toHaveBeenCalledTimes(1);
      const [url, init] = f.mock.calls[0];
      expect(String(url)).toContain('companion_names?on_conflict=name,stage');
      expect(init.method).toBe('POST');
      expect(init.headers.Prefer).toContain('resolution=merge-duplicates');
      const body = JSON.parse(init.body);
      expect(body).toMatchObject({ name: 'Fuwa', stage: 2, label: want });
      expect(Object.keys(body).sort()).toEqual(['label', 'name', 'stage', 'updated_at']);
    }
  });
  it('ICO-15: để trống hay trùng tên mặc định thì xóa đúng dòng đó', async () => {
    for (const label of ['', '   ', 'Yurei']) {
      const f = mockFetch(() => new Response(null, { status: 204 }));
      expect((await rename({ name: 'Fuwa', stage: '2', label })).status).toBe(303);
      expect(f).toHaveBeenCalledTimes(1);
      expect(f.mock.calls[0][1].method).toBe('DELETE');
      expect(String(f.mock.calls[0][0])).toContain('companion_names?name=eq.Fuwa&stage=eq.2');
    }
  });
  it('ICO-15: tên hay ô sai thì 400, không gọi Supabase', async () => {
    const f = mockFetch();
    for (const label of ['a'.repeat(21), 'a\u0000b', 'a\nb', '\u202Eabc', 'a\u200Bb', '\u200D', '\u2066x', '\u061Cx', '\u180Ex', 'a\u034Fb', '\u3164', '\u115F', '\u2800', 'a\u{E0041}'])
      expect((await rename({ name: 'Pip', stage: '1', label })).status, JSON.stringify(label)).toBe(400);
    for (const slot of [{ name: 'Mochi', stage: '1' }, { name: 'Pip', stage: '4' }, { name: 'Pip' }, { name: 'Pip&x=1', stage: '1' }])
      expect((await rename({ ...slot, label: 'Bo' })).status).toBe(400);
    expect((await rename({ name: 'Pip', stage: '1' })).status, 'thiếu label').toBe(400);
    expect(f).not.toHaveBeenCalled();
  });
  it('ICO-15: chưa đăng nhập thì 401, khác trang thì 403, không gọi Supabase; Supabase lỗi thì 502 chung', async () => {
    const c = await adminCookie();
    let f = mockFetch();
    const fields = { action: 'rename_icon', name: 'Pip', stage: '1', label: 'Bo' };
    expect((await handleAdminPost({ request: form(fields), env: FAKE_ENV })).status).toBe(401);
    expect((await handleAdminPost({ request: form(fields, c, { Origin: 'https://evil.example', 'Sec-Fetch-Site': 'cross-site' }), env: FAKE_ENV })).status).toBe(403);
    expect(f).not.toHaveBeenCalled();
    f = mockFetch(() => new Response('secret detail', { status: 500 }));
    const res = await handleAdminPost({ request: form(fields, c), env: FAKE_ENV });
    expect(res.status).toBe(502);
    expect(await res.text()).not.toContain('secret');
  });
});

describe('ICO-16: API trả tên', () => {
  const names = [{ name: 'Aquo', stage: 1, label: 'Bo' }, { name: 'Mochi', stage: 1, label: 'x' }, { name: 'Pip', stage: 9, label: 'x' }, { name: 'Pip', stage: 1, label: 'a'.repeat(21) }, { name: 'Pip', stage: 2, label: 5 }, { name: 'Pip', stage: 3, label: '' }, null];
  it('ICO-16: chỉ dòng hợp lệ', async () => {
    mockFetch((u) => jsonRes(String(u).includes('companion_names') ? names : []));
    const res = await handleIconList(req('/api/companion-icons', { cookie: `kl_family=${await signFamily(FAKE_ENV)}` }), FAKE_ENV);
    expect(await res.json()).toEqual({ icons: [], names: [{ name: 'Aquo', stage: 1, label: 'Bo' }] });
  });
  it('ICO-16: bảng tên lỗi thì vẫn trả icon, names rỗng', async () => {
    mockFetch((u) => (String(u).includes('companion_names') ? new Response('x', { status: 500 }) : jsonRes([{ name: 'Aquo', stage: 1, updated_at: '2026-12-13T08:00:00.000Z' }])));
    const res = await handleIconList(req('/api/companion-icons', { cookie: `kl_family=${await signFamily(FAKE_ENV)}` }), FAKE_ENV);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ icons: [{ name: 'Aquo', stage: 1, v: Date.parse('2026-12-13T08:00:00.000Z') }], names: [] });
  });
  it('ICO-16: không cookie nhà thì 401, không gọi Supabase', async () => {
    const f = mockFetch();
    expect((await handleIconList(req('/api/companion-icons'), FAKE_ENV)).status).toBe(401);
    expect(f).not.toHaveBeenCalled();
  });
});

describe('ICO-17: tên trong game', () => {
  it('ICO-17: nameMap bỏ phần sai, displayName dùng tên đặt rồi tới tên mặc định', async () => {
    const { nameMap, displayName } = await import('../../lib/game/companion-icons.ts');
    const map = nameMap({ names: [{ name: 'Aquo', stage: 2, label: 'Rồng Bự' }, { name: '__proto__', stage: 1, label: 'x' }, { name: 'Pip', stage: 1, label: '\u202Ex' }, 'rác', null] });
    expect(map).toEqual({ 'Aquo/2': 'Rồng Bự' });
    expect(displayName(map, 'Aquo', 2)).toBe('Rồng Bự');
    expect(displayName(map, 'Aquo', 1)).toBe('Aquo');
    expect(displayName(map, 'Pip', 2)).toBe('Voltowl');
    for (const bad of [null, undefined, 'x', {}, { names: 'x' }]) expect(nameMap(bad)).toEqual({});
  });
  it('ICO-17: nút chạm dùng tên nhân vật đang hiện', async () => {
    const Companion = (await import('../../components/Companion.tsx')).default;
    const html = renderToStaticMarkup(createElement(Companion, { character: 'Mebu', stage: 2, onTap: () => {} }));
    expect(html).toContain('aria-label="Tap Leafy for a cheer"');
  });
});
