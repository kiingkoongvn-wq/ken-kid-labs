'use client';
// STEM Reading (RDG-16..26): chọn chủ đề và mức → đọc đoạn văn → 4 câu trắc nghiệm → kết quả.
// Kết quả vào hàng đợi rồi gửi /api/attempts khi bé trả lời câu thứ 4. Đọc to bằng speechSynthesis của trình duyệt, chỉ khi bé bấm.
// Mức đã mở, sao và đoạn đã đọc lưu trong localStorage và đồng bộ với máy chủ (saveSync.ts).
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api, type Profile } from './api.ts';
import { enter } from './saveSync.ts';
import Shell, { Split, Left, Right } from './GameShell.tsx';
import YourLevel, { MINE } from './YourLevel.tsx';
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
import { ALL_TIERS_OPEN, isTierOpen } from '@/lib/game/tiers.ts';
import {
  TOPICS,
  isTopic,
  passagesOf,
  pickPassage,
  buildSession,
  start,
  current,
  feedback,
  answer,
  next,
  isDone,
  finish,
  loadProgress,
  saveProgress,
  afterSession,
  toAttempts,
  type Level,
  type Progress,
  type RawPassage,
  type SessionResult,
  type State,
  type Topic,
} from '@/lib/game/reading.ts';

const TOPIC_INFO: Record<Topic, { name: string; ja: string; emoji: string }> = {
  space: { name: 'Space', ja: '宇宙', emoji: '🚀' },
  technology: { name: 'Technology', ja: 'テクノロジー', emoji: '💡' },
  body: { name: 'Human Body', ja: '人体', emoji: '🧠' },
  environment: { name: 'Environment', ja: '環境', emoji: '🌍' },
  math_logic: { name: 'Math & Logic', ja: '算数と論理', emoji: '🧩' },
};
const LEVELS: Level[] = [1, 2, 3];
const LEVEL_NAME: Record<Level, string> = { 1: 'B1', 2: 'B2', 3: 'B3' };
const starsText = (n: number) => (n === 1 ? '1 star' : `${n} stars`);

type Attempt = Record<string, unknown>;
type Play = { topic: Topic; level: Level; state: State };
type Done = { result: SessionResult; unlocked: Level | null };

const randomSeed = () => Math.floor(Math.random() * 2 ** 30) + 1;

export default function Reading() {
  const [me, setMe] = useState<Profile | null>(null);
  const [view, setView] = useState<'loading' | 'signin' | 'pick' | 'read' | 'quiz' | 'result'>('loading');
  const [progress, setProgress] = useState<Progress | null>(null);
  const [play, setPlay] = useState<Play | null>(null);
  const [done, setDone] = useState<Done | null>(null);
  const [showText, setShowText] = useState(true);
  const [muted, setMuted] = useState(false);
  const [canSpeak, setCanSpeak] = useState(false);
  const shownAt = useRef(Date.now());
  const nextRef = useRef<HTMLButtonElement>(null);
  const [round, setRound] = useState(0);

  const queue = useMemo(() => (me && typeof window !== 'undefined' ? createQueue<Attempt>(window.localStorage, `kl_queue_${me.id}`, true) : null), [me]);
  const flush = useCallback(() => {
    queue?.flush(async (batch) => {
      const r = await api.attempts(batch, me?.id);
      // 400: dữ liệu hỏng, bỏ để hàng đợi không kẹt mãi; lỗi khác thì giữ lại gửi sau.
      return r.ok || r.status === 400;
    });
  }, [queue, me]);

  // Mở một đoạn: `forced` (RDG-18) chỉ có hiệu lực nếu đoạn thuộc đúng (chủ đề, mức).
  const begin = useCallback((topic: Topic, level: Level, seed: number, readIds: string[], forced?: string | null) => {
    setRound((r) => r + 1);
    const list = passagesOf(topic, level);
    const passage: RawPassage = (forced ? list.find((x) => x.id === forced) : undefined) ?? pickPassage(topic, level, seed, readIds).passage;
    synth()?.cancel?.();
    setDone(null);
    setShowText(true);
    setPlay({ topic, level, state: start(buildSession(passage, seed)) });
    setView('read');
  }, []);

  useEffect(() => {
    setCanSpeak(!!synth());
    (async () => {
      const r = await enter().catch(() => null);
      if (!r?.ok || !r.data) return setView('signin');
      const profile = r.data as unknown as Profile;
      setMe(profile);
      const prog = loadProgress(window.localStorage, profile.id);
      setProgress(prog);
      // /reading?topic=…&level=…&seed=…[&passage=…] bỏ qua màn chọn chủ đề (RDG-17, RDG-18); thiếu hay sai thì hiện màn chọn.
      const q = new URLSearchParams(window.location.search);
      const topic = q.get('topic');
      const level = q.get('level') ?? '';
      const s = Number(q.get('seed'));
      if (isTopic(topic) && /^[123]$/.test(level)) begin(topic, Number(level) as Level, Number.isInteger(s) && s > 0 ? s : randomSeed(), prog.read, q.get('passage'));
      else setView('pick');
    })();
  }, [begin]);

  useEffect(() => {
    if (!queue) return;
    flush();
    const online = () => flush();
    window.addEventListener('online', online);
    return () => window.removeEventListener('online', online);
  }, [queue, flush]);

  // Tắt tiếng thì dừng luôn đoạn đang đọc.
  useEffect(() => {
    if (muted) synth()?.cancel?.();
  }, [muted]);

  // Sau khi trả lời, nút Next (hay See result) nhận focus (RDG-21).
  const answered = play ? feedback(play.state) !== null : false;
  useEffect(() => {
    if (answered) nextRef.current?.focus();
  }, [answered, play?.state.pos]);

  const speak = (text: string) => {
    if (muted) return;
    const s = synth();
    const Utterance = window.SpeechSynthesisUtterance;
    if (!s || typeof Utterance !== 'function') return;
    try {
      s.cancel?.();
      const u = new Utterance(text);
      u.lang = 'en-US';
      s.speak(u);
    } catch {
      // Trình duyệt không đọc được: vẫn chơi bình thường.
    }
  };

  const onPick = (i: number) => {
    if (!play) return;
    const state = answer(play.state, i, Date.now() - shownAt.current);
    if (state === play.state) return;
    setPlay({ ...play, state });
    // Bài kết thúc: gửi một lần 4 kết quả, cập nhật mức, sao và đoạn đã đọc (RDG-12, RDG-14, RDG-24).
    const result = finish(state);
    if (!result || !me || !progress) return;
    queue?.add(toAttempts(state));
    flush();
    const after = afterSession(progress, state.session, result);
    saveProgress(window.localStorage, me.id, after);
    setProgress(after);
    const now = after.topics[play.topic].unlocked;
    setDone({ result, unlocked: !ALL_TIERS_OPEN && now > progress.topics[play.topic].unlocked ? now : null });
  };

  const onNext = () => {
    if (!play) return;
    synth()?.cancel?.();
    if (isDone(play.state)) return setView('result');
    setPlay({ ...play, state: next(play.state) });
    shownAt.current = Date.now();
  };

  const startQuestions = () => {
    synth()?.cancel?.();
    shownAt.current = Date.now();
    setView('quiz');
  };

  // Hiệu ứng động viên (BST-09..13): gọi hook trước mọi lần return sớm.
  const helps = useHelps();
  const boostFb = play && view === 'quiz' ? feedback(play.state) : null;
  const boost = useBoost(`${round}:${play?.state.pos ?? -1}`, boostFb ? boostFb.ok : null, play ? isHard('reading', play.level) : false);

  if (view === 'loading') return <Shell><p className="text-lilac">Loading…</p></Shell>;
  if (view === 'signin')
    return (
      <Shell>
        <h1 className="text-3xl font-extrabold">STEM Reading</h1>
        <p className="text-lilac">Please choose your player first.</p>
        <a href="/" className="mt-4 inline-block self-start rounded-full bg-sun px-6 py-3 text-xl font-extrabold text-night">
          Go to start
        </a>
      </Shell>
    );

  if (view === 'pick' || !play || !progress)
    return (
      <Shell wide>
        <h1 className="text-3xl font-extrabold">
          STEM Reading <span className="ja block text-lg text-sun">科学の読解</span>
        </h1>
        <p className="text-lilac">Pick a topic and any level you like. Get more right to earn more stars.</p>
        <div className="grid gap-3 wide:grid-cols-2">
        {TOPICS.map((t) => {
          const p = progress?.topics[t] ?? { unlocked: 1 as Level, stars: [0, 0, 0] };
          return (
            <section key={t} data-testid={`topic-${t}`} className="rounded-3xl bg-night-2 p-4">
              <h2 className="mb-2 text-xl font-extrabold">
                <span aria-hidden="true" className="mr-2">
                  {TOPIC_INFO[t].emoji}
                </span>
                {TOPIC_INFO[t].name} <span className="ja text-sm text-lilac">{TOPIC_INFO[t].ja}</span>
              </h2>
              <div className="grid grid-cols-3 gap-3">
                {LEVELS.map((level) => {
                  const open = isTierOpen(level, p.unlocked);
                  const mine = me?.levels?.reading === level; // LVL-08
                  return (
                    <button
                      key={level}
                      type="button"
                      disabled={!open}
                      onClick={() => begin(t, level, randomSeed(), progress?.read ?? [])}
                      className={`flex min-h-16 flex-col items-center justify-center rounded-2xl bg-sky px-1 py-2 font-extrabold text-night shadow-[0_4px_0_#2f86c9] disabled:bg-night-3 disabled:text-lilac disabled:shadow-none ${mine ? MINE : ''}`}
                    >
                      <span className="text-lg">{LEVEL_NAME[level]}</span>{' '}
                      <span className="text-sm font-bold">{open ? starsText(p.stars[level - 1]) : 'Locked'}</span>{' '}
                      {mine && <YourLevel />}
                    </button>
                  );
                })}
              </div>
            </section>
          );
        })}
        </div>
      </Shell>
    );

  const info = TOPIC_INFO[play.topic];
  const passage = play.state.session.passage;
  const btn = 'h-11 min-w-11 shrink-0 rounded-full border-2 px-4 font-bold';

  if (view === 'result' && done) {
    const { result, unlocked } = done;
    return (
      <Shell>
        <Celebration game="reading" profileId={me?.id ?? ''} result={{ correct: result.correct, total: 4, stars: result.stars }} />
        <section data-testid="reading-result" className="flex flex-col gap-2 rounded-3xl bg-night-2 p-4">
          <h1 className="text-2xl font-extrabold">
            Passage complete! <span className="ja text-sun">よくできました！</span>
          </h1>
          <p className="text-xl font-bold">{result.correct} of 4 correct </p>
          <p className="text-xl font-bold">
            <span aria-hidden="true" className="mr-2 text-sun">
              {'★'.repeat(result.stars)}
              {'☆'.repeat(3 - result.stars)}
            </span>
            <span>{starsText(result.stars)}</span>{' '}
          </p>
          {unlocked && <p className="rounded-xl bg-mint/20 px-3 py-2 text-lg font-extrabold text-mint">{LEVEL_NAME[unlocked]} unlocked</p>}
          {result.stars === 0 && <p className="text-lg text-lilac">Good try! Read the text again and try another passage. You can do it!</p>}
          <div className="mt-2 flex flex-wrap gap-3">
            <button type="button" onClick={() => begin(play.topic, play.level, randomSeed(), progress.read)} className="h-12 rounded-full bg-sun px-5 text-lg font-extrabold text-night shadow-[0_4px_0_#c99a00]">
              Next passage
            </button>
            <button type="button" onClick={() => setView('pick')} className="h-12 rounded-full border-2 border-lilac px-5 font-bold text-lilac">
              Choose topic
            </button>
          </div>
        </section>
      </Shell>
    );
  }

  const quiz = view === 'quiz';
  const cur = current(play.state);
  const fb = feedback(play.state);
  const q = cur.question;
  // Nhân vật: câu start khi chưa trả lời, correct/wrong sau khi trả lời (CMP-09..11).
  const who = companionFor('reading');
  const mood = fb ? (fb.ok ? 'correct' : 'wrong') : 'start';
  // Đang đọc: bảng từ ở cột phải cùng nút Start; đang trả lời: nằm dưới đoạn văn, cột phải dành cho câu hỏi.
  const words = passage.glossary.length > 0 && (
    <section className="rounded-2xl bg-night-2 p-4">
      <h2 className="text-xl font-extrabold text-sun">Words</h2>
      <ul data-testid="reading-words" className="mt-1 list-disc pl-6 text-lg">
        {passage.glossary.map((g) => (
          <li key={g.word}>{`${g.word}: ${g.meaning}`}</li>
        ))}
      </ul>
    </section>
  );
  return (
    <Shell wide top={quiz && <p className="font-bold text-lilac">{`Question ${cur.number} of ${cur.of}`}</p>}>
      <Split>
      <Left>
      <h1 className="text-2xl font-extrabold">
        {info.name} <span className="text-base font-bold text-lilac">
          <span aria-hidden="true">· </span>
          <span>{LEVEL_NAME[play.level]}</span>
        </span>
      </h1>
      <HelpCompanion helps={helps} game={quiz ? 'reading' : null} character={who} stage={boost.stage} expression={fb ? (fb.ok ? 'cheer' : 'thinking') : 'thinking'} line={pickLine(who, mood, play.state.pos)} answered={!!fb} questionKey={`${round}:${play.state.pos}`} />
      <BoostBurst boost={boost.boost} streak={boost.streak} character={who} />

      <div className="flex flex-wrap items-center gap-2">
        {quiz && (
          <button type="button" aria-expanded={showText} onClick={() => setShowText((v) => !v)} className={`${btn} border-sky text-sky`}>
            {showText ? 'Hide text' : 'Show text'}
          </button>
        )}
        {canSpeak && (
          <button type="button" aria-pressed={muted} onClick={() => setMuted((m) => !m)} className={`${btn} ml-auto ${muted ? 'border-sun bg-sun text-night' : 'border-lilac text-lilac'}`}>
            <span aria-hidden="true">{muted ? '🔇' : '🔊'} </span>Mute
          </button>
        )}
      </div>

      {(!quiz || showText) && (
        <>
          <div data-testid="reading-passage" className="flex flex-col gap-3 rounded-2xl bg-white p-4 text-night">
            <h2 className="text-xl font-extrabold">{passage.title}</h2>
            {passage.text.map((para, i) => (
              <div key={i} className="flex flex-col items-start gap-2">
                <p className="max-w-[44rem] text-lg leading-relaxed [overflow-wrap:anywhere]">{para}</p>
                {canSpeak && (
                  <button type="button" aria-label={`Read aloud paragraph ${i + 1}`} onClick={() => speak(para)} className={`${btn} border-night text-night`}>
                    <span aria-hidden="true">🔈 </span>
                    <span aria-hidden="true">Read aloud</span>
                  </button>
                )}
              </div>
            ))}
          </div>
          {quiz && words}
        </>
      )}
      </Left>
      <Right sticky>
      {!quiz && words}

      {!quiz && (
        <button type="button" onClick={startQuestions} className="h-14 rounded-full bg-mint text-xl font-extrabold text-night shadow-[0_4px_0_#1f9e7a]">
          Start questions
        </button>
      )}

      {quiz && (
        <>
          <p data-testid="reading-question" className="rounded-2xl bg-white p-4 text-xl font-extrabold text-night">
            {q.question}
          </p>
          <ScienceChoices testId="reading-choices" choices={q.choices} answer={q.answer} picked={fb ? fb.pick : null} onPick={onPick} />
          <div aria-live="polite">
            {fb && (
              <div className={`rounded-2xl p-3 text-lg font-bold ${fb.ok ? 'bg-mint/20 text-mint' : 'bg-pink/15 text-pink'}`}>
                <p>{fb.ok ? 'Correct ✓' : 'Not quite ✗'}</p>
                <p className="mt-1 text-white">{fb.explanation}</p>
              </div>
            )}
          </div>
          {/* Sửa 12/2026 (STK-13, STK-14): rương nằm ngay trên nút Next; có cả khi chuỗi đúng đạt 5, 10, … ở mọi tầng. */}
          <Chest show={!!fb?.ok && earnsChest('reading', play.level, boost.streak)} keyId={`${round}:${play.state.pos}`} profileId={me?.id ?? ''} />
          {fb && (
            <button ref={nextRef} type="button" onClick={onNext} className="h-14 rounded-full bg-mint text-xl font-extrabold text-night shadow-[0_4px_0_#1f9e7a]">
              {isDone(play.state) ? 'See result' : 'Next'}
            </button>
          )}
        </>
      )}
      </Right>
      </Split>
    </Shell>
  );
}

function synth(): SpeechSynthesis | undefined {
  if (typeof window === 'undefined') return undefined;
  const s = (window as { speechSynthesis?: SpeechSynthesis }).speechSynthesis;
  return s && typeof s.speak === 'function' ? s : undefined;
}
