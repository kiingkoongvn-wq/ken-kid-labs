// Chương trình bé đang ghép (RBT-08, RBT-16). Chạm một khối thì con trỏ nằm ngay sau khối đó; ô "+" cuối mỗi khung đưa con trỏ vào khung đó.
import { useEffect, useRef, type ReactNode } from 'react';
import { MAX_REPEAT, MIN_REPEAT, countBlocks, parse, type Draft, type Node } from '@/lib/game/robot.ts';

export const ICON = { move: '⬆', left: '↰', right: '↱', repeat: '↻', if: '🧱' } as const;
const NAME = { move: 'Move', left: 'Turn left', right: 'Turn right' } as const;

type Props = { draft: Draft; active: number; locked: boolean; onCursor: (at: number) => void; onRepeat: (at: number, n: number) => void };

export default function Program({ draft, active, locked, onCursor, onRepeat }: Props) {
  const { tokens, cursor } = draft;
  const box = useRef<HTMLDivElement>(null);
  // Khung tự cuộn tới con trỏ, hoặc tới khối đang chạy, không cuộn cả trang để bản đồ đứng yên.
  useEffect(() => {
    const el = box.current;
    const mark = el?.querySelector(active >= 0 ? '[data-lit="true"]' : '[data-here="true"]');
    if (!el || !mark) return;
    const a = el.getBoundingClientRect();
    const b = mark.getBoundingClientRect();
    if (b.bottom > a.bottom - 8) el.scrollTop += b.bottom - a.bottom + 8;
    else if (b.top < a.top + 8) el.scrollTop -= a.top + 8 - b.top;
  }, [draft, active]);

  const nth = (at: number) => countBlocks(tokens.slice(0, at + 1));
  const lit = (at: number) => (at === active ? 'ring-4 ring-white' : '');
  const caret = <span data-here="true" data-testid="robot-caret" aria-hidden="true" className="h-11 w-1.5 shrink-0 self-center rounded-full bg-sun" />;

  const list = (nodes: Node[], from: number, to: number, label: string): ReactNode => (
    <div role="group" aria-label={label} className="flex flex-wrap items-center gap-1.5">
      {nodes.length > 0 && cursor === from && caret}
      {nodes.map((nd, i) => {
        const after = 'end' in nd ? nd.end + 1 : nd.at + 1;
        const mark = cursor === after && i < nodes.length - 1 && caret;
        return (
          <div key={nd.at} className={'end' in nd ? 'flex w-full items-stretch gap-1.5' : 'contents'}>
            {block(nd)}
            {mark}
          </div>
        );
      })}
      <button
        type="button"
        disabled={locked}
        aria-label={`Add here: ${label}`}
        aria-pressed={cursor === to}
        data-here={cursor === to}
        onClick={() => onCursor(to)}
        className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl border-2 border-dashed text-xl font-extrabold ${cursor === to ? 'border-sun bg-sun/20 text-sun' : 'border-lilac text-lilac'}`}
      >
        +
      </button>
    </div>
  );

  const block = (nd: Node): ReactNode => {
    if (nd.k === 'repeat') {
      const step = (by: number) => (
        <button type="button" disabled={locked || nd.n + by < MIN_REPEAT || nd.n + by > MAX_REPEAT} aria-label={`${by > 0 ? 'More' : 'Fewer'} times, block ${nth(nd.at)}`} onClick={() => onRepeat(nd.at, nd.n + by)} className="h-11 w-11 shrink-0 rounded-xl bg-night text-2xl font-extrabold text-white disabled:opacity-50">
          {by > 0 ? '+' : '−'}
        </button>
      );
      return (
        <div data-testid="robot-block" className={`min-w-0 flex-1 rounded-2xl bg-orange p-1.5 text-night ${lit(nd.at)}`}>
          <div className="mb-1.5 flex items-center gap-1.5">
            <button type="button" disabled={locked} aria-label={`Repeat ${nd.n} times, block ${nth(nd.at)}`} onClick={() => onCursor(nd.end + 1)} className="min-h-11 min-w-11 flex-1 px-1 text-left text-lg font-extrabold">
              Repeat {nd.n}
            </button>
            {step(-1)}
            {step(1)}
          </div>
          <div className="rounded-xl bg-night p-1.5">{list(nd.body, nd.at + 1, nd.end, `repeat ${nd.n}`)}</div>
        </div>
      );
    }
    if (nd.k === 'if')
      return (
        <div data-testid="robot-block" className={`min-w-0 flex-1 rounded-2xl bg-grape p-1.5 text-night ${lit(nd.at)}`}>
          <button type="button" disabled={locked} aria-label={`If wall ahead, block ${nth(nd.at)}`} onClick={() => onCursor(nd.end + 1)} className="min-h-11 w-full px-1 text-left text-lg font-extrabold">
            If wall ahead
          </button>
          <div className="rounded-xl bg-night p-1.5">{list(nd.then, nd.at + 1, nd.mid, 'wall')}</div>
          <p className="px-1 py-1 text-lg font-extrabold">If no wall</p>
          <div className="rounded-xl bg-night p-1.5">{list(nd.else, nd.mid + 1, nd.end, 'no wall')}</div>
        </div>
      );
    return (
      <button
        type="button"
        data-testid="robot-block"
        data-lit={nd.at === active}
        disabled={locked}
        aria-label={`${NAME[nd.k]}, block ${nth(nd.at)}`}
        onClick={() => onCursor(nd.at + 1)}
        className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl text-2xl font-extrabold text-night ${nd.k === 'move' ? 'bg-mint' : 'bg-sky'} ${lit(nd.at)}`}
      >
        <span aria-hidden="true">{ICON[nd.k]}</span>
      </button>
    );
  };

  return (
    <div ref={box} data-testid="robot-program" role="group" aria-label="Program area" tabIndex={0} className="robot-program overflow-y-auto overscroll-contain rounded-2xl bg-night-2 p-2">
      {list(parse(tokens), 0, tokens.length, 'my program')}
    </div>
  );
}
