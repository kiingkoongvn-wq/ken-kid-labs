'use client';
// Bảng vụ án (DET-06, DET-18): mỗi dữ kiện một lưới, hàng là người, cột là giá trị; chạm ô để đổi dấu.
import { markAt, type Board, type Case, type Cell } from '@/lib/game/cases.ts';

type Props = { kase: Case; board: Board; onMark: (at: Cell) => void; focus: Cell | null; wrong: { c: number; p: number } | null };
const SAY = { yes: 'yes', no: 'no' } as const;

export default function CaseBoard({ kase, board, onMark, focus, wrong }: Props) {
  return (
    <div data-testid="case-board" className={`grid gap-3 ${kase.facts.length > 1 ? 'xl:grid-cols-2' : ''}`}>
      {kase.facts.map((f, c) => (
        <section key={f.key} aria-label={f.title} className="case-grid rounded-3xl bg-night-2 p-2">
          <div className="grid gap-1" style={{ gridTemplateColumns: `3.5rem repeat(${f.values.length}, minmax(0, 1fr))` }}>
            <h3 className="self-center text-sm font-extrabold text-sun">{f.title}</h3>
            {f.values.map((x) => (
              <div key={x.name} aria-hidden="true" className="flex flex-col items-center text-center text-sm font-bold leading-tight">
                <span className="text-xl">{x.icon}</span>
                {x.short}
              </div>
            ))}
            {kase.people.map((p, i) => (
              <div key={p.name} role="group" aria-label={`${p.name}, ${f.title}`} data-focus={wrong?.c === c && wrong.p === i} className={`case-row col-span-full grid grid-cols-subgrid rounded-xl ${wrong?.c === c && wrong.p === i ? 'ring-4 ring-pink' : ''}`}>
                <p aria-hidden="true" className="flex items-center gap-1 text-sm font-extrabold">
                  <span className="text-lg">{p.icon}</span>
                  {p.name}
                </p>
                {f.values.map((x, v) => {
                  const at = { c, p: i, v };
                  const m = markAt(board, at);
                  const own = board[c][i][v] !== null;
                  const here = focus?.c === c && focus.p === i && focus.v === v;
                  return (
                    <button
                      key={x.name}
                      type="button"
                      aria-label={`${p.name}, ${x.name}: ${m ? SAY[m] : 'empty'}`}
                      data-focus={here}
                      onClick={() => onMark(at)}
                      className={`case-cell min-h-11 rounded-xl text-2xl font-extrabold leading-none ${m === 'yes' ? 'bg-mint text-night' : m === 'no' ? 'bg-night-3 text-white' : 'bg-white text-night'} ${here ? 'ring-4 ring-pink' : ''}`}
                    >
                      <span aria-hidden="true" className={m === 'no' && !own ? 'opacity-60' : ''}>{m === 'yes' ? '✓' : m === 'no' ? '✗' : ''}</span>
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
