'use client';
// Code Quest: trang đầu là bản đồ các màn bé tự viết lệnh cho robot (RBT-14, components/robot/).
// Màn thưởng (CQ-16..25): chọn tầng → phiên 5 câu "robot dừng ở ô nào?" (chạm ô, Check, xem robot đi từng bước) → kết quả.
// Chương trình chỉ là chữ để đọc (không thực thi). Mỗi câu kiểm xong thì vào hàng đợi rồi gửi /api/attempts.
// Tầng đã mở và sao lưu trong localStorage và đồng bộ với máy chủ (saveSync.ts).
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api, type Profile } from './api.ts';
import { enter, pushSave } from './saveSync.ts';
import CodeHome from './robot/CodeHome.tsx';
import StagePlay from './robot/StagePlay.tsx';
import { cleanRobot, keepBest, loadRobot, saveRobot, stageById, wear, type RobotSave, type Stage } from '@/lib/game/robot.ts';
import { useKeepInView } from './useKeepInView.ts';
import Shell, { Split, Left, Right, Below } from './GameShell.tsx';
import HelpCompanion from './HelpCompanion.tsx';
import { useHelps } from './useHelps.ts';
import Celebration from './Celebration.tsx';
import BoostBurst, { useBoost } from './Boost.tsx';
import Chest from './Chest.tsx';
import { earnsChest } from '@/lib/game/stickers.ts';
import { isHard } from '@/lib/game/boost.ts';
import { companionFor, pickLine } from '@/lib/game/companions.ts';
import { createQueue } from '@/lib/game/queue.ts';
import { ALL_TIERS_OPEN, type Tier } from '@/lib/game/tiers.ts';
import {
  renderProgram,
  walkthrough,
  start,
  question,
  answer,
  feedback,
  next,
  isDone,
  finish,
  loadProgress,
  saveProgress,
  afterSession,
  toAttempts,
  type Dir,
  type Progress,
  canSkip,
  skip as skipQuestion,
  type SessionResult,
  type State,
} from '@/lib/game/codequest.ts';

const DIR_WORD: Record<Dir, string> = { N: 'north', E: 'east', S: 'south', W: 'west' };
const DIR_ARROW: Record<Dir, string> = { N: '▲', E: '►', S: '▼', W: '◄' };
const OP_TEXT = { move: 'move', left: 'turn left', right: 'turn right' } as const;
const starsText = (n: number) => (n === 1 ? '1 star' : `${n} stars`);
const randomSeed = () => Math.floor(Math.random() * 2 ** 30) + 1;
const where = (p: { x: number; y: number; dir: Dir }) => `row ${p.y + 1}, column ${p.x + 1}, facing ${DIR_WORD[p.dir]}`;

type Attempt = Record<string, unknown>;
type Play = { tier: Tier; state: State };
type Done = { result: SessionResult; unlocked: Tier | null };

export default function CodeQuest() {
  const [me, setMe] = useState<Profile | null>(null);
  const [view, setView] = useState<'loading' | 'signin' | 'pick' | 'stage' | 'play' | 'result'>('loading');
  const [saved, setSaved] = useState<RobotSave>(() => cleanRobot(null));
  const [stage, setStage] = useState<Stage | null>(null);
  const [progress, setProgress] = useState<Progress | null>(null);
  const [play, setPlay] = useState<Play | null>(null);
  const [done, setDone] = useState<Done | null>(null);
  const [picked, setPicked] = useState<{ x: number; y: number } | null>(null);
  const [step, setStep] = useState(0);
  const shownAt = useRef(Date.now());
  const nextRef = useRef<HTMLButtonElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const [round, setRound] = useState(0);

  const queue = useMemo(() => (me && typeof window !== 'undefined' ? createQueue<Attempt>(window.localStorage, `kl_queue_${me.id}`, true) : null), [me]);
  const flush = useCallback(() => {
    queue?.flush(async (batch) => {
      const r = await api.attempts(batch, me?.id);
      // 400: dữ liệu hỏng, bỏ để hàng đợi không kẹt mãi; lỗi khác thì giữ lại gửi sau.
      return r.ok || r.status === 400;
    });
  }, [queue, me]);

  // Sao và trang phục ghi vào máy rồi gửi lên máy chủ ngay (RBT-09, RBT-11). Tab khác có thể vừa ghi thêm sao: gộp trước khi ghi.
  const keepRobot = (next: RobotSave) => {
    if (!me || next === saved) return;
    const all = keepBest(next, loadRobot(window.localStorage, me.id));
    setSaved(all);
    saveRobot(window.localStorage, me.id, all);
    void pushSave(me.id);
  };

  const begin = useCallback((tier: Tier, base: number) => {
    setRound((r) => r + 1);
    setDone(null);
    setPicked(null);
    setStep(0);
    setPlay({ tier, state: start(tier, base) });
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
      setSaved(loadRobot(window.localStorage, profile.id));
      // /code?stage=2-3 vào thẳng một màn (RBT-15); mã sai thì hiện bản đồ.
      const wanted = stageById(new URLSearchParams(window.location.search).get('stage'));
      if (wanted) {
        setStage(wanted);
        return setView('stage');
      }
      // /code?tier=…&seed=… bỏ qua màn chọn tầng (CQ-17); tier sai thì hiện màn chọn, seed sai thì ngẫu nhiên.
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

  // Sau khi kiểm tra, nút Next nhận focus.
  const answered = play ? feedback(play.state) !== null : false;
  useEffect(() => {
    if (answered) nextRef.current?.focus();
  }, [answered, play?.state.pos]);
  useKeepInView(nextRef, answered ? `${play?.state.pos}` : null);

  const onCheck = () => {
    if (!play || !picked) return;
    const state = answer(play.state, picked.x, picked.y, Date.now() - shownAt.current);
    if (state === play.state) return;
    setPlay({ ...play, state });
    // Mỗi câu một kết quả (CQ-15, CQ-23).
    const attempt = toAttempts(state)[state.pos];
    if (attempt) queue?.add([attempt]);
    flush();
    // Hết phiên: cập nhật tầng và sao (CQ-13).
    const result = finish(state);
    if (!result || !me || !progress) return;
    const after = afterSession(progress, play.tier, result);
    saveProgress(window.localStorage, me.id, after);
    setProgress(after);
    setDone({ result, unlocked: !ALL_TIERS_OPEN && after.unlocked > progress.unlocked ? after.unlocked : null });
  };

  const onNext = () => {
    if (!play) return;
    if (isDone(play.state)) return setView('result');
    setPlay({ ...play, state: next(play.state) });
    setPicked(null);
    setStep(0);
    shownAt.current = Date.now();
  };

  // Hiệu ứng động viên (BST-09..13): gọi hook trước mọi lần return sớm.
  const helps = useHelps();
  const boostFb = play && view === 'play' ? feedback(play.state) : null;
  const boost = useBoost(`${round}:${play?.state.pos ?? -1}`, boostFb ? boostFb.ok : null, play ? isHard('code', play.tier) : false);

  if (view === 'loading') return <Shell><p className="text-lilac">Loading…</p></Shell>;
  if (view === 'signin')
    return (
      <Shell>
        <h1 className="text-3xl font-extrabold">Code Quest</h1>
        <p className="text-lilac">Please choose your player first.</p>
        <a href="/" className="mt-4 inline-block self-start rounded-full bg-sun px-6 py-3 text-xl font-extrabold text-night">
          Go to start
        </a>
      </Shell>
    );

  if (view === 'stage' && stage && me)
    return (
      <StagePlay
        key={stage.id}
        stage={stage}
        save={saved}
        profileId={me.id}
        onSolved={(next, attempt) => {
          keepRobot(next);
          if (attempt) queue?.add([attempt]);
          flush();
        }}
        onStage={setStage}
        onHome={() => setView('pick')}
      />
    );

  if (view === 'pick' || !play || !progress)
    return (
      <CodeHome
        save={saved}
        progress={progress}
        level={me?.levels?.code}
        onStage={(s) => {
          setStage(s);
          setView('stage');
        }}
        onTier={(tier) => begin(tier, randomSeed())}
        onWear={(skin) => keepRobot(wear(saved, skin))}
      />
    );

  if (view === 'result' && done) {
    const { result, unlocked } = done;
    return (
      <Shell>
        <Celebration game="code" profileId={me?.id ?? ''} result={{ correct: result.correct, total: 5, stars: result.stars }} />
        <section data-testid="code-result" className="flex flex-col gap-2 rounded-3xl bg-night-2 p-4">
          <h1 className="text-2xl font-extrabold">Quest complete!</h1>
          <p className="text-xl font-bold">{result.correct} of 5 correct</p>
          <p className="text-xl font-bold">
            <span aria-hidden="true" className="mr-2 text-sun">
              {'★'.repeat(result.stars)}
              {'☆'.repeat(3 - result.stars)}
            </span>
            <span>{starsText(result.stars)}</span>
          </p>
          {unlocked && <p className="rounded-xl bg-mint/20 px-3 py-2 text-lg font-extrabold text-mint">Tier {unlocked} unlocked</p>}
          {result.stars === 0 && <p className="text-lg text-lilac">Good try! Read each program line by line and play one more time. You can do it!</p>}
          <div className="mt-2 flex flex-wrap gap-3">
            <button type="button" onClick={() => begin(play.tier, randomSeed())} className="min-h-12 rounded-full bg-sun px-5 text-lg font-extrabold text-night shadow-[0_4px_0_#c99a00]">
              Play again
            </button>
            <button type="button" onClick={() => setView('pick')} className="min-h-12 rounded-full border-2 border-lilac px-5 font-bold text-lilac">
              Choose tier
            </button>
          </div>
        </section>
      </Shell>
    );
  }

  const q = question(play.state);
  const { puzzle, result: run } = q;
  const fb = feedback(play.state);
  const lines = renderProgram(puzzle.program);
  const walk = fb ? walkthrough(puzzle.start, run) : [];
  const walls = new Set(puzzle.walls.map((w) => `${w.x},${w.y}`));
  // Robot hiện ở bước đang xem (0 là ô xuất phát).
  const robot = run.path[Math.min(step, run.steps)];
  const btn = 'min-h-12 min-w-11 rounded-full px-6 text-xl font-extrabold';
  // Nhân vật: câu start khi chưa kiểm tra, correct/wrong sau khi kiểm tra (CMP-09..11).
  const who = companionFor('code');
  const mood = fb ? (fb.ok ? 'correct' : 'wrong') : 'start';
  return (
    <Shell
      wide
      top={
        <p className="font-bold text-lilac">
          Question {q.number} of {q.of}
        </p>
      }
    >
      <Split>
      <Left>
      <h1 className="text-2xl font-extrabold">Code Quest</h1>
      <HelpCompanion helps={helps} game="code" character={who} stage={boost.stage} expression={fb ? (fb.ok ? 'cheer' : 'thinking') : 'thinking'} line={pickLine(who, mood, play.state.pos)} answered={!!fb} questionKey={`${round}:${play.state.pos}`} skip={{ used: !!play.state.skipped, canSkip: canSkip(play.state), onSkip: () => { setPlay({ ...play, state: skipQuestion(play.state) }); setPicked(null); setStep(0); shownAt.current = Date.now(); } }} />
      <BoostBurst boost={boost.boost} streak={boost.streak} character={who} />
      {play.tier === 2 && (
        <p className="font-extrabold text-sky">
          Loop · <span className="ja">繰り返し</span>
        </p>
      )}
      {play.tier === 3 && (
        <p className="font-extrabold text-sky">
          Condition · <span className="ja">条件分岐</span>
        </p>
      )}
      {play.tier === 4 && (
        <p className="font-extrabold text-sky">
          Expert · <span className="ja">達人</span>
        </p>
      )}
      <p className="text-xl font-extrabold">Where does the robot end up?</p>
      <pre data-testid="code-program" className="whitespace-pre-wrap rounded-2xl bg-white p-4 font-mono text-base leading-snug font-bold sm:text-lg text-night">
        {lines.join('\n')}
      </pre>
      </Left>
      <Right sticky>

      <div ref={gridRef} data-testid="code-grid" className="mx-auto grid w-full max-w-md gap-0.5 short:max-w-80" style={{ gridTemplateColumns: `repeat(${puzzle.size}, minmax(0, 1fr))` }}>
        {Array.from({ length: puzzle.size * puzzle.size }, (_, i) => {
          const x = i % puzzle.size;
          const y = Math.floor(i / puzzle.size);
          const wall = walls.has(`${x},${y}`);
          const isStart = x === puzzle.start.x && y === puzzle.start.y;
          const here = robot.x === x && robot.y === y;
          const chosen = (fb ? fb.x === x && fb.y === y : picked?.x === x && picked?.y === y) ?? false;
          const right = !!fb && fb.final.x === x && fb.final.y === y;
          const bad = !!fb && chosen && !right;
          let label = `Row ${y + 1}, column ${x + 1}`;
          if (isStart) label += `, robot start, facing ${DIR_WORD[puzzle.start.dir]}`;
          if (wall) label += ', wall';
          if (right) label += ', correct square ✓';
          if (bad) label += ', your answer ✗';
          const look = wall ? 'bg-night-3 text-lilac' : right ? 'bg-mint text-night' : bad ? 'bg-pink text-night' : chosen ? 'bg-sun text-night' : 'bg-white text-night';
          return (
            <button
              key={i}
              type="button"
              aria-label={label}
              aria-pressed={wall ? undefined : chosen}
              aria-disabled={wall ? true : undefined}
              disabled={!!fb}
              onClick={() => !wall && !fb && setPicked({ x, y })}
              className={`aspect-square min-h-11 min-w-0 rounded-lg text-xl font-extrabold leading-none ${look} ${chosen && !fb ? 'ring-4 ring-night' : ''}`}
            >
              {right && '✓'}
              {bad && '✗'}
              {wall ? '■' : here ? DIR_ARROW[robot.dir] : isStart ? '●' : ''}
            </button>
          );
        })}
      </div>

      <div aria-live="polite">
        {fb && (
          <div className={`rounded-2xl p-3 text-lg font-bold ${fb.ok ? 'bg-mint/20 text-mint' : 'bg-pink/15 text-pink'}`}>
            <p>{fb.ok ? 'Correct ✓' : 'Not quite ✗'}</p>
            <p className="mt-1 text-white">The robot ends at {where(fb.final)}.</p>
          </div>
        )}
      </div>

      {/* Sửa 12/2026 (STK-13, STK-14): rương nằm ngay trên nút Next; có cả khi chuỗi đúng đạt 5, 10, … ở mọi tầng. */}
      <Chest show={!!fb?.ok && earnsChest('code', play.tier, boost.streak)} keyId={`${round}:${play.state.pos}`} profileId={me?.id ?? ''} />
      {!fb ? (
        <button type="button" disabled={!picked} onClick={onCheck} className={`${btn} bg-mint text-night shadow-[0_4px_0_#1f9e7a] disabled:bg-night-3 disabled:text-lilac disabled:shadow-none`}>
          Check
        </button>
      ) : (
        // key: nút mới chứ không phải nút Check đổi chữ, nên khi nhận focus thì trình duyệt cuộn tới nó.
        <button key="next" ref={nextRef} type="button" onClick={onNext} className={`scroll-mb-4 ${btn} bg-sun text-night shadow-[0_4px_0_#c99a00]`}>
          {isDone(play.state) ? 'Finish' : 'Next'}
        </button>
      )}
      </Right>
      {fb && (
      <Below>
        <section data-testid="code-trace" className="flex flex-col gap-2 rounded-3xl bg-night-2 p-4">
          <h2 className="text-lg font-extrabold text-sun">Trace</h2>
          <button type="button" disabled={step >= run.steps} onClick={() => {
              setStep((k) => Math.min(run.steps, k + 1));
              gridRef.current?.scrollIntoView({ block: 'nearest' }); // luôn thấy robot đi (GDN-07)
            }} className={`${btn} self-start border-2 border-sky text-sky disabled:border-night-3 disabled:text-night-3`}>
            Step
          </button>
          <div aria-live="polite" className="flex flex-col gap-2">
            <p className="font-bold">
              Step {step} of {run.steps}
              {step >= run.steps ? ' · Done' : ''}
            </p>
            {step > 0 && run.path[step].op && <p className="font-mono text-lg font-bold">{OP_TEXT[run.path[step].op!]}</p>}
            <p>Robot is at {where(robot)}.</p>
          </div>
        </section>

        <section data-testid="code-steps" className="flex flex-col gap-2 rounded-3xl bg-night-2 p-4">
          <h2 className="text-lg font-extrabold text-sun">Walkthrough</h2>
          <p className="font-bold">{walk[0]}</p>
          <ol className="ml-6 flex list-decimal flex-col gap-1 font-mono text-base font-bold">
            {walk.slice(1, -1).map((l, i) => (
              <li key={i}>{l.replace(/^\d+\. /, '')}</li>
            ))}
          </ol>
          <p className="font-bold">{walk[walk.length - 1]}</p>
        </section>
      </Below>
      )}
      </Split>
    </Shell>
  );
}
