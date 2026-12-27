'use client';
// Trang đầu của Code Quest (RBT-14, RBT-21): 4 vùng × 8 màn, trang phục robot, và màn thưởng "đoán robot dừng ở đâu" (cách chơi cũ, CQ-16).
import Shell from '../GameShell.tsx';
import YourLevel, { MINE } from '../YourLevel.tsx';
import RobotIcon from './RobotArt.tsx';
import { SKINS, STAGES, canWear, nextStage, totalOf, type RobotSave, type Stage } from '@/lib/game/robot.ts';
import { WORLDS } from '@/lib/game/robotStages.ts';
import { isTierOpen, type Tier } from '@/lib/game/tiers.ts';
import type { Progress } from '@/lib/game/codequest.ts';

const TIER_NAME: Record<Tier, string> = { 1: 'Basic', 2: 'Loop', 3: 'Condition', 4: 'Expert' };
const EDGE = ['border-mint', 'border-orange', 'border-sky', 'border-grape'];
const starsText = (n: number) => (n === 1 ? '1 star' : `${n} stars`);

type Props = { save: RobotSave; progress: Progress | null; level?: number; onStage: (s: Stage) => void; onTier: (t: Tier) => void; onWear: (skin: number) => void };

export default function CodeHome({ save, progress, level, onStage, onTier, onWear }: Props) {
  const next = nextStage(save.stars);
  return (
    <Shell wide>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <RobotIcon skin={save.skin} className="h-16 w-16 shrink-0 short:h-12 short:w-12" />
          <div>
            <h1 className="text-3xl font-extrabold">
              Code Quest <span className="ja block text-lg text-sun sm:inline">プログラミング</span>
            </h1>
            <p className="text-lilac">Write a program and lead your robot to the treasure.</p>
          </div>
        </div>
        <div className="flex items-center gap-4">
          <p data-testid="robot-total" className="text-xl font-extrabold text-sun">
            <span aria-hidden="true">★ </span>
            {totalOf(save.stars)} of {STAGES.length * 3} stars
          </p>
          {next && (
            <button type="button" onClick={() => onStage(next)} className="min-h-12 rounded-full bg-sun px-6 text-xl font-extrabold text-night shadow-[0_4px_0_#c99a00]">
              Play {next.id}
            </button>
          )}
        </div>
      </div>

      <div className="grid gap-3 wide:grid-cols-2">
        {WORLDS.map((w, i) => {
          const tier = (i + 1) as Tier;
          const open = isTierOpen(tier, progress?.unlocked ?? 1);
          const mine = level === tier; // LVL-08
          return (
            <section key={w.name} aria-labelledby={`world-${tier}`} className={`flex flex-col gap-2 rounded-3xl border-t-8 bg-night-2 p-3 ${EDGE[i]} ${mine ? MINE : ''}`}>
              <div>
                <h2 id={`world-${tier}`} className="text-xl font-extrabold">
                  {tier}. {w.name} {mine && <YourLevel />}
                </h2>
                <p className="font-bold text-lilac">
                  {w.skill} · <span className="ja">{w.ja}</span>
                </p>
              </div>
              <div className="grid grid-cols-4 gap-2">
                {STAGES.filter((s) => s.world === tier).map((s) => {
                  const n = save.stars[s.index];
                  const now = s === next;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      aria-label={`Stage ${s.id}, ${s.name}, ${starsText(n)}${now ? ', play this next' : ''}`}
                      onClick={() => onStage(s)}
                      className={`flex min-h-14 flex-col items-center justify-center rounded-2xl font-extrabold leading-tight ${n ? 'bg-sun text-night' : 'bg-white text-night'} ${now ? 'ring-4 ring-pink' : ''}`}
                    >
                      <span className="text-xl">{s.number}</span>
                      <span aria-hidden="true" className="text-sm tracking-tight">
                        {'★'.repeat(n)}
                        {'☆'.repeat(3 - n)}
                      </span>
                    </button>
                  );
                })}
              </div>
              <p className="mt-auto font-bold text-lilac">Bonus: read a program and guess where the robot stops</p>
              <button type="button" disabled={!open} onClick={() => onTier(tier)} className="min-h-12 rounded-2xl border-2 border-lilac px-3 font-extrabold text-white disabled:text-lilac">
                Tier {tier} · {TIER_NAME[tier]} <span className="text-sm font-bold text-lilac">{open ? starsText(progress?.stars[tier - 1] ?? 0) : 'Locked'}</span>
              </button>
            </section>
          );
        })}
      </div>

      <section aria-labelledby="robot-outfits" className="rounded-3xl bg-night-2 p-3">
        <h2 id="robot-outfits" className="mb-2 text-xl font-extrabold">
          Robot outfits
        </h2>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 wide:grid-cols-6">
          {SKINS.map((s, i) => {
            const mine = canWear(save.stars, i);
            const on = save.skin === i;
            return (
              <button
                key={s.name}
                type="button"
                aria-pressed={on}
                disabled={!mine}
                onClick={() => onWear(i)}
                className={`flex min-h-14 items-center justify-center gap-2 rounded-2xl border-2 px-2 font-extrabold ${on ? 'border-sun bg-night-3 text-sun' : mine ? 'border-lilac text-white' : 'border-dashed border-night-3 text-lilac'}`}
              >
                <RobotIcon skin={i} className={`h-10 w-10 shrink-0 ${mine ? '' : 'opacity-40 grayscale'}`} />
                <span className="flex min-w-0 flex-col text-left leading-tight">
                  {s.name}
                  {!mine && <span className="text-sm">{s.need} stars</span>}
                </span>
              </button>
            );
          })}
        </div>
      </section>
    </Shell>
  );
}
