'use client';
// Đấu 2 người (specs/duel.md, DAU-12): phòng chờ → trận → kết quả. Máy chủ chấm; ở đây chỉ hỏi trạng thái và vẽ.
import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from './api.ts';
import { enter } from './saveSync.ts';
import { SoundButton, play, playStrike } from './sound.tsx';
import { RESULT_SOUND } from '@/lib/game/sound.ts';
import { Arena, Health, Shell } from './Battle.tsx';
import { FIGHTERS, FIGHTER_IDS, moveOf, type FighterId, type MonsterId } from './battle/cast.ts';
import { ModeTabs } from './battle/MapScreen.tsx';
import { MAX_HP, ROUNDS, type Battle, type Level, type Subject } from '@/lib/game/battle.ts';
import { BARE } from '@/lib/game/gear.ts';

type Kid = { name: string; fighter: FighterId };
type Blow = { picked: number | null; correct: boolean; taken: number; special: boolean; blocked: boolean };
type State = {
  phase: 'waiting' | 'countdown' | 'ask' | 'reveal' | 'over';
  side: 'host' | 'guest';
  you: Kid;
  foe: Kid;
  round: number;
  left: number;
  hp: { host: number; guest: number };
  answered: { you: boolean; foe: boolean };
  question: { subject: string; prompt: string; choices: string[]; answer?: number; why?: string[]; fix?: string } | null;
  last: { you: Blow; foe: Blow } | null;
  result: 'won' | 'lost' | 'draw' | null;
  left_early: boolean;
};
type Lobby = { rooms: { id: string; name: string; subject: Subject; fighter: FighterId }[]; board: { name: string; wins: number; me: boolean }[]; wins: number };

const SUBJECTS: [Subject, string][] = [['math', 'Math'], ['science', 'Science'], ['english', 'English'], ['vietnamese', 'Vietnamese'], ['mix', 'Mix']];
const LEVELS: [Level, string][] = [[1, 'Easy'], [2, 'Medium'], [3, 'Hard']];
const POLL_MS = 1000;
const LOBBY_MS = 3000;

function Pills<T extends string | number>({ label, items, value, onPick }: { label: string; items: [T, string][]; value: T; onPick: (v: T) => void }) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap items-center gap-2">
      <span aria-hidden="true" className="w-20 font-extrabold text-lilac">{label}</span>
      {items.map(([id, name]) => (
        <button key={id} type="button" aria-pressed={value === id} onClick={() => onPick(id)} className={`min-h-12 rounded-xl border-2 px-4 text-lg font-extrabold ${value === id ? 'border-sun bg-sun text-night' : 'border-night-3 bg-night-2 text-white'}`}>
          {name}
        </button>
      ))}
    </div>
  );
}

function Why({ q }: { q: NonNullable<State['question']> }) {
  return (
    <div lang={q.subject === 'vietnamese' ? 'vi' : undefined} className="text-lilac">
      {q.why?.map((w) => <p key={w}>{w}</p>)}
    </div>
  );
}

// Đòn của câu vừa xong: cả hai đúng thì diễn đòn của bé nhanh hơn (bé kia đỡ).
function strikeOf(state: State) {
  const blow = state.last;
  if (!blow) return null;
  const byMe = blow.foe.taken > 0;
  const hurt = byMe ? blow.foe : blow.you;
  if (hurt.taken <= 0) return null;
  const special = (byMe ? blow.you : blow.foe).special;
  return {
    id: state.round + 1,
    by: byMe ? ('me' as const) : ('foe' as const),
    hit: { damage: blow.foe.taken, taken: blow.you.taken, special, blocked: hurt.blocked },
    move: moveOf(byMe ? state.you.fighter : state.foe.fighter, special, state.round),
  };
}

// Hỏi lại đều đặn; lượt trước chưa xong thì không chồng lượt mới.
function usePoll(run: (alive: () => boolean) => Promise<void>, ms: number, on: boolean) {
  useEffect(() => {
    if (!on) return;
    let off = false;
    let t: number;
    const step = async () => {
      await run(() => !off).catch(() => {});
      if (!off) t = window.setTimeout(step, ms);
    };
    void step();
    return () => {
      off = true;
      window.clearTimeout(t);
    };
  }, [run, ms, on]);
}

export default function Duel() {
  const [ready, setReady] = useState<boolean | null>(null);
  const [fighter, setFighter] = useState<FighterId>('ren');
  const [subject, setSubject] = useState<Subject>('mix');
  const [level, setLevel] = useState<Level>(1);
  const [room, setRoom] = useState<string | null>(null);
  const [lobby, setLobby] = useState<Lobby | null>(null);
  const [state, setState] = useState<State | null>(null);
  const [note, setNote] = useState('');
  const [picked, setPicked] = useState<number | null>(null);
  const [solid, setSolid] = useState(true);
  const flatten = useCallback(() => setSolid(false), []);
  const busy = useRef(false);
  const panel = useRef<HTMLDivElement>(null);
  const [refused, setRefused] = useState('');

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || new URLSearchParams(window.location.search).get('view') === '2d') setSolid(false);
    void enter().then((r) => setReady(Boolean(r?.ok))).catch(() => setReady(false));
  }, []);

  const loadLobby = useCallback(async (alive: () => boolean) => {
    const r = await api.duel();
    if (alive() && r.ok && r.data) setLobby(r.data as unknown as Lobby);
  }, []);
  usePoll(loadLobby, LOBBY_MS, ready === true && !room);

  const loadRoom = useCallback(
    async (alive: () => boolean) => {
      const r = await api.duel(room as string);
      if (!alive()) return;
      if (r.status === 404) {
        setNote('This room is closed.');
        setRoom(null);
        setState(null); // không để đòn cũ kêu lại ở sảnh (SND-07)
      } else if (r.ok && r.data) setState(r.data as unknown as State);
    },
    [room],
  );
  usePoll(loadRoom, POLL_MS, Boolean(room) && state?.phase !== 'over');

  const round = state?.round;
  useEffect(() => {
    setPicked(null);
    setRefused('');
    if (panel.current) panel.current.scrollTop = 0;
  }, [room, round]);

  // Tiếng (SND-07): trang hỏi máy chủ mỗi giây nên chỉ kêu khi có gì mới.
  const count = state?.phase === 'countdown' ? Math.min(3, Math.ceil(state.left / 1000)) : null;
  useEffect(() => {
    if (count) play('count');
  }, [count]);
  const started = state?.phase === 'ask' && round === 0;
  useEffect(() => {
    if (started) play('go');
  }, [started]);
  const struck = state?.last ? `${room}:${round}` : '';
  useEffect(() => {
    if (!struck || !state) return;
    const s = strikeOf(state);
    if (s) playStrike({ by: s.by, element: s.move.element, special: s.hit.special, blocked: s.hit.blocked, solid, ko: Math.min(state.hp.host, state.hp.guest) <= 0 });
    else play('wrong');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [struck]);
  const result = state?.phase === 'over' ? state.result : null;
  useEffect(() => {
    if (result) play(RESULT_SOUND[result], 1500); // sau đòn cuối
  }, [result]);

  const go = async (body: Record<string, unknown>) => {
    if (busy.current) return;
    busy.current = true;
    setNote('');
    const r = await api.duelDo(body).catch(() => null);
    busy.current = false;
    if (r?.ok && typeof r.data?.room === 'string') {
      setState(null);
      setRoom(r.data.room);
      window.scrollTo(0, 0);
    } else setNote(r?.status === 404 ? 'This room is closed.' : 'Something went wrong. Try again.');
  };
  const leave = () => {
    if (room && state?.phase !== 'over') void api.duelDo({ action: 'leave', room }).catch(() => {});
    setRoom(null);
    setState(null);
  };

  if (ready === null) return <Shell><p className="text-lilac">Loading…</p></Shell>;
  if (!ready)
    return (
      <Shell>
        <h1 className="text-3xl font-extrabold">2 Players</h1>
        <p className="text-lilac">Please choose your player first.</p>
        <a href="/" className="inline-block self-start rounded-full bg-sun px-6 py-3 text-xl font-extrabold text-night">Go to start</a>
      </Shell>
    );

  if (!room)
    return (
      <Shell>
        <h1 className="text-4xl font-extrabold">Brain Battle <span className="ja text-lg text-sun">対戦</span></h1>
        <ModeTabs now="duel" />
        <p className="text-lg">Fight a friend! Answer first to hit. Answer right too and your shield blocks.</p>
        {note && <p role="alert" className="font-bold text-coral">{note}</p>}
        <Pills label="Fighter" items={FIGHTER_IDS.map((id) => [id, FIGHTERS[id].name] as [FighterId, string])} value={fighter} onPick={setFighter} />
        <Pills label="Level" items={LEVELS} value={level} onPick={setLevel} />
        <section aria-labelledby="duel-open" className="flex flex-col gap-2 rounded-2xl border-2 border-night-3 bg-night-2 p-3">
          <h2 id="duel-open" className="text-xl font-extrabold">Waiting room <span className="ja text-sun">待合室</span></h2>
          {lobby?.rooms.map((r) => (
            <button key={r.id} type="button" onClick={() => go({ action: 'join', room: r.id, level, fighter })} className="min-h-14 rounded-xl bg-mint px-3 py-1 text-lg font-extrabold text-night [overflow-wrap:anywhere]">
              Join {r.name} · {SUBJECTS.find(([id]) => id === r.subject)?.[1]}
            </button>
          ))}
          {!lobby?.rooms.length && <p className="text-lilac">Nobody is waiting yet. Make a room and wait for a friend.</p>}
        </section>
        <Pills label="Subject" items={SUBJECTS} value={subject} onPick={setSubject} />
        <button type="button" onClick={() => go({ action: 'create', subject, level, fighter })} className="min-h-16 rounded-2xl bg-coral text-2xl font-extrabold text-night">Make a room</button>
        <section aria-labelledby="duel-board" className="flex flex-col gap-2 rounded-2xl border-2 border-night-3 bg-night-2 p-3">
          <h2 id="duel-board" className="text-xl font-extrabold">Leaderboard <span className="ja text-sun">順位</span></h2>
          {lobby && <p className="font-bold text-lilac">Your wins: {lobby.wins}</p>}
          <ol className="flex flex-col gap-1">
            {lobby?.board.map((b, i) => (
              <li key={i} className={`flex justify-between gap-3 rounded-lg px-3 py-2 font-bold ${b.me ? 'bg-sun text-night' : 'bg-night'}`}>
                <span className="min-w-0 truncate">{i + 1}. {b.name}{b.me && ' (you)'}</span>
                <span className="shrink-0">{b.wins} {b.wins === 1 ? 'win' : 'wins'}</span>
              </li>
            ))}
          </ol>
        </section>
      </Shell>
    );

  if (!state || state.phase === 'waiting')
    return (
      <Shell>
        <h1 className="text-3xl font-extrabold">Waiting for a friend…</h1>
        <p className="text-lg">Ask your friend to open Brain Battle, tap “2 Players” and join your room. Keep this page open.</p>
        <button type="button" onClick={leave} className="min-h-12 self-start rounded-2xl border-2 border-lilac px-6 text-lg font-extrabold text-lilac">Cancel</button>
      </Shell>
    );

  const foeSide = state.side === 'host' ? 'guest' : 'host';
  const [mine, theirs] = [state.hp[state.side], state.hp[foeSide]];
  const q = state.question;
  const blow = state.last;
  const fx = strikeOf(state);
  // Chỉ những gì cảnh đấu cần để vẽ (máu hai bên); luật nằm ở máy chủ.
  const view = { hp: mine, foeHp: theirs, foeMove: 'done', phase: state.phase === 'ask' ? 'ask' : 'reveal', rules: { foeMax: MAX_HP, rage: false } } as unknown as Battle;
  return (
    <main className="btl-fight mx-auto flex max-w-3xl flex-col gap-2 px-3 py-2">
      <div className="btl-left flex flex-col gap-2">
        <div className="btl-head flex items-center justify-between gap-2">
          <a href="/" className="flex min-h-11 items-center text-lg font-extrabold text-sun">← Kids Lab</a>
          <span className="mr-auto font-extrabold text-lilac max-[399px]:sr-only">2 Players <span className="ja">二人</span></span>
          <SoundButton music={state.phase === 'over' ? null : 'battle'} className="ml-auto border-lilac text-lilac aria-pressed:border-sun aria-pressed:bg-sun aria-pressed:text-night" />
          {state.phase !== 'over' && <button type="button" onClick={leave} className="min-h-11 rounded-full border-2 border-lilac px-4 font-bold text-lilac">Leave</button>}
        </div>
        <div className="btl-bars flex items-end gap-3">
          <Health name={state.you.name} hp={mine} max={MAX_HP} side="me" />
          <Health name={state.foe.name} hp={theirs} max={MAX_HP} side="foe" />
        </div>
        <Arena solid={solid} onFlat={flatten} battle={view} setup={{ fighter: state.you.fighter, subject: 'mix', level }} foe={state.foe.fighter as unknown as MonsterId} stage={0} worn={BARE} fx={fx} count={count} />
      </div>
      <div ref={panel} className="btl-panel" tabIndex={0} role="region" aria-label="Question">
      {state.phase === 'over' ? (
        <div className="flex flex-col gap-3 text-center">
          <h1 aria-live="polite" className="text-4xl font-extrabold text-sun">{state.result === 'won' ? 'You win!' : state.result === 'lost' ? 'Good try!' : 'Draw'}</h1>
          {state.left_early && <p>{state.result === 'won' ? 'Your friend left the fight.' : 'You left the fight.'}</p>}
          <button type="button" onClick={leave} className="min-h-14 rounded-2xl bg-coral text-2xl font-extrabold text-night">Back to waiting room</button>
          {!state.left_early && q?.answer !== undefined && (
            <div className="flex flex-col gap-1 text-left">
              <p className="font-bold">Last question: <span lang={q.subject === 'vietnamese' ? 'vi' : undefined}>{q.prompt}</span></p>
              <p className="font-extrabold">Answer: <span lang={q.subject === 'vietnamese' ? 'vi' : undefined}>{q.choices[q.answer]}{q.fix && ` → ${q.fix}`}</span></p>
              <Why q={q} />
            </div>
          )}
        </div>
      ) : q ? (
        <div className="flex flex-col gap-2">
          <p className="flex justify-between gap-3 font-bold text-lilac">
            <span>Question {state.round + 1} / {ROUNDS}</span>
            {state.phase === 'ask' && <span data-testid="duel-left">{Math.ceil(state.left / 1000)}s</span>}
          </p>
          <p role="status" className="min-h-6 font-extrabold">
            {state.phase === 'ask'
              ? refused || (picked !== null || state.answered.you ? 'Waiting for your friend…' : state.answered.foe ? 'Your friend has answered!' : '')
              : blow && `${blow.you.correct ? 'Correct!' : blow.you.picked === null ? "Time's up!" : 'Not this time.'} Answer: ${q.choices[q.answer as number]}${q.fix ? ` → ${q.fix}` : ''}`}
          </p>
          <h1 lang={q.subject === 'vietnamese' ? 'vi' : undefined} className="text-xl font-extrabold">{q.prompt}</h1>
          <div className="grid gap-2 sm:grid-cols-2">
            {q.choices.map((c, i) => {
              const right = q.answer === i;
              const mineWrong = q.answer !== undefined && blow?.you.picked === i && !right;
              return (
                <button
                  key={i}
                  type="button"
                  lang={q.subject === 'vietnamese' ? 'vi' : undefined}
                  disabled={state.phase !== 'ask' || picked !== null || state.answered.you}
                  onClick={() => {
                    setPicked(i);
                    setRefused('');
                    void api
                      .duelDo({ action: 'answer', room, round: state.round, pick: i })
                      .catch(() => null)
                      .then((r) => {
                        if (r?.ok) return;
                        setPicked(null);
                        setRefused(r?.status === 409 ? 'Too late!' : 'Not sent. Tap again.');
                      });
                  }}
                  className={`min-h-14 rounded-xl border-2 px-3 py-2 text-lg font-extrabold ${right ? 'border-mint bg-mint text-night' : mineWrong ? 'border-coral bg-coral text-night' : picked === i ? 'border-sun bg-night-2' : 'border-night-3 bg-night-2'}`}
                >
                  {c}
                </button>
              );
            })}
          </div>
          {state.phase === 'reveal' && <Why q={q} />}
        </div>
      ) : (
        <h1 className="text-center text-2xl font-extrabold">Get ready: {state.you.name} vs {state.foe.name}</h1>
      )}
      </div>
    </main>
  );
}
