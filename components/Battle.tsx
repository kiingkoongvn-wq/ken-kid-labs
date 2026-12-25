'use client';
// Brain Battle (specs/battle.md, BTL-09..16): chọn chiến binh, môn, mức → đếm ngược → đấu 1–1 với máy → kết quả.
// Luật nằm ở lib/game/battle.ts; ở đây chỉ có đồng hồ, hoạt ảnh và tiếng. Không gửi câu trả lời lên máy chủ (BTL-16).
import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { api, type Profile } from './api.ts';
import Chest from './Chest.tsx';
import Fighter, { FIGHTERS } from './battle/Fighter.tsx';
import { NAMES, isName, type Name } from '@/lib/game/companions.ts';
import {
  MAX_HP,
  ROUNDS,
  SPECIAL_EVERY,
  SUBJECTS,
  answer,
  isSubject,
  limitMs,
  loadRecord,
  newBattle,
  next,
  recordBattle,
  saveRecord,
  tick,
  type Battle as BattleState,
  type BattleRecord,
  type Hit,
  type Level,
  type Subject,
} from '@/lib/game/battle.ts';

type View = 'loading' | 'signin' | 'pick' | 'count' | 'fight' | 'result';
type Setup = { fighter: Name; subject: Subject; level: Level };
type Fx = { id: number; by: 'me' | 'foe'; hit: Hit };

const TICK_MS = 100;
const COUNT_MS = 800;
const NEXT_MS = 1500; // đúng thì tự sang câu
const KO_MS = 2200;
const GUARD_MS = 300; // BTL-17: bỏ qua cú bấm đúp "Next" rơi vào đáp án của câu mới
const SUBJECT_INFO: Record<Subject, { name: string; ja: string }> = { math: { name: 'Math', ja: '数学' }, science: { name: 'Science', ja: '理科' }, mix: { name: 'Mix', ja: 'ミックス' } };
const LEVEL_INFO: Record<Level, { name: string; ja: string }> = { 1: { name: 'Easy', ja: '初級' }, 2: { name: 'Medium', ja: '中級' }, 3: { name: 'Hard', ja: '上級' } };
const LEVELS: Level[] = [1, 2, 3];
const randomSeed = () => Math.floor(Math.random() * 2 ** 30) + 1;
const isLevel = (n: number): n is Level => n === 1 || n === 2 || n === 3;

// Tiếng đòn đánh tạo bằng Web Audio, không tệp, không mạng; bị chặn thì im lặng.
let audio: AudioContext | null = null;
function sound(kind: 'slash' | 'special' | 'block' | 'hurt' | 'win' | 'count') {
  try {
    audio ??= new window.AudioContext();
    const ctx = audio;
    if (ctx.state === 'suspended') void ctx.resume().catch(() => {});
    const notes: Record<typeof kind, [OscillatorType, number, number, number][]> = {
      slash: [['sawtooth', 900, 180, 0.16]],
      special: [['sawtooth', 220, 1200, 0.3], ['square', 160, 50, 0.45]],
      block: [['square', 1300, 1100, 0.12]],
      hurt: [['square', 190, 60, 0.25]],
      win: [['triangle', 523, 523, 0.15], ['triangle', 659, 659, 0.15], ['triangle', 784, 784, 0.35]],
      count: [['triangle', 440, 440, 0.1]],
    };
    let at = ctx.currentTime;
    for (const [type, from, to, len] of notes[kind]) {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = type;
      o.frequency.setValueAtTime(from, at);
      o.frequency.exponentialRampToValueAtTime(to, at + len);
      g.gain.setValueAtTime(0.08, at);
      g.gain.exponentialRampToValueAtTime(0.0001, at + len);
      o.connect(g).connect(ctx.destination);
      o.start(at);
      o.stop(at + len);
      at += len * 0.8;
    }
  } catch {
    // Không có Web Audio: chơi không tiếng.
  }
}

const pickFoe = (me: Name, seed: number): Name => NAMES.filter((n) => n !== me)[seed % (NAMES.length - 1)];

export default function Battle() {
  const [view, setView] = useState<View>('loading');
  const [me, setMe] = useState<Profile | null>(null);
  const [record, setRecord] = useState<BattleRecord | null>(null);
  const [setup, setSetup] = useState<Setup>({ fighter: 'Aquo', subject: 'mix', level: 1 });
  const [foe, setFoe] = useState<Name>('Pip');
  const [battle, setBattle] = useState<BattleState | null>(null);
  const [fx, setFx] = useState<Fx | null>(null);
  const [count, setCount] = useState(3);
  const [muted, setMuted] = useState(false);
  const [match, setMatch] = useState(0);
  const live = useRef<BattleState | null>(null); // trận mới nhất, để đồng hồ và nút bấm không dùng bản cũ
  const mutedRef = useRef(false);
  const counted = useRef(0); // trận đã ghi thành tích

  const play = useCallback((kind: Parameters<typeof sound>[0]) => {
    if (!mutedRef.current) sound(kind);
  }, []);
  const update = useCallback((b: BattleState) => {
    live.current = b;
    setBattle(b);
  }, []);

  const begin = useCallback(
    (s: Setup, seed: number, skipCount = false) => {
      setSetup(s);
      setFoe(pickFoe(s.fighter, seed));
      setFx(null);
      setMatch((m) => m + 1);
      update(newBattle({ subject: s.subject, level: s.level, seed }));
      setCount(3);
      setView(skipCount ? 'fight' : 'count');
      window.scrollTo(0, 0);
    },
    [update],
  );

  useEffect(() => {
    (async () => {
      const r = await api.me().catch(() => null);
      if (!r?.ok || !r.data) return setView('signin');
      const profile = r.data as unknown as Profile;
      setMe(profile);
      setRecord(loadRecord(window.localStorage, profile.id));
      const q = new URLSearchParams(window.location.search);
      const [subject, fighter, level, s] = [q.get('subject'), q.get('fighter'), Number(q.get('level')), Number(q.get('seed'))];
      if (isSubject(subject) && isName(fighter) && isLevel(level)) begin({ subject, fighter, level }, Number.isInteger(s) && s > 0 ? s : randomSeed(), true);
      else setView('pick');
    })();
  }, [begin]);

  useEffect(() => {
    if (view !== 'count') return;
    play('count');
    const t = window.setTimeout(() => (count > 1 ? setCount(count - 1) : setView('fight')), COUNT_MS);
    return () => window.clearTimeout(t);
  }, [view, count, play]);

  const show = useCallback(
    (by: Fx['by'], hit: Hit) => {
      setFx((f) => ({ id: (f?.id ?? 0) + 1, by, hit }));
      play(by === 'foe' ? 'hurt' : hit.special ? 'special' : hit.blocked ? 'block' : 'slash');
    },
    [play],
  );

  // Đồng hồ: chỉ cộng thời gian thật đã trôi, mỗi nhịp tối đa 0,25 giây (BTL-14).
  const asking = view === 'fight' && battle?.phase === 'ask';
  useEffect(() => {
    if (!asking) return;
    let last = Date.now();
    const t = window.setInterval(() => {
      const now = Date.now();
      const r = tick(live.current as BattleState, now - last);
      last = now;
      if (r.battle === live.current) return;
      update(r.battle);
      if (r.hit.taken > 0) show('foe', r.hit);
    }, TICK_MS);
    return () => window.clearInterval(t);
  }, [asking, battle?.round, update, show]);

  const choose = useCallback(
    (i: number) => {
      const b = live.current;
      if (!b || b.elapsed < GUARD_MS) return;
      const r = answer(b, i);
      if (r.battle === b) return;
      update(r.battle);
      if (r.hit.damage > 0) show('me', r.hit);
      else if (r.hit.taken > 0) show('foe', r.hit);
    },
    [update, show],
  );

  const advance = useCallback(() => {
    const b = live.current;
    if (!b || b.phase !== 'reveal') return;
    if (b.status === 'play') {
      setFx(null);
      return update(next(b));
    }
    setView('result');
    window.scrollTo(0, 0);
    if (b.status === 'won') play('win');
  }, [update, play]);

  // Trận xong thì ghi thành tích đúng một lần, ngay cả khi bé đóng trang trước màn kết quả.
  useEffect(() => {
    if (!me || !battle || battle.status === 'play' || counted.current === match) return;
    counted.current = match;
    const after = recordBattle(loadRecord(window.localStorage, me.id), battle.status);
    saveRecord(window.localStorage, me.id, after);
    setRecord(after);
  }, [me, battle, match]);

  // Trả lời đúng thì tự đi tiếp; sai hay hết giờ thì chờ bé đọc giải thích (BTL-12).
  const lastCorrect = battle?.phase === 'reveal' && battle.answers.at(-1)?.correct === true;
  const over = battle ? battle.status !== 'play' : false;
  useEffect(() => {
    if (view !== 'fight' || !lastCorrect) return;
    const t = window.setTimeout(advance, over ? KO_MS : NEXT_MS);
    return () => window.clearTimeout(t);
  }, [view, lastCorrect, over, advance, battle?.round]);

  useEffect(() => {
    if (!asking) return;
    const key = (e: KeyboardEvent) => {
      if (!e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey && /^[1-4]$/.test(e.key)) choose(Number(e.key) - 1);
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [asking, choose]);

  if (view === 'loading') return <Shell><p className="text-lilac">Loading…</p></Shell>;
  if (view === 'signin')
    return (
      <Shell>
        <h1 className="text-3xl font-extrabold">Brain Battle</h1>
        <p className="text-lilac">Please choose your player first.</p>
        <a href="/" className="inline-block self-start rounded-full bg-sun px-6 py-3 text-xl font-extrabold text-night">
          Go to start
        </a>
      </Shell>
    );
  if (view === 'pick' || !battle) return <PickScreen setup={setup} record={record} onChange={setSetup} onFight={() => begin(setup, randomSeed())} />;
  if (view === 'result')
    return (
      <ResultScreen battle={battle} setup={setup} foe={foe} record={record} profileId={me?.id ?? ''} match={match} onAgain={() => begin(setup, randomSeed())} onPick={() => setView('pick')} />
    );
  return (
    <FightScreen
      battle={battle}
      setup={setup}
      foe={foe}
      playerName={me?.name ?? 'You'}
      fx={fx}
      count={view === 'count' ? count : null}
      muted={muted}
      onMute={() => {
        mutedRef.current = !muted;
        setMuted(!muted);
      }}
      onChoose={choose}
      onNext={advance}
    />
  );
}

function Shell({ children }: { children: ReactNode }) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-3xl flex-col gap-4 px-5 py-5">
      <a href="/" className="flex min-h-11 items-center self-start text-lg font-extrabold text-sun">
        ← Kids Lab
      </a>
      {children}
    </main>
  );
}

// ---------- chọn chiến binh ----------

function Options<T extends string | number>({ label, items, value, onPick }: { label: string; items: { id: T; name: string; ja: string }[]; value: T; onPick: (id: T) => void }) {
  return (
    <div role="group" aria-label={label} className="flex flex-col gap-2">
      <p aria-hidden="true" className="font-extrabold text-lilac">
        {label}
      </p>
      <div className="grid grid-cols-3 gap-2">
        {items.map((x) => (
          <button
            key={x.id}
            type="button"
            aria-pressed={value === x.id}
            onClick={() => onPick(x.id)}
            className={`min-h-14 rounded-xl border-2 px-2 text-lg font-extrabold leading-tight ${value === x.id ? 'border-sun bg-sun text-night' : 'border-night-3 bg-night-2 text-white'}`}
          >
            {x.name} <span className="ja block text-base">{x.ja}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

function PickScreen({ setup, record, onChange, onFight }: { setup: Setup; record: BattleRecord | null; onChange: (s: Setup) => void; onFight: () => void }) {
  return (
    <Shell>
      <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-1">
        <h1 className="text-4xl font-extrabold">
          Brain Battle <span className="ja text-lg text-sun">対戦</span>
        </h1>
        {record && (
          <p className="font-bold text-lilac">
            Wins {record.wins} · Losses {record.losses} · Draws {record.draws}{record.streak > 1 && <span className="text-sun"> · {record.streak} in a row</span>}
          </p>
        )}
      </div>
      <p className="text-lg">Answer fast to hit hard. Answer while your rival swings to block!</p>
      <div role="group" aria-label="Fighter" className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {NAMES.map((n) => {
          const f = FIGHTERS[n];
          const on = setup.fighter === n;
          return (
            <button
              key={n}
              type="button"
              aria-pressed={on}
              onClick={() => onChange({ ...setup, fighter: n })}
              className={`flex flex-col items-center overflow-hidden rounded-2xl border-4 bg-night-2 pb-2 ${on ? 'border-sun' : 'border-night-3'}`}
              style={{ backgroundImage: `linear-gradient(160deg, ${f.glow}99, transparent 70%)` }}
            >
              <span className="flex w-full justify-center py-3 pr-[14%]">
                <Fighter who={n} mood={on ? 'cheer' : 'happy'} className="w-[56%] max-w-28" />
              </span>
              <span className="text-xl font-extrabold">{f.name}</span>
              <span className="font-bold text-lilac">
                {f.element} <span className="ja">{f.ja}</span>
              </span>
            </button>
          );
        })}
      </div>
      <Options label="Subject" items={SUBJECTS.map((id) => ({ id, ...SUBJECT_INFO[id] }))} value={setup.subject} onPick={(subject) => onChange({ ...setup, subject })} />
      <Options label="Level" items={LEVELS.map((id) => ({ id, ...LEVEL_INFO[id] }))} value={setup.level} onPick={(level) => onChange({ ...setup, level })} />
      <button type="button" onClick={onFight} className="sticky bottom-3 z-10 mt-2 min-h-16 rounded-2xl bg-coral text-3xl font-extrabold text-night shadow-[0_6px_0_#c9473a] active:translate-y-1">
        Fight!
      </button>
    </Shell>
  );
}

// ---------- trận đấu ----------

function Health({ name, hp, side }: { name: string; hp: number; side: 'me' | 'foe' }) {
  const low = hp <= 30;
  return (
    <div className="min-w-0 flex-1">
      <div className={`flex items-baseline justify-between gap-2 font-extrabold ${side === 'foe' ? 'flex-row-reverse' : ''}`}>
        <span className="truncate">{name}</span>
        <span data-testid={`btl-hp-${side}`} className="shrink-0 tabular-nums">
          HP {hp}
        </span>
      </div>
      {/* Vệt trắng tụt chậm sau thanh máu để thấy vừa mất bao nhiêu. */}
      <div aria-hidden="true" className={`btl-bar relative h-5 overflow-hidden border-2 border-white bg-[#12081f] ${side === 'foe' ? 'btl-bar-foe' : ''}`}>
        <span className="btl-hp-ghost absolute inset-0 bg-white" style={{ transform: `scaleX(${hp / MAX_HP})`, transformOrigin: side === 'me' ? 'right' : 'left' }} />
        <span className={`btl-hp absolute inset-0 ${low ? 'bg-[#ff4d5e]' : 'bg-linear-to-b from-[#ffe26b] to-[#ff9f1c]'}`} style={{ transform: `scaleX(${hp / MAX_HP})`, transformOrigin: side === 'me' ? 'right' : 'left' }} />
      </div>
    </div>
  );
}

// Võ đài đêm trăng: núi, cột đuốc, sàn đá. Vẽ bằng SVG, không tải ảnh.
function Stage() {
  return (
    <svg aria-hidden="true" focusable="false" viewBox="0 0 800 400" preserveAspectRatio="xMidYMax slice" className="absolute inset-0 h-full w-full">
      <defs>
        <linearGradient id="btl-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#1b1046" />
          <stop offset=".6" stopColor="#6d2a78" />
          <stop offset="1" stopColor="#f0705a" />
        </linearGradient>
        <linearGradient id="btl-floor" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#5b4a86" />
          <stop offset="1" stopColor="#241a45" />
        </linearGradient>
      </defs>
      <rect width="800" height="400" fill="url(#btl-sky)" />
      <circle cx="400" cy="120" r="78" fill="#ffe9b0" />
      <circle cx="378" cy="104" r="12" fill="#f3d58f" />
      <circle cx="424" cy="140" r="18" fill="#f3d58f" />
      {[[60, 50], [150, 90], [250, 40], [560, 50], [650, 100], [740, 45], [300, 110], [520, 130]].map(([x, y]) => (
        <circle key={x} cx={x} cy={y} r="2.5" fill="#fff" />
      ))}
      <path d="M0 270 L110 160 L190 230 L300 130 L400 240 L520 150 L610 225 L700 165 L800 260 V400 H0 z" fill="#3b1d5e" />
      <path d="M300 130 L276 152 L296 148 L306 160 L322 152 z M520 150 L496 168 L518 164 L530 176 L544 168 z" fill="#d9c8ef" />
      <path d="M0 290 H800 V400 H0 z" fill="url(#btl-floor)" />
      <path d="M0 290 H800 M0 322 H800 M0 364 H800 M400 290 V400 M300 290 L230 400 M500 290 L570 400 M190 290 L50 400 M610 290 L750 400" stroke="#1a0f2e" strokeWidth="3" opacity=".55" />
      {[210, 590].map((x) => (
        <g key={x}>
          <rect x={x - 9} y="196" width="18" height="96" fill="#1a0f2e" />
          <path d={`M${x - 24} 196 h48 l-10 16 h-28 z`} fill="#1a0f2e" />
          <path className="btl-flame" d={`M${x} 140 q24 28 14 56 h-28 q-10 -26 14 -56 z`} fill="#ff9f1c" />
          <path className="btl-flame" d={`M${x} 164 q12 16 7 32 h-14 q-5 -16 7 -32 z`} fill="#ffe26b" />
        </g>
      ))}
    </svg>
  );
}

function Arena({ battle, setup, foe, fx, count, small }: { small: boolean; battle: BattleState; setup: Setup; foe: Name; fx: Fx | null; count: number | null }) {
  const mine = FIGHTERS[setup.fighter];
  const theirs = FIGHTERS[foe];
  const byMe = fx?.by === 'me';
  const [meAnim, foeAnim] = !fx ? ['', ''] : byMe ? [fx.hit.special ? 'btl-special' : 'btl-attack', 'btl-hurt'] : ['btl-hurt', 'btl-attack'];
  const down = battle.foeHp <= 0 ? 'foe' : battle.hp <= 0 ? 'me' : null;
  const windup = battle.foeMove === 'windup' && battle.phase === 'ask';
  const slash = { '--btl-c': byMe ? mine.color : theirs.color } as CSSProperties;
  return (
    <div className={`btl-arena relative overflow-hidden rounded-2xl border-2 border-white/70 ${small ? 'btl-arena-small' : ''}`}>
      <div key={`shake${fx?.id ?? 0}`} className={`absolute inset-0 ${fx ? 'btl-shake' : ''}`}>
        <Stage />
        <div className="absolute bottom-[9%] left-[7%]">
          <div key={`m${fx?.id ?? 0}`} className={down === 'me' ? 'btl-down' : meAnim || 'btl-idle'}>
            <Fighter who={setup.fighter} mood={byMe ? 'cheer' : 'happy'} className="w-[clamp(96px,26cqw,190px)]" />
          </div>
        </div>
        <div className="btl-right absolute bottom-[9%] right-[7%]">
          <div key={`f${fx?.id ?? 0}-${windup}`} className={down === 'foe' ? 'btl-down' : windup ? 'btl-windup' : foeAnim || 'btl-idle'}>
            <Fighter who={foe} flip mood={fx && !byMe ? 'cheer' : 'thinking'} className="w-[clamp(96px,26cqw,190px)]" />
          </div>
        </div>
      </div>
      {fx && (
        <div key={`fx${fx.id}`} aria-hidden="true" style={slash}>
          {byMe && fx.hit.special && (
            <div className="btl-cutin absolute inset-x-0 top-[3%] flex items-center justify-center gap-3 border-y-4 border-white py-1" style={{ background: mine.glow }}>
              <span className="btl-outline text-[clamp(1.6rem,8cqw,3.5rem)] font-extrabold italic leading-none text-white">{mine.move}!</span>
            </div>
          )}
          <svg viewBox="0 0 100 100" focusable="false" className={`btl-slash absolute bottom-[4%] h-[70%] ${byMe ? 'right-[2%]' : 'left-[2%] -scale-x-100'}`}>
            <path d="M8 88 Q40 60 92 6 Q66 62 8 88 z" fill="var(--btl-c)" />
            <path d="M8 88 Q44 58 92 6 Q58 56 8 88 z" fill="#fff" />
            {fx.hit.special && <path d="M10 14 Q50 44 94 92 Q44 62 10 14 z M50 0 Q56 50 50 100 Q44 50 50 0 z" fill="var(--btl-c)" stroke="#fff" strokeWidth="2" />}
          </svg>
          <span className={`btl-damage btl-outline absolute top-[34%] text-[clamp(2rem,11cqw,4.5rem)] font-extrabold leading-none ${byMe ? 'right-[14%] text-sun' : 'left-[14%] text-[#ff8a94]'}`}>−{byMe ? fx.hit.damage : fx.hit.taken}</span>
          {fx.hit.blocked && <span className="btl-damage btl-outline absolute left-[8%] top-[42%] text-[clamp(1.1rem,6cqw,2.2rem)] font-extrabold text-sky">Blocked!</span>}
        </div>
      )}
      {windup && <p className="btl-warn absolute inset-x-0 top-2 mx-auto w-fit rounded-full bg-[#b3122a] px-4 py-1 text-center font-extrabold text-white">Incoming! Answer now to block!</p>}
      {battle.streak >= 2 && !windup && (
        <p className="absolute left-2 top-2 rounded-full bg-night px-3 py-1 font-extrabold text-sun">
          {battle.streak} combo{battle.streak % SPECIAL_EVERY === SPECIAL_EVERY - 1 && ' · next hit is special!'}
        </p>
      )}
      {down && <p className="btl-ko btl-ko-late btl-outline absolute inset-0 flex items-center justify-center text-[clamp(4rem,24cqw,10rem)] font-extrabold italic text-coral">K.O.!</p>}
      {count !== null && (
        <p key={count} data-testid="btl-count" role="status" className="btl-ko btl-outline absolute inset-0 flex items-center justify-center text-[clamp(5rem,30cqw,11rem)] font-extrabold text-sun">
          {count}
        </p>
      )}
    </div>
  );
}

function FightScreen({
  battle,
  setup,
  foe,
  playerName,
  fx,
  count,
  muted,
  onMute,
  onChoose,
  onNext,
}: {
  battle: BattleState;
  setup: Setup;
  foe: Name;
  playerName: string;
  fx: Fx | null;
  count: number | null;
  muted: boolean;
  onMute: () => void;
  onChoose: (i: number) => void;
  onNext: () => void;
}) {
  const q = battle.questions[battle.round];
  const reveal = battle.phase === 'reveal';
  const last = reveal ? battle.answers.at(-1) : undefined;
  const nextRef = useRef<HTMLButtonElement>(null);
  const waiting = reveal && !last?.correct;
  useEffect(() => {
    if (waiting) nextRef.current?.focus();
  }, [waiting]);
  const left = Math.max(0, 1 - battle.elapsed / limitMs(battle));
  const short = q.choices.every((c) => c.length <= 14);
  return (
    <main className="btl-fight mx-auto flex min-h-dvh max-w-3xl flex-col gap-2 px-3 py-2">
      <div className="btl-left flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <a href="/" className="flex min-h-11 items-center text-lg font-extrabold text-sun">
          ← Kids Lab
        </a>
        <h1 className="font-extrabold text-lilac">
          Round {battle.round + 1} of {ROUNDS}
        </h1>
        <button type="button" aria-pressed={muted} onClick={onMute} className="min-h-11 rounded-full border-2 border-lilac px-4 font-bold text-lilac aria-pressed:bg-lilac aria-pressed:text-night">
          Mute
        </button>
      </div>
      <div className="flex items-end gap-3">
        <Health name={playerName} hp={battle.hp} side="me" />
        <span aria-hidden="true" className="pb-0.5 text-xl font-extrabold italic text-coral">
          VS
        </span>
        <Health name={FIGHTERS[foe].name} hp={battle.foeHp} side="foe" />
      </div>
      <Arena battle={battle} setup={setup} foe={foe} fx={fx} count={count} small={waiting} />
      </div>

      <div className="flex min-w-0 flex-col gap-2">
      {count === null && (
        <>
          <div className="flex items-center gap-2">
            <div aria-hidden="true" className="h-3 flex-1 overflow-hidden rounded-full bg-night-3">
              <div className={`btl-time h-full ${left <= 0.3 ? 'bg-[#ff4d5e]' : 'bg-mint'}`} style={{ transform: `scaleX(${left})` }} />
            </div>
            <span role="timer" aria-label="Seconds left" className="w-8 text-right font-extrabold tabular-nums">
              {Math.ceil((limitMs(battle) - battle.elapsed) / 1000)}
            </span>
          </div>
          <p data-testid="btl-question" className={`text-center font-extrabold leading-snug ${q.subject === 'math' ? 'text-3xl' : 'text-xl'}`}>
            {q.prompt}
          </p>
          <div data-testid="btl-choices" className={`grid gap-2 sm:grid-cols-2 ${short ? 'grid-cols-2' : ''}`}>
            {q.choices.map((c, i) => {
              const good = reveal && i === q.answer;
              const bad = reveal && i === last?.picked && !good;
              return (
                <button
                  key={c}
                  type="button"
                  disabled={reveal}
                  onClick={() => onChoose(i)}
                  className={`flex min-h-12 items-center gap-3 rounded-xl border-2 px-3 py-1.5 text-left text-lg font-extrabold leading-tight ${good ? 'border-mint bg-mint text-night' : bad ? 'border-[#ff4d5e] bg-[#7a1022] text-white' : 'border-lilac bg-night-2 text-white'}`}
                >
                  <span aria-hidden="true" className={`grid h-7 w-7 shrink-0 place-items-center rounded-md text-base ${good ? 'bg-night text-white' : 'bg-night-3 text-white'}`}>
                    {good ? '✓' : bad ? '✗' : i + 1}
                  </span>
                  <span data-choice>{c}</span>
                </button>
              );
            })}
          </div>
        </>
      )}
      <div className={waiting ? 'sticky bottom-0 flex flex-col gap-2 rounded-2xl border-2 border-lilac bg-night p-3' : ''}>
        <div data-testid="btl-feedback" aria-live="polite" className="text-lg font-bold">
          {last?.correct && (
            <p className="text-center text-xl font-extrabold text-mint">
              {fx?.hit.blocked ? 'Blocked! ' : ''}
              {fx?.hit.special ? `${FIGHTERS[setup.fighter].move}! ` : ''}Hit! −{fx?.hit.damage ?? 0}
            </p>
          )}
          {waiting && (
            <>
              <p className="font-extrabold text-sun">
                {last?.picked === null && battle.hp > 0 ? "Time's up! " : ''}Answer: {q.choices[q.answer]}
              </p>
              {q.why.map((w) => (
                <p key={w}>{w}</p>
              ))}
            </>
          )}
        </div>
        {waiting && (
          <button ref={nextRef} type="button" onClick={onNext} onKeyDown={(e) => e.repeat && e.preventDefault()} className="min-h-12 rounded-xl bg-mint text-xl font-extrabold text-night">
            {battle.status === 'play' ? 'Next' : 'See result'}
          </button>
        )}
      </div>
      </div>
    </main>
  );
}

// ---------- kết quả ----------

const RESULT = {
  won: { title: 'You win!', ja: '勝利', line: 'Fast brain, strong hit. Your rival wants a rematch!' },
  lost: { title: 'Good try!', ja: 'もう一回', line: 'Every fighter trains. Read these answers, then try again!' },
  draw: { title: "It's a draw!", ja: '引き分け', line: 'You are evenly matched. One more round?' },
};

function ResultScreen({ battle, setup, foe, record, profileId, match, onAgain, onPick }: { battle: BattleState; setup: Setup; foe: Name; record: BattleRecord | null; profileId: string; match: number; onAgain: () => void; onPick: () => void }) {
  const status = battle.status === 'play' ? 'draw' : battle.status;
  const t = RESULT[status];
  const correct = battle.answers.filter((a) => a.correct).length;
  const missed = battle.answers.filter((a) => !a.correct).map((a) => battle.questions[a.round]);
  const hero = status === 'lost' ? foe : setup.fighter;
  const ko = battle.hp <= 0 || battle.foeHp <= 0;
  return (
    <Shell>
      <div data-testid="btl-result" className="flex flex-col gap-4">
        <div className="flex items-center gap-8 overflow-hidden rounded-2xl p-4" style={{ background: `linear-gradient(120deg, ${FIGHTERS[hero].glow}, #24143a 75%)` }}>
          <Fighter who={hero} mood="cheer" className="w-28 shrink-0 sm:w-36" />
          <div>
            <p className="font-extrabold">{ko ? 'K.O.!' : `All ${ROUNDS} rounds done!`}</p>
            <h1 className="text-4xl font-extrabold">{t.title}</h1>
            <p className="ja text-xl font-bold">{t.ja}</p>
          </div>
        </div>
        <p className="text-lg">{t.line}</p>
        <p className="text-lg font-extrabold">
          {correct} of {battle.answers.length} correct · Best combo {battle.bestStreak}
          {record && record.streak > 1 && ` · ${record.streak} wins in a row`}
        </p>
        <Chest show={status === 'won'} keyId={`battle:${match}`} profileId={profileId} />
        <div className="grid gap-3 sm:grid-cols-2">
          <button type="button" onClick={onAgain} className="min-h-14 rounded-2xl bg-coral text-2xl font-extrabold text-night shadow-[0_5px_0_#c9473a]">
            Fight again
          </button>
          <button type="button" onClick={onPick} className="min-h-14 rounded-2xl border-2 border-lilac text-xl font-extrabold text-lilac">
            Change fighter
          </button>
        </div>
        {missed.length > 0 && (
          <section aria-labelledby="btl-review">
            <h2 id="btl-review" className="text-2xl font-extrabold">
              Train these
            </h2>
            <ul className="mt-2 flex flex-col divide-y-2 divide-night-3">
              {missed.map((q) => (
                <li key={q.prompt} className="py-3">
                  <p className="font-extrabold">{q.prompt}</p>
                  <p className="font-extrabold text-mint">{q.choices[q.answer]}</p>
                  {q.why.map((w) => (
                    <p key={w} className="text-lilac">
                      {w}
                    </p>
                  ))}
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </Shell>
  );
}
