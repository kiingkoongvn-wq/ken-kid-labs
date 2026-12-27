'use client';
// Brain Battle (specs/battle.md, BTL-09..25): chọn chiến binh, môn, mức → đếm ngược → đấu 1–1 với máy → kết quả.
// Luật nằm ở lib/game/battle.ts; ở đây chỉ có đồng hồ, hoạt ảnh và tiếng. Xong trận thì gửi trận và từng câu qua hàng đợi (SAV-13).
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode, type SyntheticEvent } from 'react';
import { api, type Profile } from './api.ts';
import { mapGrade } from '@/lib/game/kid-levels.ts';
import { enter, pushSave } from './saveSync.ts';
import Chest from './Chest.tsx';
import { ACTORS, armed, FIGHTERS, FIGHTER_IDS, isFighter, isMonster, moveOf, pickMonster, stageMonster, type ActorId, type Element, type FighterId, type MonsterId, type Move } from './battle/cast.ts';
import Fighter from './battle/Fighter.tsx';
import Monster from './battle/Monster.tsx';
import { Circle, Shield, Slash } from './battle/Effects.tsx';
import { PLAIN, foeMove, foeName, lookOf, scaleOf, type FoeLook } from './battle/looks.ts';
import GearScreen, { NewItem } from './battle/GearScreen.tsx';
import MapScreen, { ModeTabs, Stars } from './battle/MapScreen.tsx';
import Stage from './battle/Stage.tsx';
import { Arena3D, Portrait3D } from './battle/View3D.tsx';
import {
  SPECIAL_EVERY,
  answer,
  isSubject,
  limitMs,
  loadRecord,
  maxHp,
  newBattle,
  next,
  raging,
  recordBattle,
  saveRecord,
  tick,
  toAttempts,
  toBattleRow,
  type Battle as BattleState,
  type BattleQuestion,
  type BattleRecord,
  type Hit,
  type Level,
  type Subject,
} from '@/lib/game/battle.ts';
import { BARE, PER_BOSS, bonusOf, wear, type Item, type ItemId, type Worn } from '@/lib/game/gear.ts';
import { NEED, REGIONS, STAGES, extraMs, isOpen, loadMap, prizeOf, recordStage, saveMap, stageInfo, starsFor, type MapProgress } from '@/lib/game/adventure.ts';
import { newStageBattle } from '@/lib/game/stageBattle.ts';
import { createQueue } from '@/lib/game/queue.ts';

type View = 'loading' | 'signin' | 'pick' | 'count' | 'fight' | 'result';
type Setup = { fighter: FighterId; subject: Subject; level: Level };
type Fx = { id: number; by: 'me' | 'foe'; hit: Hit; move: Move; foul?: Move }; // foul: chiêu của quái vật vừa bị đỡ

const TICK_MS = 100;
const COUNT_MS = 800;
const NEXT_MS = 1500; // đúng thì tự sang câu
const SPECIAL_MS = 2000; // tuyệt chiêu diễn hai nhịp nên chờ lâu hơn
const BLOCK_MS = { solid: 300, flat: 600 }; // đỡ xong rồi mới phản công (BTL-25); số của bản 3D là BLOCK trong clips.ts
const KO_MS = 3200;
const FX_MS = 1250; // diễn xong một đòn thì hai bên về thế thủ
const GUARD_MS = 300; // BTL-17: bỏ qua cú bấm đúp "Next" rơi vào đáp án của câu mới
const SUBJECT_INFO: Record<Subject, { name: string; ja: string }> = { math: { name: 'Math', ja: '数学' }, science: { name: 'Science', ja: '理科' }, english: { name: 'English', ja: '英語' }, vietnamese: { name: 'Vietnamese', ja: 'ベトナム語' }, mix: { name: 'Mix', ja: 'ミックス' } };
const PICK_ORDER: Subject[] = ['math', 'science', 'english', 'vietnamese', 'mix'];
// Đề, lựa chọn và giải thích của môn Tiếng Việt cần lang để đọc màn hình đọc đúng giọng (BTL-29).
const langOf = (q: BattleQuestion) => (q.subject === 'vietnamese' ? 'vi' : undefined);
// Đáp án để đọc lại; câu tìm từ viết sai hiện "từ sai → từ đúng" (BTL-27).
const solved = (q: BattleQuestion) => (q.fix ? `${q.choices[q.answer]} → ${q.fix}` : q.choices[q.answer]);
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

// Hàng đợi trên máy (SAV-13): mất mạng thì giữ lại, lần sau mở Brain Battle hoặc có mạng thì gửi.
const queues = (id: string) => ({
  attempts: createQueue<Record<string, unknown>>(window.localStorage, `kl_queue_${id}`, true),
  battles: createQueue(window.localStorage, `kl_battles_${id}`),
});
async function flush(id: string) {
  const q = queues(id);
  // 400: dữ liệu hỏng, bỏ để hàng đợi không kẹt mãi.
  const done = (r: { ok: boolean; status: number }) => r.ok || r.status === 400;
  await q.battles.flush(async (batch) => done(await api.battles(id, batch)));
  await q.attempts.flush(async (batch) => done(await api.attempts(batch, id)));
}

const WORD: Record<Element, string> = { steel: 'ザシュッ!', fire: 'ゴォォッ!', wind: 'ビュオッ!', earth: 'ズドン!', thunder: 'バリバリッ!', ice: 'カキン!', seal: 'バシッ!' };

// adventure: /battle/map (specs/ban-do.md). Cùng một trận đấu, chỉ khác màn chọn, luật của chặng và màn kết quả.
// gear: /battle/gear, màn trang bị; dùng chung phần đăng nhập, đồng bộ và cách vẽ chiến binh.
export default function Battle({ adventure = false, gear = false }: { adventure?: boolean; gear?: boolean }) {
  const [view, setView] = useState<View>('loading');
  const [me, setMe] = useState<Profile | null>(null);
  const [record, setRecord] = useState<BattleRecord | null>(null);
  const [setup, setSetup] = useState<Setup>({ fighter: 'ren', subject: 'mix', level: 1 });
  const [foe, setFoe] = useState<MonsterId>('drago');
  const [battle, setBattle] = useState<BattleState | null>(null);
  const [fx, setFx] = useState<Fx | null>(null);
  const [count, setCount] = useState(3);
  const [muted, setMuted] = useState(false);
  const [match, setMatch] = useState(0);
  const [map, setMap] = useState<MapProgress | null>(null);
  const [stage, setStage] = useState(0); // chặng đang đấu, 0 là Quick Fight
  const [earned, setEarned] = useState<{ stars: number; item: Item | null }>({ stars: 0, item: null });
  const [worn, setWorn] = useState<Worn>(BARE); // đồ đeo trong trận này: món vừa thắng chỉ hiện từ màn kết quả
  // Cảnh 3D là mặc định; máy không có WebGL2 hay bé chọn giảm chuyển động thì dùng hình 2D đứng yên (BTL-22).
  const [solid, setSolid] = useState(true);
  const flatten = useCallback(() => setSolid(false), []);
  const live = useRef<BattleState | null>(null); // trận mới nhất, để đồng hồ và nút bấm không dùng bản cũ
  const mutedRef = useRef(false);
  const fxCount = useRef(0); // số thứ tự đòn, không lặp lại để đòn nào cũng được diễn
  const used = useRef({ me: 0, ult: 0, foe: 0 }); // mỗi bên đã ra bao nhiêu đòn, để lần lượt đổi chiêu (BTL-23)
  const counted = useRef(0); // trận đã ghi thành tích
  const [leaving, setLeavingState] = useState(false); // đang hỏi có thoát trận không
  // Bản đọc ngay của `leaving`: Back tới liền sau "Keep fighting" thì không chờ React vẽ lại (MAP-38, MAP-39).
  const leavingNow = useRef(false);
  const setLeaving = useCallback((on: boolean) => {
    leavingNow.current = on;
    setLeavingState(on);
  }, []);
  const held = useRef(false); // lịch sử trình duyệt đang có một mục riêng cho trận này

  const play = useCallback((kind: Parameters<typeof sound>[0]) => {
    if (!mutedRef.current) sound(kind);
  }, []);
  const update = useCallback((b: BattleState) => {
    live.current = b;
    setBattle(b);
  }, []);

  const begin = useCallback(
    (s: Setup, seed: number, progress: MapProgress, skipCount = false, n = 0) => {
      setSetup(s);
      setWorn(progress.worn);
      setStage(n);
      const at = n ? stageInfo(n) : null;
      setFoe(at ? stageMonster(at.region, at.step) : pickMonster(seed));
      used.current = { me: 0, ult: 0, foe: 0 };
      setFx(null);
      setMatch((m) => m + 1);
      update(n ? newStageBattle({ stage: n, seed, extra: extraMs(progress, n), gear: bonusOf(progress.worn) }) : newBattle({ subject: s.subject, level: s.level, seed }));
      setCount(3);
      setView(skipCount ? 'fight' : 'count');
      window.scrollTo(0, 0);
    },
    [update],
  );

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || new URLSearchParams(window.location.search).get('view') === '2d') setSolid(false);
    (async () => {
      const r = await enter().catch(() => null);
      if (!r?.ok || !r.data) return setView('signin');
      const profile = r.data as unknown as Profile;
      setMe(profile);
      setRecord(loadRecord(window.localStorage, profile.id));
      const q = new URLSearchParams(window.location.search);
      const progress = loadMap(window.localStorage, profile.id);
      setMap(progress);
      if (adventure) {
        const [n, fighter, seed] = [Number(q.get('stage')), q.get('fighter'), Number(q.get('seed'))];
        if (isFighter(fighter)) setSetup((x) => ({ ...x, fighter }));
        if (!gear && isFighter(fighter) && isOpen(progress.stars, n, mapGrade(profile))) begin({ subject: 'mix', level: 1, fighter }, Number.isInteger(seed) && seed > 0 ? seed : randomSeed(), progress, true, n);
        else setView('pick');
        return;
      }
      const [subject, fighter, level, s] = [q.get('subject'), q.get('fighter'), Number(q.get('level')), Number(q.get('seed'))];
      if (isSubject(subject) && isFighter(fighter) && isLevel(level)) begin({ subject, fighter, level }, Number.isInteger(s) && s > 0 ? s : randomSeed(), progress, true);
      else setView('pick');
    })();
  }, [begin, adventure, gear]);

  useEffect(() => {
    if (view !== 'count') return;
    play('count');
    const t = window.setTimeout(() => (count > 1 ? setCount(count - 1) : setView('fight')), COUNT_MS);
    return () => window.clearTimeout(t);
  }, [view, count, play]);

  const show = useCallback(
    (by: Fx['by'], hit: Hit) => {
      const n = used.current;
      const look = stage ? lookOf(stage, raging(live.current as BattleState)) : PLAIN;
      const foul = by === 'me' && hit.blocked ? foeMove(foe, look, n.foe++) : undefined;
      const move = by === 'foe' ? foeMove(foe, look, n.foe++) : hit.special ? moveOf(setup.fighter, true, n.ult++) : armed(moveOf(setup.fighter, false, n.me++), worn);
      setFx({ id: ++fxCount.current, by, hit, move, foul });
      play(by === 'foe' ? 'hurt' : hit.special ? 'special' : hit.blocked ? 'block' : 'slash');
    },
    [play, foe, setup.fighter, stage, worn],
  );

  // Trận mở từ nút bấm có một mục lịch sử riêng, để Back dừng lại ở trang này mà hỏi (MAP-38, MAP-39).
  const hold = useCallback(() => {
    if (held.current) return;
    held.current = true;
    window.history.pushState(window.history.state, '');
  }, []);
  const toPick = useCallback(() => {
    setLeaving(false);
    setView('pick');
  }, [setLeaving]);
  // Về màn chọn từ trong trang thì trả lại mục lịch sử đó, để lần Back sau không bị dư một nhịp.
  const going = useRef(false); // đang chờ popstate, để bấm dồn không lùi hai nhịp
  const leave = useCallback(() => {
    if (going.current) return;
    if (!held.current) return toPick();
    going.current = true;
    window.history.back();
  }, [toPick]);
  const fighting = view === 'count' || view === 'fight';
  useEffect(() => {
    const back = () => {
      if (!held.current) return;
      held.current = false;
      going.current = false;
      if (!fighting) return toPick();
      if (live.current?.status !== 'play') return hold(); // trận vừa xong: để bé xem kết quả
      if (leavingNow.current) return toPick();
      hold();
      setLeaving(true);
    };
    window.addEventListener('popstate', back);
    return () => window.removeEventListener('popstate', back);
  }, [fighting, hold, toPick, setLeaving]);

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
    setLeaving(false);
    setView('result');
    window.scrollTo(0, 0);
    if (b.status === 'won') play('win');
  }, [update, play, setLeaving]);

  // Trận xong thì ghi thành tích đúng một lần, ngay cả khi bé đóng trang trước màn kết quả.
  useEffect(() => {
    if (!me || !battle || battle.status === 'play' || counted.current === match) return;
    counted.current = match;
    const after = recordBattle(loadRecord(window.localStorage, me.id), battle.status);
    saveRecord(window.localStorage, me.id, after);
    setRecord(after);
    if (stage) {
      const got = starsFor(battle.status, battle.answers.filter((a) => a.correct).length, battle.answers.length);
      const old = loadMap(window.localStorage, me.id);
      const progress = recordStage(old, stage, battle.status, got);
      saveMap(window.localStorage, me.id, progress);
      setMap(progress);
      setEarned({ stars: got, item: battle.status === 'won' ? prizeOf(old, stage) : null });
    }
    const row = toBattleRow(battle, { stage: stage || undefined, id: crypto.randomUUID(), subject: setup.subject, fighter: setup.fighter, foe, played_at: new Date().toISOString() });
    const q = queues(me.id);
    if (row) q.battles.add([row]);
    q.attempts.add(toAttempts(battle));
    void flush(me.id);
    void pushSave(me.id);
  }, [me, battle, match, setup, foe, stage]);

  useEffect(() => {
    if (!me) return;
    const send = () => void flush(me.id);
    send();
    window.addEventListener('online', send);
    return () => window.removeEventListener('online', send);
  }, [me]);

  // Trả lời đúng thì tự đi tiếp; sai hay hết giờ thì chờ bé đọc giải thích (BTL-12).
  const lastCorrect = battle?.phase === 'reveal' && battle.answers.at(-1)?.correct === true;
  const bigHit = fx?.by === 'me' && fx.hit.special;
  const wait = fx?.hit.blocked ? BLOCK_MS[solid ? 'solid' : 'flat'] : 0;
  const over = battle ? battle.status !== 'play' : false;
  useEffect(() => {
    if (view !== 'fight' || !lastCorrect) return;
    const t = window.setTimeout(advance, wait + (over ? KO_MS : bigHit ? SPECIAL_MS : NEXT_MS));
    return () => window.clearTimeout(t);
  }, [view, lastCorrect, over, bigHit, wait, advance, battle?.round]);

  useEffect(() => {
    if (!asking || leaving) return;
    const key = (e: KeyboardEvent) => {
      if (!e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey && /^[1-4]$/.test(e.key)) choose(Number(e.key) - 1);
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [asking, leaving, choose]);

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
  if (!map || !me) return null;
  const enterStage = (n: number) => {
    hold();
    begin({ ...setup, subject: 'mix' }, randomSeed(), map, false, n);
  };
  const quick = () => {
    hold();
    begin(setup, randomSeed(), map);
  };
  const putOn = (id: ItemId) => {
    const now = loadMap(window.localStorage, me.id);
    const progress = { ...now, worn: wear(now.worn, id) };
    saveMap(window.localStorage, me.id, progress);
    setMap(progress);
    void pushSave(me.id);
  };
  const hero = (who: ActorId, glad: boolean, look?: FoeLook) => <Hero who={who} glad={glad} look={look} worn={map.worn} solid={solid} onFlat={flatten} />;
  const pickFighter = (fighter: FighterId) => setSetup({ ...setup, fighter });
  if (gear) return <GearScreen items={map.items} worn={map.worn} fighter={setup.fighter} onFighter={pickFighter} onWear={putOn} hero={hero} />;
  if (adventure && (view === 'pick' || !battle))
    return <MapScreen stars={map.stars} items={map.items} extra={(n) => extraMs(map, n) > 0} grade={mapGrade(me)} from={me.levels?.battle} fighter={setup.fighter} onFighter={pickFighter} onFight={enterStage} hero={hero} />;
  if (view === 'pick' || !battle) return <PickScreen hero={hero} solid={solid} setup={setup} record={record} onChange={setSetup} onFight={quick} />;
  if (view === 'result')
    return (
      <ResultScreen
        won={stage ? { n: stage, stars: earned.stars, item: earned.item, items: map.items, worn: map.worn, onWear: putOn, best: map.stars[stage - 1], next: stage < STAGES && isOpen(map.stars, stage + 1, mapGrade(me)) ? () => enterStage(stage + 1) : null } : null}
        hero={hero} battle={battle} setup={setup} foe={foe} record={record} profileId={me.id} match={match} onAgain={() => (stage ? enterStage(stage) : quick())} onPick={leave} />
    );
  return (
    <>
    {leaving && !over && <LeaveFight onStay={() => setLeaving(false)} onLeave={leave} />}
    <FightScreen
      solid={solid}
      onFlat={flatten}
      battle={battle}
      setup={setup}
      foe={foe}
      stage={stage}
      worn={worn}
      playerName={me.name ?? 'You'}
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
    </>
  );
}

export function Shell({ children }: { children: ReactNode }) {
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
      <div className={`grid gap-2 ${items.length === 5 ? 'grid-cols-2 *:last:col-span-2 md:grid-cols-5 md:*:last:col-span-1' : 'grid-cols-3'}`}>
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

function Body({ who, face, flip, look, worn }: { worn?: Worn; who: ActorId; face: 'ready' | 'hit' | 'glad'; flip?: boolean; look?: FoeLook }) {
  return isMonster(who) ? <Monster who={who} look={look} face={face} flip={flip} className="w-full" /> : <Fighter who={who} worn={worn} face={face} flip={flip} className="w-full" />;
}
type Look3D = { solid: boolean; onFlat: () => void };
type ShowHero = (who: ActorId, glad: boolean, look?: FoeLook) => ReactNode;
function Hero({ who, glad, look, worn, solid, onFlat }: Look3D & { worn?: Worn; who: ActorId; glad: boolean; look?: FoeLook }) {
  if (solid) return <Portrait3D who={who} glad={glad} look={look} worn={worn} onFail={onFlat} className="w-full" />;
  // Quái vật có cấp và boss to hơn khung ảnh nên thu cả hình lại, chân đứng nguyên chỗ (MAP-37).
  const fit = look?.rank ? 0.74 / (scaleOf(look) * (look.boss ? 1.2 : 1)) : 1;
  return (
    <div className={glad ? 'btl-cheer' : 'btl-idle'} style={fit < 1 ? { scale: String(fit), transformOrigin: '48% 96%' } : undefined}>
      <Body who={who} look={look} worn={worn} face={glad ? 'glad' : 'ready'} />
    </div>
  );
}

function PickScreen({ hero, solid, setup, record, onChange, onFight }: { hero: ShowHero; solid: boolean; setup: Setup; record: BattleRecord | null; onChange: (s: Setup) => void; onFight: () => void }) {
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
      <ModeTabs now="quick" />
      <p className="text-lg">Answer fast to hit hard. Wrong answer? The monster hits you! Monster charging? Answer right to block!</p>
      <div role="group" aria-label="Fighter" className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {FIGHTER_IDS.map((n) => {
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
              <span className={solid ? 'w-[86%] max-w-44' : 'w-[62%] max-w-32 pt-3'}>
                {hero(n, on)}
              </span>
              <span className="text-xl font-extrabold">{f.name}</span>
              <span className="font-bold text-lilac">
                {f.kind} <span className="ja whitespace-nowrap">{f.ja}</span>
              </span>
            </button>
          );
        })}
      </div>
      <Options label="Subject" items={PICK_ORDER.map((id) => ({ id, ...SUBJECT_INFO[id] }))} value={setup.subject} onPick={(subject) => onChange({ ...setup, subject })} />
      <Options label="Level" items={LEVELS.map((id) => ({ id, ...LEVEL_INFO[id] }))} value={setup.level} onPick={(level) => onChange({ ...setup, level })} />
      <button type="button" onClick={onFight} className="sticky bottom-3 z-10 mt-2 min-h-16 rounded-2xl bg-coral text-3xl font-extrabold text-night shadow-[0_6px_0_#c9473a] active:translate-y-1">
        Fight!
        <span className="block text-lg leading-tight">
          {SUBJECT_INFO[setup.subject].name} · {LEVEL_INFO[setup.level].name}
        </span>
      </button>
    </Shell>
  );
}

// ---------- trận đấu ----------

function LeaveFight({ onStay, onLeave }: { onStay: () => void; onLeave: () => void }) {
  const box = useRef<HTMLDialogElement>(null);
  useEffect(() => box.current?.showModal(), []);
  // Esc: tự đóng qua state, vì trình duyệt đóng hộp trước rồi mới báo `close`, Back lọt vào giữa thì mất trận (MAP-38, MAP-39).
  const stay = (e: SyntheticEvent) => {
    e.preventDefault();
    onStay();
  };
  return (
    <dialog ref={box} aria-labelledby="btl-leave" onCancel={stay} onClose={onStay} className="m-auto w-[min(92vw,24rem)] rounded-3xl border-4 border-lilac bg-night-2 p-5 text-center text-white backdrop:bg-black/60">
      <h2 id="btl-leave" className="text-2xl font-extrabold">
        Leave this fight?
      </h2>
      <p className="mt-1 text-lg">The clock is still running. If you leave, this fight is lost.</p>
      <div className="mt-4 flex flex-col gap-3">
        <button type="button" autoFocus onClick={onStay} className="min-h-14 rounded-2xl bg-mint text-xl font-extrabold text-night">
          Keep fighting
        </button>
        <button type="button" onClick={onLeave} className="min-h-12 rounded-2xl border-2 border-lilac text-lg font-extrabold text-lilac">
          Leave
        </button>
      </div>
    </dialog>
  );
}

export function Health({ name, hp, max, side }: { name: string; hp: number; max: number; side: 'me' | 'foe' }) {
  const low = hp <= max * 0.3;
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
        <span className="btl-hp-ghost absolute inset-0 bg-white" style={{ transform: `scaleX(${hp / max})`, transformOrigin: side === 'me' ? 'right' : 'left' }} />
        <span className={`btl-hp absolute inset-0 ${low ? 'bg-[#ff4d5e]' : 'bg-linear-to-b from-[#ffe26b] to-[#ff9f1c]'}`} style={{ transform: `scaleX(${hp / max})`, transformOrigin: side === 'me' ? 'right' : 'left' }} />
      </div>
    </div>
  );
}

// Chờ đòn đang diễn xong mới hiện, để không đè lên tên chiêu; đòn sau tới thì thôi hẳn (MAP-36).
// Hẹn giờ mới gỡ chữ, không trông vào animation: khi giảm chuyển động thì animation không chạy (BH-22).
function PowerUp({ busy }: { busy: boolean }) {
  const [step, setStep] = useState<'wait' | 'on' | 'done'>('wait');
  if (step === 'wait' && !busy) setStep('on');
  if (step === 'on' && busy) setStep('done');
  useEffect(() => {
    if (step !== 'on') return;
    const id = setTimeout(() => setStep('done'), 2400);
    return () => clearTimeout(id);
  }, [step]);
  if (step !== 'on') return null;
  return (
    <p role="status" className="btl-rage btl-big btl-outline absolute inset-x-0 text-center text-[clamp(1.2rem,min(8cqw,22cqh),3.6rem)] font-extrabold italic leading-none text-[#ff8a5a]">
      Boss power up!
    </p>
  );
}

type Pose = 'idle' | 'windup' | 'attack' | 'special' | 'hurt' | 'down';

function Guard() {
  return (
    <div className="btl-spot btl-spot-me btl-over">
      <span className="btl-word btl-guard ja btl-outline absolute left-1/2 top-[-6%] whitespace-nowrap text-[length:calc(var(--btl-size)*0.2)] font-extrabold text-sky">防御!</span>
    </div>
  );
}

export function Arena({ solid, onFlat, battle, setup, foe, stage, worn, fx, count }: Look3D & { worn: Worn; battle: BattleState; setup: Setup; foe: MonsterId; stage: number; fx: Fx | null; count: number | null }) {
  const rage = raging(battle);
  const look = useMemo(() => (stage ? lookOf(stage, rage) : PLAIN), [stage, rage]);
  const [spent, setSpent] = useState(0); // đòn đã diễn xong
  const fxId = fx?.id ?? 0;
  const long = solid && fx?.hit.special === true;
  const wait = fx?.hit.blocked ? BLOCK_MS[solid ? 'solid' : 'flat'] : 0;
  useEffect(() => {
    if (!fxId) return;
    const t = window.setTimeout(() => setSpent(fxId), wait + (long ? SPECIAL_MS - 100 : FX_MS));
    return () => window.clearTimeout(t);
  }, [fxId, long, wait]);
  // Bản 2D diễn cảnh đỡ thành một nhịp riêng: quái vật đánh vào khiên, hết nhịp chiến binh mới lao sang.
  const [turned, setTurned] = useState(0);
  const guarding = !solid && fx?.hit.blocked === true && turned !== fxId;
  useEffect(() => {
    if (!guarding) return;
    const t = window.setTimeout(() => setTurned(fxId), BLOCK_MS.flat);
    return () => window.clearTimeout(t);
  }, [guarding, fxId]);
  const hit = fx && spent !== fx.id && !guarding ? fx.hit : null;
  const byMe = fx?.by === 'me';
  const by = byMe ? setup.fighter : foe;
  const down = battle.foeHp <= 0 ? 'foe' : battle.hp <= 0 ? 'me' : null;
  const windup = battle.foeMove === 'windup' && battle.phase === 'ask';
  const swing: Pose = hit?.special ? 'special' : 'attack';
  const mePose: Pose = down === 'me' ? 'down' : !hit ? 'idle' : byMe ? swing : 'hurt';
  const foePose: Pose = guarding ? 'attack' : down === 'foe' ? 'down' : windup ? 'windup' : !hit ? 'idle' : byMe ? 'hurt' : 'attack';
  const info = ACTORS[by];
  const color = fx?.move.color ?? info.color;
  const word = hit?.special ? 'ドドーン!' : fx && WORD[fx.move.element];
  const one = (who: 'me' | 'foe', id: ActorId, pose: Pose) => (
    <div className={`btl-spot btl-spot-${who}`} data-testid={`btl-${who}`} data-who={id} data-pose={pose} {...(who === 'foe' ? { 'data-rank': look.rank, 'data-rage': look.rage } : { 'data-gear': Object.values(worn).filter(Boolean).join(' ') })}>
      {!solid && pose === 'windup' && <Circle color={ACTORS[id].color} />}
      {!solid && (
      <div key={pose === 'attack' || pose === 'special' || pose === 'hurt' ? `${pose}${fxId}` : pose} className={`btl-${pose}`}>
        <Body who={id} look={look} worn={worn} flip={who === 'foe'} face={pose === 'hurt' || pose === 'down' ? 'hit' : down && !guarding ? 'glad' : 'ready'} />
      </div>
      )}
    </div>
  );
  const state = useMemo(
    () => ({ me: setup.fighter, foe, windup, down, look, worn, strike: fx ? { id: fx.id, by: fx.by, special: fx.hit.special, blocked: fx.hit.blocked, move: fx.move, foul: fx.foul } : null }) as const,
    [setup.fighter, foe, windup, down, look, worn, fx],
  );
  return (
    <div className={`btl-arena ${solid ? 'btl-solid' : ''} relative overflow-hidden rounded-2xl border-2 border-white/70`}>
      {solid && <Arena3D state={state} onFail={onFlat} />}
      <div key={`shake${hit ? fxId : 0}`} className={`absolute inset-0 ${hit && !solid ? (hit.special ? 'btl-shake-big' : 'btl-shake') : ''}`}>
        {!solid && (
          <div className="btl-cam absolute inset-0">
            <Stage />
          </div>
        )}
        {hit && !solid && <div aria-hidden="true" className="btl-dim absolute inset-0" />}
        {/* Băng tên chiêu nằm sau lưng chiến binh để không che đòn đánh. */}
        {hit?.special && fx && (
          <div key={`cut${fxId}`} data-testid="btl-move" aria-hidden="true" className={`btl-cutin absolute inset-x-0 flex flex-wrap items-center justify-center gap-x-4 py-1 italic ${solid ? 'btl-cutin-3d' : 'border-y-4 border-white'}`} style={solid ? undefined : { background: info.glow }}>
            <span className="ja btl-outline text-[clamp(1.4rem,7cqw,3.5rem)] font-extrabold leading-tight text-sun">{fx.move.ja}</span>
            <span className="btl-outline text-[clamp(1.2rem,6cqw,2.8rem)] font-extrabold leading-tight text-white">{fx.move.name}!</span>
          </div>
        )}
        <div className={`btl-cast ${guarding ? 'btl-guarding' : ''}`}>
          {one('me', setup.fighter, mePose)}
          {one('foe', foe, foePose)}
          {guarding && fx?.foul && (
            <div key={`guard${fxId}`} aria-hidden="true" style={{ '--btl-c': ACTORS[foe].color } as CSSProperties}>
              <div className="btl-spot btl-spot-me btl-fx btl-foul" data-testid="btl-foul">
                <Slash element={fx.foul.element} special={false} flip />
              </div>
              <div className="btl-spot btl-spot-me btl-fx">
                <Shield />
              </div>
              <Guard />
            </div>
          )}
          {hit && fx && (
            <div key={`fx${fxId}`} aria-hidden="true" style={{ '--btl-c': color, '--btl-late': solid ? `${wait}ms` : '0ms' } as CSSProperties}>
              {!solid && <div className={`btl-spot btl-fx ${byMe ? 'btl-spot-foe' : 'btl-spot-me'}`}>
                <Slash element={fx.move.element} special={hit.special} flip={!byMe} />
              </div>}
              {solid && hit.blocked && <Guard />}
              <div className={`btl-spot ${byMe ? 'btl-spot-foe' : 'btl-spot-me'}`}>
                <span className={`btl-damage btl-outline absolute inset-x-0 top-0 text-center text-[length:calc(var(--btl-size)*0.3)] font-extrabold leading-none ${byMe ? 'text-sun' : 'text-[#ff8a94]'}`}>−{byMe ? hit.damage : hit.taken}</span>
                <span className="btl-word ja btl-outline absolute bottom-[16%] left-1/2 whitespace-nowrap text-[length:calc(var(--btl-size)*0.17)] font-extrabold text-white">{word}</span>
              </div>
            </div>
          )}
        </div>
      </div>
      {windup && <p className="btl-warn btl-top absolute inset-x-0 mx-auto w-fit rounded-full bg-[#b3122a] px-4 py-1 text-center font-extrabold text-white">Incoming! Answer now to block!</p>}
      {hit && fx && !hit.special && !windup && (
        <p key={`move${fxId}`} data-testid="btl-move" aria-hidden="true" className="btl-top absolute inset-x-0 mx-auto w-fit rounded-full border-2 bg-night px-4 py-1 text-center font-extrabold text-white" style={{ borderColor: color }}>
          {fx.move.name} <span className="ja text-sun">{fx.move.ja}</span>
        </p>
      )}
      {rage && !down && <PowerUp busy={!!hit || guarding} />}
      {battle.streak >= 2 && !windup && !hit && !guarding && !down && (
        <p className="btl-top absolute inset-x-0 mx-auto w-fit rounded-full bg-night px-3 py-1 font-extrabold text-sun">
          {battle.streak} combo{battle.streak % SPECIAL_EVERY === SPECIAL_EVERY - 1 && ' · next hit is special!'}
        </p>
      )}
      {down && !guarding && <p className="btl-ko btl-ko-late btl-big btl-outline absolute inset-x-0 text-center text-[clamp(4rem,min(24cqw,40cqh),12rem)] font-extrabold italic leading-none text-coral">K.O.!</p>}
      {count !== null && (
        <p key={count} data-testid="btl-count" role="status" className="btl-ko btl-big btl-outline absolute inset-x-0 text-center text-[clamp(5rem,min(30cqw,50cqh),14rem)] font-extrabold leading-none text-sun">
          {count}
        </p>
      )}
    </div>
  );
}

function FightScreen({
  solid,
  onFlat,
  battle,
  setup,
  foe,
  stage,
  worn,
  playerName,
  fx,
  count,
  muted,
  onMute,
  onChoose,
  onNext,
}: Look3D & {
  battle: BattleState;
  setup: Setup;
  foe: MonsterId;
  stage: number;
  worn: Worn;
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
  const panelRef = useRef<HTMLDivElement>(null);
  // Câu mới mở ra từ đầu, dù bé vừa cuộn xuống đọc giải thích (BTL-30).
  useLayoutEffect(() => {
    if (panelRef.current) panelRef.current.scrollTop = 0;
  }, [battle.round]);
  const waiting = reveal && !last?.correct;
  // Bị đánh thì xem hết đòn rồi bảng giải thích mới mở ra, để bảng không che cảnh (BTL-20).
  const [read, setRead] = useState(-1);
  const hurt = fx?.by === 'foe';
  const beaten = battle.hp <= 0;
  useEffect(() => {
    if (!waiting) return;
    const still = !hurt || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const t = window.setTimeout(() => setRead(battle.round), still ? 0 : beaten ? 2200 : 900);
    return () => window.clearTimeout(t);
  }, [waiting, hurt, beaten, battle.round]);
  const explain = waiting && read === battle.round;
  useEffect(() => {
    if (explain) nextRef.current?.focus();
  }, [explain]);
  const left = Math.max(0, 1 - battle.elapsed / limitMs(battle));
  const short = q.choices.every((c) => c.length <= 14 && c.split(' ').every((w) => w.length <= 10));
  return (
    <main className="btl-fight mx-auto flex max-w-3xl flex-col gap-2 px-3 py-2">
      <div className="btl-left flex flex-col gap-2">
      <div className="btl-head flex items-center justify-between gap-2">
        <a href={stage ? '/battle/map' : '/'} className="flex min-h-11 items-center text-lg font-extrabold text-sun">
          {stage ? '← Map' : '← Kids Lab'}
        </a>
        <h1 className="text-center font-extrabold leading-tight text-lilac">
          {stage > 0 && <span className="block text-white">{stageTitle(stage)}</span>}
          Round {battle.round + 1} of {battle.questions.length}
        </h1>
        <button type="button" aria-pressed={muted} onClick={onMute} className="min-h-11 rounded-full border-2 border-lilac px-4 font-bold text-lilac aria-pressed:bg-lilac aria-pressed:text-night">
          Mute
        </button>
      </div>
      <div className="btl-bars flex items-end gap-3">
        <Health name={playerName} hp={battle.hp} max={maxHp(battle)} side="me" />
        <span aria-hidden="true" className="pb-0.5 text-xl font-extrabold italic text-coral">
          VS
        </span>
        <Health name={foeName(foe, stage ? lookOf(stage, false) : PLAIN)} hp={battle.foeHp} max={battle.rules.foeMax} side="foe" />
      </div>
      <Arena solid={solid} onFlat={onFlat} battle={battle} setup={setup} foe={foe} stage={stage} worn={worn} fx={fx} count={count} />
      </div>

      <div ref={panelRef} className={count === null ? 'btl-panel flex min-w-0 flex-col gap-2' : 'hidden'}>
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
          <p data-testid="btl-question" lang={langOf(q)} className={`text-center font-extrabold leading-snug ${q.subject === 'math' && q.prompt.length <= 32 ? 'text-3xl' : 'text-xl'}`}>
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
                  <span data-choice lang={langOf(q)}>{c}</span>
                </button>
              );
            })}
          </div>
        </>
      )}
      <div className={explain ? 'btl-explain sticky bottom-0 flex flex-col gap-2 rounded-2xl border-2 border-lilac bg-night p-3' : ''}>
        <div data-testid="btl-feedback" aria-live="polite" className="min-h-7 overflow-y-auto text-lg font-bold">
          {last?.correct && (
            <p className="text-center text-xl font-extrabold text-mint">
              {fx?.hit.blocked ? 'Blocked! ' : ''}
              {fx?.hit.special ? `${fx.move.name}! ` : ''}Hit! −{fx?.hit.damage ?? 0}
            </p>
          )}
          {explain && (
            <>
              <p className="font-extrabold text-sun">
                {last?.picked === null && battle.hp > 0 ? "Time's up! " : ''}Answer: <span lang={langOf(q)}>{solved(q)}</span>
              </p>
              {q.why.map((w) => (
                <p key={w} lang={langOf(q)}>
                  {w}
                </p>
              ))}
            </>
          )}
        </div>
        {explain && (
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

const stageTitle = (n: number) => {
  const s = stageInfo(n);
  return `${REGIONS[s.region].grade} ${s.boss ? 'Boss' : `Stage ${s.step}`}`;
};
type StageResult = { item: Item | null; items: number[]; worn: Worn; onWear: (id: ItemId) => void; n: number; stars: number; best: number; next: (() => void) | null };

const RESULT = {
  won: { title: 'You win!', ja: '勝利', line: 'Fast brain, strong hit. The monster wants a rematch!' },
  lost: { title: 'Good try!', ja: 'もう一回', line: 'Every fighter trains. Read these answers, then try again!' },
  draw: { title: "It's a draw!", ja: '引き分け', line: 'You are evenly matched. One more round?' },
};

// Nói cho bé biết vì sao được hay chưa được đi tiếp (MAP-04, MAP-05).
function stageLine({ n, stars, best, next }: StageResult, status: 'won' | 'lost' | 'draw') {
  const s = stageInfo(n);
  if (stars >= NEED) {
    if (s.boss) return next ? `${REGIONS[s.region].name} is clear! ${REGIONS[s.region + 1].name} is open.` : 'You cleared the last land. You are a champion!';
    return stars === 3 ? 'Perfect stage! The next monster is a little faster.' : 'Stage clear! Get 90% right for 3 stars.';
  }
  if (best >= NEED) return `You still have your ${best} stars here, and the road is open.`;
  return `${status === 'won' ? 'You won, but the road is still closed.' : 'Read the answers below, then try again!'} You need 2 stars to go on: win with 70% right or more.`;
}

function ResultScreen({ won, hero, battle, setup, foe, record, profileId, match, onAgain, onPick }: { hero: ShowHero; won: StageResult | null; battle: BattleState; setup: Setup; foe: MonsterId; record: BattleRecord | null; profileId: string; match: number; onAgain: () => void; onPick: () => void }) {
  const status = battle.status === 'play' ? 'draw' : battle.status;
  const t = RESULT[status];
  const correct = battle.answers.filter((a) => a.correct).length;
  const missed = battle.answers.filter((a) => !a.correct).map((a) => battle.questions[a.round]);
  const who = status === 'lost' ? foe : setup.fighter;
  const region = won && stageInfo(won.n).boss && status === 'won' ? stageInfo(won.n).region : -1; // vùng vừa hạ boss
  const ko = battle.hp <= 0 || battle.foeHp <= 0;
  return (
    <Shell>
      <div data-testid="btl-result" className="btl-result flex flex-col gap-4">
        <div className="flex flex-col gap-4">
        <div className="flex items-center gap-8 overflow-hidden rounded-2xl p-4" style={{ background: `linear-gradient(120deg, ${ACTORS[who].glow}, #24143a 75%)` }}>
          <div className="w-28 shrink-0 sm:w-40">
            {hero(who, true, status === 'lost' && won ? lookOf(won.n, false) : undefined)}
          </div>
          <div>
            <p className="font-extrabold">{ko ? 'K.O.!' : `All ${battle.questions.length} rounds done!`}</p>
            <h1 className="text-4xl font-extrabold">{t.title}</h1>
            <p className="ja text-xl font-bold">{t.ja}</p>
          </div>
        </div>
        {won && <Stars n={won.stars} title={stageTitle(won.n)} />}
        <p className="text-lg">{won ? stageLine(won, status) : t.line}</p>
        <p className="text-lg font-extrabold">
          {correct} of {battle.answers.length} correct · Best combo {battle.bestStreak}
          {record && record.streak > 1 && ` · ${record.streak} wins in a row`}
        </p>
        </div>
        <div className="flex flex-col gap-4">
        {won?.item && <NewItem item={won.item} worn={won.worn} onWear={() => won.onWear((won.item as Item).id)} />}
        {won && region >= 0 && (
          <p className="font-bold text-mint">
            {won.items[region] === PER_BOSS && !won.item ? 'You already have all 3 treasures of this boss.' : `Treasures of this boss: ${won.items[region]} of ${PER_BOSS}.`}
          </p>
        )}
        <Chest still={!!won?.item} show={status === 'won'} keyId={`battle:${match}`} profileId={profileId} />
        {won ? (
          <div className="grid gap-3 sm:grid-cols-2">
            {won.next && won.best >= NEED && (
              <button type="button" onClick={won.next} className="min-h-14 rounded-2xl bg-coral text-2xl font-extrabold text-night shadow-[0_5px_0_#c9473a] sm:col-span-2">
                Next stage →
              </button>
            )}
            <button type="button" onClick={onAgain} className={won.best >= NEED ? 'min-h-14 rounded-2xl border-2 border-lilac text-xl font-extrabold text-lilac' : 'min-h-14 rounded-2xl bg-coral text-2xl font-extrabold text-night shadow-[0_5px_0_#c9473a]'}>
              {won.best >= NEED ? 'Play again' : 'Try again'}
            </button>
            <button type="button" onClick={onPick} className="flex min-h-14 items-center justify-center rounded-2xl border-2 border-lilac text-xl font-extrabold text-lilac">
              Back to map
            </button>
            <a href={`/battle/gear?fighter=${setup.fighter}`} className="flex min-h-12 items-center justify-center text-lg font-extrabold text-sun underline sm:col-span-2">
              My Gear
            </a>
          </div>
        ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          <button type="button" onClick={onAgain} className="min-h-14 rounded-2xl bg-coral text-2xl font-extrabold text-night shadow-[0_5px_0_#c9473a]">
            Fight again
          </button>
          <button type="button" onClick={onPick} className="min-h-14 rounded-2xl border-2 border-lilac text-xl font-extrabold text-lilac">
            Change fighter
          </button>
        </div>
        )}
        </div>
        {missed.length > 0 && (
          <section aria-labelledby="btl-review">
            <h2 id="btl-review" className="text-2xl font-extrabold">
              Train these
            </h2>
            <ul className="mt-2 flex flex-col divide-y-2 divide-night-3">
              {missed.map((q) => (
                <li key={q.prompt} lang={langOf(q)} className="py-3">
                  <p className="font-extrabold">{q.prompt}</p>
                  <p className="font-extrabold text-mint">{solved(q)}</p>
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
