'use client';
// Sổ sticker (STK-08): 12 ô theo danh mục; ô đã có hiện hình, tên, loại và số đếm; ô chưa có là "?" xám.
// Chỉ đọc localStorage của hồ sơ đang đăng nhập (khóa kl_stickers_<mã hồ sơ>), không gọi API nào ngoài /api/me.
import { useEffect, useState } from 'react';
import { api, type Profile } from './api.ts';
import { CompanionArt } from './Companion.tsx';
import { CATALOG, loadStickers, type Collection } from '@/lib/game/stickers.ts';

type View = 'loading' | 'signin' | 'ready';

export default function StickerBook() {
  const [view, setView] = useState<View>('loading');
  const [have, setHave] = useState<Collection>({});

  useEffect(() => {
    let live = true;
    (async () => {
      const r = await api.me().catch(() => null);
      if (!live) return;
      if (!r?.ok || !r.data) return setView('signin');
      setHave(loadStickers(window.localStorage, (r.data as unknown as Profile).id));
      setView('ready');
    })();
    return () => {
      live = false;
    };
  }, []);

  const total = CATALOG.filter((c) => have[c.id]).length;
  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col gap-5 px-5 py-6">
      <a href="/" className="inline-flex h-12 items-center self-start rounded-full border-2 border-lilac px-5 font-bold text-lilac">
        ← Back to lobby
      </a>
      <h1 className="text-4xl font-extrabold">Sticker book</h1>
      {view === 'loading' && <p className="text-lilac">Loading…</p>}
      {view === 'signin' && <p className="text-lilac">Please choose your player first.</p>}
      {view === 'ready' && (
        <>
          <p className="text-xl font-bold text-sun">{`${total} of ${CATALOG.length} collected`}</p>
          <ul className="grid grid-cols-3 gap-3">
            {CATALOG.map((c) => {
              const n = have[c.id];
              return (
                <li
                  key={c.id}
                  data-testid="sticker-slot"
                  aria-label={n ? undefined : 'Not collected yet'}
                  className={`flex min-h-32 min-w-0 flex-col items-center justify-center gap-1 rounded-2xl p-2 text-center ${n ? (c.rarity === 'rare' ? 'bg-sun text-night' : 'bg-white text-night') : 'bg-night-3 text-lilac'}`}
                >
                  {n ? (
                    <>
                      <CompanionArt character={c.character} stage={c.stage} expression="happy" className="h-16 w-16" />
                      <p className="text-base font-extrabold [overflow-wrap:anywhere]">{c.name}</p>
                      <p className="text-sm font-bold">{c.rarity === 'rare' ? 'Rare ✨' : 'Common'}</p>
                      {n > 1 && <p className="text-base font-extrabold">{`×${n}`}</p>}
                    </>
                  ) : (
                    <span aria-hidden="true" className="text-5xl font-extrabold">
                      ?
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        </>
      )}
    </main>
  );
}
