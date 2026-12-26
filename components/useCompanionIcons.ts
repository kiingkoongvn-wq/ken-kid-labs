'use client';
// ICO-12, ICO-17: tải danh sách icon và tên nhân vật một lần cho mỗi lần tải trang; lỗi hay sai dạng thì dùng hình và tên mặc định.
import { useEffect, useState } from 'react';
import { ICON_API, displayName, iconMap, nameMap } from '@/lib/game/companion-icons.ts';
import type { Name, Stage } from '@/lib/game/companions.ts';

type Custom = { icons: Record<string, string>; names: Record<string, string> };
const NONE: Custom = { icons: {}, names: {} };
let cache: Custom | null = null;
let pending: Promise<Custom> | null = null;

function load(): Promise<Custom> {
  if (!pending) {
    pending = fetch(ICON_API, { credentials: 'same-origin' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => ({ icons: iconMap(d), names: nameMap(d) }))
      .catch(() => NONE)
      .then((c) => (cache = c));
  }
  return pending;
}

function useCustom(): Custom {
  const [custom, setCustom] = useState<Custom>(cache ?? NONE);
  useEffect(() => {
    let live = true;
    load().then((c) => live && setCustom(c));
    return () => {
      live = false;
    };
  }, []);
  return custom;
}

export const useCompanionIcons = () => useCustom().icons;
export const useCompanionName = (name: Name, stage: Stage) => displayName(useCustom().names, name, stage);
