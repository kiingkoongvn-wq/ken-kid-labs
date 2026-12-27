'use client';
// Màn chúc mừng chung (CMP-18..24): điểm, sao, "Personal best!" và hoa giấy CSS. Chỉ thêm vào màn kết quả cũ của game.
import { useEffect, useRef, useState } from 'react';
import Companion from './Companion.tsx';
import { play } from './sound.tsx';
import { companionFor, pickLine } from '@/lib/game/companions.ts';
import { recordScore, scoreOf, type Result } from '@/lib/game/celebration.ts';

// Hoa giấy: 24 mảnh, vị trí/màu/độ trễ cố định theo chỉ số (không ngẫu nhiên); hoạt ảnh trong globals.css.
const COLORS = ['#ffd23f', '#ff5fa2', '#3ee0b0', '#5ab8ff', '#b388ff', '#ff7a6b'];
const PIECES = Array.from({ length: 24 }, (_, i) => ({ left: `${(i * 37) % 100}%`, delay: `${((i * 5) % 12) / 10}s`, color: COLORS[i % COLORS.length] }));

// reveal: khung hiện giữa trang thì cuộn vừa đủ để thấy trọn, kể cả khi dòng kỷ lục hiện sau một nhịp (GDN-12).
export default function Celebration({ game, profileId, result, reveal = false }: { game: string; profileId: string; result: Result; reveal?: boolean }) {
  const name = companionFor(game);
  const score = scoreOf(result);
  const stars = Number.isInteger(result.stars) ? Math.min(3, Math.max(0, result.stars)) : 0;
  const [isBest, setIsBest] = useState(false);
  const saved = useRef(false);
  const box = useRef<HTMLElement>(null);
  useEffect(() => {
    if (reveal) box.current?.scrollIntoView({ block: 'nearest' });
  }, [reveal, isBest]);

  // Ghi kỷ lục đúng một lần cho bộ này (component được gắn lại cho mỗi bộ mới).
  useEffect(() => {
    if (saved.current) return;
    saved.current = true;
    play('fanfare', 350); // sau tiếng của câu hay cặp thẻ cuối
    if (!profileId) return; // chưa biết hồ sơ thì không ghi kỷ lục vào khóa chung
    setIsBest(recordScore(profileId, game, score).isBest);
  }, [profileId, game, score]);

  return (
    <section ref={box} data-testid="celebration" aria-labelledby="celebration-title" className="relative flex scroll-my-2 flex-col gap-3 rounded-3xl bg-night-3 p-4">
      <div aria-hidden="true" className="confetti">
        {PIECES.map((p, i) => (
          <span key={i} style={{ left: p.left, animationDelay: p.delay, background: p.color }} />
        ))}
      </div>
      <h2 id="celebration-title" className="text-2xl font-extrabold">
        Great job!
      </h2>
      <Companion character={name} expression="cheer" line={pickLine(name, 'correct', score / 10 + stars)} />
      <p data-testid="celebration-score" className="text-xl font-bold">{`${score} points`}</p>
      <p className="text-xl font-bold">{`Stars: ${stars}`}</p>
      {stars === 0 && <p className="text-lg text-lilac">Keep going, you are getting stronger every time!</p>}
      <div aria-live="polite">
        {isBest && (
          <p data-testid="celebration-best" className="inline-block rounded-xl bg-sun px-3 py-2 text-lg font-extrabold text-night">
            Personal best!
          </p>
        )}
      </div>
    </section>
  );
}
