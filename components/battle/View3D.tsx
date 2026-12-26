'use client';
// Gắn cảnh 3D (arena3d/scene.ts) vào trang. Mã 3D chỉ tải khi vào /battle; không chạy được thì gọi onFail để dùng hình 2D.
import { useEffect, useRef } from 'react';
import type { ActorId } from './cast.ts';
import { PLAIN, type FoeLook } from './looks.ts';
import { BARE, type Worn } from '@/lib/game/gear.ts';
import type { State } from './arena3d/scene.ts';

type Scene = ReturnType<typeof import('./arena3d/scene.ts').createScene>;

export function Arena3D({ state, onFail }: { state: State; onFail: () => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const scene = useRef<Scene | null>(null);
  const now = useRef(state);
  useEffect(() => {
    now.current = state;
    scene.current?.set(state);
  }, [state]);
  useEffect(() => {
    const canvas = ref.current as HTMLCanvasElement;
    let off = false;
    let watch: ResizeObserver | null = null;
    const lost = () => !off && onFail();
    canvas.addEventListener('webglcontextlost', lost);
    import('./arena3d/scene.ts')
      .then(({ createScene }) => {
        if (off) return;
        const s = createScene(canvas);
        scene.current = s;
        // Chỗ đứng lấy từ ô .btl-spot trong CSS, nên chữ và cảnh 3D luôn khớp nhau.
        const measure = () => {
          const spot = canvas.parentElement?.querySelector('.btl-spot-foe') as HTMLElement | null;
          const cast = spot?.offsetParent as HTMLElement | null;
          if (!spot || !cast || !spot.offsetWidth) return;
          s.frame({ spot: spot.offsetWidth, gap: spot.offsetLeft - cast.clientWidth / 2, foot: cast.clientHeight - spot.offsetTop - spot.offsetHeight });
        };
        measure();
        watch = new ResizeObserver(measure);
        watch.observe(canvas);
        s.set(now.current);
        canvas.dataset.ready = 'true';
      })
      .catch((e) => {
        console.warn('Cảnh 3D không chạy, dùng bản 2D', e);
        lost();
      });
    return () => {
      off = true;
      watch?.disconnect();
      canvas.removeEventListener('webglcontextlost', lost);
      scene.current?.stop();
      scene.current = null;
    };
  }, [onFail]);
  return <canvas ref={ref} data-testid="btl-3d" aria-hidden="true" className="absolute inset-0 h-full w-full" />;
}

export function Portrait3D({ who, glad, onFail, look = PLAIN, worn = BARE, className = '' }: { who: ActorId; glad: boolean; look?: FoeLook; worn?: Worn; onFail: () => void; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const { rank, grow, boss } = look;
  const { weapon, shield, clothes, hat, charm } = worn;
  useEffect(() => {
    const canvas = ref.current as HTMLCanvasElement;
    let stop: (() => void) | null = null;
    let off = false;
    import('./arena3d/scene.ts')
      .then(({ portrait }) => {
        if (!off) stop = portrait(canvas, who, glad, onFail, { rank, grow, boss, rage: false }, { weapon, shield, clothes, hat, charm });
      })
      .catch(() => !off && onFail());
    return () => {
      off = true;
      stop?.();
    };
  }, [who, glad, onFail, rank, grow, boss, weapon, shield, clothes, hat, charm]);
  return <canvas ref={ref} aria-hidden="true" className={`aspect-square ${className}`} />;
}
