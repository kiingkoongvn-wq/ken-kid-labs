'use client';
// Rương bí mật sau câu khó hoặc chuỗi đúng 5, 10, … (STK-05, STK-06, STK-12): ba rương, bé chạm một cái để mở, nhận một sticker.
// Sửa 12/2026 (STK-17): ghi localStorage ngay rồi gửi POST /api/stickers { add }; mạng lỗi thì sticker vẫn ở máy.
// lang="vi" cho Quái Vật Tiếng Việt (QVT-23).
// Hình trang trí aria-hidden; chữ kết quả nằm trong vùng role="status". Tiếng "ting" tạo bằng Web Audio, hỏng thì im lặng.
import { useEffect, useRef, useState } from 'react';
import { CompanionArt } from './Companion.tsx';
import CompanionName from './CompanionName.tsx';
import { api } from './api.ts';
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

const TEXT = {
  en: { aria: 'Secret chests', pick: 'Pick a chest!', chest: (i: number) => `Chest ${i}`, got: (n: string) => `You got ${n}!`, rare: 'Rare ✨', common: 'Common', fresh: 'New sticker!' },
  vi: { aria: 'Rương bí mật', pick: 'Chọn một rương!', chest: (i: number) => `Rương ${i}`, got: (n: string) => `Bé nhận được ${n}!`, rare: 'Hiếm ✨', common: 'Thường', fresh: 'Sticker mới!' },
};

// still: không tự cuộn tới rương, vì phía trên có thứ mới bé cần đọc (vật phẩm của boss, MAP-31).
// show: bé vừa trả lời đúng một câu khó hoặc đạt mốc chuỗi đúng; keyId đổi khi sang câu mới (rương mới, rương cũ biến mất).
export default function Chest({ show, still = false, keyId, profileId, lang = 'en' }: { show: boolean; still?: boolean; keyId: string; profileId: string; lang?: 'en' | 'vi' }) {
  const t = TEXT[lang];
  const LABEL = (s: Sticker) => (s.rarity === 'rare' ? t.rare : t.common);
  const [opened, setOpened] = useState<Opened | null>(null);
  const box = useRef<HTMLElement>(null);
  const lastKey = useRef(keyId);
  useEffect(() => {
    if (lastKey.current !== keyId) {
      lastKey.current = keyId;
      setOpened(null);
    }
  }, [keyId]);

  // STK-14: rương vừa hiện mà nằm dưới mép màn hình thì cuộn vừa đủ để thấy trọn rương và nút ngay dưới nó.
  const visible = show && !!profileId;
  // Hiệu ứng động viên phía trên có thể hiện muộn một nhịp và đẩy rương xuống, nên kiểm lại vài lần trong nửa giây đầu.
  useEffect(() => {
    if (!visible || still || typeof window === 'undefined') return;
    const fit = () => {
      const el = box.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      const below = r.bottom + 72 - window.innerHeight;
      if (below > 0) window.scrollBy({ top: Math.min(below, Math.max(0, r.top)), behavior: 'auto' });
    };
    const raf = window.requestAnimationFrame(fit);
    const timers = [150, 450].map((ms) => window.setTimeout(fit, ms));
    return () => {
      window.cancelAnimationFrame(raf);
      timers.forEach((t) => window.clearTimeout(t));
    };
  }, [visible, still, keyId]);

  // GDN-12: mở rương thì khung cao thêm, cuộn vừa đủ để vẫn thấy nút ngay dưới rương (kể cả khi cột tự cuộn riêng).
  useEffect(() => {
    if (!opened || still) return;
    const el = box.current;
    const after = el?.nextElementSibling ?? el?.parentElement?.nextElementSibling;
    (after ?? el)?.scrollIntoView({ block: 'nearest' });
  }, [opened, still]);

  if (!visible) return null;

  const open = (index: number) => {
    if (opened) return;
    const sticker = rollSticker(Math.random);
    const before = loadStickers(window.localStorage, profileId);
    const r = addSticker(before, sticker.id);
    saveStickers(window.localStorage, profileId, r.collection);
    void api.stickerAdd(sticker.id).catch(() => null);
    setOpened({ index, sticker, isNew: r.isNew, count: r.count });
    chime(sticker.rarity === 'rare');
  };

  return (
    <section ref={box} data-testid="chest" aria-label={t.aria} className="flex flex-col gap-3 rounded-3xl border-4 border-sun bg-night-2 p-4">
      {!opened && <p className="text-xl font-extrabold text-sun">{t.pick}</p>}
      <div className="grid grid-cols-3 gap-3">
        {[0, 1, 2].map((i) => {
          const isOpen = opened?.index === i;
          return (
            <button
              key={i}
              type="button"
              disabled={!!opened}
              aria-label={t.chest(i + 1)}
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
            <div className="flex min-w-0 flex-col [overflow-wrap:anywhere]">
              <p className="text-xl font-extrabold"><CompanionName character={opened.sticker.character} stage={opened.sticker.stage} text={t.got} /></p>
              <p className="text-lg font-bold"><CompanionName character={opened.sticker.character} stage={opened.sticker.stage} text={(n) => `${n} · ${LABEL(opened.sticker)}`} /></p>
              <p className="text-lg font-extrabold">{opened.isNew ? t.fresh : `×${opened.count}`}</p>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
