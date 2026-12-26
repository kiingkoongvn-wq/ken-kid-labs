'use client';
// My Progress (STA-18..28): biểu đồ cột 14 ngày, chuỗi ngày chơi, tổng điểm và số câu theo game của bé đang đăng nhập.
// Số liệu lấy từ GET /api/stats mỗi lần mở trang (no-store); không lưu gì trên máy.
import { useEffect, useState } from 'react';
import { api } from './api.ts';
import Companion from './Companion.tsx';
import { pickLine } from '@/lib/game/companions.ts';
import { STAT_GAMES, type StatGame, type Stats } from '@/lib/game/stats.ts';

const GAME_NAME: Record<StatGame, string> = {
  math: 'Math Dojo',
  memory: 'Memory Match',
  science: 'Science Quiz',
  daily: 'Daily Challenge',
  logic: 'Logic Lab',
  code: 'Code Quest',
  reading: 'STEM Reading',
  battle: 'Brain Battle',
};
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
// Chữ ngày lấy thẳng từ chuỗi YYYY-MM-DD, không qua Date nên không đổi theo múi giờ của máy.
const parts = (date: string) => ({ mon: MON[Number(date.slice(5, 7)) - 1], day: String(Number(date.slice(8, 10))) });
const label = (date: string) => {
  const p = parts(date);
  return `${p.mon} ${p.day}`;
};
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

const isCount = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 0;

// Kiểm dạng phản hồi trước khi vẽ; sai dạng thì null (hiện thông báo lỗi thân thiện).
function parseStats(data: unknown): Stats | null {
  if (!data || typeof data !== 'object') return null;
  const d = data as Record<string, unknown>;
  if (!Array.isArray(d.days) || d.days.length !== 14) return null;
  const days: Stats['days'] = [];
  for (const x of d.days as Record<string, unknown>[]) {
    if (!x || typeof x !== 'object') return null;
    const okDate = typeof x.date === 'string' && /^\d{4}-(0[1-9]|1[0-2])-\d{2}$/.test(x.date);
    if (!okDate || !isCount(x.questions) || !isCount(x.correct) || !isCount(x.points) || !isCount(x.games)) return null;
    if (x.accuracy !== null && !isCount(x.accuracy)) return null;
    days.push({ date: x.date as string, questions: x.questions, correct: x.correct, accuracy: x.accuracy as number | null, points: x.points, games: x.games });
  }
  const by = d.byGame as Record<string, unknown> | null;
  if (!by || typeof by !== 'object' || !isCount(d.streak) || !isCount(d.totalPoints) || !isCount(d.totalQuestions)) return null;
  const byGame = {} as Record<StatGame, number>;
  for (const g of STAT_GAMES) {
    const n = by[g] ?? 0; // máy chủ bản cũ chưa có game mới (SAV-14)
    if (!isCount(n)) return null;
    byGame[g] = n;
  }
  return { days, streak: d.streak, totalPoints: d.totalPoints, totalQuestions: d.totalQuestions, byGame, truncated: d.truncated === true };
}

type View = { name: 'loading' } | { name: 'signin' } | { name: 'error' } | { name: 'ready'; stats: Stats };

export default function Progress() {
  const [view, setView] = useState<View>({ name: 'loading' });
  const [tries, setTries] = useState(0);

  useEffect(() => {
    let live = true;
    const show = (v: View) => live && setView(v);
    (async () => {
      setView({ name: 'loading' });
      const me = await api.me().catch(() => null);
      if (!me) return show({ name: 'error' });
      if (!me.ok) return show({ name: 'signin' });
      try {
        const res = await fetch('/api/stats', { cache: 'no-store', credentials: 'same-origin' });
        if (res.status === 401) return show({ name: 'signin' });
        if (!res.ok) return show({ name: 'error' });
        const stats = parseStats(await res.json());
        show(stats ? { name: 'ready', stats } : { name: 'error' });
      } catch {
        show({ name: 'error' });
      }
    })();
    return () => {
      live = false;
    };
  }, [tries]);

  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col gap-5 px-5 py-6">
      <a href="/" className="inline-flex h-12 items-center self-start rounded-full border-2 border-lilac px-5 font-bold text-lilac">
        ← Back to lobby
      </a>
      <h1 className="text-4xl font-extrabold">My Progress</h1>
      {view.name === 'loading' && <p className="text-lilac">Loading…</p>}
      {view.name === 'signin' && <p className="text-lilac">Please choose your player first.</p>}
      {view.name === 'error' && (
        <>
          <p role="alert" className="rounded-xl border-2 border-pink bg-night-2 px-4 py-2 font-bold text-white">
            Cannot load your progress right now. Try again soon.
          </p>
          <button type="button" onClick={() => setTries((n) => n + 1)} className="h-12 self-start rounded-full bg-sun px-6 text-lg font-extrabold text-night">
            Try again
          </button>
        </>
      )}
      {view.name === 'ready' && <Ready stats={view.stats} />}
    </main>
  );
}

function Ready({ stats }: { stats: Stats }) {
  if (!stats.totalQuestions) {
    return (
      <>
        <Companion character="Aquo" expression="happy" line={pickLine('Aquo', 'start', 0)} />
        <div data-testid="stats-empty" className="flex flex-col items-start gap-3 rounded-3xl bg-night-2 p-5">
          <p className="text-xl font-bold">No games yet. Play one to start your chart!</p>
          <a href="/" className="inline-flex h-12 items-center rounded-full bg-sun px-6 text-lg font-extrabold text-night">
            Pick a game
          </a>
        </div>
      </>
    );
  }
  const max = Math.max(1, ...stats.days.map((d) => d.points));
  return (
    <>
      <Companion character="Aquo" expression="cheer" line={pickLine('Aquo', 'correct', stats.streak)} />
      <div className="flex flex-wrap gap-3">
        <p data-testid="stats-streak" className="rounded-2xl bg-night-2 px-4 py-2 text-xl font-extrabold">
          <span aria-hidden="true">🔥 </span>
          {`Streak: ${plural(stats.streak, 'day', 'days')}`}
        </p>
        <p data-testid="stats-total" className="rounded-2xl bg-night-2 px-4 py-2 text-xl font-extrabold">
          <span className="block text-sm font-bold text-lilac">Last 14 days</span>
          {plural(stats.totalPoints, 'point', 'points')}
        </p>
      </div>

      {/* Hình cột chỉ để nhìn (aria-hidden); bảng bên dưới mang đủ thông tin cho trình đọc màn hình. */}
      <div data-testid="stats-chart" aria-hidden="true" className="flex h-44 items-end gap-0.5 rounded-3xl bg-night-2 p-2">
        {stats.days.map((d) => {
          const p = parts(d.date);
          return (
            <div key={d.date} data-testid={`stats-day-${d.date}`} className="flex min-w-0 flex-1 flex-col items-center justify-end text-center text-[9px] leading-tight text-lilac">
              <span className="font-bold text-white">{d.points}</span>
              <div data-testid={`stats-bar-${d.date}`} aria-hidden="true" className="w-full rounded-t bg-sun" style={{ height: 4 + Math.round((d.points * 80) / max) }} />
              {' '}
              <span>{p.mon}</span> <span>{p.day}</span>{' '}
              <span>{`${d.questions}q`}</span>
            </div>
          );
        })}
      </div>

      <table className="w-full border-collapse text-left text-sm">
        <caption className="pb-2 text-left text-lg font-bold">Your last 14 days</caption>
        <thead>
          <tr className="text-lilac">
            <th scope="col" className="py-1 pr-1">Date</th>
            <th scope="col" className="py-1 pr-1">Questions</th>
            <th scope="col" className="py-1 pr-1">Correct</th>
            <th scope="col" className="py-1 pr-1">Accuracy</th>
            <th scope="col" className="py-1">Points</th>
          </tr>
        </thead>
        <tbody>
          {stats.days.map((d) => (
            <tr key={d.date} className="border-t border-night-3">
              <th scope="row" className="py-1 pr-1 font-bold">{label(d.date)}</th>
              <td className="pr-1">{d.questions}</td>
              <td className="pr-1">{d.correct}</td>
              <td className="pr-1">{d.accuracy === null ? '–' : `${d.accuracy}%`}</td>
              <td>{d.points}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <section>
        <h2 className="mb-2 text-xl font-extrabold">Questions by game</h2>
        <ul className="grid grid-cols-2 gap-2">
          {STAT_GAMES.map((g) => (
            <li key={g} data-testid={`stats-game-${g}`} className="rounded-2xl bg-night-2 px-3 py-2 font-bold">
              {GAME_NAME[g]}: {stats.byGame[g]}
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
