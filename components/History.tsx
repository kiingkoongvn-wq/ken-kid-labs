'use client';
// My History (SAV-15): kỷ lục từng trò, 20 trận Brain Battle gần nhất và các trò đã chơi theo ngày. Chỉ đọc /api/history.
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { api } from './api.ts';
import { ACTORS, isMonster } from './battle/cast.ts';
import { REGIONS, stageInfo } from '@/lib/game/adventure.ts';
import type { BattleItem, DayPlay, History as Data, HistoryGame, Records } from '@/lib/game/history.ts';
import type { Game } from '@/lib/game/celebration.ts';

const GAME: Record<HistoryGame, string> = {
  math: 'Math Dojo',
  battle: 'Brain Battle',
  memory: 'Memory Match',
  science: 'Science Quiz',
  daily: 'Daily Challenge',
  logic: 'Logic Lab',
  code: 'Code Quest',
  reading: 'STEM Reading',
  spelling: 'Quái Vật Tiếng Việt',
};
const POINTS: Game[] = ['math', 'memory', 'science', 'daily', 'logic', 'code', 'reading'];
const RESULT = { won: { text: 'Win', color: 'bg-mint text-night' }, lost: { text: 'Loss', color: 'bg-coral text-night' }, draw: { text: 'Draw', color: 'bg-lilac text-night' } };
const SUBJECT = { math: 'Math', science: 'Science', english: 'English', vietnamese: 'Vietnamese', mix: 'Mix' };
const LEVEL = ['', 'Easy', 'Medium', 'Hard'];
const stageName = (n: number) => {
  const s = stageInfo(n);
  return `Map ${REGIONS[s.region].grade} ${s.boss ? 'Boss' : `Stage ${s.step}`}`;
};
const foeName = (id: string) => (isMonster(id) ? ACTORS[id].name : 'Monster');
const day = (iso: string, time = false) =>
  new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Tokyo', month: 'short', day: 'numeric', ...(time ? { hour: 'numeric', minute: '2-digit' } : {}) }).format(new Date(iso));

type View = 'loading' | 'signin' | 'error' | Data;

export default function History() {
  const [view, setView] = useState<View>('loading');
  const load = useCallback(async () => {
    setView('loading');
    const r = await api.history().catch(() => null);
    if (r?.status === 401) return setView('signin');
    const d = r?.ok ? (r.data as unknown as Data | null) : null;
    setView(d && Array.isArray(d.days) && Array.isArray(d.battles) && d.records ? d : 'error');
  }, []);
  useEffect(() => void load(), [load]);

  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col gap-6 px-5 py-6">
      <a href="/" className="inline-flex h-12 items-center self-start rounded-full border-2 border-lilac px-5 font-bold text-lilac">
        ← Back to lobby
      </a>
      <h1 className="text-4xl font-extrabold">
        My History <span className="ja block text-lg text-sun">あそんだ記録</span>
      </h1>
      {view === 'loading' && <p className="text-lilac">Loading…</p>}
      {view === 'signin' && <p className="text-lilac">Please choose your player first.</p>}
      {view === 'error' && (
        <>
          <p role="alert" className="rounded-xl border-2 border-pink bg-night-2 px-4 py-2 font-bold text-white">
            Cannot load your history right now. Try again soon.
          </p>
          <button type="button" onClick={load} className="h-12 self-start rounded-full bg-sun px-6 text-lg font-extrabold text-night">
            Try again
          </button>
        </>
      )}
      {typeof view === 'object' && (
        <>
          <RecordList records={view.records} />
          <Battles list={view.battles} />
          <Days list={view.days} />
        </>
      )}
    </main>
  );
}

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section data-testid={id} aria-labelledby={`${id}-title`} className="flex flex-col gap-3">
      <h2 id={`${id}-title`} className="text-2xl font-extrabold text-sun">
        {title}
      </h2>
      {children}
    </section>
  );
}

function RecordList({ records: r }: { records: Records }) {
  const b = r.battle;
  const rows: [string, string][] = [
    ...(b.wins + b.losses + b.draws > 0 ? [['Brain Battle', `Wins ${b.wins} · Losses ${b.losses} · Draws ${b.draws} · Best streak ${b.best}`] as [string, string]] : []),
    ...(r.stars > 0 ? [['Adventure Map', `${r.stars} ${r.stars === 1 ? 'star' : 'stars'}`] as [string, string]] : []),
    ...POINTS.filter((g) => r.best[g] > 0).map((g): [string, string] => [GAME[g], `${r.best[g]} points`]),
    ...(r.daily > 0 ? [['Best daily streak', `${r.daily} ${r.daily === 1 ? 'day' : 'days'}`] as [string, string]] : []),
    ...(r.warmup ? [['百ます warm-up', `${Math.round(r.warmup / 1000)} seconds`] as [string, string]] : []),
  ];
  return (
    <Section id="history-records" title="Best records">
      {rows.length === 0 ? (
        <p className="text-lg">No records yet. Play a game to set your first one!</p>
      ) : (
        <dl className="divide-y-2 divide-night rounded-3xl bg-night-2 px-5">
          {rows.map(([name, value]) => (
            <div key={name} className="flex flex-wrap items-baseline justify-between gap-x-4 py-3">
              <dt className="font-bold text-lilac">{name}</dt>
              <dd className="text-lg font-extrabold">{value}</dd>
            </div>
          ))}
        </dl>
      )}
    </Section>
  );
}

function Battles({ list }: { list: BattleItem[] }) {
  return (
    <Section id="history-battles" title="Last battles">
      {list.length === 0 ? (
        <div className="flex flex-col gap-3">
          <p className="text-lg">No battles yet.</p>
          <a href="/battle" className="inline-flex h-12 items-center self-start rounded-full bg-sun px-6 text-lg font-extrabold text-night">
            Fight a monster
          </a>
        </div>
      ) : (
        <ul className="divide-y-2 divide-night rounded-3xl bg-night-2 px-4">
          {list.map((b, i) => (
            <li key={i} className="flex items-center gap-3 py-3">
              <span className={`w-16 shrink-0 rounded-lg py-1 text-center font-extrabold ${RESULT[b.result].color}`}>{RESULT[b.result].text}</span>
              <span className="min-w-0 flex-1">
                <span className="block text-lg font-extrabold">vs {foeName(b.foe)}</span>
                <span className="block text-lilac">
                  {b.stage ? stageName(b.stage) : `${SUBJECT[b.subject]} · ${LEVEL[b.level]}`} · {b.correct} of {b.rounds} right
                </span>
                <time dateTime={b.played_at} className="block text-lilac">
                  {day(b.played_at, true)}
                </time>
              </span>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

function Days({ list }: { list: DayPlay[] }) {
  const dates = [...new Set(list.map((d) => d.date))];
  return (
    <Section id="history-days" title="Last 14 days">
      {dates.length === 0 ? (
        <p className="text-lg">No games in the last 14 days.</p>
      ) : (
        dates.map((date) => (
          <div key={date} className="rounded-3xl bg-night-2 px-5 py-3">
            <h3 className="font-extrabold text-lilac">{day(`${date}T12:00:00+09:00`)}</h3>
            <ul>
              {list
                .filter((d) => d.date === date)
                .map((d) => (
                  <li key={d.game} className="flex flex-wrap items-baseline justify-between gap-x-4 py-1.5">
                    <span className="text-lg font-bold" lang={d.game === 'spelling' ? 'vi' : undefined}>
                      {GAME[d.game]}
                    </span>
                    <span className="tabular-nums">
                      {d.correct} of {d.questions} {d.game === 'memory' || d.game === 'logic' ? 'cleared' : 'right'}
                    </span>
                  </li>
                ))}
            </ul>
          </div>
        ))
      )}
    </Section>
  );
}
