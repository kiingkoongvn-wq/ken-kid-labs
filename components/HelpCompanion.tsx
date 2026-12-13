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
};

export default function HelpCompanion({ helps, game, character, stage, expression, line, answered = false, questionKey }: Props) {
  const { clear } = helps;
  useEffect(() => {
    clear();
  }, [questionKey, answered, clear]);
  const name: Name = isName(character) ? character : 'Pip';
  const none = helps.left === 0;
  return (
    <>
      <Companion character={name} stage={stage} expression={expression} line={helps.shown?.text ?? line} onTap={() => helps.tap(name)} />
      {game && (
        <button
          type="button"
          disabled={answered || none}
          aria-label={none ? 'No hints left' : `Hint, ${helps.left} left`}
          onClick={() => helps.askHint(game)}
          className="min-h-11 min-w-11 self-start rounded-full border-2 border-sun px-4 font-bold text-sun disabled:border-night-3 disabled:text-night-3"
        >
          <span aria-hidden="true">💡 </span>
          {none ? 'No hints left' : `Hint (${helps.left} left)`}
        </button>
      )}
    </>
  );
}
