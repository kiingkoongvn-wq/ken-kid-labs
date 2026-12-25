// Chiến binh của Brain Battle (specs/battle.md): nhân vật Kids Lab ở dạng tiến hóa cuối, thêm hào quang và vũ khí tự vẽ.
// Hình trang trí aria-hidden, không tài nguyên ngoài; quay mặt sang trái bằng CSS cho đối thủ.
import type { ReactNode } from 'react';
import { CompanionArt } from '../Companion.tsx';
import type { Name } from '@/lib/game/companions.ts';

export type FighterInfo = { name: string; element: string; ja: string; move: string; color: string; glow: string };
export const FIGHTERS: Record<Name, FighterInfo> = {
  Aquo: { name: 'Tsunamo', element: 'Water', ja: '水', move: 'Tidal Slash', color: '#5ab8ff', glow: '#2f8fe0' },
  Fuwa: { name: 'Phantomo', element: 'Ghost', ja: '霊', move: 'Phantom Fire', color: '#d7b8ff', glow: '#8b5cf6' },
  Mebu: { name: 'Sylvagon', element: 'Forest', ja: '森', move: 'Leaf Tornado', color: '#7ff0a8', glow: '#1f9e5a' },
  Pip: { name: 'Thundra', element: 'Thunder', ja: '雷', move: 'Thunder Break', color: '#ffe26b', glow: '#f59e0b' },
};

const INK = '#1a0f2e';

// Vũ khí riêng từng hệ, vẽ trong khung 64×64, cán ở góc dưới trái.
const WEAPON: Record<Name, (c: string) => ReactNode> = {
  // Đại đao sóng nước.
  Aquo: (c) => (
    <>
      <path d="M14 50 C20 30 34 12 58 6 C54 26 40 42 20 54 z" fill={c} stroke={INK} strokeWidth="3" strokeLinejoin="round" />
      <path d="M22 46 C30 32 40 20 52 12" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" />
      <path d="M4 60 L16 48" stroke={INK} strokeWidth="8" strokeLinecap="round" />
      <path d="M9 43 L22 56" stroke="#ffd23f" strokeWidth="5" strokeLinecap="round" />
    </>
  ),
  // Lưỡi hái linh hồn.
  Fuwa: (c) => (
    <>
      <path d="M6 62 L42 10" stroke={INK} strokeWidth="7" strokeLinecap="round" />
      <path d="M6 62 L42 10" stroke="#7d55d6" strokeWidth="3" strokeLinecap="round" />
      <path d="M36 14 C44 2 58 6 62 30 C54 18 46 18 38 22 z" fill={c} stroke={INK} strokeWidth="3" strokeLinejoin="round" />
    </>
  ),
  // Song kiếm lá.
  Mebu: (c) => (
    <>
      <path d="M12 52 C12 30 30 12 56 8 C56 32 40 50 18 56 z" fill={c} stroke={INK} strokeWidth="3" strokeLinejoin="round" />
      <path d="M14 54 L46 18 M26 40 L24 28 M34 32 L34 20 M28 42 L40 42" fill="none" stroke="#1f7a47" strokeWidth="3" strokeLinecap="round" />
      <path d="M4 62 L16 50" stroke={INK} strokeWidth="8" strokeLinecap="round" />
    </>
  ),
  // Búa sấm.
  Pip: (c) => (
    <>
      <path d="M6 62 L34 28" stroke={INK} strokeWidth="9" strokeLinecap="round" />
      <path d="M6 62 L34 28" stroke="#b45309" strokeWidth="4" strokeLinecap="round" />
      <path d="M22 18 L36 4 L60 26 L46 42 z" fill={c} stroke={INK} strokeWidth="3" strokeLinejoin="round" />
      <path d="M42 12 L36 24 h8 L38 34" fill="none" stroke={INK} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
    </>
  ),
};

export default function Fighter({ who, mood = 'happy', flip = false, className = '' }: { who: Name; mood?: 'happy' | 'thinking' | 'cheer'; flip?: boolean; className?: string }) {
  const f = FIGHTERS[who];
  return (
    <span aria-hidden="true" className={`relative block aspect-square ${flip ? '-scale-x-100' : ''} ${className}`}>
      <span className="btl-aura absolute inset-[4%] rounded-full" style={{ background: `radial-gradient(circle, ${f.color}cc 0%, ${f.glow}66 45%, transparent 70%)` }} />
      <CompanionArt character={who} stage={3} expression={mood} className="relative h-full w-full" />
      <svg viewBox="0 0 64 64" focusable="false" className="btl-weapon absolute -right-[22%] top-[8%] h-[72%] w-[72%]">
        {WEAPON[who](f.color)}
      </svg>
    </span>
  );
}
