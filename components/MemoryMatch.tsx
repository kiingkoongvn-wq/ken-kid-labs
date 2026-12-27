'use client';
// Memory Match (MEM-11..18): chọn chủ đề → lật thẻ tìm cặp hình + chữ → điều thú vị → kết quả vào hàng đợi rồi gửi /api/attempts.
// Đọc to bằng speechSynthesis có sẵn của trình duyệt (không gọi dịch vụ ngoài). Tầng lưu trong localStorage và đồng bộ với máy chủ (saveSync.ts).
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { api, type Profile } from './api.ts';
import { enter } from './saveSync.ts';
import Shell, { Split, Left, Right, Below } from './GameShell.tsx';
import Companion from './Companion.tsx';
import Celebration from './Celebration.tsx';
import { companionFor, pickLine } from '@/lib/game/companions.ts';
import { createQueue } from '@/lib/game/queue.ts';
import {
  THEMES,
  deal,
  start,
  flip,
  hide,
  isDone,
  result,
  nextTier,
  loadTier,
  saveTier,
  toAttempt,
  isTheme,
  pairById,
  type Dealt,
  type GameState,
  type MemTier,
  type Result,
  type Theme,
  type TierState,
} from '@/lib/game/memory.ts';

const THEME_INFO: Record<Theme, { name: string; ja: string; emoji: string }> = {
  planets: { name: 'Planets & Space', ja: '宇宙', emoji: '🪐' },
  animals: { name: 'Animals', ja: '動物', emoji: '🐘' },
  body: { name: 'Human Body', ja: '人体', emoji: '🧠' },
  weather: { name: 'Weather', ja: '天気', emoji: '🌈' },
  plants: { name: 'Plants', ja: '植物', emoji: '🌻' },
};
// Thời gian hai thẻ khác cặp còn ngửa trước khi tự úp lại (MEM-07, tối đa 2 giây).
const FLIP_BACK_MS = 1100;

type Attempt = Record<string, unknown>;
type Game = { dealt: Dealt; state: GameState; started: number; saveTier: boolean };

const randomSeed = () => Math.floor(Math.random() * 2 ** 30) + 1;
const storage = () => window.localStorage;

export default function MemoryMatch() {
  const [me, setMe] = useState<Profile | null>(null);
  const [view, setView] = useState<'loading' | 'signin' | 'pick' | 'play'>('loading');
  const [tiers, setTiers] = useState<Record<string, TierState>>({});
  const [game, setGame] = useState<Game | null>(null);
  const [fact, setFact] = useState('');
  const [done, setDone] = useState<Result | null>(null);
  const [muted, setMuted] = useState(false);
  // Lần lật gần nhất: ghép được cặp (correct) hay hai thẻ khác nhau (wrong); null là chưa có (CMP-10, CMP-11).
  const [mood, setMood] = useState<{ kind: 'correct' | 'wrong'; n: number } | null>(null);
  const mutedRef = useRef(false);
  mutedRef.current = muted;
  // Kết quả ván xong trước khi biết hồ sơ (hiếm): giữ lại, đưa vào hàng đợi khi có hồ sơ.
  const pending = useRef<Attempt[]>([]);

  const queue = useMemo(() => (me && typeof window !== 'undefined' ? createQueue<Attempt>(window.localStorage, `kl_queue_${me.id}`, true) : null), [me]);
  const flush = useCallback(() => {
    queue?.flush(async (batch) => {
      const r = await api.attempts(batch, me?.id);
      // 400: dữ liệu hỏng, bỏ để hàng đợi không kẹt mãi; lỗi khác thì giữ lại gửi sau.
      return r.ok || r.status === 400;
    });
  }, [queue, me]);

  const readTiers = (id: string) => Object.fromEntries(THEMES.map((t) => [t, loadTier(storage(), id, t)]));

  const begin = useCallback((theme: Theme, tier: MemTier, seed: number, keepTier: boolean) => {
    setFact('');
    setDone(null);
    setMood(null);
    const dealt = deal(theme, tier, seed);
    setGame({ dealt, state: start(dealt), started: Date.now(), saveTier: keepTier });
    setView('play');
  }, []);

  useLayoutEffect(() => {
    // /memory?theme=…&tier=…&seed=… bỏ qua màn chọn chủ đề; tier trong query chỉ dùng cho ván này.
    // Có đủ theme và tier thì chia bài ngay, không chờ /api/me; thiếu tier thì chờ hồ sơ để đọc tầng đã lưu.
    const q = new URLSearchParams(window.location.search);
    const theme = q.get('theme');
    const t = Number(q.get('tier'));
    const s = Number(q.get('seed'));
    const seed = Number.isInteger(s) && s > 0 ? s : randomSeed();
    const override = t === 1 || t === 2 || t === 3;
    if (isTheme(theme) && override) begin(theme, t as MemTier, seed, false);
    (async () => {
      const r = await enter().catch(() => null);
      if (!r?.ok || !r.data) {
        setGame(null);
        return setView('signin');
      }
      const profile = r.data as unknown as Profile;
      setMe(profile);
      setTiers(readTiers(profile.id));
      if (!isTheme(theme)) return setView('pick');
      const fixed = profile.levels?.memory as MemTier | undefined;
      if (!override) begin(theme, fixed ?? loadTier(storage(), profile.id, theme).tier, seed, !fixed);
    })();
  }, [begin]);

  useEffect(() => {
    if (!queue) return;
    if (pending.current.length) queue.add(pending.current.splice(0));
    flush();
    const online = () => flush();
    window.addEventListener('online', online);
    return () => window.removeEventListener('online', online);
  }, [queue, flush]);

  // Hai thẻ ngửa khác cặp: tự úp lại sau một lúc.
  const upCount = game ? game.state.status.filter((x) => x === 'up').length : 0;
  useEffect(() => {
    if (upCount < 2) return;
    const id = window.setTimeout(() => setGame((g) => (g ? { ...g, state: hide(g.state) } : g)), FLIP_BACK_MS);
    return () => window.clearTimeout(id);
  }, [upCount]);

  // Tắt tiếng thì dừng luôn câu đang đọc.
  useEffect(() => {
    if (muted) synth()?.cancel();
  }, [muted]);

  const speak = (text: string) => {
    if (mutedRef.current) return;
    const s = synth();
    const Utterance = typeof window !== 'undefined' ? window.SpeechSynthesisUtterance : undefined;
    if (!s || typeof Utterance !== 'function') return;
    try {
      const u = new Utterance(text);
      u.lang = 'en-US';
      s.speak(u);
    } catch {
      // Trình duyệt không đọc được: vẫn chơi bình thường.
    }
  };

  const finish = (g: Game, next: GameState) => {
    const res = result(next, Date.now() - g.started);
    if (!res) return;
    setDone(res);
    const attempt = toAttempt(g.dealt, res);
    if (!queue || !me) {
      pending.current.push(attempt);
      return;
    }
    queue.add([attempt]);
    flush();
    if (g.saveTier) {
      const t = nextTier(loadTier(storage(), me.id, g.dealt.theme), res.stars);
      saveTier(storage(), me.id, g.dealt.theme, t);
      setTiers(readTiers(me.id));
    }
  };

  const onCard = (i: number) => {
    if (!game || done) return;
    const next = flip(game.state, i);
    if (next === game.state) return;
    setGame({ ...game, state: next });
    const card = next.cards[i];
    if (card.kind === 'text') speak(card.label);
    if (next.status[i] === 'matched') setMood({ kind: 'correct', n: next.turns });
    else if (next.status.filter((x) => x === 'up').length >= 2) setMood({ kind: 'wrong', n: next.turns });
    if (next.status[i] === 'matched') {
      const p = pairById(game.dealt.theme, card.pair);
      if (p) {
        setFact(p.fact);
        speak(p.fact);
      }
    }
    if (isDone(next)) finish(game, next);
  };

  // LVL-09: bố mẹ đã đặt level thì mọi chủ đề chơi đúng tầng đó, không tự lên xuống.
  const fixed = me?.levels?.memory as MemTier | undefined;
  if (view === 'loading') return <Shell><p className="text-lilac">Loading…</p></Shell>;
  if (view === 'signin')
    return (
      <Shell>
        <h1 className="text-3xl font-extrabold">Memory Match</h1>
        <p className="text-lilac">Please choose your player first.</p>
        <a href="/" className="mt-4 inline-block self-start rounded-full bg-sun px-6 py-3 text-xl font-extrabold text-night">
          Go to start
        </a>
      </Shell>
    );
  if (view === 'pick' || !game)
    return (
      <Shell wide>
        <h1 className="text-3xl font-extrabold">
          Memory Match <span className="ja block text-lg text-sun">記憶ゲーム</span>
        </h1>
        <p className="text-lilac">Pick a theme. Match each picture with its word.</p>
        <div className="grid grid-cols-2 gap-3 wide:grid-cols-3">
          {THEMES.map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => begin(t, fixed ?? tiers[t]?.tier ?? 1, randomSeed(), !fixed)}
              className="flex flex-col items-start rounded-3xl bg-night-2 p-4 text-left shadow-[0_4px_0_rgba(0,0,0,.35)]"
            >
              <span aria-hidden="true" className="text-3xl">
                {THEME_INFO[t].emoji}
              </span>
              <span className="text-xl font-extrabold">{THEME_INFO[t].name}</span>
              <span className="ja text-sm text-lilac">{THEME_INFO[t].ja}</span>
              <span className="mt-1 rounded-full bg-night-3 px-3 py-0.5 text-sm font-bold">Tier {fixed ?? tiers[t]?.tier ?? 1}</span>
            </button>
          ))}
        </div>
      </Shell>
    );

  const { dealt, state } = game;
  const info = THEME_INFO[dealt.theme];
  const who = companionFor('memory');
  const pairs = state.cards.length / 2;
  return (
    <Shell wide top={<p className="font-bold text-lilac">Turns: {state.turns}</p>}>
      <Split>
      <Left>
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-extrabold">
          {info.name} <span className="text-base font-bold text-lilac">· Tier {dealt.tier}</span>
        </h1>
        <button
          type="button"
          aria-pressed={muted}
          onClick={() => setMuted((m) => !m)}
          className={`h-11 shrink-0 rounded-full border-2 px-4 font-bold ${muted ? 'border-sun bg-sun text-night' : 'border-lilac text-lilac'}`}
        >
          <span aria-hidden="true">{muted ? '🔇' : '🔊'} </span>Mute
        </button>
      </div>
      <Companion character={who} expression={mood?.kind === 'correct' ? 'cheer' : 'thinking'} line={pickLine(who, mood?.kind ?? 'start', mood?.n ?? 0)} />

      </Left>
      <Right>
      <div data-testid="memory-grid" className={`grid gap-2 ${dealt.cols === 3 ? 'grid-cols-3 wide:grid-cols-4' : 'grid-cols-4'}`}>
        {state.cards.map((c, i) => {
          const st = state.status[i];
          const pair = pairById(dealt.theme, c.pair);
          const word = pair?.name ?? pair?.word ?? '';
          const base = 'min-h-[72px] min-w-[44px] wide:min-h-[clamp(72px,16svh,132px)] rounded-2xl p-1 font-extrabold select-none touch-manipulation [overflow-wrap:anywhere]';
          if (st === 'down')
            return (
              <button key={i} type="button" aria-label={`Card ${i + 1}, hidden`} onClick={() => onCard(i)} className={`${base} bg-night-3 text-3xl text-sun shadow-[0_4px_0_rgba(0,0,0,.35)]`}>
                <span aria-hidden="true">?</span>
              </button>
            );
          const look = st === 'matched' ? 'bg-mint text-night' : 'bg-white text-night';
          const extra = st === 'matched' ? { 'aria-disabled': true as const } : {};
          if (c.kind === 'picture')
            return (
              <button key={i} type="button" aria-label={`Picture: ${word}`} onClick={() => onCard(i)} className={`${base} ${look} text-4xl`} {...extra}>
                <span aria-hidden="true">{c.label}</span>
              </button>
            );
          return (
            <button key={i} type="button" onClick={() => onCard(i)} className={`${base} ${look} ${dealt.tier === 3 ? 'text-xs leading-tight sm:text-sm' : dealt.theme === 'animals' ? 'break-words px-0.5 text-sm leading-tight tracking-tight sm:text-base sm:tracking-normal' : 'text-sm sm:text-lg'}`} {...extra}>
              {c.label}
            </button>
          );
        })}
      </div>

      </Right>
      <Below>
      <p aria-live="polite" className="min-h-12 rounded-2xl bg-night-2 p-3 text-lg font-bold">
        {fact}
      </p>

      {done && me && <Celebration reveal game="memory" profileId={me.id} result={{ correct: Math.round((pairs * done.stars) / 3), total: pairs, stars: done.stars }} />}

      {done && (
        <section className="flex flex-col gap-2 rounded-3xl bg-night-2 p-4">
          <h2 className="text-2xl font-extrabold">
            All matched! <span className="ja text-sun">よくできました！</span>
          </h2>
          <p className="text-xl font-bold">{done.turns} turns</p>
          <p className="text-xl font-bold">
            <span aria-hidden="true" className="mr-2 text-sun">
              {'★'.repeat(done.stars)}
              {'☆'.repeat(3 - done.stars)}
            </span>
            <span>{done.stars === 1 ? '1 star' : `${done.stars} stars`}</span>
          </p>
          <div className="mt-2 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => begin(dealt.theme, fixed ?? ((me ? loadTier(storage(), me.id, dealt.theme).tier : dealt.tier) as MemTier), randomSeed(), !fixed)}
              className="h-12 rounded-full bg-sun px-5 text-lg font-extrabold text-night shadow-[0_4px_0_#c99a00]"
            >
              Play again
            </button>
            <button type="button" onClick={() => setView('pick')} className="h-12 rounded-full border-2 border-lilac px-5 font-bold text-lilac">
              Choose a theme
            </button>
          </div>
        </section>
      )}
      </Below>
      </Split>
    </Shell>
  );
}

function synth(): SpeechSynthesis | undefined {
  if (typeof window === 'undefined') return undefined;
  const s = (window as { speechSynthesis?: SpeechSynthesis }).speechSynthesis;
  return s && typeof s.speak === 'function' ? s : undefined;
}
