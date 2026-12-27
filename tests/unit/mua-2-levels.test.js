// MHA-01..07, MHA-09..11: tự lên xuống tầng, tầng 5, thông báo mở khóa (specs/mua-2.md).
import { describe, it, expect, vi, afterEach } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { nextTier, recordMark } from '../../lib/game/tier.ts';
import { scienceLevels, LEVEL_TOPICS, cleanLevels, unlockNotices, loadSeen, saveSeen, MATH_NAMES } from '../../lib/game/levels.ts';
import { TOPICS, buildStation, start, answer, next, current, isDone, toAttempts, help5050, markHint, loadProgress, afterStation } from '../../lib/game/science.ts';
import { TEMPLATES } from '../../lib/game/templates.ts';
import { computeSkills } from '../../lib/game/skills.ts';
import { handleLevels } from '../../lib/server/levels.ts';
import { handleAttempts } from '../../lib/server/progress.ts';
import { signKid } from '../../lib/server/session.ts';
import { FAKE_ENV, KID_ID, OTHER_ID, mockFetch, jsonRes, req } from '../helpers/fake.js';

const T = true, F = false, H = 'hint';
const rep = (n, v) => Array.from({ length: n }, () => v);
afterEach(() => vi.unstubAllGlobals());
const store = () => { const m = new Map(); return { map: m, getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v) }; };

describe('luật đổi tầng', () => {
  it('MHA-01: 8/10 đúng sạch thì lên, dưới 5/10 đúng thì xuống, chưa đủ 10 hay ở giữa thì giữ', () => {
    expect(nextTier(2, [...rep(8, T), F, F], 1, 4)).toBe(3);
    expect(nextTier(2, [...rep(7, T), H, H, H], 1, 4)).toBe(2); // có gợi ý thì không tính là đúng sạch
    expect(nextTier(2, [...rep(4, T), ...rep(6, F)], 1, 4)).toBe(1);
    expect(nextTier(2, [...rep(3, T), H, H, ...rep(5, F)], 1, 4)).toBe(2); // 5 đúng (2 có gợi ý): không xuống
    expect(nextTier(2, rep(9, T), 1, 4)).toBe(2);
    expect(nextTier(2, rep(9, F), 1, 4)).toBe(2);
    expect(nextTier(4, rep(10, T), 1, 4)).toBe(4);
    expect(nextTier(2, rep(10, F), 2, 4)).toBe(2);
    expect(nextTier(2, [...rep(10, F), ...rep(10, T)], 1, 4)).toBe(3); // chỉ xét 10 kết quả gần nhất
  });
  it('MHA-02: recordMark thêm vào lịch sử, đổi tầng thì lịch sử về rỗng, đọc được bản ghi cũ, không sửa đầu vào', () => {
    const s = { tiers: { 'neg.add': 1 }, history: { 'neg.add': [...rep(7, T), F, F] } };
    const up = recordMark(s, 'neg.add', T, 1, 3);
    expect(up.tiers['neg.add']).toBe(2);
    expect(up.history['neg.add']).toEqual([]);
    expect(s.history['neg.add']).toHaveLength(9);
    const same = recordMark({ tiers: {}, history: {} }, 'neg.mix', H, 2, 4);
    expect(same).toEqual({ tiers: { 'neg.mix': 2 }, history: { 'neg.mix': [H] } });
    expect(recordMark({ tiers: { 'neg.add': 9 }, history: { 'neg.add': 'hỏng' } }, 'neg.add', T, 1, 3)).toEqual({ tiers: { 'neg.add': 1 }, history: { 'neg.add': [T] } });
    expect(recordMark({ tiers: {}, history: { x: rep(30, F) } }, 'x', T, 1, 3).history.x).toHaveLength(10);
  });
});

describe('Science: gợi ý và tầng', () => {
  const play = (hintAt) => {
    let s = start(buildStation('life', 3, 5));
    for (let i = 0; !isDone(s); i++) {
      if (i === hintAt) s = markHint(s);
      s = answer(s, current(s).question.answer, 100);
      if (!isDone(s)) s = next(s);
    }
    return toAttempts(s);
  };
  it('MHA-03: câu dùng thẻ Hint gửi hint_used true, câu khác false; 50:50 vẫn tính', () => {
    expect(play(3).map((a) => a.hint_used)).toEqual(rep(10, F).map((_, i) => i === 3));
    expect(play(-1).some((a) => a.hint_used)).toBe(false);
    let s = help5050(start(buildStation('life', 3, 5)));
    s = answer(s, current(s).question.answer, 1);
    expect(toAttempts(s)[0].hint_used).toBe(true);
    expect(markHint(s)).toBe(s); // đã trả lời thì bỏ qua
  });

  const rows = (topic, tier, ok, bad = 0, hint = 0) => [
    ...rep(ok, { skill: `science.${topic}`, tier, correct: true, hint_used: false }),
    ...rep(hint, { skill: `science.${topic}`, tier, correct: true, hint_used: true }),
    ...rep(bad, { skill: `science.${topic}`, tier, correct: false, hint_used: false }),
  ];
  it('MHA-04: top theo 10 câu liền nhau có 8 đúng sạch, level giảm khi 10 câu gần nhất dưới 5 đúng', () => {
    expect(LEVEL_TOPICS.map((t) => t.id)).toEqual([...TOPICS]);
    const none = scienceLevels([]);
    for (const t of TOPICS) expect(none[t]).toEqual({ level: 1, top: 1 });
    expect(scienceLevels(rows('life', 2, 8, 2)).life).toEqual({ level: 3, top: 3 });
    expect(scienceLevels(rows('life', 2, 7, 0, 3)).life).toEqual({ level: 1, top: 1 });
    expect(scienceLevels(rows('life', 2, 9)).life.top).toBe(1);
    expect(scienceLevels(rows('matter', 4, 10)).matter).toEqual({ level: 5, top: 5 });
    expect(scienceLevels(rows('life', 4, 10)).life).toEqual({ level: 4, top: 4 });
    // Mới trước cũ sau: 10 câu tầng 3 gần nhất chỉ đúng 4 thì gợi ý lùi một tầng, tầng đã mở giữ nguyên.
    expect(scienceLevels([...rows('body', 3, 4, 6), ...rows('body', 2, 10)]).body).toEqual({ level: 2, top: 3 });
    // Chơi lại tầng 4 kém đi thì tầng 5 đã mở không bị đóng.
    expect(scienceLevels([...rows('matter', 4, 0, 10), ...rows('matter', 4, 10)]).matter.top).toBe(5);
    // Câu của tầng khác xen giữa không làm đứt chuỗi của tầng.
    const mixed = rows('energy', 2, 10).flatMap((r) => [r, ...rows('energy', 1, 0, 1)]);
    expect(scienceLevels(mixed).energy.top).toBe(3);
  });
  it('MHA-04: dòng hỏng, tầng lạ, chủ đề lạ bị bỏ qua', () => {
    const junk = [null, 1, 'x', {}, { skill: 'science.life', tier: 6, correct: true }, { skill: 'science.life', tier: 2, correct: 'yes' }, { skill: 'science.__proto__', tier: 2, correct: true }, { skill: 'neg.add', tier: 2, correct: true }];
    expect(scienceLevels(junk)).toEqual(scienceLevels([]));
    expect(scienceLevels(null)).toEqual(scienceLevels([]));
  });
  it('MHA-10: sao tầng 5 ở phần tử thứ năm; bản ghi cũ đọc như trước', () => {
    const st = store();
    const key = `kl_science_${KID_ID}`;
    st.setItem(key, JSON.stringify({ matter: { unlocked: 4, stars: [3, 3, 2, 3] }, life: { unlocked: 2, stars: [3, 1, 0] } }));
    const p = loadProgress(st, KID_ID);
    expect(p.matter.stars).toEqual([3, 3, 2, 3]);
    expect(p.life.stars).toEqual([3, 1, 0, 0]);
    const after = afterStation(p, 'matter', 5, { correct: 9, stars: 2 });
    expect(after.matter).toEqual({ unlocked: 4, stars: [3, 3, 2, 3, 2] });
    st.setItem(key, JSON.stringify(after));
    expect(loadProgress(st, KID_ID).matter.stars).toEqual([3, 3, 2, 3, 2]);
    expect(loadProgress(st, KID_ID).life.stars).toHaveLength(4);
  });
});

describe('GET /api/levels', () => {
  const get = async (env = FAKE_ENV, cookie, path = '/api/levels') => handleLevels(req(path, { cookie }), env);
  const kid = async () => `kl_kid=${await signKid(FAKE_ENV, KID_ID)}`;
  it('MHA-05: 401, 503, 502', async () => {
    const f = mockFetch();
    expect((await get()).status).toBe(401);
    expect((await get({ ...FAKE_ENV, SUPABASE_URL: '' }, await kid())).status).toBe(503);
    expect(f).not.toHaveBeenCalled();
    mockFetch(() => new Response('lỗi có sb_secret_fake', { status: 500 }));
    const res = await get(FAKE_ENV, await kid());
    expect(res.status).toBe(502);
    expect(await res.text()).not.toContain('sb_secret');
  });
  it('MHA-05: đọc đúng bé trong cookie, đúng cột, chỉ GET, chỉ trả số tầng', async () => {
    const f = mockFetch(() => jsonRes(rep(10, { skill: 'science.life', tier: 2, correct: true, hint_used: false })));
    const res = await get(FAKE_ENV, await kid(), `/api/levels?profile_id=${OTHER_ID}`);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(Object.keys(body)).toEqual(['science']);
    expect(body.science.life).toEqual({ level: 3, top: 3 });
    expect(f).toHaveBeenCalledTimes(1);
    const [url, init] = f.mock.calls[0];
    expect(String(url)).toContain(`profile_id=eq.${KID_ID}`);
    expect(String(url)).not.toContain(OTHER_ID);
    expect(String(url)).toContain('select=skill,tier,correct,hint_used');
    expect(String(url)).toContain('game=eq.science');
    expect(String(url)).toContain('order=created_at.desc,id.desc');
    expect(String(url)).toContain('limit=1000');
    expect(init?.method ?? 'GET').toBe('GET');
  });
});

describe('thông báo ở sảnh', () => {
  const lv = (o) => cleanLevels({ science: o });
  it('MHA-07: báo tầng mới, tầng cao trước, tối đa 3; đã báo thì thôi; chữ và liên kết đúng', () => {
    const l = lv({ life: { level: 3, top: 3 }, matter: { level: 5, top: 5 }, body: { level: 4, top: 4 }, energy: { level: 4, top: 4 } });
    const n = unlockNotices(l, {}, {});
    expect(n.map((x) => x.text)).toEqual(['Mở khóa tầng 5 (Chuyên gia): Vật chất', 'Mở khóa tầng 4: Cơ thể người', 'Mở khóa tầng 4: Năng lượng']);
    expect(n[0].href).toBe('/science?topic=matter&tier=5');
    const seen = { matter: 5, body: 4, energy: 4 };
    expect(unlockNotices(l, {}, seen).map((x) => x.text)).toEqual(['Mở khóa tầng 3: Sự sống']);
    expect(unlockNotices(l, {}, { ...seen, life: 3 })).toEqual([]);
  });
  it('MHA-07: dạng toán báo khi tầng tăng so với lần đã nhớ; lần đầu không báo', () => {
    expect(unlockNotices(null, { 'neg.mix': 3 }, {})).toEqual([]);
    const n = unlockNotices(null, { 'neg.mix': 3 }, { 'neg.mix': 2 });
    expect(n).toEqual([{ key: 'neg.mix', tier: 3, text: 'Mở khóa tầng 3: Số âm', href: '/math?skill=neg.mix' }]);
    expect(Object.keys(MATH_NAMES).sort()).toEqual([...TEMPLATES].sort());
  });
  it('MHA-07: kl_levels_<mã hồ sơ> chỉ giữ mã chủ đề và số tầng 1–5; dữ liệu hỏng thì rỗng', () => {
    const st = store();
    saveSeen(st, KID_ID, { life: 3, 'neg.mix': 2, 'tên bé': 1, matter: 99 });
    expect([...st.map.keys()]).toEqual([`kl_levels_${KID_ID}`]);
    expect(loadSeen(st, KID_ID)).toEqual({ life: 3, 'neg.mix': 2 });
    st.setItem(`kl_levels_${KID_ID}`, '{hỏng');
    expect(loadSeen(st, KID_ID)).toEqual({});
    expect(() => loadSeen({ getItem() { throw new Error('x'); } }, KID_ID)).not.toThrow();
  });
  it('MHA-07: cleanLevels không tin dữ liệu lạ', () => {
    expect(cleanLevels(null)).toBeNull();
    expect(cleanLevels({ science: 'x' })).toBeNull();
    expect(cleanLevels({ science: { life: { level: 9, top: 'a' } } }).life).toEqual({ level: 1, top: 1 });
  });
});

describe('tầng 5 trên máy chủ và ở admin', () => {
  const att = (tier) => ({ game: 'science', skill: 'science.matter', template: 'science.q', tier, params: { q: 1, pick: 0, ok: 1 }, answer: '0', correct: true, time_ms: 10 });
  it('MHA-11: API nhận tier 5, từ chối 6', async () => {
    const cookie = `kl_kid=${await signKid(FAKE_ENV, KID_ID)}`;
    const post = (tier) => handleAttempts(req('/api/attempts', { method: 'POST', body: { attempts: [att(tier)] }, cookie }), FAKE_ENV);
    const f = mockFetch(() => new Response(null, { status: 201 }));
    expect((await post(5)).status).toBe(200);
    expect(JSON.parse(f.mock.calls[0][1].body)[0].tier).toBe(5);
    expect((await post(6)).status).toBe(400);
  });
  it('MHA-11: migration 0010 chỉ nới ràng buộc tier thành 1–5', () => {
    const dir = new URL('../../supabase/migrations/', import.meta.url);
    expect(readdirSync(dir).sort().slice(9)).toEqual(['0010_tier_five.sql', '0011_save_all.sql', '0012_battle_subjects.sql', '0013_adventure_map.sql', '0014_homes.sql', '0015_open_signup.sql', '0016_companion_names.sql', '0017_duel.sql', '0018_access_log.sql', '0019_kid_levels.sql']); // Sửa 12/2026: DAU-11 thêm 0017; GGL-24 thêm 0015, SAV-01 thêm 0011, BTL-28 thêm 0012, MAP-11 thêm 0013
    const sql = readFileSync(new URL('0010_tier_five.sql', dir), 'utf8').replace(/--.*$/gm, '').split(';').map((x) => x.replace(/\s+/g, ' ').trim()).filter(Boolean);
    expect(sql).toEqual([
      'alter table public.kid_attempts drop constraint if exists kid_attempts_tier_check',
      'alter table public.kid_attempts add constraint kid_attempts_tier_check check (tier between 1 and 5)',
    ]);
  });
  it('MHA-11: bảng kỹ năng tính tầng 5 và admin ghi "Tầng 5 (Chuyên gia)"', async () => {
    const now = new Date('2026-12-20T03:00:00Z');
    const r = rep(5, { game: 'science', tier: 5, correct: true, created_at: '2026-12-19T03:00:00Z' });
    expect(computeSkills(r, now).axes.find((a) => a.game === 'science').topTier).toBe(5);
    expect(readFileSync(new URL('../../lib/server/admin.ts', import.meta.url), 'utf8')).toContain('Tầng 5 (Chuyên gia)');
  });
});
