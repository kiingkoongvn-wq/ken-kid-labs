'use client';
// Rương bí mật sau câu khó (STK-05, STK-06): ba rương, bé chạm một cái để mở, nhận một sticker nhân vật.
// Hình trang trí aria-hidden; chữ kết quả nằm trong vùng role="status". Tiếng "ting" tạo bằng Web Audio, hỏng thì im lặng.
import { useEffect, useRef, useState } from 'react';
import { CompanionArt } from './Companion.tsx';
import { addSticker, loadStickers, rollSticker, saveStickers, type Sticker } from '@/lib/game/stickers.ts';

type Opened = { index: number; sticker: Sticker; isNew: boolean; count: number };

// Tiếng mở rương: vài nốt ngắn, nốt cao hơn nếu sticker hiếm. Không tệp âm thanh, không mạng.
function chime(rare: boolean) {
  try {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const notes = rare ? [660, 880, 1100, 1320] : [660, 880];
    notes.forEach((f, i) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      const t = ctx.currentTime + i * 0.11;
      o.type = 'triangle';
      o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.18, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.25);
      o.connect(g);
      g.connect(ctx.destination);
      o.start(t);
      o.stop(t + 0.28);
    });
    window.setTimeout(() => void ctx.close().catch(() => {}), 1200);
  } catch {
    // Không có Web Audio hoặc trình duyệt chặn: im lặng.
  }
}

const LABEL = (s: Sticker) => (s.rarity === 'rare' ? 'Rare ✨' : 'Common');

// show: bé vừa trả lời đúng một câu khó; keyId đổi khi sang câu mới (rương mới, rương cũ biến mất).
export default function Chest({ show, keyId, profileId }: { show: boolean; keyId: string; profileId: string }) {
  const [opened, setOpened] = useState<Opened | null>(null);
  const lastKey = useRef(keyId);
  useEffect(() => {
    if (lastKey.current !== keyId) {
      lastKey.current = keyId;
      setOpened(null);
    }
  }, [keyId]);

  if (!show || !profileId) return null;

  const open = (index: number) => {
    if (opened) return;
    const sticker = rollSticker(Math.random);
    const before = loadStickers(window.localStorage, profileId);
    const r = addSticker(before, sticker.id);
    saveStickers(window.localStorage, profileId, r.collection);
    setOpened({ index, sticker, isNew: r.isNew, count: r.count });
    chime(sticker.rarity === 'rare');
  };

  return (
    <section data-testid="chest" aria-label="Secret chests" className="flex flex-col gap-3 rounded-3xl border-4 border-sun bg-night-2 p-4">
      {!opened && <p className="text-xl font-extrabold text-sun">Pick a chest!</p>}
      <div className="grid grid-cols-3 gap-3">
        {[0, 1, 2].map((i) => {
          const isOpen = opened?.index === i;
          return (
            <button
              key={i}
              type="button"
              disabled={!!opened}
              aria-label={`Chest ${i + 1}`}
              onClick={() => open(i)}
              className={`chest-box flex min-h-20 min-w-14 flex-col items-center justify-center rounded-2xl text-4xl font-extrabold shadow-[0_5px_0_#7a4a12] disabled:opacity-100 ${isOpen ? 'chest-open bg-mint text-night' : opened ? 'bg-night-3 text-lilac opacity-60' : 'chest-wiggle bg-orange text-night'}`}
            >
              <span aria-hidden="true">{isOpen ? '✨' : '🎁'}</span>
            </button>
          );
        })}
      </div>
      <div role="status" aria-live="polite" aria-atomic="true" className="empty:hidden">
        {opened && (
          <div data-testid="sticker-reveal" data-rarity={opened.sticker.rarity} className={`chest-reveal flex items-center gap-3 rounded-2xl p-3 ${opened.sticker.rarity === 'rare' ? 'bg-sun text-night' : 'bg-white text-night'}`}>
            <CompanionArt character={opened.sticker.character} stage={opened.sticker.stage} expression="cheer" className="h-20 w-20 shrink-0" />
            <div className="flex flex-col">
              <p className="text-xl font-extrabold">{`You got ${opened.sticker.name}!`}</p>
              <p className="text-lg font-bold">{`${opened.sticker.name} · ${LABEL(opened.sticker)}`}</p>
              <p className="text-lg font-extrabold">{opened.isNew ? 'New sticker!' : `×${opened.count}`}</p>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
