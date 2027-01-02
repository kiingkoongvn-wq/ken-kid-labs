'use client';
// Khởi động 百ます計算 (MTH-09): cộng số có dấu trên lưới 10×10, tính giờ, kỷ lục riêng từng bé (SAV-18).
import { useEffect, useRef, useState } from 'react';
import { makeGrid, gridScore, updateBest } from '@/lib/game/hyakumasu.ts';
import { loadWarmup, saveWarmup } from '@/lib/game/save.ts';
import { fmt } from '@/lib/game/templates.ts';
import { play } from './sound.tsx';
import { Split, Left, Right } from './GameShell.tsx';
import { Keypad, AnswerInput, DeleteButton, useKeyboard, applyKey, type KeyName } from './Keypad.tsx';

export default function Warmup({ seed, profileId, onDone }: { seed: number; profileId: string; onDone: () => void }) {
  const [grid] = useState(() => makeGrid(seed));
  const [answers, setAnswers] = useState<string[][]>(() => Array.from({ length: 10 }, () => Array(10).fill('')));
  const [cell, setCell] = useState(0);
  const [result, setResult] = useState<{ correct: number; timeMs: number; best: number | null } | null>(null);
  const started = useRef<number | null>(null);

  const r = Math.floor(cell / 10);
  const c = cell % 10;
  const value = answers[r]?.[c] ?? '';

  const finish = (final: string[][]) => {
    const timeMs = Date.now() - (started.current ?? Date.now());
    const correct = gridScore(grid, final);
    const best = updateBest(loadWarmup(window.localStorage, profileId), { timeMs, correct });
    if (best !== null) saveWarmup(window.localStorage, profileId, best);
    setResult({ correct, timeMs, best });
    play('fanfare');
  };

  const key = (k: KeyName | 'Backspace' | 'Enter') => {
    if (result) return k === 'Enter' ? onDone() : undefined;
    started.current ??= Date.now();
    if (k === 'Enter') return next();
    if (k === '/') return;
    setAnswers((a) => a.map((row, i) => (i === r ? row.map((v, j) => (j === c ? applyKey(v, k, 4) : v)) : row)));
  };
  const next = () => {
    if (cell >= 99) finish(answers);
    else setCell(cell + 1);
  };
  useKeyboard(key);
  useEffect(() => {
    document.getElementById(`hm-${cell}`)?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [cell]);

  return (
    <section className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-2xl font-extrabold">
          Warm-up <span className="ja text-lg text-sun">百ます計算</span>
        </h1>
        <button type="button" onClick={onDone} className="h-11 shrink-0 whitespace-nowrap rounded-full border-2 border-lilac px-4 font-bold text-lilac">
          Skip warm-up
        </button>
      </div>

      {result ? (
        <div className="flex flex-col gap-3 rounded-3xl bg-night-2 p-5">
          <p className="text-2xl font-extrabold">
            {result.correct} / 100 correct in {Math.round(result.timeMs / 1000)} s
          </p>
          <p className="text-lilac">
            {result.best !== null ? `Best time (90+ correct): ${Math.round(result.best / 1000)} s` : 'Get 90 or more right to set a best time.'}
          </p>
          <button type="button" onClick={onDone} className="h-14 rounded-full bg-sun text-xl font-extrabold text-night shadow-[0_4px_0_#c99a00]">
            Start lesson
          </button>
        </div>
      ) : (
        <Split>
          <Left>
          <p className="text-lilac">Add the row number and the column number. 行と列の数をたそう。</p>
          {/* Màn thấp thì chỉ lưới cuộn, để bàn phím và nút Next vẫn trên màn hình (GDN-14). */}
          <div role="region" aria-label="Hundred-square grid" tabIndex={0} className="max-h-[max(8rem,calc(100svh-31rem))] low:max-h-[max(8rem,calc(100svh-30.5rem))] overflow-auto rounded-2xl bg-white p-1 pt-0 text-night wide:max-h-none!">
            <table className="w-full border-collapse text-center text-sm tabular-nums">
              <caption className="sr-only">Hundred-square addition grid</caption>
              <thead className="sticky top-0 z-10 bg-white">
                <tr>
                  <th scope="col" className="p-1 text-pink">
                    +
                  </th>
                  {grid.cols.map((v, j) => (
                    <th key={j} scope="col" className="p-1 font-extrabold">
                      {fmt(v)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {grid.rows.map((rv, i) => (
                  <tr key={i}>
                    <th scope="row" className="p-1 font-extrabold">
                      {fmt(rv)}
                    </th>
                    {grid.cols.map((_, j) => {
                      const idx = i * 10 + j;
                      return (
                        <td
                          key={j}
                          id={`hm-${idx}`}
                          aria-current={idx === cell ? 'true' : undefined}
                          className={`h-7 min-w-7 scroll-mt-9 lg:h-9 border border-lilac ${idx === cell ? 'bg-sun font-extrabold' : ''}`}
                        >
                          {answers[i][j]}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          </Left>
          <Right>
          <div className="flex items-center gap-3 rounded-2xl bg-night-2 p-3 short:p-2">
            <span className="text-2xl font-extrabold tabular-nums">
              {fmt(grid.rows[r])} + {grid.cols[c] < 0 ? `(${fmt(grid.cols[c])})` : grid.cols[c]} =
            </span>
            <AnswerInput label="Cell answer" value={value} active onSelect={() => {}} />
            <DeleteButton onClick={() => key('Backspace')} />
          </div>
          <Keypad onKey={key} operators={false} />
          <div className="flex gap-2">
            <button type="button" onClick={() => key('-')} className="h-14 rounded-2xl bg-sky low:h-12 short:h-11 text-base font-extrabold text-night shrink-0 px-3">
              − negative
            </button>
            <button type="button" onClick={next} className="h-14 rounded-full bg-sun text-xl font-extrabold text-night shadow-[0_4px_0_#c99a00] flex-1 low:h-12 low:text-base short:h-11">
              Next square ({cell + 1}/100)
            </button>
          </div>
          </Right>
        </Split>
      )}
    </section>
  );
}
