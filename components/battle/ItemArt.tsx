// Hình 2D của 15 vật phẩm (specs/ban-do.md, MAP-30): tự vẽ bằng SVG, mỗi món trong khung 100×100.
// ItemIcon dùng ở thẻ vật phẩm; WornArt đặt cùng hình đó lên chiến binh 2D (khung 200×200 của Fighter.tsx).
// Vũ khí vẽ chéo, chuôi ở góc dưới trái, mũi ở góc trên phải, đúng tay cầm của chiến binh.
import type { ReactNode } from 'react';
import { INK, line } from './BossArt.tsx';
import type { ItemId, Slot } from '@/lib/game/gear.ts';

const pole = (d: string, color: string, w = 6) => (
  <>
    <path d={d} fill="none" stroke={INK} strokeWidth={w + 7} strokeLinecap="round" />
    <path d={d} fill="none" stroke={color} strokeWidth={w} strokeLinecap="round" />
  </>
);
const BOLT = 'M8 -16 L-9 3 H-1 L-6 17 L10 -4 H2 z';

const ART: Record<ItemId, ReactNode> = {
  'maple-sword': (
    <>
      {pole('M10 90 L26 74', '#7a3b1e')}
      <path d="M28 60 C44 34 66 18 94 6 C86 34 68 56 42 72 z" fill="#ffb65c" {...line} />
      <path d="M38 64 C54 46 70 30 86 16" fill="none" stroke="#e0441f" strokeWidth="5" strokeLinecap="round" />
      <path d="M30 70 l-14 -14 l12 1 l-1 -13 l9 9 l9 -7 l-2 12 l12 3 l-11 6 l6 11 l-12 -4 z" fill="#ff6a2c" {...line} strokeWidth="3" />
    </>
  ),
  'wind-bow': (
    <>
      <path d="M22 18 L82 78" stroke="#fff" strokeWidth="2.5" />
      {pole('M22 18 C58 6 94 42 82 78', '#2fbf9a', 7)}
      {pole('M18 82 L78 22', '#c98b4a', 3)}
      <path d="M74 14 L90 10 L86 26 z" fill="#7dffd0" {...line} strokeWidth="3" />
      <path d="M12 74 l12 2 l2 12 l-14 4 z" fill="#eafff7" {...line} strokeWidth="3" />
      <circle cx="22" cy="18" r="5" fill="#ffcf5a" {...line} strokeWidth="3" />
      <circle cx="82" cy="78" r="5" fill="#ffcf5a" {...line} strokeWidth="3" />
    </>
  ),
  'ice-spear': (
    <>
      {pole('M8 92 L66 34', '#2b5f8c')}
      <path d="M58 24 L46 18 L62 14 z M76 42 L82 54 L86 38 z" fill="#d8f6ff" {...line} strokeWidth="3" />
      <path d="M56 36 L66 14 L96 4 L86 34 L64 44 z" fill="#9fe6ff" {...line} />
      <path d="M66 34 L94 6 M68 18 L82 32" stroke="#fff" strokeWidth="3" />
    </>
  ),
  'thunder-hammer': (
    <>
      {pole('M12 88 L62 38', '#5a3a86', 7)}
      <path d="M38 22 L58 2 L98 42 L78 62 z" fill="#6d78a8" {...line} />
      <path d="M38 22 L58 2 L66 10 L46 30 z M70 54 L90 34 L98 42 L78 62 z" fill="#ffcf3d" {...line} />
      <path d={BOLT} transform="translate(68 32) rotate(12)" fill="#fff27a" stroke={INK} strokeWidth="2.5" strokeLinejoin="round" />
    </>
  ),
  'dragon-sword': (
    <>
      {pole('M8 92 L24 76', '#3a1420')}
      <path d="M26 58 L36 42 L38 48 L54 26 L57 33 L76 12 L78 18 L98 2 L92 34 C78 52 62 64 42 74 z" fill="#d62a1e" {...line} />
      <path d="M38 64 C56 54 74 38 90 14" fill="none" stroke="#ffc23d" strokeWidth="6" strokeLinecap="round" />
      <path d="M14 56 C22 54 32 64 44 86 C32 84 18 74 14 56 z" fill="#ffcf3d" {...line} />
      <circle cx="30" cy="70" r="6" fill="#7dffe0" {...line} strokeWidth="3" />
    </>
  ),
  'wood-shield': (
    <>
      <circle cx="50" cy="50" r="42" fill="#5f3b22" {...line} />
      <circle cx="50" cy="50" r="32" fill="#b27a42" {...line} strokeWidth="3" />
      <path d="M38 21 V79 M62 21 V79" stroke="#5f3b22" strokeWidth="3" />
      <path d="M50 28 C70 40 68 60 50 72 C32 60 30 40 50 28 z" fill="#4fbf6a" {...line} />
      <path d="M50 36 V68 M50 50 l9 -7 M50 58 l-9 -7" stroke={INK} strokeWidth="3" strokeLinecap="round" />
    </>
  ),
  'crystal-shield': (
    <>
      <path d="M50 4 L90 27 V73 L50 96 L10 73 V27 z" fill="#4fb4ea" {...line} />
      <path d="M50 15 L80 32 V68 L50 85 L20 68 V32 z" fill="#a9e6ff" {...line} strokeWidth="3" />
      <path d="M50 30 L67 40 V60 L50 70 L33 60 V40 z" fill="#f2fcff" {...line} strokeWidth="3" />
      <path d="M50 15 V30 M80 32 L67 40 M80 68 L67 60 M50 85 V70 M20 68 L33 60 M20 32 L33 40" stroke="#fff" strokeWidth="3" />
    </>
  ),
  'dragon-shield': (
    <>
      <path d="M50 4 L88 18 C92 56 76 82 50 96 C24 82 8 56 12 18 z" fill="#ffc53d" {...line} />
      <path d="M50 16 L78 26 C80 54 68 72 50 83 C32 72 20 54 22 26 z" fill="#b81f24" {...line} strokeWidth="3" />
      <path d="M38 40 C28 36 26 26 30 18 C36 28 42 30 46 36 z M62 40 C72 36 74 26 70 18 C64 28 58 30 54 36 z" fill="#fff1c9" {...line} strokeWidth="3" />
      <path d="M36 42 H64 L58 66 L50 74 L42 66 z" fill="#ff7a2c" {...line} strokeWidth="3" />
      <path d="M38 47 l9 4 M62 47 l-9 4" stroke="#ffe95c" strokeWidth="5" strokeLinecap="round" />
    </>
  ),
  'travel-coat': (
    <>
      <path d="M32 14 L68 14 L82 34 L74 40 L84 92 H16 L26 40 L18 34 z" fill="#3f8f5c" {...line} />
      <path d="M50 26 V90" stroke="#f2d489" strokeWidth="6" />
      <path d="M20 82 H80" stroke="#f2d489" strokeWidth="5" />
      <path d="M24 52 H76 L78 63 H22 z" fill="#7a4a26" {...line} strokeWidth="3" />
      <rect x="43" y="50" width="14" height="15" rx="3" fill="#ffcf5a" {...line} strokeWidth="3" />
      <path d="M28 12 C38 22 62 22 72 12 L76 24 C62 34 38 34 24 24 z" fill="#e05a3c" {...line} />
    </>
  ),
  'snow-cloak': (
    <>
      <path d="M30 16 H70 L92 90 C78 84 64 94 50 88 C36 94 22 84 8 90 z" fill="#3f86d8" {...line} />
      <path d="M40 26 H60 L68 84 C60 90 56 86 50 88 C44 86 40 90 32 84 z" fill="#dff2ff" {...line} strokeWidth="3" />
      <path d="M22 20 C24 8 34 12 38 8 C44 4 56 4 62 8 C66 12 76 8 78 20 C82 30 70 34 64 31 C56 36 44 36 36 31 C30 34 18 30 22 20 z" fill="#fff" {...line} />
      <circle cx="50" cy="36" r="6" fill="#6fd0ff" {...line} strokeWidth="3" />
      <path d="M20 66 v12 M15 69 l10 6 M25 69 l-10 6 M80 66 v12 M75 69 l10 6 M85 69 l-10 6" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" />
    </>
  ),
  'dragon-armor': (
    <>
      <path d="M30 14 H70 L78 60 L84 90 L68 84 L50 94 L32 84 L16 90 L22 60 z" fill="#b81f24" {...line} />
      <path d="M32 26 C44 34 56 34 68 26 L66 38 C56 46 44 46 34 38 z M34 42 C44 50 56 50 66 42 L64 53 C56 60 44 60 36 53 z" fill="#ffc53d" {...line} strokeWidth="3" />
      <path d="M22 60 H78 L80 70 H20 z" fill="#ffc53d" {...line} strokeWidth="3" />
      <circle cx="50" cy="65" r="6" fill="#7dffe0" {...line} strokeWidth="3" />
      <path d="M10 34 C10 18 22 8 34 12 L36 28 C28 28 20 32 16 40 z M90 34 C90 18 78 8 66 12 L64 28 C72 28 80 32 84 40 z" fill="#e23a24" {...line} />
      <path d="M14 20 L6 8 L22 12 z M86 20 L94 8 L78 12 z" fill="#fff1c9" {...line} strokeWidth="3" />
    </>
  ),
  'feather-hat': (
    <>
      <path d="M26 54 C4 44 4 22 14 8 C24 18 34 32 36 50 z" fill="#fff" {...line} />
      <path d="M32 52 C16 36 22 18 36 10 C42 24 44 38 42 52 z" fill="#7dffd0" {...line} />
      <path d="M26 70 C26 40 38 28 52 28 C68 28 78 42 78 70 z" fill="#38b39a" {...line} />
      <path d="M26 60 C42 66 62 66 78 60 V70 H26 z" fill="#ffcf5a" {...line} strokeWidth="3" />
      <path d="M4 74 C20 64 80 64 98 74 C84 88 18 88 4 74 z" fill="#2f8f7d" {...line} />
    </>
  ),
  'thunder-helmet': (
    <>
      <path d="M34 34 L14 30 L24 22 L8 4 L36 16 L30 24 L46 32 z M66 34 L86 30 L76 22 L92 4 L64 16 L70 24 L54 32 z" fill="#ffe95c" {...line} />
      <path d="M12 74 C10 40 28 24 50 24 C72 24 90 40 88 74 z" fill="#4b4a86" {...line} />
      <path d="M44 24 h12 v40 h-12 z" fill="#ffcf3d" {...line} strokeWidth="3" />
      <path d="M10 66 C34 58 66 58 90 66 V80 C66 71 34 71 10 80 z" fill="#ffcf3d" {...line} />
      <circle cx="50" cy="60" r="9" fill="#9ab8ff" {...line} />
    </>
  ),
  'wind-charm': (
    <>
      <path d="M50 30 C30 24 34 4 50 6 C66 4 70 24 50 30" fill="none" stroke={INK} strokeWidth="9" />
      <path d="M50 30 C30 24 34 4 50 6 C66 4 70 24 50 30" fill="none" stroke="#eafff7" strokeWidth="4" />
      <path d="M32 30 H68 L78 42 V92 H22 V42 z" fill="#2fbf9a" {...line} />
      <path d="M26 40 H74" stroke="#eafff7" strokeWidth="5" />
      <path d="M34 60 C44 48 62 50 62 60 C62 68 50 68 50 61 M34 74 C46 66 58 72 66 78" fill="none" stroke="#fff" strokeWidth="5" strokeLinecap="round" />
    </>
  ),
  'bolt-charm': (
    <>
      <path d="M50 30 C30 24 34 4 50 6 C66 4 70 24 50 30" fill="none" stroke={INK} strokeWidth="9" />
      <path d="M50 30 C30 24 34 4 50 6 C66 4 70 24 50 30" fill="none" stroke="#ffe95c" strokeWidth="4" />
      <path d="M32 30 H68 L78 42 V92 H22 V42 z" fill="#6a4bd0" {...line} />
      <path d="M26 40 H74" stroke="#ffe95c" strokeWidth="5" />
      <path d={BOLT} transform="translate(50 67) scale(1.2)" fill="#fff27a" {...line} strokeWidth="2.5" />
    </>
  ),
};

export function ItemIcon({ id, missing = false, className = '' }: { id: ItemId; missing?: boolean; className?: string }) {
  return (
    <svg viewBox="-4 -4 108 108" aria-hidden="true" focusable="false" className={className} style={missing ? { filter: 'brightness(0)', opacity: 0.55 } : undefined}>
      {ART[id]}
    </svg>
  );
}

// Chỗ của từng loại trên chiến binh 2D.
const AT: Record<Slot, string> = { weapon: 'translate(105 68) scale(.94)', shield: 'translate(113 106) scale(.62)', clothes: 'translate(43 98) scale(1.04 .8)', hat: 'translate(42 -8) scale(1.18 .88)', charm: 'translate(88 122) scale(.27)' };
export const WornArt = ({ id, slot }: { id: ItemId | null; slot: Slot }) => (id ? <g data-item={id} transform={id === 'wind-bow' ? 'translate(98 98) scale(.8)' : AT[slot]}>{ART[id]}</g> : null);
