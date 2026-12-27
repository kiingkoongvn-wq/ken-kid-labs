// Phòng chờ, trận đấu và bảng xếp hạng của đấu 2 người (specs/duel.md). Máy chủ giữ đề, chấm và tính máu.
import 'server-only';
import { z } from 'zod';
import { supabaseConfig, sbJson, UpstreamError, type Env, type SupabaseConfig } from './supabase.ts';
import { json, fail, isCrossSite, readJsonObject, UUID_RE } from './http.ts';
import { readKid } from './session.ts';
import { FIGHTER_IDS } from '../../components/battle/cast.ts';
import { SUBJECTS, type Level, type Subject } from '../game/battle.ts';
import { ABSENT_MS, COUNTDOWN_MS, aliasOf, bookOf, isRanked, ACCEPT_MS, otherSide, replay, winCounts, type DuelAnswer, type Ended, type Side } from '../game/duel.ts';

export const OPEN_FRESH_MS = 10000; // phòng chờ chỉ hiện khi chủ phòng còn đang hỏi máy chủ

type Room = {
  id: string; profile_id: string; guest_id: string | null; subject: Subject; host_level: Level; guest_level: Level | null;
  host_fighter: string; guest_fighter: string | null; seed: number; host_seen: string; guest_seen: string | null;
  start_at: string | null; winner: Side | 'draw' | null; host_hp: number | null; guest_hp: number | null;
};
type Kid = { id: string; display_name: string; home: number };

// Chỉ nhân vật có thật: giá trị lạ sẽ làm hỏng màn đấu của bé kia.
const Fighter = z.enum(FIGHTER_IDS as [string, ...string[]]);
const LevelNo = z.union([z.literal(1), z.literal(2), z.literal(3)]);
const Uuid = z.string().regex(UUID_RE);
const Body = z.discriminatedUnion('action', [
  z.object({ action: z.literal('create'), subject: z.enum(SUBJECTS), level: LevelNo, fighter: Fighter }),
  z.object({ action: z.literal('join'), room: Uuid, level: LevelNo, fighter: Fighter }),
  z.object({ action: z.literal('answer'), room: Uuid, round: z.number().int().min(0).max(14), pick: z.number().int().min(0).max(3) }),
  z.object({ action: z.literal('leave'), room: Uuid }),
]);

const minimal = { Prefer: 'return=minimal' };
const iso = (ms: number) => new Date(ms).toISOString();
const gone = () => fail(404, 'This room is closed.');

async function kids(cfg: SupabaseConfig, ids: string[]) {
  const list = [...new Set(ids)];
  if (!list.length) return new Map<string, Kid>();
  const rows = await sbJson<Kid[]>(cfg, `kid_profiles?id=in.(${list.join(',')})&select=id,display_name,home`);
  return new Map((rows || []).map((k) => [k.id, k]));
}
// DAU-10: cùng nhà thì biệt danh, khác nhà thì biệt hiệu.
const nameFor = (me: Kid | undefined, other: Kid | undefined, id: string) => (me && other && me.home === other.home ? other.display_name : aliasOf(id));

const roomOf = async (cfg: SupabaseConfig, id: string) => (await sbJson<Room[]>(cfg, `duel_rooms?id=eq.${id.toLowerCase()}&select=*`))?.[0];
const sideOf = (room: Room, me: string): Side | null => (room.profile_id === me ? 'host' : room.guest_id === me ? 'guest' : null);
const answersOf = async (cfg: SupabaseConfig, id: string): Promise<DuelAnswer[]> =>
  ((await sbJson<{ round: number; side: Side; pick: number; at_ms: number }[]>(cfg, `duel_answers?room_id=eq.${id}&select=round,side,pick,at_ms`)) || []).map(({ at_ms, ...a }) => ({ ...a, at: at_ms }));
const book = (room: Room) => bookOf(room.subject, room.seed, room.host_level, room.guest_level as Level);

// Ghi kết quả đúng một lần: chỉ dòng chưa có người thắng (DAU-08).
const finish = (cfg: SupabaseConfig, room: Room, winner: Side | 'draw', hp: Record<Side, number>, answers: DuelAnswer[]) =>
  sbJson(cfg, `duel_rooms?id=eq.${room.id}&winner=is.null`, { method: 'PATCH', headers: minimal, body: JSON.stringify({ winner, ranked: isRanked(answers), host_hp: hp.host, guest_hp: hp.guest, ended_at: iso(Date.now()) }) });

async function lobby(cfg: SupabaseConfig, me: string) {
  const open = (await sbJson<Room[]>(cfg, `duel_rooms?guest_id=is.null&winner=is.null&profile_id=neq.${me}&host_seen=gt.${iso(Date.now() - OPEN_FRESH_MS)}&select=id,profile_id,subject,host_fighter&order=created_at.asc&limit=20`)) || [];
  const ended = (await sbJson<Ended[]>(cfg, 'duel_rooms?ranked=is.true&select=profile_id,guest_id,winner,ended_at&order=ended_at.desc&limit=1000')) || [];
  const wins = winCounts(ended);
  const top = [...wins].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 10);
  const who = await kids(cfg, [me, ...open.map((r) => r.profile_id), ...top.map(([id]) => id)]);
  const mine = who.get(me);
  return json(200, {
    rooms: open.map((r) => ({ id: r.id, name: nameFor(mine, who.get(r.profile_id), r.profile_id), subject: r.subject, fighter: r.host_fighter })),
    board: top.map(([id, n]) => ({ name: nameFor(mine, who.get(id), id), wins: n, me: id === me })),
    wins: wins.get(me) ?? 0,
  });
}

async function show(cfg: SupabaseConfig, room: Room, side: Side) {
  const now = Date.now();
  const foe = otherSide(side);
  const seen = side === 'host' ? room.host_seen : room.guest_seen;
  const foeSeen = side === 'host' ? room.guest_seen : room.host_seen;
  await sbJson(cfg, `duel_rooms?id=eq.${room.id}`, { method: 'PATCH', headers: minimal, body: JSON.stringify({ [`${side}_seen`]: iso(now) }) });
  if (!room.guest_id || !room.start_at) return json(200, { phase: 'waiting', side });

  const who = await kids(cfg, [room.profile_id, room.guest_id]);
  const me = who.get(side === 'host' ? room.profile_id : room.guest_id);
  const foeId = side === 'host' ? room.guest_id : room.profile_id;
  const base = {
    side,
    you: { name: me?.display_name ?? 'You', fighter: side === 'host' ? room.host_fighter : room.guest_fighter },
    foe: { name: nameFor(me, who.get(foeId), foeId), fighter: side === 'host' ? room.guest_fighter : room.host_fighter },
  };
  const questions = book(room);
  const answers = await answersOf(cfg, room.id);
  const state = replay(questions, answers, now - Date.parse(room.start_at));
  let { winner, phase } = state;
  let hp = state.hp;
  if (room.winner) {
    winner = room.winner;
    phase = 'over';
    hp = { host: room.host_hp ?? hp.host, guest: room.guest_hp ?? hp.guest };
  } else if (winner) {
    await finish(cfg, room, winner, hp, answers);
  } else if (seen && foeSeen && now - Date.parse(seen) < ABSENT_MS && now - Date.parse(foeSeen) > ABSENT_MS) {
    // DAU-07: mình vẫn ở đây còn bạn kia đã đi lâu.
    winner = side;
    phase = 'over';
    await finish(cfg, room, winner, hp, answers);
  }
  const q = questions[side].questions[state.round];
  const open = phase === 'ask';
  return json(200, {
    ...base,
    phase,
    round: state.round,
    left: state.left,
    hp,
    answered: { you: state.answered[side], foe: state.answered[foe] },
    // DAU-03: đáp án và lời giải chỉ gửi khi câu đã xong.
    question: phase === 'countdown' ? null : { subject: q.subject, prompt: q.prompt, choices: q.choices, ...(open ? {} : { answer: q.answer, why: q.why, ...(q.fix ? { fix: q.fix } : {}) }) },
    last: !open && state.last ? { you: state.last[side], foe: state.last[foe] } : null,
    result: phase !== 'over' ? null : winner === 'draw' ? 'draw' : winner === side ? 'won' : 'lost',
    // Trận dừng vì có người đi: không còn câu nào đang diễn.
    left_early: phase === 'over' && state.phase !== 'over',
  });
}

// GET /api/duel (phòng chờ và bảng xếp hạng) hoặc /api/duel?room=<id> (trạng thái trận); POST /api/duel { action, … }.
export async function handleDuel(request: Request, env: Env) {
  const post = request.method === 'POST';
  if (post && isCrossSite(request)) return fail(403, 'Không hợp lệ.');
  const me = await readKid(request, env);
  if (!me) return fail(401, 'Chưa đăng nhập.');
  const cfg = supabaseConfig(env);
  if (!cfg) return fail(503, 'Kids Lab chưa được cấu hình xong.');
  try {
    if (!post) {
      const id = new URL(request.url).searchParams.get('room');
      if (id === null) return await lobby(cfg, me);
      const room = UUID_RE.test(id) ? await roomOf(cfg, id) : undefined;
      const side = room && sideOf(room, me);
      return room && side ? await show(cfg, room, side) : gone();
    }
    const parsed = Body.safeParse(await readJsonObject(request));
    if (!parsed.success) return fail(400, 'Dữ liệu không hợp lệ.');
    const body = parsed.data;
    const now = Date.now();

    if (body.action === 'create') {
      // DAU-05: mỗi bé một phòng chờ.
      await sbJson(cfg, `duel_rooms?profile_id=eq.${me}&guest_id=is.null`, { method: 'DELETE', headers: minimal });
      const id = crypto.randomUUID();
      const seed = crypto.getRandomValues(new Uint32Array(1))[0] % 1000000000;
      await sbJson(cfg, 'duel_rooms', { method: 'POST', headers: minimal, body: JSON.stringify({ id, profile_id: me, subject: body.subject, host_level: body.level, host_fighter: body.fighter, seed, host_seen: iso(now) }) });
      return json(200, { room: id });
    }
    if (body.action === 'join') {
      // Một câu UPDATE có điều kiện, nên hai bé bấm cùng lúc chỉ một bé vào được.
      const taken = await sbJson<Room[]>(cfg, `duel_rooms?id=eq.${body.room.toLowerCase()}&guest_id=is.null&winner=is.null&profile_id=neq.${me}&host_seen=gt.${iso(now - OPEN_FRESH_MS)}`, {
        method: 'PATCH',
        headers: { Prefer: 'return=representation' },
        body: JSON.stringify({ guest_id: me, guest_level: body.level, guest_fighter: body.fighter, guest_seen: iso(now), host_seen: iso(now), start_at: iso(now + COUNTDOWN_MS) }),
      });
      return taken?.[0] ? json(200, { room: taken[0].id }) : gone();
    }

    const room = await roomOf(cfg, body.room);
    const side = room && sideOf(room, me);
    if (!room || !side) return gone();
    if (body.action === 'leave') {
      if (!room.guest_id) await sbJson(cfg, `duel_rooms?id=eq.${room.id}&guest_id=is.null`, { method: 'DELETE', headers: minimal });
      else if (!room.winner && room.start_at) {
        const answers = await answersOf(cfg, room.id);
        const state = replay(book(room), answers, now - Date.parse(room.start_at));
        await finish(cfg, room, state.winner ?? otherSide(side), state.hp, answers);
      }
      return json(200, { ok: true });
    }
    if (room.winner || !room.start_at) return fail(409, 'Too late.');
    const at = now - Date.parse(room.start_at);
    const state = replay(book(room), await answersOf(cfg, room.id), at);
    if (state.phase !== 'ask' || state.round !== body.round || state.answered[side] || state.late > ACCEPT_MS) return fail(409, 'Too late.');
    await sbJson(cfg, 'duel_answers?on_conflict=room_id,round,side', { method: 'POST', headers: { Prefer: 'resolution=ignore-duplicates,return=minimal' }, body: JSON.stringify({ room_id: room.id, round: body.round, side, profile_id: me, pick: body.pick, at_ms: at }) });
    return json(200, { ok: true });
  } catch (e) {
    if (!(e instanceof UpstreamError)) throw e;
    return fail(502, 'Tạm thời không kết nối được. Thử lại sau nhé.');
  }
}
