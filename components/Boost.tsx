'use client';
// Hiệu ứng động viên sau mỗi câu (BST-09..13): khung "Power up!" / "Comeback!" / mốc chuỗi bật ra một lần, chip chuỗi lửa.
// Hình trang trí aria-hidden; chữ nằm trong vùng aria-live; tắt hoạt ảnh khi giảm chuyển động (globals.css).
import { useEffect, useRef, useState } from 'react';
import { initialBoost, nextBoost, type Boost } from '@/lib/game/boost.ts';
import CompanionName from './CompanionName.tsx';
import { play } from './sound.tsx';
import { stageFor, type Name, type Stage } from '@/lib/game/companions.ts';

// session: đổi khi bé bắt đầu bài khác mà không rời trang (Daily sang ngày mới), chuỗi đếm lại từ 0.
// key: mã duy nhất của câu vừa trả lời (đổi khi sang câu mới); ok: null khi chưa trả lời.
export function useBoost(key: string, ok: boolean | null, hard: boolean, session = '') {
  const state = useRef(initialBoost());
  const seen = useRef<string | null>(null);
  const run = useRef(session);
  const [view, setView] = useState<{ boost: Boost | null; streak: number; stage: Stage }>({ boost: null, streak: 0, stage: 1 });
  useEffect(() => {
    if (run.current !== session) {
      run.current = session;
      state.current = initialBoost();
      seen.current = null;
      setView({ boost: null, streak: 0, stage: 1 });
    }
    if (ok === null) {
      setView((v) => (v.boost ? { ...v, boost: null } : v));
      return;
    }
    if (seen.current === key) return;
    seen.current = key;
    const r = nextBoost(state.current, { ok, hard });
    state.current = r.state;
    play(!ok ? 'wrong' : r.boost?.evolved ? 'levelup' : r.boost ? 'streak' : 'correct');
    setView({ boost: r.boost, streak: r.state.streak, stage: stageFor(r.state.best) });
  }, [key, ok, hard, session]);
  return view;
}

const STYLE: Record<Boost['kind'], { bg: string; ray: string; icon: string }> = {
  hard: { bg: 'bg-sun text-night', ray: '#ff5fa2', icon: '⚡' },
  comeback: { bg: 'bg-mint text-night', ray: '#5ab8ff', icon: '💪' },
  streak: { bg: 'bg-orange text-night', ray: '#ffd23f', icon: '🔥' },
};
const SPARKS = Array.from({ length: 10 }, (_, i) => ({ angle: i * 36, color: ['#ffd23f', '#ff5fa2', '#3ee0b0', '#5ab8ff', '#b388ff'][i % 5] }));

// character: bộ ba nhân vật của game, để báo "<tên nhân vật mới> joins you!" (CMP-35, ICO-17).
export default function BoostBurst({ boost, streak, character }: { boost: Boost | null; streak: number; character: Name }) {
  return (
    <div aria-live="polite" aria-atomic="true" className="flex flex-col gap-2 empty:hidden">
      {streak >= 2 && (
        <p data-testid="streak" className="boost-chip self-start rounded-full bg-night-2 px-3 py-1 text-base font-extrabold text-orange">
          <span aria-hidden="true">🔥 </span>
          {`${streak} streak`}
        </p>
      )}
      {boost?.evolved && (
        <p key={`evolve-${boost.stage}`} data-testid="evolve" className="boost-pop rounded-3xl bg-grape px-4 py-3 text-xl font-extrabold text-night [overflow-wrap:anywhere]">
          <span aria-hidden="true">✨ </span>
          <CompanionName character={character} stage={boost.stage} text={(n) => `${n} joins you!`} />
        </p>
      )}
      {boost && (
        // key: mỗi lần có boost mới thì gắn lại để hoạt ảnh chạy lại một lần.
        <div key={`${boost.kind}-${boost.streak}`} data-testid="boost" data-kind={boost.kind} className={`boost-pop relative flex items-center gap-3 rounded-3xl px-4 py-3 ${STYLE[boost.kind].bg}`}>
          <span aria-hidden="true" className="boost-sparks">
            {SPARKS.map((s, i) => (
              <span key={i} style={{ ['--a' as string]: `${s.angle}deg`, background: s.color }} />
            ))}
          </span>
          <svg viewBox="0 0 64 64" aria-hidden="true" focusable="false" className="boost-rays h-14 w-14 shrink-0">
            <path d="M32 2 L37 22 L56 12 L44 28 L62 34 L42 38 L50 58 L33 44 L22 62 L24 41 L4 44 L20 30 L6 14 L26 22 Z" fill={STYLE[boost.kind].ray} />
            <text x="32" y="41" textAnchor="middle" fontSize="22">
              {STYLE[boost.kind].icon}
            </text>
          </svg>
          <div className="flex flex-col">
            <strong className="text-2xl font-extrabold leading-tight">{boost.title}</strong>
            <span className="text-lg font-bold">{boost.line}</span>
          </div>
        </div>
      )}
    </div>
  );
}
