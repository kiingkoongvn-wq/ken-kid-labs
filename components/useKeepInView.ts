'use client';
import { useEffect, type RefObject } from 'react';

// Giữ nút đi tiếp trong màn hình sau khi bé trả lời (GDN-12). Khung động viên và rương hiện sau một nhịp và đẩy nút xuống,
// nên kiểm lại vài lần. key: null khi chưa có gì để hiện, đổi giá trị thì cuộn lại.
export function useKeepInView(ref: RefObject<HTMLElement | null>, key: unknown) {
  useEffect(() => {
    if (key === null) return;
    const show = () => ref.current?.scrollIntoView({ block: 'nearest' });
    const frame = requestAnimationFrame(show);
    const timers = [150, 450].map((ms) => setTimeout(show, ms));
    return () => {
      cancelAnimationFrame(frame);
      timers.forEach(clearTimeout);
    };
  }, [ref, key]);
}
