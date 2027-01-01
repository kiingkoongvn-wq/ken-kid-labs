// LVL-01..06, LVL-10, LVL-12 (specs/level.md): lớp 1–9 và level riêng từng trò. Supabase luôn được giả lập.
import { describe, it, expect } from 'vitest';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { FAKE_ENV, ORIGIN, KID_ID, OTHER_ID, mockFetch, jsonRes, req, cookieFrom } from '../helpers/fake.js';
import { handleAdminGet, handleAdminPost } from '../../lib/server/admin.ts';
import { handleFamilyPageGet, handleFamilyPagePost } from '../../lib/server/family-page.ts';
import { handleMe, handleProfiles, signFamily, signKid } from '../../lib/server/profiles.ts';
import { handleAttempts } from '../../lib/server/progress.ts';
import { handleSavePut } from '../../lib/server/save.ts';
import { signHome } from '../../lib/server/session.ts';
import { homeTag } from '../../lib/server/homes.ts';
import { hashPin } from '../../lib/server/pin.ts';
import { LEVEL_GAMES, cleanKidLevels, mathGrade, mapGrade } from '../../lib/game/kid-levels.ts';
import { TEMPLATES, TEMPLATE_INFO, generate, tierRange } from '../../lib/game/templates.ts';
import { MATH_SKILLS } from '../../lib/game/elementary.ts';
import { planSession, gradeOf, dueFor, insertRetry, skipItem } from '../../lib/game/plan.ts';
import { STAGES, currentStage, isOpen } from '../../lib/game/adventure.ts';

const get = (path, cookie) => new Request(`${ORIGIN}${path}`, { headers: cookie ? { Cookie: cookie } : {} });
const post = (path, fields, cookie) =>
  new Request(`${ORIGIN}${path}`, { method: 'POST', headers: { Origin: ORIGIN, 'Content-Type': 'application/x-www-form-urlencoded', ...(cookie ? { Cookie: cookie } : {}) }, body: new URLSearchParams(fields).toString() });
const KID = { id: KID_ID, display_name: 'Ken', grade: 3, color: 'mint', failed_attempts: 0, locked_until: null, home: 1, levels: { math: 6, science: 2, la: 9 } };

// Hai trang quản lý cùng form: chạy chung một bộ test.
async function admin() {
  mockFetch();
  const res = await handleAdminPost({ request: post('/admin', { action: 'login', password: 'test-password-123' }), env: FAKE_ENV });
  const cookie = cookieFrom(res, 'kl_admin');
  return { path: '/admin', cookie, env: FAKE_ENV, get: handleAdminGet, post: handleAdminPost, db: (reply) => mockFetch(reply) };
}
const G_ENV = { ...FAKE_ENV, GOOGLE_CLIENT_ID: 'fake.apps.googleusercontent.com', GOOGLE_CLIENT_SECRET: 'fake-google-secret', GOOGLE_HOMES: '1: me@gmail.com' };
async function family() {
  const pin_hash = await hashPin('246810');
  const home = { pin_hash, failed_attempts: 0, locked_until: null };
  const db = (reply) => mockFetch((url, init) => (url.includes('kid_homes') ? jsonRes(init.method === 'PATCH' ? [{ pin_hash }] : [home]) : reply(url, init)));
  db(() => jsonRes([]));
  const signed = `kl_home=${await signHome(G_ENV, 1, await homeTag(G_ENV.SESSION_SECRET, 1, 'me@gmail.com'))}`;
  const res = await handleFamilyPagePost({ request: post('/bo-me', { action: 'unlock', pin: '246810' }, signed), env: G_ENV });
  return { path: '/bo-me', cookie: `${signed}; ${cookieFrom(res, 'kl_parent')}`, env: G_ENV, get: handleFamilyPageGet, post: handleFamilyPagePost, db };
}
const PAGES = [['/admin', admin], ['/bo-me', family]];
const writes = (f, method) => f.mock.calls.filter(([u, i]) => u.includes('kid_profiles') && i?.method === method);
const NEW = { action: 'create', name: 'Út', grade: '3', color: 'pink', pin: '2468' };

describe('LVL-01: migration 0019', () => {
  it('LVL-01: chỉ nới lớp và thêm cột levels; không đụng dữ liệu, quyền hay RLS', () => {
    const dir = new URL('../../supabase/migrations/', import.meta.url);
    const files = readdirSync(dir).sort();
    expect(files[files.indexOf('0019_kid_levels.sql') - 1]).toMatch(/^0018_/);
    const sql = readFileSync(new URL('0019_kid_levels.sql', dir), 'utf8').replace(/--.*$/gm, '').toLowerCase().replace(/\s+/g, ' ');
    expect(sql).toContain('check (grade between 1 and 9)');
    expect(sql).toMatch(/add column (if not exists )?levels jsonb not null default '{}'::jsonb/);
    expect(sql).toContain("jsonb_typeof(levels) = 'object'");
    expect(sql).toMatch(/octet_length\(levels::text\) <= 300/);
    expect(sql).not.toMatch(/\b(update|delete|insert|grant|revoke|policy|truncate|create)\b|drop (table|column)|disable/);
    for (const s of sql.split(';').map((x) => x.trim()).filter(Boolean)) expect(s).toMatch(/^alter table public\.kid_profiles /);
  });
});

describe.each(PAGES)('%s', (_, open) => {
  it('LVL-02: form tạo hồ sơ có lớp 1–9 và level của từng trò, mặc định Tự động', async () => {
    const p = await open();
    p.db(() => jsonRes([]));
    const html = await (await p.get({ request: get(p.path, p.cookie), env: p.env })).text();
    const form = html.match(/<form[^>]*>(?:(?!<\/form>).)*name="color".*?<\/form>/s)[0];
    const grade = form.match(/<select name="grade" required>.*?<\/select>/s)[0];
    expect(grade).toContain('<option value="">Chọn lớp</option>');
    expect([...grade.matchAll(/value="(\d+)"/g)].map((m) => Number(m[1]))).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    for (const g of LEVEL_GAMES) {
      const s = form.match(new RegExp(`<select name="level_${g.id}">.*?</select>`, 's'))[0];
      expect([...s.matchAll(/value="(\d*)"/g)].map((m) => m[1])).toEqual(['', ...g.options.map(([n]) => String(n))]);
      expect(s).not.toContain('selected');
    }
  });
  it('LVL-02: lớp 3 mà toán lớp 6 thì ghi đúng hai số; trò để Tự động không được ghi', async () => {
    const p = await open();
    const f = p.db((_u, i) => (i.method === 'POST' ? new Response(null, { status: 201 }) : jsonRes([])));
    const res = await p.post({ request: post(p.path, { ...NEW, level_math: '6', level_science: '1', level_logic: '' }, p.cookie), env: p.env });
    expect(res.status).toBe(303);
    expect(JSON.parse(writes(f, 'POST')[0][1].body)).toMatchObject({ grade: 3, levels: { math: 6, science: 1 } });
    expect(Object.keys(JSON.parse(writes(f, 'POST')[0][1].body).levels)).toEqual(['math', 'science']);
  });
  it('LVL-02: lớp hay level lạ thì 400 và không ghi gì', async () => {
    const p = await open();
    const f = p.db(() => jsonRes([]));
    for (const bad of [{ grade: '0' }, { grade: '10' }, { grade: '3.5' }, { grade: '' }, { level_math: '0' }, { level_math: '10' }, { level_battle: '3' }, { level_science: '5' }, { level_reading: 'B1' }, { level_code: '1 ' }, { level_memory: '4' }]) {
      const res = await p.post({ request: post(p.path, { ...NEW, ...bad }, p.cookie), env: p.env });
      expect(res.status, JSON.stringify(bad)).toBe(400);
    }
    expect(writes(f, 'POST')).toEqual([]);
  });
  it('LVL-03: thẻ của bé hiện level đã đặt, form sửa chọn sẵn đúng giá trị', async () => {
    const p = await open();
    const f = p.db(() => jsonRes([KID]));
    const html = await (await p.get({ request: get(p.path, p.cookie), env: p.env })).text();
    expect(f.mock.calls.map(([u]) => u).find((u) => u.includes('kid_profiles'))).toMatch(/select=[^&]*\blevels\b/);
    const card = html.match(/<article.*?<\/article>/s)[0];
    expect(card).toContain('Toán: Lớp 6 (小6)');
    expect(card).toContain('Science Quiz: Medium');
    expect(card).not.toMatch(/\bla\b: /);
    const edit = card.match(/<form(?:(?!<\/form>).)*value="edit".*?<\/form>/s)[0];
    expect(edit).toMatch(/<option value="3" selected>[^<]*lớp 3/i);
    expect(edit.match(/<select name="level_math">.*?<\/select>/s)[0]).toContain('<option value="6" selected>');
    expect(edit.match(/<select name="level_reading">.*?<\/select>/s)[0]).not.toContain('selected');
  });
  it('LVL-03: sửa được lớp và level, chọn lại Tự động thì bỏ; form thiếu phần level thì giữ nguyên', async () => {
    const p = await open();
    const f = p.db((_u, i) => jsonRes(i.method === 'PATCH' ? [{ id: KID_ID }] : [KID]));
    const edit = { action: 'edit', id: KID_ID, name: 'Ken', grade: '4' };
    const all = Object.fromEntries(LEVEL_GAMES.map((g) => [`level_${g.id}`, '']));
    expect((await p.post({ request: post(p.path, { ...edit, ...all, level_battle: '5' }, p.cookie), env: p.env })).status).toBe(303);
    expect((await p.post({ request: post(p.path, { ...edit, ...all }, p.cookie), env: p.env })).status).toBe(303);
    expect((await p.post({ request: post(p.path, edit, p.cookie), env: p.env })).status).toBe(303);
    const bodies = writes(f, 'PATCH').map(([, i]) => JSON.parse(i.body));
    expect(bodies).toEqual([{ display_name: 'Ken', grade: 4, levels: { battle: 5 } }, { display_name: 'Ken', grade: 4, levels: {} }, { display_name: 'Ken', grade: 4 }]);
    expect((await p.post({ request: post(p.path, { ...edit, level_math: '12' }, p.cookie), env: p.env })).status).toBe(400);
    expect(writes(f, 'PATCH')).toHaveLength(3);
  });
  it('LVL-12: chưa đăng nhập hay chưa mở khóa thì không ghi gì; hồ sơ không trúng dòng nào thì không báo là đã lưu', async () => {
    const p = await open();
    const f = p.db((_u, i) => jsonRes(i.method === 'PATCH' ? [] : [KID]));
    const edit = { action: 'edit', id: OTHER_ID, name: 'Hack', grade: '4', level_math: '1' };
    expect((await p.post({ request: post(p.path, edit), env: p.env })).status).toBe(401);
    expect(writes(f, 'PATCH')).toEqual([]);
    expect((await p.post({ request: post(p.path, edit, p.cookie), env: p.env })).status).toBe(404);
  });
  it('LVL-12: form gửi từ trang khác thì 403, không ghi gì', async () => {
    const p = await open();
    const f = p.db(() => jsonRes([KID]));
    const request = post(p.path, { action: 'edit', id: KID_ID, name: 'Ken', grade: '4' }, p.cookie);
    request.headers.set('Origin', 'https://evil.example');
    expect((await p.post({ request, env: p.env })).status).toBe(403);
    expect(writes(f, 'PATCH')).toEqual([]);
  });
  it('LVL-03: biệt danh lạ trong form sửa được escape', async () => {
    const p = await open();
    p.db(() => jsonRes([{ ...KID, display_name: '"><script>x</script>' }]));
    const html = await (await p.get({ request: get(p.path, p.cookie), env: p.env })).text();
    expect(html).not.toContain('<script>x');
    expect(html).toContain('value="&quot;&gt;&lt;script&gt;x');
  });
});

describe('LVL-04: level gửi cho trò chơi', () => {
  const me = async (row) => {
    mockFetch(() => jsonRes([row]));
    return (await handleMe(req('/api/me', { cookie: `kl_kid=${await signKid(FAKE_ENV, KID_ID)}` }), FAKE_ENV)).json();
  };
  it('LVL-04: /api/me chỉ trả level hợp lệ; chưa đặt thì như cũ', async () => {
    expect(await me(KID)).toEqual({ id: KID_ID, name: 'Ken', grade: 3, color: 'mint', levels: { math: 6, science: 2 } });
    for (const levels of [undefined, null, {}, [], 'x', { math: 99 }, { math: '6' }]) expect(await me({ ...KID, levels })).toEqual({ id: KID_ID, name: 'Ken', grade: 3, color: 'mint' });
  });
  it('LVL-04: /api/profiles không trả level', async () => {
    const f = mockFetch(() => jsonRes([KID]));
    const data = await (await handleProfiles(req('/api/profiles', { cookie: `kl_family=${await signFamily(FAKE_ENV)}` }), FAKE_ENV)).json();
    expect(data.profiles).toEqual([{ id: KID_ID, name: 'Ken', grade: 3, color: 'mint' }]);
    expect(f.mock.calls[0][0]).not.toContain('levels');
  });
  it('LVL-04: cleanKidLevels bỏ trò lạ và khóa của prototype', () => {
    expect(cleanKidLevels(JSON.parse('{"__proto__":{"math":1},"constructor":1,"daily":1,"code":4,"logic":2.5}'))).toEqual({ code: 4 });
  });
  it('LVL-12: bé gửi kèm levels, grade thì không có gì ghi vào hồ sơ', async () => {
    const f = mockFetch(() => jsonRes([]));
    const cookie = `kl_kid=${await signKid(FAKE_ENV, KID_ID)}`;
    const extra = { levels: { math: 1 }, grade: 1 };
    const send = (path, method, body) => new Request(`${ORIGIN}${path}`, { method, headers: { Origin: ORIGIN, 'Content-Type': 'application/json', Cookie: cookie }, body: JSON.stringify(body) });
    await handleAttempts(send('/api/attempts', 'POST', { ...extra, attempts: [{ game: 'math', skill: 'g3_add', template: 'g3_add', tier: 1, params: {}, step: null, answer: '5', correct: true, error_code: null, time_ms: 10, hint_used: false, ...extra }] }), FAKE_ENV);
    await handleSavePut(send('/api/save', 'PUT', { ...extra, rev: 0, data: extra }), FAKE_ENV);
    const written = f.mock.calls.filter(([, i]) => i?.method && i.method !== 'GET');
    expect(written.some(([u]) => u.includes('kid_attempts'))).toBe(true);
    for (const [url, i] of written) { expect(url).not.toContain('kid_profiles'); expect(String(i.body)).not.toMatch(/"(levels|grade)"/); }
  });
  it('LVL-12: không route nào của bé ghi hồ sơ hay levels', () => {
    const dir = new URL('../../lib/server/', import.meta.url);
    for (const f of readdirSync(dir).filter((x) => !['admin.ts', 'family-page.ts', 'profiles.ts'].includes(x))) expect(readFileSync(new URL(f, dir), 'utf8'), f).not.toMatch(/kid_profiles[^\n]*(PATCH|POST)/);
    expect(readFileSync(new URL('profiles.ts', dir), 'utf8')).not.toMatch(/JSON\.stringify\([^)]*levels/);
  });
});

describe('LVL-05, LVL-06: dạng bài và buổi học theo level', () => {
  const ELEMENTARY = [1, 2, 3, 4, 5, 6].flatMap((g) => MATH_SKILLS[g]);
  it('LVL-05: dạng tiểu học nằm cuối TEMPLATES, có tên, đề 4 lựa chọn, tái tạo được', () => {
    expect(TEMPLATES.slice(21)).toEqual(ELEMENTARY);
    for (const t of ELEMENTARY) {
      expect(tierRange(t)).toEqual([1, 3]);
      expect(TEMPLATE_INFO[t].en).toMatch(/^[A-Z][\x20-\x7e]+$/);
      expect(TEMPLATE_INFO[t].ja).toMatch(/[\u3040-\u30ff\u4e00-\u9fff□]/);
      for (const tier of [1, 2, 3]) {
        const p = generate(t, tier, 42);
        expect(p).toEqual(generate(t, tier, 42));
        expect(p).toMatchObject({ kind: 'choice', template: t, tier, params: {} });
        expect(p.choices).toHaveLength(4);
        expect(p.steps.length).toBeGreaterThan(0);
        expect(p.steps.join(' ')).toContain(p.choices[p.answer].replace(/ .*$/, ''));
      }
    }
  });
  it('LVL-05: đề của dạng cũ không đổi', () => {
    // Tính bằng code trước khi thêm dạng tiểu học: mọi tầng của 21 dạng, seed 1–50.
    const h = createHash('sha256');
    for (const t of TEMPLATES.slice(0, 21)) for (let tier = tierRange(t)[0]; tier <= tierRange(t)[1]; tier++) for (let s = 1; s <= 50; s++) h.update(JSON.stringify(generate(t, tier, s)));
    expect(h.digest('hex')).toBe('dbb550b6bc088c8f460e51152df6591ac2ed126565ff9517c03b950fdb3d4c37');
  });
  const plan = (over) => planSession({ due: [], learned: [], tiers: {}, seed: 5, ...over });
  const used = (items) => [...new Set(items.map((x) => x.template))];
  it('LVL-06: lớp 1–6 chỉ có dạng của đúng lớp đó, kể cả khi đã học hết', () => {
    for (const grade of [1, 2, 3, 4, 5, 6]) {
      let learned = [];
      for (let i = 0; i < MATH_SKILLS[grade].length + 3; i++) {
        const t = used(plan({ grade, learned, seed: i + 1 }));
        for (const x of t) expect(gradeOf(x)).toBe(grade);
        if (i < MATH_SKILLS[grade].length) expect(t[0]).toBe(MATH_SKILLS[grade][i]);
        learned = [...new Set([...learned, ...t])];
      }
    }
  });
  it('LVL-06: lớp 7–9 học dạng của lớp mình trước rồi tới lớp dưới, không có dạng lớp trên', () => {
    const order = (grade) => { const learned = []; for (let i = 0; i < 30; i++) { const [t] = used(plan({ grade, learned })); if (learned.includes(t)) break; learned.push(t); } return learned.map(gradeOf); };
    expect(order(7)).toEqual(Array(15).fill(7));
    expect(order(8)).toEqual([8, 8, ...Array(15).fill(7)]);
    expect(order(9)).toEqual([9, 9, 9, 9, 8, 8, ...Array(15).fill(7)]);
  });
  it('LVL-06: bài ôn của lớp cao hơn level không hiện, bài ôn của lớp thấp hơn vẫn hiện', () => {
    expect(used(plan({ grade: 3, due: ['neg.add', 'g4_area', 'g2_times'] }))).toEqual([MATH_SKILLS[3][0], 'g2_times']);
    expect(used(plan({ grade: 7, due: ['sqrt.basic', 'neg.sub', 'g6_ratio'] }))).toEqual(['neg.add', 'neg.sub', 'g6_ratio']);
  });
  it('LVL-06: buổi tiểu học không lặp câu, kể cả 例題, bài làm lại và bài thay khi Skip', () => {
    const again = [];
    for (const t of ELEMENTARY)
      for (const tier of [1, 2, 3])
        for (let seed = 1; seed <= 25; seed++) {
          const items = planSession({ due: [], learned: [], tiers: { [t]: tier }, seed, focus: t, grade: Number(t[1]) });
          for (const xs of [items, insertRetry(items, 1), skipItem(items, 2)]) {
            const prompts = xs.map((x) => generate(x.template, x.tier, x.seed).prompt);
            if (new Set(prompts).size < prompts.length) again.push(`${t} ${tier} ${seed}`);
          }
        }
    expect(again).toEqual([]);
  });
  it('LVL-06: bài ôn sảnh đếm đúng bằng bài buổi học cho ôn', () => {
    const due = ['sqrt.basic', 'neg.sub', 'g4_area', 'g2_times'];
    expect(dueFor(due, 3)).toEqual(['g2_times']);
    expect(dueFor(due, 7)).toEqual(['neg.sub', 'g4_area', 'g2_times']);
    expect(dueFor(due, null)).toEqual(due);
  });
  it('LVL-05: 時間 của 小2 không cần nhân số tròn chục', () => {
    for (const tier of [1, 2, 3]) for (let s = 1; s <= 200; s++) { const p = generate('g2_time', tier, s); expect(p.steps.join(' ')).not.toContain('×'); expect(p.prompt).not.toMatch(/[3-9] hours/); }
  });
  it('LVL-06: chưa đặt level: lớp 1–6 theo lớp của bé, lớp 7–9 như trước', () => {
    expect([1, 6, 7, 9].map((grade) => mathGrade({ grade }))).toEqual([1, 6, null, null]);
    expect(mathGrade({ grade: 3, levels: { math: 6 } })).toBe(6);
    expect(mathGrade({ grade: 9, levels: { math: 2 } })).toBe(2);
    expect(plan({ grade: null, due: ['neg.add'] })).toEqual(plan({ due: ['neg.add'] }));
    expect(used(plan({ grade: null, due: ['neg.add'] }))).toEqual(['sqrt.basic', 'neg.add']);
  });
});

describe('LVL-10: vùng bắt đầu của bản đồ', () => {
  const none = Array(STAGES).fill(0);
  const firsts = (p, stars = none) => [1, 12, 23, 34, 45].map((n) => isOpen(stars, n, mapGrade(p)));
  it('LVL-10: vùng của level và các vùng thấp hơn mở sẵn; bé lớp 1–3 bắt đầu ở 小4', () => {
    for (const grade of [1, 2, 3, 4]) expect(firsts({ grade })).toEqual([true, false, false, false, false]);
    expect(firsts({ grade: 3, levels: { battle: 6 } })).toEqual([true, true, true, false, false]);
    expect(firsts({ grade: 9, levels: { battle: 4 } })).toEqual([true, false, false, false, false]);
    expect(firsts({ grade: 4, levels: { battle: 4 } }, none.map((_, i) => (i === 10 ? 2 : 0)))).toEqual([true, true, false, false, false]);
  });
  it('LVL-10: bản đồ mở ở vùng của level đã đặt; chưa đặt thì như trước', () => {
    expect(currentStage(none, 6, 6)).toBe(23);
    expect(currentStage(none.map((_, i) => (i === 22 ? 3 : 0)), 6, 6)).toBe(24);
    expect(currentStage(none.map((_, i) => (i === 33 ? 2 : 0)), 7, 4)).toBe(1);
    expect(currentStage(none, 6)).toBe(1);
  });
});
