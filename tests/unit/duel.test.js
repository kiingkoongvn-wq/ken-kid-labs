// specs/duel.md: đấu 2 người.
import { describe, it, expect, afterEach, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { replay, bookOf, winCounts, aliasOf, isRanked, COUNTDOWN_MS, REVEAL_MS, ABSENT_MS, ACCEPT_MS, CLOSE_MS } from '../../lib/game/duel.ts';
import { handleDuel } from '../../lib/server/duel.ts';
import { signFamily, signKid } from '../../lib/server/session.ts';
import { FAKE_ENV, KID_ID, OTHER_ID, mockFetch, jsonRes, req } from '../helpers/fake.js';

const ENV = FAKE_ENV;
const THIRD = '33333333-2222-4333-8444-555555555555';
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const book = bookOf('math', 7, 1, 1);
const right = (side, round) => book[side].questions[round].answer;
const wrong = (side, round) => (right(side, round) + 1) % book[side].questions[round].choices.length;

describe('luật đấu 2 người', () => {
  it('DAU-01: một bé đúng thì bé kia mất máu, nhanh hơn thì đau hơn; cả hai sai hay bỏ thì không ai mất', () => {
    const fast = replay(book, [{ round: 0, side: 'host', pick: right('host', 0), at: 0 }, { round: 0, side: 'guest', pick: wrong('guest', 0), at: 5000 }], 5000);
    expect(fast.hp).toEqual({ host: 100, guest: 84 });
    const slow = replay(book, [{ round: 0, side: 'host', pick: right('host', 0), at: 15000 }], 15000 + CLOSE_MS);
    expect(slow.hp).toEqual({ host: 100, guest: 92 });
    expect(replay(book, [], 15000 + CLOSE_MS).hp).toEqual({ host: 100, guest: 100 });
  });
  it('DAU-01: cả hai đúng thì bé nhanh hơn ra đòn, bé kia đỡ chỉ mất 2', () => {
    const s = replay(book, [{ round: 0, side: 'guest', pick: right('guest', 0), at: 1000 }, { round: 0, side: 'host', pick: right('host', 0), at: 4000 }], 4000);
    expect(s.hp).toEqual({ host: 98, guest: 100 });
    expect(s.last.host).toMatchObject({ correct: true, blocked: true, taken: 2 });
  });
  it('DAU-01, DAU-02: ba câu đúng liền là tuyệt chiêu; chuyển câu sau 3,5 giây; hết máu hay hết 15 câu thì có người thắng', () => {
    const answers = [];
    let start = 0;
    let s;
    for (let round = 0; round < 15; round++) {
      answers.push({ round, side: 'host', pick: right('host', round), at: start }, { round, side: 'guest', pick: wrong('guest', round), at: start });
      s = replay(book, answers, start);
      if (round === 2) expect(s.last.host.special).toBe(true);
      if (s.phase === 'over') break;
      expect(s).toMatchObject({ phase: 'reveal', round, left: REVEAL_MS });
      start += REVEAL_MS;
    }
    expect(s).toMatchObject({ phase: 'over', winner: 'host', hp: { host: 100, guest: 0 } });
    expect(replay(book, [], 15 * (15000 + CLOSE_MS + REVEAL_MS))).toMatchObject({ phase: 'over', round: 14, winner: 'draw' });
  });
  it('DAU-01, DAU-04: khác mức thì hai bé vẫn chung đồng hồ, lấy câu dài hơn', () => {
    const b = bookOf('science', 7, 1, 3);
    const a = [{ round: 0, side: 'host', pick: b.host.questions[0].answer, at: 25000 }];
    expect(replay(b, a, 25000)).toMatchObject({ phase: 'ask', left: 5000, answered: { host: true } });
    expect(replay(b, a, 30000 + CLOSE_MS).hp.guest).toBeLessThan(100);
  });
  it('DAU-04: trả lời trễ một chút vẫn tính; câu thiếu trả lời chưa đóng ngay khi hết giờ', () => {
    const a = [{ round: 0, side: 'host', pick: right('host', 0), at: 15000 + 300 }];
    expect(replay(book, a, 15400)).toMatchObject({ phase: 'ask', left: 0, late: 400, answered: { host: true } });
    expect(replay(book, a, 15000 + CLOSE_MS).hp.guest).toBeLessThan(100);
    const late = [{ ...a[0], at: 15000 + ACCEPT_MS + 1 }];
    expect(replay(book, late, 15000 + CLOSE_MS).hp.guest).toBe(100);
  });
  it('DAU-09: chỉ trận mà cả hai trả lời ít nhất 3 câu mới được xếp hạng', () => {
    const three = (side) => [0, 1, 2].map((round) => ({ round, side, pick: 0, at: 0 }));
    expect(isRanked([...three('host'), ...three('guest')])).toBe(true);
    expect(isRanked(three('host'))).toBe(false);
  });
  it('DAU-02: trước giờ bắt đầu là đếm ngược', () => {
    expect(replay(book, [], -1000)).toMatchObject({ phase: 'countdown', left: 1000 });
  });
  it('DAU-09: thắng cùng một bạn chỉ tính 3 lần mỗi ngày; hòa không tính', () => {
    const row = (winner, day = '27') => ({ profile_id: KID_ID, guest_id: OTHER_ID, winner, ended_at: `2026-12-${day}T00:00:00Z` });
    const wins = winCounts([...Array(5).fill(row('host')), row('host', '28'), row('guest'), row('draw')]);
    expect([wins.get(KID_ID), wins.get(OTHER_ID)]).toEqual([4, 1]);
  });
});

// Supabase giả: hai bảng trong bộ nhớ, hiểu đúng những bộ lọc mà lib/server/duel.ts dùng.
function fakeDb(homes = { [KID_ID]: 1, [OTHER_ID]: 101, [THIRD]: 1 }) {
  const db = { duel_rooms: [], duel_answers: [], kid_profiles: Object.entries(homes).map(([id, home], i) => ({ id, home, display_name: `Bé ${i + 1}` })) };
  const match = (row, params) =>
    [...params].every(([k, v]) => {
      if (['select', 'order', 'limit', 'on_conflict'].includes(k)) return true;
      const have = row[k] ?? null;
      if (v === 'is.true') return have === true;
      if (v === 'is.null') return have === null;
      if (v === 'not.is.null') return have !== null;
      if (v.startsWith('in.(')) return v.slice(4, -1).split(',').includes(have);
      if (v.startsWith('neq.')) return String(have) !== v.slice(4);
      if (v.startsWith('gt.')) return String(have) > v.slice(3);
      return String(have) === v.slice(3);
    });
  mockFetch((url, init) => {
    const u = new URL(url);
    const table = db[u.pathname.split('/').pop()];
    const found = table.filter((r) => match(r, u.searchParams));
    const body = init.body ? JSON.parse(init.body) : null;
    if (init.method === 'POST') {
      table.push({ guest_id: null, winner: null, start_at: null, guest_seen: null, ...body });
      return new Response(null, { status: 201 });
    }
    if (init.method === 'DELETE') {
      for (const r of found) table.splice(table.indexOf(r), 1);
      return new Response(null, { status: 204 });
    }
    if (init.method === 'PATCH') {
      for (const r of found) Object.assign(r, body);
      return init.headers.Prefer === 'return=representation' ? jsonRes(found) : new Response(null, { status: 204 });
    }
    return jsonRes(found);
  });
  return db;
}
const as = async (id) => `kl_family=${await signFamily(ENV)}; kl_kid=${await signKid(ENV, id)}`;
const get = async (id, room) => {
  const res = await handleDuel(req(`/api/duel${room ? `?room=${room}` : ''}`, { cookie: await as(id) }), ENV);
  return { status: res.status, ...(await res.json()) };
};
const post = async (id, body, headers) => {
  const res = await handleDuel(req('/api/duel', { method: 'POST', body, cookie: await as(id), headers }), ENV);
  return { status: res.status, ...(await res.json()) };
};
const create = { action: 'create', subject: 'math', level: 1, fighter: 'ren' };
async function match() {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-27T00:00:00Z'));
  const db = fakeDb();
  const { room } = await post(KID_ID, create);
  await post(OTHER_ID, { action: 'join', room, level: 1, fighter: 'ren' });
  const later = (ms) => vi.setSystemTime(Date.now() + ms);
  return { db, room, later };
}

describe('API đấu 2 người', () => {
  it('DAU-05: mỗi bé một phòng chờ; bé khác thấy và vào được; người thứ ba không vào được', async () => {
    const db = fakeDb();
    await post(KID_ID, create);
    const { room } = await post(KID_ID, create);
    expect(db.duel_rooms).toHaveLength(1);
    expect((await get(OTHER_ID)).rooms.map((r) => r.id)).toEqual([room]);
    expect((await get(KID_ID)).rooms).toEqual([]);
    expect((await post(OTHER_ID, { action: 'join', room, level: 2, fighter: 'ren' })).room).toBe(room);
    expect((await post(THIRD, { action: 'join', room, level: 1, fighter: 'ren' })).status).toBe(404);
    expect((await get(THIRD)).rooms).toEqual([]);
  });
  it('DAU-03: chưa xong câu thì không có đáp án, lời giải hay seed', async () => {
    const { room, later } = await match();
    later(COUNTDOWN_MS + 100);
    const s = await get(KID_ID, room);
    expect(s.phase).toBe('ask');
    expect(Object.keys(s.question).sort()).toEqual(['choices', 'prompt', 'subject']);
    expect(JSON.stringify(s)).not.toContain('seed');
  });
  it('DAU-04: mỗi câu trả lời một lần, đúng câu đang hỏi, giờ tính ở máy chủ', async () => {
    const { db, room, later } = await match();
    expect((await post(KID_ID, { action: 'answer', room, round: 0, pick: 0 })).status).toBe(409);
    later(COUNTDOWN_MS + 2000);
    expect((await post(KID_ID, { action: 'answer', room, round: 1, pick: 0 })).status).toBe(409);
    expect((await post(KID_ID, { action: 'answer', room, round: 0, pick: 0 })).status).toBe(200);
    expect((await post(KID_ID, { action: 'answer', room, round: 0, pick: 1 })).status).toBe(409);
    later(14000);
    expect((await post(OTHER_ID, { action: 'answer', room, round: 0, pick: 0 })).status).toBe(409);
    expect(db.duel_answers).toEqual([{ guest_id: null, winner: null, start_at: null, guest_seen: null, room_id: room, round: 0, side: 'host', profile_id: KID_ID, pick: 0, at_ms: 2000 }]);
  });
  it('DAU-06: người ngoài phòng nhận 404; chưa đăng nhập 401; trang khác 403', async () => {
    const { room } = await match();
    expect((await get(THIRD, room)).status).toBe(404);
    expect((await post(THIRD, { action: 'leave', room })).status).toBe(404);
    expect((await post(THIRD, { action: 'answer', room, round: 0, pick: 0 })).status).toBe(404);
    expect((await get(KID_ID, "x' or 1=1")).status).toBe(404);
    expect((await handleDuel(req('/api/duel'), ENV)).status).toBe(401);
    expect((await post(KID_ID, create, { Origin: 'https://evil.test' })).status).toBe(403);
    expect((await post(KID_ID, { ...create, fighter: '<b>' })).status).toBe(400);
    expect((await post(KID_ID, { ...create, fighter: 'nobody' })).status).toBe(400);
  });
  it('DAU-07, DAU-08: bé kia đi quá 30 giây thì mình thắng; kết quả ghi một lần', async () => {
    const { db, room, later } = await match();
    later(COUNTDOWN_MS + 100);
    await get(KID_ID, room);
    later(ABSENT_MS / 2);
    expect((await get(KID_ID, room)).phase).not.toBe('over');
    later(ABSENT_MS / 2 + 1000);
    await get(KID_ID, room);
    const s = await get(KID_ID, room);
    expect(s).toMatchObject({ phase: 'over', result: 'won', left_early: true });
    expect(db.duel_rooms[0]).toMatchObject({ winner: 'host', ranked: false, host_hp: 100, guest_hp: 100 });
    const ended = db.duel_rooms[0].ended_at;
    later(5000);
    await get(OTHER_ID, room);
    await post(OTHER_ID, { action: 'leave', room });
    expect(db.duel_rooms[0]).toMatchObject({ winner: 'host', ended_at: ended });
    expect((await get(OTHER_ID, room)).result).toBe('lost');
  });
  it('DAU-07: bấm rời trận thì bé kia thắng; rời phòng chờ thì phòng mất', async () => {
    const { db, room } = await match();
    await post(KID_ID, { action: 'leave', room });
    expect(db.duel_rooms[0].winner).toBe('guest');
    const second = await post(THIRD, create);
    await post(THIRD, { action: 'leave', room: second.room });
    expect(db.duel_rooms).toHaveLength(1);
  });
  it('DAU-10: nhà khác chỉ thấy biệt hiệu, cùng nhà thấy biệt danh; không trả mã hồ sơ', async () => {
    const { db, room } = await match();
    const mine = await get(KID_ID, room);
    expect(mine.foe.name).toBe(aliasOf(OTHER_ID));
    const theirs = await get(OTHER_ID, room);
    expect(theirs.foe.name).toBe(aliasOf(KID_ID));
    await post(KID_ID, { action: 'leave', room });
    expect((await get(OTHER_ID)).board).toEqual([]); // DAU-09: rời ngay thì không được cộng
    db.duel_rooms[0].ranked = true;
    const [same, other] = [await get(THIRD), await get(OTHER_ID)];
    expect(same.board).toEqual([{ name: aliasOf(OTHER_ID), wins: 1, me: false }]);
    expect(other.board).toEqual([{ name: 'Bé 2', wins: 1, me: true }]);
    const all = JSON.stringify([mine, theirs, same, other]);
    for (const id of [KID_ID, OTHER_ID]) expect(all).not.toContain(id);
    expect(JSON.stringify(theirs)).not.toContain('Bé 1');
    expect(db.duel_rooms).toHaveLength(1);
  });
  it('DAU-11: migration 0017 bật RLS, chỉ service_role, xóa theo hồ sơ, có giới hạn ghi', () => {
    const sql = readFileSync(new URL('../../supabase/migrations/0017_duel.sql', import.meta.url), 'utf8');
    expect(sql.match(/enable row level security/g)).toHaveLength(2);
    expect(sql).toMatch(/revoke all on table public\.duel_rooms, public\.duel_answers from anon, authenticated/);
    expect(sql).toMatch(/create unique index duel_rooms_one_waiting on public\.duel_rooms \(profile_id\) where guest_id is null and winner is null/);
    expect(sql).not.toMatch(/create policy|to anon|to authenticated/);
    expect(sql.match(/references public\.kid_profiles \(id\) on delete cascade/g)).toHaveLength(3);
    expect(sql.match(/execute function public\.kid_write_cap\(\)/g)).toHaveLength(2);
  });
});
