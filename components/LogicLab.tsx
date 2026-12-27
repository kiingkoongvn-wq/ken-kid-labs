'use client';
// Logic Lab: trang đầu là sổ tay vụ án (DET-14, components/detective/). Phần thưởng (LGL-16..23): chọn tầng → câu đố lưới suy luận (manh mối tiếng Anh, chọn giá trị cho từng ô) → kiểm tra, gợi ý, xem đáp án.
// Kết quả vào hàng đợi rồi gửi /api/attempts khi câu đố kết thúc. Tầng đã mở và sao lưu trong localStorage và đồng bộ với máy chủ (saveSync.ts).
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api, type Profile } from './api.ts';
import { enter, pushSave } from './saveSync.ts';
import CaseHome from './detective/CaseHome.tsx';
import CasePlay from './detective/CasePlay.tsx';
import { caseAt, caseById, cleanCases, keepBest, loadCases, saveCases, type Case, type CaseSave } from '@/lib/game/cases.ts';
import Shell, { Split, Left, Right } from './GameShell.tsx';
import HelpCompanion from './HelpCompanion.tsx';
import { useHelps } from './useHelps.ts';
import Celebration from './Celebration.tsx';
import Chest from './Chest.tsx';
import { play as playSound } from './sound.tsx';
import { isChestHard } from '@/lib/game/stickers.ts';
import { companionFor, pickLine } from '@/lib/game/companions.ts';
import { createQueue } from '@/lib/game/queue.ts';
import { ALL_TIERS_OPEN, type Tier } from '@/lib/game/tiers.ts';
import {
  generatePuzzle,
  start,
  pick,
  check,
  hint,
  giveUp,
  status,
  cells,
  isLocked,
  lastCheck,
  checkCount,
  canCheck,
  canHint,
  canGiveUp,
  result,
  loadProgress,
  saveProgress,
  afterPuzzle,
  toAttempt,
  type Progress,
  type PuzzleResult,
  type State,
} from '@/lib/game/logiclab.ts';

const starsText = (n: number) => (n === 1 ? '1 star' : `${n} stars`);
const randomSeed = () => Math.floor(Math.random() * 2 ** 30) + 1;

type Attempt = Record<string, unknown>;
type Play = { tier: Tier; state: State };
type Done = { result: PuzzleResult; unlocked: Tier | null };

export default function LogicLab() {
  const helps = useHelps();
  const [me, setMe] = useState<Profile | null>(null);
  const [view, setView] = useState<'loading' | 'signin' | 'pick' | 'case' | 'play'>('loading');
  const [cases, setCases] = useState<CaseSave>(() => cleanCases(null));
  const [kase, setKase] = useState<Case | null>(null);
  const [progress, setProgress] = useState<Progress | null>(null);
  const [play, setPlay] = useState<Play | null>(null);
  const [done, setDone] = useState<Done | null>(null);
  const shownAt = useRef(Date.now());

  const queue = useMemo(() => (me && typeof window !== 'undefined' ? createQueue<Attempt>(window.localStorage, `kl_queue_${me.id}`, true) : null), [me]);
  const flush = useCallback(() => {
    queue?.flush(async (batch) => {
      const r = await api.attempts(batch, me?.id);
      // 400: dữ liệu hỏng, bỏ để hàng đợi không kẹt mãi; lỗi khác thì giữ lại gửi sau.
      return r.ok || r.status === 400;
    });
  }, [queue, me]);

  // Sao ghi vào máy rồi gửi lên máy chủ ngay (DET-10, DET-11). Tab khác có thể vừa ghi thêm sao: gộp trước khi ghi.
  const keepCases = (next: CaseSave) => {
    if (!me) return;
    const all = keepBest(next, loadCases(window.localStorage, me.id));
    setCases(all);
    saveCases(window.localStorage, me.id, all);
    void pushSave(me.id);
  };
  const openCase = (index: number) => {
    setKase(caseAt(index));
    setView('case');
    window.scrollTo(0, 0);
  };

  const begin = useCallback((tier: Tier, seed: number) => {
    setDone(null);
    setPlay({ tier, state: start(generatePuzzle(tier, seed)) });
    shownAt.current = Date.now();
    setView('play');
  }, []);

  useEffect(() => {
    (async () => {
      const r = await enter().catch(() => null);
      if (!r?.ok || !r.data) return setView('signin');
      const profile = r.data as unknown as Profile;
      setMe(profile);
      setProgress(loadProgress(window.localStorage, profile.id));
      setCases(loadCases(window.localStorage, profile.id));
      // /logic?case=2-3 vào thẳng một vụ (DET-15); mã sai thì hiện sổ tay.
      const wanted = caseById(new URLSearchParams(window.location.search).get('case'));
      if (wanted) {
        setKase(wanted);
        return setView('case');
      }
      // /logic?tier=…&seed=… bỏ qua màn chọn tầng (LGL-17); tier sai thì hiện màn chọn, seed sai thì ngẫu nhiên.
      const q = new URLSearchParams(window.location.search);
      const tier = q.get('tier') ?? '';
      const s = Number(q.get('seed'));
      if (/^[1234]$/.test(tier)) begin(Number(tier) as Tier, Number.isInteger(s) && s > 0 ? s : randomSeed());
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

  // Cập nhật state; nếu câu đố vừa kết thúc thì gửi kết quả và cập nhật tầng, sao (LGL-13, LGL-15).
  const update = (state: State) => {
    if (!play || state === play.state) return;
    setPlay({ ...play, state });
    const res = result(state);
    if (!res) playSound(checkCount(state) > checkCount(play.state) ? 'wrong' : 'tap'); // xong thì đã có tiếng chúc mừng
    if (!res || result(play.state) || !me || !progress) return;
    const attempt = toAttempt(state);
    if (attempt) queue?.add([attempt]);
    flush();
    const after = afterPuzzle(progress, play.tier, res);
    saveProgress(window.localStorage, me.id, after);
    setProgress(after);
    setDone({ result: res, unlocked: !ALL_TIERS_OPEN && after.unlocked > progress.unlocked ? after.unlocked : null });
  };
  const elapsed = () => Date.now() - shownAt.current;

  if (view === 'loading') return <Shell><p className="text-lilac">Loading…</p></Shell>;
  if (view === 'signin')
    return (
      <Shell>
        <h1 className="text-3xl font-extrabold">Logic Lab</h1>
        <p className="text-lilac">Please choose your player first.</p>
        <a href="/" className="mt-4 inline-block self-start rounded-full bg-sun px-6 py-3 text-xl font-extrabold text-night">
          Go to start
        </a>
      </Shell>
    );

  if (view === 'case' && kase && me)
    return (
      <CasePlay
        key={kase.id}
        kase={kase}
        latest={() => keepBest(cases, loadCases(window.localStorage, me.id))}
        profileId={me.id}
        onSolved={(next, attempt) => {
          keepCases(next);
          if (attempt) queue?.add([attempt]);
          flush();
        }}
        onCase={openCase}
        onHome={() => setView('pick')}
      />
    );

  if (view === 'pick' || !play || !progress) return <CaseHome save={cases} progress={progress} level={me?.levels?.logic} onCase={openCase} onTier={(tier) => begin(tier, randomSeed())} />;

  const { state } = play;
  const { puzzle } = state;
  const grid = cells(state);
  const st = status(state);
  const playing = st === 'playing';
  const lc = lastCheck(state);
  const btn = 'min-h-12 min-w-11 rounded-full px-5 text-lg font-extrabold';
  // Nhân vật: start lúc đầu, wrong sau lần kiểm chưa đúng, correct khi đã giải xong (CMP-09..11).
  const who = companionFor('logic');
  const mood = done?.result.solved ? 'correct' : playing && lc ? 'wrong' : 'start';
  return (
    <Shell wide>
      <Split className="lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
      {/* Điện thoại dọc: `contents` để khung manh mối đứng yên trong suốt lúc bé chọn (GDN-06). */}
      <Left className="contents wide:flex">
      <h1 className="text-2xl font-extrabold">
        Logic Lab <span className="text-base font-bold text-lilac">· Tier {play.tier}</span>
      </h1>
      <HelpCompanion helps={helps} game={null} character={who} expression={mood === 'correct' ? 'cheer' : 'thinking'} line={pickLine(who, mood, checkCount(state))} answered={mood === 'correct'} questionKey={`${puzzle.seed}:${checkCount(state)}`} />

      <section
        aria-labelledby="logic-clues-title"
        tabIndex={0}
        className={`overflow-y-auto rounded-3xl bg-night-2 p-4 ${playing ? 'sticky top-2 z-10 max-h-[38svh] overscroll-contain shadow-[0_0_0_8px_var(--color-night)] wide:max-h-[calc(100svh-1rem)]' : ''}`}
      >
        <h2 id="logic-clues-title" className="mb-2 text-xl font-extrabold text-sun">Clues</h2>
        <ul data-testid="logic-clues" className="flex list-disc flex-col gap-2 pl-5 text-lg">
          {puzzle.clues.map((c) => (
            <li key={c.text}>{c.text}</li>
          ))}
        </ul>
      </section>
      </Left>
      <Right>
      <section>
        <h2 className="mb-2 text-xl font-extrabold text-sun">Your answers</h2>
        <div data-testid="logic-grid" className="grid gap-3 lg:grid-cols-2">
          {puzzle.people.map((name, p) => (
            <div key={name} className="rounded-3xl bg-night-2 p-3">
              <h3 className="mb-2 text-lg font-extrabold">{name}</h3>
              <div className="flex flex-col gap-3">
                {puzzle.categories.map((cat, c) => {
                  const locked = isLocked(state, p, c);
                  return (
                    <div key={cat.key} role="group" aria-label={`${name}, ${cat.key}`} aria-disabled={locked ? true : undefined}>
                      <p aria-hidden="true" className="mb-1 text-sm font-bold uppercase tracking-wide text-lilac">
                        {cat.key}
                        {locked ? ' 🔒' : ''}
                      </p>
                      <div className={`grid gap-2 ${cat.values.length === 3 ? 'grid-cols-3' : 'grid-cols-2'}`}>
                        {cat.values.map((value, v) => {
                          const on = grid[c][p] === v;
                          return (
                            <button
                              key={value}
                              type="button"
                              aria-pressed={on}
                              disabled={locked || !playing}
                              onClick={() => update(pick(state, p, c, v))}
                              className={`min-h-12 scroll-mt-[44svh] rounded-2xl px-1 text-base font-extrabold wide:scroll-mt-4 [overflow-wrap:anywhere] disabled:opacity-80 ${
                                on ? 'bg-sun text-night underline decoration-4 ring-4 ring-night' : 'bg-white text-night'
                              }`}
                            >
                              {value}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </section>

      <div className="flex flex-wrap gap-3">
        <button type="button" disabled={!canCheck(state)} onClick={() => update(check(state, elapsed()))} className={`${btn} bg-mint text-night shadow-[0_4px_0_#1f9e7a] disabled:bg-night-3 disabled:text-lilac disabled:shadow-none`}>
          Check
        </button>
        {playing && checkCount(state) >= 1 && (
          <button type="button" disabled={!canHint(state)} onClick={() => update(hint(state))} className={`${btn} border-2 border-sky text-sky disabled:border-night-3 disabled:text-night-3`}>
            Hint
          </button>
        )}
        {canGiveUp(state) && (
          <button type="button" onClick={() => update(giveUp(state, elapsed()))} className={`${btn} border-2 border-lilac text-lilac`}>
            Show answer
          </button>
        )}
      </div>

      {done && !playing && <Celebration reveal game="logic" profileId={me?.id ?? ''} result={{ correct: done.result.solved ? 1 : 0, total: 1, stars: done.result.stars }} />}
      <Chest show={!!done?.result.solved && !playing && isChestHard('logic', play.tier)} keyId={`${play.tier}:${puzzle.seed}`} profileId={me?.id ?? ''} />

      <div aria-live="polite">
        {playing && lc && (
          <p className="rounded-2xl bg-night-2 p-3 text-lg font-bold">
            Not yet — {lc.correctCells} of {lc.total} correct
          </p>
        )}
        {done && !playing && (
          <section data-testid="logic-result" className="flex flex-col gap-2 rounded-3xl bg-night-2 p-4">
            {done.result.solved ? (
              <>
                <p className="text-2xl font-extrabold text-mint">Solved ✓</p>
                <p className="text-xl font-bold">
                  <span aria-hidden="true" className="mr-2 text-sun">
                    {'★'.repeat(done.result.stars)}
                    {'☆'.repeat(3 - done.result.stars)}
                  </span>
                  <span>{starsText(done.result.stars)}</span>
                </p>
              </>
            ) : (
              <p className="text-xl font-bold">Here is the answer. Read the clues again and try the next puzzle!</p>
            )}
            {done.unlocked && <p className="rounded-xl bg-mint/20 px-3 py-2 text-lg font-extrabold text-mint">Tier {done.unlocked} unlocked</p>}
          </section>
        )}
      </div>

      {!playing && (
        <div className="flex flex-wrap gap-3">
          <button type="button" onClick={() => begin(play.tier, randomSeed())} className={`${btn} bg-sun text-night shadow-[0_4px_0_#c99a00]`}>
            Next puzzle
          </button>
          <button type="button" onClick={() => setView('pick')} className={`${btn} border-2 border-lilac text-lilac`}>
            Choose tier
          </button>
        </div>
      )}
      </Right>
      </Split>
    </Shell>
  );
}
