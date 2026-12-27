'use client';
// Sổ tay vụ án, trang đầu của Logic Lab (DET-14): 4 tập × 8 vụ, cấp bậc thám tử, và câu đố lưới cũ làm phần thưởng (LGL-16).
import Shell from '../GameShell.tsx';
import YourLevel, { MINE } from '../YourLevel.tsx';
import { RANKS, idOf, nextCase, rankOf, storyOf, totalOf, type CaseSave } from '@/lib/game/cases.ts';
import { BOOKS } from '@/lib/game/caseList.ts';
import { isTierOpen, type Tier } from '@/lib/game/tiers.ts';
import type { Progress } from '@/lib/game/logiclab.ts';

const EDGE = ['border-mint', 'border-orange', 'border-sky', 'border-grape'];
const starsText = (n: number) => (n === 1 ? '1 star' : `${n} stars`);

type Props = { save: CaseSave; progress: Progress | null; level?: number; onCase: (index: number) => void; onTier: (t: Tier) => void };

export default function CaseHome({ save, progress, level, onCase, onTier }: Props) {
  const next = nextCase(save.stars);
  const rank = rankOf(save.stars);
  const total = totalOf(save.stars);
  const up = RANKS[rank + 1];
  return (
    <Shell wide>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span aria-hidden="true" className="text-5xl short:text-4xl">🕵️</span>
          <div>
            <h1 className="text-3xl font-extrabold">
              Logic Lab <span className="ja block text-lg text-sun sm:inline">名探偵</span>
            </h1>
            <p className="text-lilac">Find the clues, mark the board and solve the case.</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-4">
          <div>
            <p data-testid="case-rank" className="text-xl font-extrabold text-sun">
              {RANKS[rank].name} <span aria-hidden="true">·</span> {total} of {save.stars.length * 3} stars
            </p>
            {up && (
              <p className="font-bold text-lilac">
                {starsText(up.need - total)} to {up.name}
              </p>
            )}
          </div>
          {next !== null && (
            <button type="button" onClick={() => onCase(next)} className="min-h-12 rounded-full bg-sun px-6 text-xl font-extrabold text-night shadow-[0_4px_0_#c99a00]">
              Case {idOf(next)}
            </button>
          )}
        </div>
      </div>

      <div className="grid gap-3 wide:grid-cols-2">
        {BOOKS.map((b, i) => {
          const tier = (i + 1) as Tier;
          const open = isTierOpen(tier, progress?.unlocked ?? 1);
          const mine = level === tier; // LVL-08
          return (
            <section key={b.name} aria-labelledby={`book-${tier}`} className={`flex flex-col gap-2 rounded-3xl border-t-8 bg-night-2 p-3 ${EDGE[i]} ${mine ? MINE : ''}`}>
              <div>
                <h2 id={`book-${tier}`} className="text-xl font-extrabold">
                  {tier}. {b.name} {mine && <YourLevel />}
                </h2>
                <p className="font-bold text-lilac">
                  {b.skill} · <span className="ja">{b.ja}</span>
                </p>
              </div>
              <div className="grid grid-cols-4 gap-2">
                {b.cases.map((_, j) => {
                  const index = i * 8 + j;
                  const n = save.stars[index];
                  const now = index === next;
                  return (
                    <button
                      key={index}
                      type="button"
                      aria-label={`Case ${idOf(index)}, ${storyOf(index).title} ${n ? starsText(n) : 'Not solved yet'}${now ? ', solve this next' : ''}`}
                      onClick={() => onCase(index)}
                      className={`flex min-h-14 flex-col items-center justify-center rounded-2xl font-extrabold leading-tight text-night ${n ? 'bg-sun' : 'bg-white'} ${now ? 'ring-4 ring-pink' : ''}`}
                    >
                      <span className="text-xl">{n ? storyOf(index).icon : j + 1}</span>
                      <span aria-hidden="true" className="text-sm tracking-tight">
                        {'★'.repeat(n)}
                        {'☆'.repeat(3 - n)}
                      </span>
                    </button>
                  );
                })}
              </div>
              <p className="mt-auto font-bold text-lilac">Bonus: a new “Who has what?” puzzle every time</p>
              <button type="button" disabled={!open} onClick={() => onTier(tier)} className="min-h-12 rounded-2xl border-2 border-lilac px-3 font-extrabold text-white disabled:text-lilac">
                Tier {tier}
                {tier === 4 ? ' · Expert' : ''} <span className="text-sm font-bold text-lilac">{open ? starsText(progress?.stars[tier - 1] ?? 0) : 'Locked'}</span>
              </button>
            </section>
          );
        })}
      </div>
    </Shell>
  );
}
