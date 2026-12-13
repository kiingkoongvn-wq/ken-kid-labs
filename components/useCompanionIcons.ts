'use client';
// ICO-12: tải danh sách icon nhân vật một lần cho mỗi lần tải trang; lỗi hay sai dạng thì không có icon nào.
import { useEffect, useState } from 'react';
import { ICON_API, iconMap } from '@/lib/game/companion-icons.ts';

let cache: Record<string, string> | null = null;
let pending: Promise<Record<string, string>> | null = null;

function load(): Promise<Record<string, string>> {
  if (!pending) {
    pending = fetch(ICON_API, { credentials: 'same-origin' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => iconMap(d))
      .catch(() => ({}))
      .then((m) => (cache = m));
  }
  return pending;
}

export function useCompanionIcons(): Record<string, string> {
  const [map, setMap] = useState<Record<string, string>>(cache ?? {});
  useEffect(() => {
    let live = true;
    load().then((m) => live && setMap(m));
    return () => {
      live = false;
    };
  }, []);
  return map;
}
