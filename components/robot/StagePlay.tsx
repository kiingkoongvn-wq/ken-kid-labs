'use client';
// Một màn của Code Quest mới (RBT-16..22): bé ghép khối, bấm Run, robot chạy từng bước; chưa tới rương thì sửa rồi chạy lại.
import { useEffect, useMemo, useRef, useState } from 'react';
import Shell, { Split, Left, Right } from '../GameShell.tsx';
import Chest from '../Chest.tsx';
import { play } from '../sound.tsx';
import Board, { place } from './Board.tsx';
import Program, { ICON } from './Program.tsx';
import RobotIcon from './RobotArt.tsx';
import {
  MAX_BLOCKS, PALETTE, SKINS, STAGES, addBlock, canWear, countBlocks, emptyDraft, goalsOf, moveCursor, recordStars, removeBlock, runRobot, setRepeat, toAttempt,
  type Block, type Draft, type Goals, type RobotSave, type Run, type Stage,
} from '@/lib/game/robot.ts';

const LABEL: Record<Block, string> = { move: 'Move', left: 'Left', right: 'Right', repeat: 'Repeat', if: 'If wall' };
const ADD: Record<Block, string> = { move: 'Add move', left: 'Add turn left', right: 'Add turn right', repeat: 'Add repeat', if: 'Add if wall' };
const TONE: Record<Block, string> = { move: 'bg-mint', left: 'bg-sky', right: 'bg-sky', repeat: 'bg-orange', if: 'bg-grape' };
const ANGLE = { N: 0, E: 90, S: 180, W: 270 };
const HINT_AFTER = 2;

type Props = {
  stage: Stage;
  save: RobotSave;
  profileId: string;
  onSolved: (next: RobotSave, attempt: Record<string, unknown> | null) => void;
  onStage: (s: Stage) => void;
  onHome: () => void;
};
type Win = { goals: Goals; blocks: number; best: boolean; chest: boolean; skin: string | null };

// Góc cộng dồn qua từng khung hình, để robot luôn quay theo đường ngắn.
function anglesOf(run: Run) {
  let a = ANGLE[run.frames[0].dir];
  return run.frames.map((f) => (a += ((ANGLE[f.dir] - a) % 360 + 540) % 360 - 180));
}

export default function StagePlay({ stage, save, profileId, onSolved, onStage, onHome }: Props) {
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [run, setRun] = useState<Run | null>(null);
  const [at, setAt] = useState(0);
  const [fails, setFails] = useState(0);
  const [hint, setHint] = useState(false); // đã dùng gợi ý ở màn này
  const [tip, setTip] = useState(false); // đang hiện gợi ý
  const [win, setWin] = useState<Win | null>(null);
  const runs = useRef(0);
  const opened = useRef(Date.now());
  const panel = useRef<HTMLElement>(null);
  const go = useRef<HTMLButtonElement>(null);

  const still = useMemo(() => runRobot([], stage.level), [stage]);
  const shown = run ?? still;
  const angles = useMemo(() => anglesOf(shown), [shown]);
  const frame = shown.frames[Math.min(at, shown.frames.length - 1)];
  const running = !!run && at < run.frames.length - 1;
  const ended = !!run && !running;
  const blocks = countBlocks(draft.tokens);
  // Chương trình dài thì chạy nhanh hơn, để bé không phải chờ quá khoảng 10 giây.
  const pace = run && run.frames.length > 30 ? Math.max(20, Math.round(9000 / run.frames.length)) : 320;

  useEffect(() => {
    if (!run || at >= run.frames.length - 1) return;
    const t = window.setTimeout(() => setAt((k) => k + 1), run.frames[at + 1].event === 'slide' ? pace / 2 : pace);
    return () => window.clearTimeout(t);
  }, [run, at, pace]);

  // Mỗi bước của robot một tiếng (SND-09).
  useEffect(() => {
    if (!run || at < 1) return;
    const [a, b] = [run.frames[at - 1], run.frames[at]];
    play(b.gems.length > a.gems.length ? 'gem' : (b.event ?? (b.dir !== a.dir ? 'turn' : 'step')));
  }, [run, at]);

  // Robot vừa dừng: chấm điểm đúng một lần cho mỗi lần chạy.
  useEffect(() => {
    if (!run || at < run.frames.length - 1 || win) return;
    play(run.won ? 'fanfare' : 'wrong', 250);
    if (!run.won) return setFails((n) => n + 1);
    const goals = goalsOf(stage, draft.tokens, run);
    const old = save.stars[stage.index];
    const next = recordStars(save, stage.index, goals.stars);
    const fresh = SKINS.findIndex((_, i) => canWear(next.stars, i) && !canWear(save.stars, i));
    setWin({ goals, blocks, best: goals.stars > old, chest: goals.stars === 3 && old < 3, skin: fresh > 0 ? SKINS[fresh].name : null });
    onSolved(next, goals.stars > old ? toAttempt(stage, { stars: goals.stars, runs: runs.current, blocks, hint, ms: Date.now() - opened.current }) : null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [run, at]);

  useEffect(() => {
    if (!win) return;
    go.current?.focus({ preventScroll: true }); // nút Run vừa biến mất: bàn phím đi tiếp từ đây
    panel.current?.scrollIntoView({ block: 'nearest' });
  }, [win]);

  const reset = () => {
    setRun(null);
    setAt(0);
  };
  const edit = (next: Draft) => {
    if (next === draft) return;
    play('tap');
    setDraft(next);
    reset();
  };
  const start = () => {
    runs.current++;
    setTip(false);
    setAt(0);
    setRun(runRobot(draft.tokens, stage.level));
  };
  const again = () => {
    setWin(null);
    reset();
  };

  const upcoming = STAGES[stage.index + 1] ?? null;
  const full = blocks >= MAX_BLOCKS ? `${MAX_BLOCKS} blocks is the most you can use. Try a shorter program.` : '';
  const message = tip
    ? `${stage.tip} ${full}`.trim()
    : ended && !win
      ? run.capped
        ? 'That program is very long! Make it shorter and run it again.'
        : `The robot stopped at ${place(frame)}. Change your blocks and run again!`
      : full || (stage.intro ?? 'Lead the robot to the treasure chest.');
  const btn = 'min-h-12 min-w-11 rounded-2xl px-4 text-lg font-extrabold disabled:bg-night-3 disabled:text-lilac disabled:shadow-none';
  const goal = (ok: boolean, text: string) => (
    <li className={`flex items-center gap-2 text-lg font-bold short:text-base short:leading-tight ${ok ? 'text-mint' : 'text-lilac'}`}>
      <span aria-hidden="true">{ok ? '★' : '☆'}</span>
      {text} {ok ? '✓' : '(not yet)'}
    </li>
  );

  return (
    <Shell
      wide
      top={
        <button type="button" onClick={onHome} className="min-h-11 rounded-full border-2 border-lilac px-4 font-bold text-lilac">
          All stages
        </button>
      }
    >
      <Split>
        <Left>
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
            <h1 className="text-xl font-extrabold sm:text-2xl short:text-lg">
              {stage.id} {stage.name}
            </h1>
            <p data-testid="robot-goals" className="flex gap-3 font-extrabold text-sun">
              <span>
                <span aria-hidden="true">💎 </span>
                <span className="sr-only">Gems </span>
                {frame.gems.length}/{stage.level.gems.length}
              </span>
              <span>
                <span aria-hidden="true">🧩 </span>
                <span className="sr-only">Blocks </span>
                {blocks}/{stage.par}
              </span>
            </p>
          </div>
          <Board stage={stage} frame={frame} angle={angles[Math.min(at, angles.length - 1)]} ms={running || ended ? Math.round(pace * 0.85) : 0} skin={save.skin} className="robot-board" />
          <p data-testid="robot-message" aria-live="polite" className={`font-bold ${ended && !win && !tip ? 'text-sun' : 'text-white'}`}>
            {win ? <span className="sr-only">Treasure found! {win.goals.stars} of 3 stars.</span> : message}
          </p>
        </Left>
        <Right sticky>
          {win ? (
            <section ref={panel} data-testid="robot-result" className="relative flex scroll-my-2 flex-col gap-2 rounded-3xl bg-night-2 p-4 short:gap-1 short:p-2">
              <div aria-hidden="true" className="confetti">
                {Array.from({ length: 18 }, (_, i) => (
                  <span key={i} style={{ left: `${(i * 37) % 100}%`, animationDelay: `${((i * 5) % 12) / 10}s`, background: ['#ffd23f', '#ff5fa2', '#3ee0b0', '#5ab8ff'][i % 4] }} />
                ))}
              </div>
              <div className="flex items-center gap-3">
                <RobotIcon skin={save.skin} className="robot-dance h-16 w-16 shrink-0 short:h-9 short:w-9" />
                <h2 className="text-2xl font-extrabold">Treasure found!</h2>
              </div>
              <ul>
                {goal(true, 'Reach the chest')}
                {goal(win.goals.gems, 'Collect every gem')}
                {goal(win.goals.blocks, `Use ${stage.par} blocks or fewer (you used ${win.blocks})`)}
              </ul>
              {win.skin && <p className="rounded-xl bg-mint/20 px-3 py-2 text-lg font-extrabold text-mint">New robot outfit: {win.skin}!</p>}
              <Chest show={win.chest} keyId={`robot:${stage.id}`} profileId={profileId} />
              <div className="flex flex-wrap gap-2">
                <button ref={go} type="button" onClick={() => (upcoming ? onStage(upcoming) : onHome())} className={`${btn} flex-1 bg-sun text-night shadow-[0_4px_0_#c99a00]`}>
                  {upcoming ? 'Next stage' : 'All stages done!'}
                </button>
                <button type="button" onClick={again} className={`${btn} border-2 border-sky text-sky`}>
                  {win.goals.stars < 3 ? 'Improve my program' : 'Play again'}
                </button>
              </div>
            </section>
          ) : (
            <>
              <Program draft={draft} active={running ? frame.at : -1} locked={running} onCursor={(c) => setDraft(moveCursor(draft, c))} onRepeat={(i, n) => edit(setRepeat(draft, i, n))} />
              <div className="sticky bottom-0 z-10 flex flex-col gap-2 bg-night pb-2 wide:pb-1">
                <div role="group" aria-label="Blocks" className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${PALETTE[stage.world].length}, minmax(0, 1fr))` }}>
                  {PALETTE[stage.world].map((k) => (
                    <button key={k} type="button" aria-label={ADD[k]} disabled={running} onClick={() => edit(addBlock(draft, k))} className={`flex min-h-13 flex-col items-center justify-center rounded-2xl font-extrabold leading-tight text-night disabled:opacity-60 short:min-h-11 short:flex-row short:gap-1 ${TONE[k]}`}>
                      <span aria-hidden="true" className="text-xl short:text-base">{ICON[k]}</span>
                      <span className="text-sm">{LABEL[k]}</span>
                    </button>
                  ))}
                </div>
                <div className="flex gap-1.5">
                  <button type="button" aria-label="Delete block" disabled={running || draft.cursor === 0} onClick={() => edit(removeBlock(draft))} className={`${btn} bg-night-3 text-white disabled:opacity-60`}>
                    ⌫
                  </button>
                  {fails >= HINT_AFTER && (
                    <button type="button" aria-pressed={tip} disabled={running} onClick={() => { setHint(true); setTip(true); }} className={`${btn} border-2 border-sky text-sky`}>
                      Hint
                    </button>
                  )}
                  <button type="button" disabled={blocks === 0} onClick={running ? reset : start} className={`${btn} flex-1 text-night ${running ? 'bg-pink' : 'bg-sun shadow-[0_4px_0_#c99a00]'}`}>
                    {running ? 'Stop' : 'Run'}
                  </button>
                </div>
              </div>
            </>
          )}
        </Right>
      </Split>
    </Shell>
  );
}
