'use client';
// Science Quiz (SCI-13..22): chọn chủ đề và tầng → trạm 10 câu (giải thích sau mỗi câu, câu sai hỏi lại một lần) → kết quả.
// Kết quả vào hàng đợi rồi gửi /api/attempts khi trạm kết thúc. Đọc to bằng speechSynthesis của trình duyệt, chỉ khi bé bấm.
// Tầng đã mở và sao lưu trong localStorage và đồng bộ với máy chủ (saveSync.ts).
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api, type Profile } from './api.ts';
import { enter } from './saveSync.ts';
import ScienceChoices from './ScienceChoices.tsx';
import HelpCompanion from './HelpCompanion.tsx';
import { useHelps } from './useHelps.ts';
import Celebration from './Celebration.tsx';
import BoostBurst, { useBoost } from './Boost.tsx';
import Chest from './Chest.tsx';
import { earnsChest } from '@/lib/game/stickers.ts';
import { isHard } from '@/lib/game/boost.ts';
import { companionFor, pickLine } from '@/lib/game/companions.ts';
import { createQueue } from '@/lib/game/queue.ts';
import { cleanLevels, type Levels } from '@/lib/game/levels.ts';
import { ALL_TIERS_OPEN, isTierOpen } from '@/lib/game/tiers.ts';
import {
  TOPICS,
  isTopic,
  buildStation,
  start,
  current,
  feedback,
  answer,
  next,
  isDone,
  help5050,
  canSkip,
  skip,
  eliminated,
  canHelp,
  finish,
  loadProgress,
  saveProgress,
  afterStation,
  toAttempts,
  markHint,
  hasMaster,
  type Progress,
  type SciTier,
  type State,
  type StationResult,
  type Topic,
} from '@/lib/game/science.ts';

const TOPIC_INFO: Record<Topic, { name: string; ja: string; emoji: string }> = {
  life: { name: 'Living Things', ja: '生き物', emoji: '🌱' },
  matter: { name: 'Matter', ja: '物質', emoji: '🧪' },
  earth_space: { name: 'Earth & Space', ja: '地球と宇宙', emoji: '🌏' },
  body: { name: 'Human Body', ja: '人体', emoji: '🧠' },
  energy: { name: 'Energy', ja: 'エネルギー', emoji: '⚡' },
};
const TIER_NAME: Record<SciTier, string> = { 1: 'Easy', 2: 'Medium', 3: 'Hard', 4: 'Expert', 5: 'Master' };
const TIERS: SciTier[] = [1, 2, 3, 4, 5];
// Tầng 5 hiện khi máy chủ báo đã mở, hoặc máy này đã có sao tầng 5 (khi mất mạng).
const masterOpen = (topic: Topic, progress: Progress | null, levels: Levels | null) => hasMaster(topic) && (levels?.[topic].top === 5 || (progress?.[topic].stars[4] ?? 0) > 0);
const starsText = (n: number) => (n === 1 ? '1 star' : `${n} stars`);

type Attempt = Record<string, unknown>;
type Play = { topic: Topic; tier: SciTier; state: State };
type Done = { result: StationResult; unlocked: SciTier | null };

const randomSeed = () => Math.floor(Math.random() * 2 ** 30) + 1;

export default function Science() {
  const [me, setMe] = useState<Profile | null>(null);
  const [view, setView] = useState<'loading' | 'signin' | 'pick' | 'play' | 'result'>('loading');
  const [progress, setProgress] = useState<Progress | null>(null);
  const [play, setPlay] = useState<Play | null>(null);
  const [done, setDone] = useState<Done | null>(null);
  const [muted, setMuted] = useState(false);
  const [canSpeak, setCanSpeak] = useState(false);
  const shownAt = useRef(Date.now());
  const nextRef = useRef<HTMLButtonElement>(null);
  const [round, setRound] = useState(0);
  const [levels, setLevels] = useState<Levels | null>(null);

  // Tầng gợi ý của từng chủ đề tính trên máy chủ từ kết quả đã ghi (MHA-05, MHA-06); lỗi thì bỏ qua.
  const readLevels = useCallback(async () => {
    const r = await api.levels().catch(() => null);
    const lv = r?.ok ? cleanLevels(r.data) : null;
    if (lv) setLevels(lv);
    return lv;
  }, []);

  const queue = useMemo(() => (me && typeof window !== 'undefined' ? createQueue<Attempt>(window.localStorage, `kl_queue_${me.id}`, true) : null), [me]);
  const flush = useCallback(() => {
    queue?.flush(async (batch) => {
      const r = await api.attempts(batch, me?.id);
      // 400: dữ liệu hỏng, bỏ để hàng đợi không kẹt mãi; lỗi khác thì giữ lại gửi sau.
      return r.ok || r.status === 400;
    });
  }, [queue, me]);

  const begin = useCallback((topic: Topic, tier: SciTier, seed: number) => {
    setRound((r) => r + 1);
    setDone(null);
    setPlay({ topic, tier, state: start(buildStation(topic, tier, seed)) });
    shownAt.current = Date.now();
    setView('play');
  }, []);

  useEffect(() => {
    setCanSpeak(!!synth());
    (async () => {
      const r = await enter().catch(() => null);
      if (!r?.ok || !r.data) return setView('signin');
      const profile = r.data as unknown as Profile;
      setMe(profile);
      const saved = loadProgress(window.localStorage, profile.id);
      setProgress(saved);
      // /science?topic=…&tier=…&seed=… bỏ qua màn chọn chủ đề (SCI-14); thiếu hay sai thì hiện màn chọn.
      const q = new URLSearchParams(window.location.search);
      const topic = q.get('topic');
      const tier = q.get('tier') ?? '';
      const s = Number(q.get('seed'));
      const seed = Number.isInteger(s) && s > 0 ? s : randomSeed();
      if (isTopic(topic) && /^[1234]$/.test(tier)) begin(topic, Number(tier) as SciTier, seed);
      // Tầng 5 chỉ vào được khi đã mở (MHA-09).
      else if (isTopic(topic) && tier === '5' && masterOpen(topic, saved, await readLevels())) begin(topic, 5, seed);
      else setView('pick');
    })();
  }, [begin, readLevels]);

  useEffect(() => {
    if (view === 'pick') readLevels();
  }, [view, readLevels]);

  useEffect(() => {
    if (!queue) return;
    flush();
    const online = () => flush();
    window.addEventListener('online', online);
    return () => window.removeEventListener('online', online);
  }, [queue, flush]);

  // Tắt tiếng thì dừng luôn câu đang đọc.
  useEffect(() => {
    if (muted) synth()?.cancel();
  }, [muted]);

  // Sau khi trả lời, nút Next nhận focus (SCI-16).
  const answered = play ? feedback(play.state) !== null : false;
  useEffect(() => {
    if (answered) nextRef.current?.focus();
  }, [answered, play?.state.pos]);

  const speak = (texts: string[]) => {
    if (muted) return;
    const s = synth();
    const Utterance = window.SpeechSynthesisUtterance;
    if (!s || typeof Utterance !== 'function') return;
    try {
      s.cancel?.();
      for (const t of texts) {
        const u = new Utterance(t);
        u.lang = 'en-US';
        s.speak(u);
      }
    } catch {
      // Trình duyệt không đọc được: vẫn chơi bình thường.
    }
  };

  const onPick = (i: number) => {
    if (!play) return;
    const state = answer(play.state, i, Date.now() - shownAt.current);
    if (state === play.state) return;
    setPlay({ ...play, state });
    // Trạm kết thúc: gửi kết quả, cập nhật tầng và sao (SCI-10, SCI-12, SCI-20).
    const result = finish(state);
    if (!result || !me || !progress) return;
    queue?.add(toAttempts(state));
    flush();
    const after = afterStation(progress, play.topic, play.tier, result);
    saveProgress(window.localStorage, me.id, after);
    setProgress(after);
    setDone({ result, unlocked: !ALL_TIERS_OPEN && after[play.topic].unlocked > progress[play.topic].unlocked ? after[play.topic].unlocked : null });
  };

  const onNext = () => {
    if (!play) return;
    synth()?.cancel?.();
    if (isDone(play.state)) return setView('result');
    setPlay({ ...play, state: next(play.state) });
    shownAt.current = Date.now();
  };

  // Hiệu ứng động viên (BST-09..13): gọi hook trước mọi lần return sớm.
  const helps = useHelps();
  // Dùng thẻ Hint ở câu nào thì đánh dấu câu đó (MHA-03).
  const hintsUsed = useRef(0);
  useEffect(() => {
    if (helps.used > hintsUsed.current) setPlay((p) => (p ? { ...p, state: markHint(p.state) } : p));
    hintsUsed.current = helps.used;
  }, [helps.used]);
  const boostFb = play && view === 'play' ? feedback(play.state) : null;
  const boost = useBoost(`${round}:${play?.state.pos ?? -1}`, boostFb ? boostFb.ok : null, play ? isHard('science', play.tier) : false);

  if (view === 'loading') return <Shell><p className="text-lilac">Loading…</p></Shell>;
  if (view === 'signin')
    return (
      <Shell>
        <h1 className="text-3xl font-extrabold">Science Quiz</h1>
        <p className="text-lilac">Please choose your player first.</p>
        <a href="/" className="mt-4 inline-block self-start rounded-full bg-sun px-6 py-3 text-xl font-extrabold text-night">
          Go to start
        </a>
      </Shell>
    );

  if (view === 'pick' || !play || !progress)
    return (
      <Shell>
        <h1 className="text-3xl font-extrabold">
          Science Quiz <span className="ja block text-lg text-sun">理科クイズ</span>
        </h1>
        <p className="text-lilac">Pick a topic and any level you like. Get more right to earn more stars.</p>
        {TOPICS.map((t) => {
          const p = progress?.[t] ?? { unlocked: 1 as SciTier, stars: [0, 0, 0, 0] };
          return (
            <section key={t} data-testid={`topic-${t}`} className="rounded-3xl bg-night-2 p-4">
              <h2 className="mb-2 text-xl font-extrabold">
                <span aria-hidden="true" className="mr-2">
                  {TOPIC_INFO[t].emoji}
                </span>
                {TOPIC_INFO[t].name} <span className="ja text-sm text-lilac">{TOPIC_INFO[t].ja}</span>
              </h2>
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                {TIERS.filter((x) => x < 5 || masterOpen(t, progress, levels)).map((tier) => {
                  const open = tier === 5 || isTierOpen(tier, p.unlocked);
                  const mine = levels?.[t].level === tier;
                  return (
                    <button
                      key={tier}
                      type="button"
                      disabled={!open}
                      onClick={() => begin(t, tier, randomSeed())}
                      className={`flex min-h-16 flex-col items-center justify-center rounded-2xl px-1 py-2 font-extrabold text-night disabled:bg-night-3 disabled:text-lilac disabled:shadow-none ${tier === 5 ? 'col-span-2 bg-grape shadow-[0_4px_0_#7d55d6] sm:col-span-4' : 'bg-sun shadow-[0_4px_0_#c99a00]'} ${mine ? 'outline outline-4 outline-offset-2 outline-white' : ''}`}
                    >
                      <span className="text-lg">
                        {TIER_NAME[tier]}
                        {tier === 5 && <span className="ja text-sm"> 達人・上級</span>}
                      </span>{' '}
                      <span className="text-sm font-bold">{open ? starsText(p.stars[tier - 1] ?? 0) : 'Locked'}</span>{' '}
                      {mine && <span className="mt-0.5 rounded-full bg-night px-2 text-xs font-bold text-white">Your level</span>}
                    </button>
                  );
                })}
              </div>
            </section>
          );
        })}
      </Shell>
    );

  const info = TOPIC_INFO[play.topic];
  if (view === 'result' && done) {
    const { result, unlocked } = done;
    return (
      <Shell>
        <Celebration game="science" profileId={me?.id ?? ''} result={{ correct: result.correct, total: 10, stars: result.stars }} />
        <section data-testid="science-result" className="flex flex-col gap-2 rounded-3xl bg-night-2 p-4">
          <h1 className="text-2xl font-extrabold">
            Station complete! <span className="ja text-sun">よくできました！</span>
          </h1>
          <p className="text-xl font-bold">{result.correct} of 10 correct </p>
          <p className="text-xl font-bold">
            <span aria-hidden="true" className="mr-2 text-sun">
              {'★'.repeat(result.stars)}
              {'☆'.repeat(3 - result.stars)}
            </span>
            <span>{starsText(result.stars)}</span>{' '}
          </p>
          {unlocked && <p className="rounded-xl bg-mint/20 px-3 py-2 text-lg font-extrabold text-mint">{TIER_NAME[unlocked]} unlocked</p>}
          {result.stars === 0 && <p className="text-lg text-lilac">Good try! Read the answers again and play one more time. You can do it!</p>}
          <div className="mt-2 flex flex-wrap gap-3">
            <button type="button" onClick={() => begin(play.topic, play.tier, randomSeed())} className="h-12 rounded-full bg-sun px-5 text-lg font-extrabold text-night shadow-[0_4px_0_#c99a00]">
              Play again
            </button>
            <button type="button" onClick={() => setView('pick')} className="h-12 rounded-full border-2 border-lilac px-5 font-bold text-lilac">
              Choose topic
            </button>
          </div>
        </section>
      </Shell>
    );
  }

  const cur = current(play.state);
  const fb = feedback(play.state);
  const gone = eliminated(play.state);
  const q = cur.question;
  const btn = 'h-11 shrink-0 rounded-full border-2 px-4 font-bold';
  // Nhân vật: câu start khi chưa trả lời, correct/wrong sau khi trả lời (CMP-09..11).
  const who = companionFor('science');
  const mood = fb ? (fb.ok ? 'correct' : 'wrong') : 'start';
  return (
    <Shell>
      <h1 className="text-2xl font-extrabold">
        {info.name} <span className="text-base font-bold text-lilac">· {TIER_NAME[play.tier]}</span>
      </h1>
      <p className="font-bold text-lilac">{cur.retry ? `Try again: question ${cur.number} of ${cur.of}` : `Question ${cur.number} of ${cur.of}`}</p>
      <HelpCompanion helps={helps} game="science" character={who} stage={boost.stage} expression={fb ? (fb.ok ? 'cheer' : 'thinking') : 'thinking'} line={pickLine(who, mood, play.state.pos)} answered={!!fb} questionKey={`${round}:${play.state.pos}`} skip={{ used: !!play.state.skipped, canSkip: canSkip(play.state), onSkip: () => { setPlay({ ...play, state: skip(play.state) }); shownAt.current = Date.now(); } }} />
      <BoostBurst boost={boost.boost} streak={boost.streak} character={who} />

      <div className="flex flex-wrap items-center gap-2">
        {canSpeak && (
          <button
            type="button"
            onClick={() => speak(fb ? [fb.explanation] : [q.question, ...q.choices.filter((_, i) => !gone.includes(i))])}
            className={`${btn} border-lilac text-lilac`}
          >
            <span aria-hidden="true">🔈 </span>Read aloud
          </button>
        )}
        <button type="button" disabled={!canHelp(play.state)} onClick={() => setPlay({ ...play, state: help5050(play.state) })} className={`${btn} min-w-11 border-sky text-sky disabled:border-night-3 disabled:text-night-3`}>
          50:50
        </button>
        {canSpeak && (
          <button type="button" aria-pressed={muted} onClick={() => setMuted((m) => !m)} className={`${btn} ml-auto ${muted ? 'border-sun bg-sun text-night' : 'border-lilac text-lilac'}`}>
            <span aria-hidden="true">{muted ? '🔇' : '🔊'} </span>Mute
          </button>
        )}
      </div>

      <p data-testid="science-question" className="rounded-2xl bg-white p-4 text-xl font-extrabold text-night">
        {q.question}
      </p>
      <ScienceChoices choices={q.choices} answer={q.answer} picked={fb ? fb.pick : null} gone={gone} onPick={onPick} />

      <div aria-live="polite" className="min-h-12">
        {fb && (
          <div className={`rounded-2xl p-3 text-lg font-bold ${fb.ok ? 'bg-mint/20 text-mint' : 'bg-pink/15 text-pink'}`}>
            <p>{fb.ok ? 'Correct ✓' : 'Not quite ✗'}</p>
            <p className="mt-1 text-white">{fb.explanation}</p>
          </div>
        )}
      </div>
      {/* Sửa 12/2026 (STK-13, STK-14): rương nằm ngay trên nút Next; có cả khi chuỗi đúng đạt 5, 10, … ở mọi tầng. */}
      <Chest show={!!fb?.ok && earnsChest('science', play.tier, boost.streak)} keyId={`${round}:${play.state.pos}`} profileId={me?.id ?? ''} />
      {fb && (
        <button ref={nextRef} type="button" onClick={onNext} className="h-14 rounded-full bg-mint text-xl font-extrabold text-night shadow-[0_4px_0_#1f9e7a]">
          Next
        </button>
      )}
    </Shell>
  );
}

function synth(): SpeechSynthesis | undefined {
  if (typeof window === 'undefined') return undefined;
  const s = (window as { speechSynthesis?: SpeechSynthesis }).speechSynthesis;
  return s && typeof s.speak === 'function' ? s : undefined;
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col gap-4 px-5 py-5">
      <a href="/" className="self-start text-lg font-extrabold text-sun">
        ← Kids Lab
      </a>
      {children}
    </main>
  );
}
