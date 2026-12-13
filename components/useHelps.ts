'use client';
// Bộ đếm gợi ý của một buổi chơi (HLP-06, HLP-07): nằm trong state React, không lưu, không gửi đi.
import { useCallback, useRef, useState } from 'react';
import { cheerLine, hintAt, hintsLeft } from '@/lib/game/helps.ts';

export type Helps = ReturnType<typeof useHelps>;

export function useHelps() {
  const [used, setUsed] = useState(0);
  const [shown, setShown] = useState<{ kind: 'hint' | 'cheer'; text: string } | null>(null);
  const taps = useRef(0);
  const askHint = useCallback(
    (game: string) => {
      const text = hintAt(game, used);
      if (!text) return;
      setUsed(used + 1);
      setShown({ kind: 'hint', text });
    },
    [used],
  );
  const tap = useCallback((name: string) => {
    setShown({ kind: 'cheer', text: cheerLine(name, taps.current) });
    taps.current += 1;
  }, []);
  const clear = useCallback(() => setShown(null), []);
  return { used, left: hintsLeft(used), shown, askHint, tap, clear };
}
