'use client';
// Thông báo mở khóa tầng ở sảnh (MHA-07): "Mở khóa tầng 3: Sự sống", bấm để vào đúng tầng, có nút đóng.
// Đã đóng hay đã bấm thì máy này không báo lại (kl_levels_<mã hồ sơ>: chỉ mã chủ đề và số tầng).
import { useEffect, useState } from 'react';
import { api } from './api.ts';
import { cleanLevels, loadSeen, mathBaseline, saveSeen, unlockNotices, type Notice } from '@/lib/game/levels.ts';

function mathTiers(profileId: string): Record<string, unknown> {
  try {
    const t = JSON.parse(window.localStorage.getItem(`kl_progress_${profileId}`) ?? 'null')?.tiers;
    return t && typeof t === 'object' ? t : {};
  } catch {
    return {};
  }
}

export default function LevelToast({ profileId }: { profileId: string }) {
  const [notices, setNotices] = useState<Notice[]>([]);

  useEffect(() => {
    let live = true;
    setNotices([]);
    (async () => {
      const r = await api.levels().catch(() => null);
      if (!live) return;
      const math = mathTiers(profileId);
      const before = loadSeen(window.localStorage, profileId);
      const seen = mathBaseline(math, before);
      if (Object.keys(seen).length > Object.keys(before).length) saveSeen(window.localStorage, profileId, seen);
      setNotices(unlockNotices(r?.ok ? cleanLevels(r.data) : null, math, seen));
    })();
    return () => {
      live = false;
    };
  }, [profileId]);

  const done = (n: Notice) => {
    saveSeen(window.localStorage, profileId, { ...loadSeen(window.localStorage, profileId), [n.key]: n.tier });
    setNotices((xs) => xs.filter((x) => x !== n));
  };

  return (
    <div role="status" lang="vi" className="flex flex-col gap-2 empty:hidden wide:flex-row">
      {notices.map((n) => (
        <div key={n.key} data-testid="level-toast" className="flex items-center gap-2 rounded-3xl border-2 wide:min-w-0 wide:flex-1 wide:p-1 wide:pl-3 border-sun bg-night-2 p-2 pl-4">
          <a href={n.href} onClick={() => done(n)} className="flex min-h-12 flex-1 items-center gap-3 text-lg font-extrabold text-sun wide:gap-2 wide:text-base wide:leading-5">
            <span aria-hidden="true" className="text-2xl">
              🔓
            </span>
            {n.text}
          </a>
          <button type="button" aria-label={`Đóng thông báo ${n.text}`} onClick={() => done(n)} className="h-12 w-12 shrink-0 rounded-full border-2 border-lilac text-xl font-bold text-lilac">
            ✕
          </button>
        </div>
      ))}
    </div>
  );
}
