// "My Gear" (specs/ban-do.md, MAP-32): chiến binh đang mặc đồ, phần cộng thêm và đủ 15 vật phẩm.
// Luật nhận, đeo và cộng ở lib/game/gear.ts; ở đây chỉ vẽ.
import type { ReactNode } from 'react';
import { SoundButton } from '../sound.tsx';
import { ACTORS, BOSS_IDS, FIGHTER_IDS, type ActorId, type FighterId } from './cast.ts';
import { ItemIcon } from './ItemArt.tsx';
import { ITEMS, PER_BOSS, SLOTS, bonusOf, itemOf, ownedCount, owns, type Item, type ItemId, type Slot, type Worn } from '@/lib/game/gear.ts';
import { REGIONS } from '@/lib/game/adventure.ts';

const SLOT_NAME: Record<Slot, string> = { weapon: 'Weapon', shield: 'Shield', clothes: 'Clothes', hat: 'Hat', charm: 'Charm' };

export const bonusText = (x: Pick<Item, 'attack' | 'block' | 'hp'>) => [x.attack && `Attack +${x.attack}%`, x.block && `Block +${x.block}%`, x.hp && `HP +${x.hp}`].filter(Boolean).join(' · ');

type Props = { items: number[]; worn: Worn; fighter: FighterId; onFighter: (f: FighterId) => void; onWear: (id: ItemId) => void; hero: (who: ActorId, glad: boolean) => ReactNode };

export default function GearScreen({ items, worn, fighter, onFighter, onWear, hero }: Props) {
  const have = ownedCount(items);
  return (
    <main className="mx-auto flex min-h-dvh max-w-6xl flex-col gap-3 px-4 py-4">
      <div className="flex items-center justify-between">
        <a href={`/battle/map?fighter=${fighter}`} className="flex min-h-11 items-center text-lg font-extrabold text-sun">
          ← Map
        </a>
        <SoundButton music="map" />
      </div>
      <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-1">
        <h1 className="text-3xl font-extrabold sm:text-4xl">
          My Gear <span className="ja text-lg text-sun">装備</span>
        </h1>
        <p className="font-extrabold text-sun">
          {have} of {ITEMS.length} treasures
        </p>
      </div>
      <div className="grid gap-4 lg:grid-cols-[20rem_minmax(0,1fr)]">
        <section aria-label="Your fighter" className="flex flex-col gap-3 self-start rounded-3xl bg-night-2 p-4 lg:sticky lg:top-4">
          <div className="mx-auto w-full max-w-64 overflow-hidden rounded-2xl p-2" style={{ background: `linear-gradient(160deg, ${ACTORS[fighter].glow}, #24143a 85%)` }}>
            {hero(fighter, false)}
          </div>
          <p data-testid="gear-bonus" className="text-center text-lg font-extrabold text-mint">
            {bonusText(bonusOf(worn)) || 'No gear on yet'}
          </p>
          <ul aria-label="Gear you wear" className="grid grid-cols-5 gap-1.5">
            {SLOTS.map((s) => {
              const id = worn[s];
              return (
                <li key={s} className="flex flex-col items-center gap-1 text-center text-sm font-bold text-lilac">
                  <span className={`grid aspect-square w-full place-items-center rounded-xl border-2 p-1 ${id ? 'border-sun bg-night-3' : 'border-dashed border-night-3'}`}>{id && <ItemIcon id={id} className="w-full" />}</span>
                  {SLOT_NAME[s]}
                  <span className="sr-only">: {id ? itemOf(id).name : 'empty'}</span>
                </li>
              );
            })}
          </ul>
          <div role="group" aria-label="Fighter" className="grid grid-cols-2 gap-2">
            {FIGHTER_IDS.map((f) => (
              <button key={f} type="button" aria-pressed={fighter === f} onClick={() => onFighter(f)} className={`min-h-11 rounded-xl border-2 font-extrabold ${fighter === f ? 'border-sun bg-sun text-night' : 'border-night-3 bg-night text-white'}`}>
                {ACTORS[f].name}
              </button>
            ))}
          </div>
          <p className="text-lilac">All fighters share your gear. On the Adventure Map, a right answer turns on Attack (you hit harder) and Block (monsters hurt you less). A wrong answer turns them off.</p>
        </section>
        <div className="flex flex-col gap-4">
          {/* Điện thoại: chiến binh nằm trên cao, nên ghim một dải nhỏ để bé thấy ngay món vừa đeo. */}
          <div aria-hidden="true" data-testid="gear-strip" className="sticky top-0 z-10 -mx-4 flex flex-col items-center gap-1 border-b-2 border-night-3 bg-night px-4 py-2 lg:hidden">
            <div className="flex gap-2">
              {SLOTS.map((s) => {
                const id = worn[s];
                return (
                  <span key={s} className={`grid h-11 w-11 place-items-center rounded-lg border-2 p-0.5 ${id ? 'border-sun bg-night-3' : 'border-dashed border-night-3'}`}>
                    {id && <ItemIcon id={id} className="w-full" />}
                  </span>
                );
              })}
            </div>
            <span className="font-extrabold text-mint">{bonusText(bonusOf(worn)) || 'No gear on yet'}</span>
          </div>
          {REGIONS.map((land, r) => (
            <section key={land.id} aria-labelledby={`gear-${land.id}`} className="flex flex-col gap-2">
              <h2 id={`gear-${land.id}`} className="text-xl font-extrabold">
                {land.name}{' '}
                <span className="ja text-base text-lilac">
                  {land.ja} · {land.grade}
                </span>
              </h2>
              {items[r] < PER_BOSS && <p className="font-bold text-lilac">Each win over {ACTORS[BOSS_IDS[r]].name}, the boss, gives you the next treasure.</p>}
              <ul className="grid gap-2 sm:grid-cols-3">
                {ITEMS.filter((x) => x.region === r).map((x) => (
                  <Card key={x.id} item={x} state={worn[x.slot] === x.id ? 'worn' : owns(items, x) ? 'owned' : 'missing'} onWear={() => onWear(x.id)} />
                ))}
              </ul>
            </section>
          ))}
        </div>
      </div>
    </main>
  );
}

function Card({ item, state, onWear }: { item: Item; state: 'worn' | 'owned' | 'missing'; onWear: () => void }) {
  const tone = { worn: 'border-sun bg-night-3', owned: 'border-lilac bg-night-2', missing: 'border-night-3 bg-night-2' }[state];
  return (
    <li data-testid={`gear-item-${item.id}`} data-state={state} className={`flex gap-3 rounded-2xl border-2 p-3 sm:flex-col ${tone}`}>
      <span className={`grid h-20 w-20 shrink-0 place-items-center rounded-xl sm:self-center ${state === 'missing' ? 'bg-[#6b5a86]' : 'bg-night'}`}>
        <ItemIcon id={item.id} missing={state === 'missing'} className="h-18 w-18" />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <h3 className="font-extrabold leading-tight">
          {item.name} <span className="ja block text-base text-sun">{item.ja}</span>
        </h3>
        <p className="font-bold text-lilac">
          {SLOT_NAME[item.slot]} · {bonusText(item)}
        </p>
        {state === 'missing' ? (
          <p className="mt-auto font-bold">Beat {ACTORS[BOSS_IDS[item.region]].name} to win it.</p>
        ) : (
          <button type="button" onClick={onWear} aria-label={`${state === 'worn' ? 'Take off' : 'Put on'} ${item.name}`} className={`mt-auto min-h-11 scroll-mt-28 rounded-xl font-extrabold lg:scroll-mt-4 ${state === 'worn' ? 'border-2 border-lilac text-lilac' : 'bg-mint text-night'}`}>
            {state === 'worn' ? 'Take off' : 'Put on'}
          </button>
        )}
      </div>
    </li>
  );
}

// Vật phẩm vừa nhận ở màn kết quả (MAP-31).
export function NewItem({ item, worn, onWear }: { item: Item; worn: Worn; onWear: () => void }) {
  const on = worn[item.slot] === item.id;
  return (
    <section data-testid="map-item" aria-label="New treasure" className="flex items-center gap-4 rounded-2xl border-4 border-sun bg-night-2 p-3">
      <span className="map-pop grid h-24 w-24 shrink-0 place-items-center rounded-xl bg-night-3">
        <ItemIcon id={item.id} className="h-22 w-22" />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <p className="font-extrabold text-sun">New treasure!</p>
        <h2 className="text-xl font-extrabold leading-tight">
          {item.name} <span className="ja block text-base text-lilac">{item.ja}</span>
        </h2>
        <p className="font-bold text-mint">{bonusText(item)}</p>
        {on ? (
          <p className="font-bold">Your fighter is wearing it now.</p>
        ) : (
          <button type="button" onClick={onWear} className="min-h-11 rounded-xl bg-mint px-3 font-extrabold text-night">
            Put it on
          </button>
        )}
      </div>
    </section>
  );
}
