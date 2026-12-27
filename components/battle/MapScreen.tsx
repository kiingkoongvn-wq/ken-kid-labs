// Màn bản đồ của Brain Battle (specs/ban-do.md, MAP-12, MAP-14): năm vùng, đường đi 11 điểm, bảng chặng và nút đánh.
// Luật mở khóa và chấm sao ở lib/game/adventure.ts; ở đây chỉ vẽ.
import { useRef, useState, type ReactNode } from 'react';
import { SoundButton } from '../sound.tsx';
import { ACTORS, FIGHTER_IDS, stageMonster, type ActorId, type FighterId } from './cast.ts';
import { foeName, lookOf, type FoeLook } from './looks.ts';
import MapScene from './MapScene.tsx';
import { ITEMS, PER_BOSS, ownedCount } from '@/lib/game/gear.ts';
import { NEED, REGIONS, STAGES, STEPS, currentStage, isOpen, stageInfo } from '@/lib/game/adventure.ts';
import { stageTopics } from '@/lib/game/stageBattle.ts';

// Chỗ của 11 điểm, phần trăm bề ngang và bề cao: đường leo từ dưới lên, trận cuối vùng ở đỉnh.
const SPOTS: [number, number][] = [[13, 88], [38, 89], [63, 86], [87, 76], [64, 65], [38, 67], [13, 58], [30, 41], [57, 44], [85, 38], [62, 15]];

const Star = ({ on, className }: { on: boolean; className: string }) => (
  <svg viewBox="0 0 24 24" aria-hidden="true" className={className}>
    <path d="M12 1.8l3.1 6.6 7.2.9-5.3 5 1.4 7.1L12 17.9l-6.4 3.5L7 14.3l-5.3-5 7.2-.9z" fill={on ? '#ffd23f' : '#4a3468'} stroke={on ? '#8a5a00' : '#d9c8ef'} strokeWidth="1.4" strokeLinejoin="round" />
  </svg>
);

export function Stars({ n, title }: { n: number; title: string }) {
  return (
    <div data-testid="map-stars" data-stars={n} role="img" aria-label={`${title}: ${n} of 3 stars`} className="flex items-center justify-center gap-2">
      {[1, 2, 3].map((k) => (
        <span key={k} className={k <= n ? 'map-pop' : ''} style={{ animationDelay: `${k * 0.18}s` }}>
          <Star on={k <= n} className={k === 2 ? 'h-20 w-20' : 'h-16 w-16'} />
        </span>
      ))}
    </div>
  );
}

export function ModeTabs({ now }: { now: 'quick' | 'map' | 'duel' }) {
  const tab = (id: typeof now, href: string, name: string, ja: string) => (
    <a href={href} aria-current={now === id ? 'page' : undefined} className={`flex min-h-12 items-center justify-center gap-2 rounded-xl px-2 text-center font-extrabold leading-tight ${now === id ? 'bg-lilac text-night' : 'text-lilac'}`}>
      <span>
        {name} <span className="ja whitespace-nowrap">{ja}</span>
      </span>
    </a>
  );
  return (
    <nav aria-label="Game mode" className="grid grid-cols-3 gap-1 rounded-2xl border-2 border-night-3 bg-night-2 p-1 text-base sm:text-lg">
      {tab('map', '/battle/map', 'Adventure Map', '冒険')}
      {tab('quick', '/battle', 'Quick Fight', '対戦')}
      {tab('duel', '/battle/duel', '2 Players', '二人')}
    </nav>
  );
}

type Props = {
  stars: number[];
  items: number[]; // số vật phẩm của từng vùng (MAP-26)
  extra: (n: number) => boolean; // chặng đang được thêm giờ (MAP-06)
  grade: number;
  from?: number; // vùng bố mẹ đã đặt (LVL-10)
  fighter: FighterId;
  onFighter: (f: FighterId) => void;
  onFight: (n: number) => void;
  hero: (who: ActorId, glad: boolean, look?: FoeLook) => ReactNode;
};

export default function MapScreen({ stars, items, extra, grade, from, fighter, onFighter, onFight, hero }: Props) {
  const goal = currentStage(stars, grade, from);
  const [region, setRegion] = useState(stageInfo(goal).region);
  const [picked, setPicked] = useState<number | null>(goal);
  // Màn nhỏ: bảng chặng nằm dưới bản đồ, bấm một chặng thì cuộn tới bảng để bé thấy quái vật và nút Fight!.
  const panel = useRef<HTMLElement>(null);
  const pick = (n: number) => {
    setPicked(n);
    panel.current?.scrollIntoView({ block: 'nearest', behavior: 'instant' });
  };
  const first = region * STEPS + 1;
  const list = Array.from({ length: STEPS }, (_, i) => first + i);
  // Chặng nên chơi trong một vùng: chặng mở đầu tiên chưa đủ sao, hết thì chặng 1.
  const best = (r: number) => {
    const all = Array.from({ length: STEPS }, (_, i) => r * STEPS + 1 + i).filter((n) => isOpen(stars, n, grade));
    return all.find((n) => stars[n - 1] < NEED) ?? all[0] ?? null;
  };
  const show = (r: number) => {
    setRegion(r);
    setPicked(best(r));
  };
  const here = best(region);
  const info = REGIONS[region];
  const sum = (r: number) => stars.slice(r * STEPS, (r + 1) * STEPS).reduce((a, b) => a + b, 0);
  const total = stars.reduce((a, b) => a + b, 0);
  return (
    <main className="mx-auto flex min-h-dvh max-w-6xl flex-col gap-3 px-4 py-4">
      <div className="flex items-center justify-between">
        <a href="/" className="flex min-h-11 items-center text-lg font-extrabold text-sun">
          ← Kids Lab
        </a>
        <SoundButton music="map" />
      </div>
      <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-1">
        <h1 className="text-3xl font-extrabold sm:text-4xl">
          Adventure Map <span className="ja text-lg text-sun">冒険マップ</span>
        </h1>
        <p className="font-extrabold text-sun">
          {total} of {STAGES * 3} stars
        </p>
      </div>
      <ModeTabs now="map" />
      <a href={`/battle/gear?fighter=${fighter}`} className="flex min-h-12 items-center justify-between gap-3 rounded-2xl border-2 border-sun bg-night-2 px-4 text-lg font-extrabold">
        <span>
          My Gear <span className="ja text-sun">装備</span>
        </span>
        <span className="text-sun">
          {ownedCount(items)} of {ITEMS.length} treasures →
        </span>
      </a>
      <div role="group" aria-label="Lands" className="grid grid-cols-5 gap-1.5 sm:gap-2">
        {REGIONS.map((x, r) => (
          <button
            key={x.id}
            type="button"
            data-testid={`map-region-${r + 1}`}
            aria-pressed={r === region}
            aria-label={`${x.name} ${x.grade}, ${sum(r)} stars${isOpen(stars, r * STEPS + 1, grade) ? '' : ', locked'}`}
            onClick={() => show(r)}
            className={`min-h-14 rounded-xl border-2 px-1 py-1 font-extrabold leading-tight ${r === region ? 'border-sun bg-sun text-night' : 'border-night-3 bg-night-2 text-white'}`}
          >
            <span className="ja block text-lg">{x.grade}</span>
            <span className="block text-base tabular-nums">{isOpen(stars, r * STEPS + 1, grade) ? `★ ${sum(r)}` : '🔒'}</span>
          </button>
        ))}
      </div>
      <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <section aria-label={`${info.name} ${info.grade}`} className="relative h-[27rem] overflow-hidden rounded-3xl border-2 border-white/70 lg:h-[34rem]">
          <div data-testid="map-scene" data-region={region + 1} aria-hidden="true" className="absolute inset-0">
            <MapScene region={region} />
            <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full">
              {SPOTS.slice(1).map(([x, y], i) => {
                const [px, py] = SPOTS[i];
                const done = stars[first + i - 1] >= NEED;
                return <path key={i} d={`M${px} ${py} L${x} ${y}`} fill="none" stroke={done ? '#ffd23f' : '#fff'} strokeWidth="6" strokeLinecap="round" strokeDasharray={done ? undefined : '1 12'} vectorEffect="non-scaling-stroke" />;
              })}
            </svg>
          </div>
          <h2 className="absolute left-3 top-3 rounded-xl bg-night px-3 py-1 text-xl font-extrabold leading-tight">
            {info.name}
            <span className="ja block text-base text-sun">
              {info.ja} · {info.grade}
            </span>
          </h2>
          {list.map((n, i) => {
            const s = stageInfo(n);
            const open = isOpen(stars, n, grade);
            const got = stars[n - 1];
            const state = !open ? 'locked' : got >= NEED ? 'done' : n === here ? 'current' : 'open';
            const tone = { locked: 'border-[#8f86a5] bg-[#3b3350] text-[#d8d2e6]', done: 'border-white bg-mint text-night', current: 'map-now border-white bg-sun text-night', open: 'border-white bg-sun text-night' }[state];
            return (
              <button
                key={n}
                type="button"
                data-testid={`map-stage-${n}`}
                data-state={state}
                data-stars={got}
                disabled={!open}
                aria-pressed={picked === n}
                aria-label={`${s.boss ? 'Boss' : `Stage ${s.step}`}, ${open ? `${got} of 3 stars` : 'locked'}`}
                onClick={() => pick(n)}
                style={{ left: `${SPOTS[i][0]}%`, top: `${SPOTS[i][1]}%` }}
                className="absolute flex -translate-x-1/2 -translate-y-1/2 flex-col items-center"
              >
                <span className={`grid place-items-center rounded-full border-4 font-extrabold shadow-[0_4px_0_#0008] ${s.boss ? 'h-18 w-18 text-xl' : 'h-12 w-12 text-2xl'} ${tone} ${picked === n ? 'ring-4 ring-coral' : ''}`}>
                  {open ? s.boss ? 'BOSS' : s.step : <Lock />}
                </span>
                {open && (
                  <span className="-mt-1 flex rounded-full bg-night px-1">
                    {[1, 2, 3].map((k) => (
                      <Star key={k} on={k <= got} className="h-4 w-4" />
                    ))}
                  </span>
                )}
              </button>
            );
          })}
        </section>
        <section ref={panel} data-testid="map-panel" aria-label="Stage" className="flex flex-col gap-3 rounded-3xl bg-night-2 p-4">
          {picked === null ? (
            <p className="text-lg font-extrabold">
              This land is locked. Beat the boss of {REGIONS[Math.max(0, region - 1)].name} with 2 stars to open it.
            </p>
          ) : (
            <Panel n={picked} treasures={items[region]} got={stars[picked - 1]} extra={extra(picked)} fighter={fighter} onFighter={onFighter} onFight={() => onFight(picked)} hero={hero} />
          )}
        </section>
      </div>
    </main>
  );
}

const Lock = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true" className="h-6 w-6">
    <path d="M7 11V8a5 5 0 0 1 10 0v3" fill="none" stroke="currentColor" strokeWidth="2.6" />
    <rect x="4.5" y="10.5" width="15" height="10.5" rx="2.5" fill="currentColor" />
  </svg>
);

function Panel({ n, treasures, got, extra, fighter, onFighter, onFight, hero }: { n: number; treasures: number; got: number; extra: boolean; fighter: FighterId; onFighter: (f: FighterId) => void; onFight: () => void; hero: Props['hero'] }) {
  const s = stageInfo(n);
  const who = stageMonster(s.region, s.step);
  const foe = ACTORS[who];
  const look = lookOf(n, false);
  const name = foeName(who, look);
  return (
    <>
      <div className="flex items-center gap-3">
        <div className="w-28 shrink-0 overflow-hidden rounded-2xl" style={{ background: `linear-gradient(160deg, ${foe.glow}, #24143a 85%)` }}>
          {hero(who, false, look)}
        </div>
        <div className="min-w-0">
          <h2 className="text-2xl font-extrabold leading-tight">
            {s.boss ? 'Boss' : `Stage ${s.step}`} <span className="text-lg text-lilac">Lv. {n}</span>
          </h2>
          <p className="font-extrabold">
            {name} <span className="ja text-lilac">{foe.ja}</span>
          </p>
          <p className="font-bold text-sun">{s.questions} questions</p>
          <p className="font-bold text-lilac">Best: {got} of 3 stars</p>
          {s.boss && (
            <p className="font-bold text-mint">
              Treasures: {treasures} of {PER_BOSS}
            </p>
          )}
        </div>
      </div>
      <p className="font-bold">Win with 70% right for 2 stars, 90% for 3 stars. You need 2 stars to go on.</p>
      {extra && <p className="font-bold text-mint">Extra time: 5 more seconds for each question!</p>}
      <details className="text-lilac">
        <summary className="flex min-h-11 cursor-pointer items-center font-extrabold underline">What will I practice?</summary>
        {stageTopics(s.region)}
      </details>
      <div role="group" aria-label="Fighter" className="grid grid-cols-4 gap-2">
        {FIGHTER_IDS.map((f) => (
          <button key={f} type="button" aria-pressed={fighter === f} onClick={() => onFighter(f)} className={`flex min-h-11 flex-col items-center overflow-hidden rounded-xl border-4 bg-night pb-1 font-extrabold ${fighter === f ? 'border-sun' : 'border-night-3'}`}>
            <span className="w-full px-1">{hero(f, fighter === f)}</span>
            {ACTORS[f].name}
          </button>
        ))}
      </div>
      {/* Nền kín để chữ trượt dưới nút không lẫn vào nút trên điện thoại. */}
      <div className="sticky bottom-0 z-10 -mx-4 -mb-4 rounded-b-3xl bg-night-2 px-4 pb-4 pt-2">
        <button type="button" onClick={onFight} className="min-h-16 w-full rounded-2xl bg-coral text-3xl font-extrabold leading-tight text-night shadow-[0_6px_0_#c9473a] active:translate-y-1">
          Fight!
          <span className="block text-lg leading-tight">
            <span className="ja">{REGIONS[s.region].grade}</span> {s.boss ? 'Boss' : `Stage ${s.step}`} · {name} · {s.questions} questions
          </span>
        </button>
      </div>
    </>
  );
}
