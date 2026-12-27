// Khung chung của mọi game (specs/giao-dien.md): hàng đầu có liên kết về sảnh, thông tin câu hỏi và nút Mute; `wide` cho màn dùng hết bề ngang.
// Màn rộng (máy tính, điện thoại xoay ngang) chia hai cột: Left là đề bài, Right là chỗ trả lời, Below nằm dưới đề bài.
// Điện thoại dọc xếp lần lượt Left, Right, Below.
import type { ReactNode } from 'react';
import type { TuneName } from '@/lib/game/music.ts';
import { SoundButton } from './sound.tsx';

export default function GameShell({ children, top, wide = false, music = 'calm' }: { music?: TuneName | null; children: ReactNode; top?: ReactNode; wide?: boolean }) {
  return (
    <main className={`mx-auto flex min-h-dvh flex-col gap-3 px-4 py-3 sm:px-5 low:py-2 short:gap-2 short:py-2 ${wide ? 'max-w-2xl wide:max-w-6xl' : 'max-w-xl'}`}>
      <div className="flex min-h-11 items-center gap-2 min-[400px]:gap-4">
        <a href="/" className="inline-flex min-h-11 shrink-0 items-center text-lg font-extrabold text-sun">
          ← Kids Lab
        </a>
        {top}
        <span className="ml-auto shrink-0">
          <SoundButton music={music} />
        </span>
      </div>
      {children}
    </main>
  );
}

export function Split({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`kl-split ${className}`}>{children}</div>;
}
export function Left({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <div data-testid="play-left" className={`kl-left ${className}`}>
      {children}
    </div>
  );
}
// sticky: cột trái dài (chương trình, đoạn văn) thì cột phải đứng yên khi cuộn trang, và tự cuộn khi cao hơn màn hình.
export function Right({ children, sticky = false }: { children: ReactNode; sticky?: boolean }) {
  return (
    <div data-testid="play-right" className={`kl-right ${sticky ? 'kl-sticky' : ''}`}>
      {children}
    </div>
  );
}
export function Below({ children }: { children: ReactNode }) {
  return <div className="kl-below">{children}</div>;
}
