'use client';
// Nhân vật chạm được và thẻ gợi ý (HLP-04..09). Lời gợi ý hay cổ vũ hiện trong dòng thoại của nhân vật (aria-live);
// sang câu mới hoặc khi đã trả lời thì quay về lời thoại thường của game.
import { useEffect } from 'react';
import Companion from './Companion.tsx';
import type { Helps } from './useHelps.ts';
import { isName, type Name } from '@/lib/game/companions.ts';
import type { HelpGame } from '@/lib/game/helps.ts';

type Props = {
  helps: Helps;
  game: HelpGame | null; // null: chỉ chạm nhân vật, không có thẻ Hint (Logic Lab đã có nút Hint riêng)
  character: Name;
  stage?: number;
  expression?: string;
  line?: string;
  answered?: boolean;
  questionKey: string;
  // Thẻ Skip (SKP-05, SKP-06): used = đã dùng hết lượt; canSkip = câu hiện tại bỏ qua được.
  skip?: { used: boolean; canSkip: boolean; onSkip: () => void };
};

export default function HelpCompanion({ helps, game, character, stage, expression, line, answered = false, questionKey, skip }: Props) {
  const { clear } = helps;
  useEffect(() => {
    clear();
  }, [questionKey, answered, clear]);
  const name: Name = isName(character) ? character : 'Pip';
  const none = helps.left === 0;
  return (
    <>
      <Companion character={name} stage={stage} expression={expression} line={helps.shown?.text ?? line} onTap={() => helps.tap(name)} />
      {(skip || game) && (
      <div className="flex flex-wrap gap-2">
      {skip && (
        <button
          type="button"
          disabled={answered || skip.used || !skip.canSkip}
          aria-label={skip.used ? 'Skip used' : 'Skip, 1 left'}
          onClick={skip.onSkip}
          className="min-h-11 min-w-11 rounded-full border-2 border-sky px-4 font-bold text-sky disabled:border-night-3 disabled:text-night-3"
        >
          <span aria-hidden="true">⏭ </span>
          {skip.used ? 'Skip used' : 'Skip (1 left)'}
        </button>
      )}
      {game && (
        <button
          type="button"
          disabled={answered || none}
          aria-label={none ? 'No hints left' : `Hint, ${helps.left} left`}
          onClick={() => helps.askHint(game)}
          className="min-h-11 min-w-11 rounded-full border-2 border-sun px-4 font-bold text-sun disabled:border-night-3 disabled:text-night-3"
        >
          <span aria-hidden="true">💡 </span>
          {none ? 'No hints left' : `Hint (${helps.left} left)`}
        </button>
      )}
      </div>
      )}
    </>
  );
}
