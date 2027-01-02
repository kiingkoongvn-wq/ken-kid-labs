'use client';
import { useEffect, type RefObject } from 'react';

// Giữ nút đi tiếp trong màn hình sau khi bé trả lời (GDN-12). Khung động viên và rương hiện sau một nhịp và đẩy nút xuống,
// nên kiểm lại vài lần. Bé đã bấm hay cuộn tiếp thì thôi, để không kéo màn hình khỏi chỗ bé đang xem (GDN-16).
// key: null khi chưa có gì để hiện, đổi giá trị thì cuộn lại.
const ACTIONS = ['pointerdown', 'keydown', 'wheel', 'touchstart'] as const;

export function useKeepInView(ref: RefObject<HTMLElement | null>, key: unknown) {
  useEffect(() => {
    if (key === null) return;
    const show = () => ref.current?.scrollIntoView({ block: 'nearest' });
    const frame = requestAnimationFrame(show);
    const timers = [150, 450].map((ms) => setTimeout(show, ms));
    const stop = () => {
      cancelAnimationFrame(frame);
      timers.forEach(clearTimeout);
      ACTIONS.forEach((type) => window.removeEventListener(type, stop, true));
    };
    ACTIONS.forEach((type) => window.addEventListener(type, stop, true));
    return stop;
  }, [ref, key]);
}
