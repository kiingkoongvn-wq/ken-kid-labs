'use client';
// Một vụ án (DET-16..19): lục phòng tìm thẻ → đánh dấu bảng ✗/✓ → chỉ ra người làm. Chỉ nhầm thì xem thẻ chứng minh rồi chỉ lại.
import { useEffect, useRef, useState } from 'react';
import Shell, { Split, Left, Right } from '../GameShell.tsx';
import Chest from '../Chest.tsx';
import { play } from '../sound.tsx';
import CaseBoard from './CaseBoard.tsx';
import {
  CASE_COUNT, RANKS, emptyBoard, goalsOf, hintFor, proofFor, rankOf, recordStars, tap, toAttempt,
  type Board, type Card, type Case, type CaseSave, type Cell, type Goals, type Hint,
} from '@/lib/game/cases.ts';

type Props = {
  kase: Case;
  latest: () => CaseSave; // bản lưu mới nhất, kể cả sao vừa được ở tab khác
  profileId: string;
  onSolved: (next: CaseSave, attempt: Record<string, unknown> | null) => void;
  onCase: (index: number) => void;
  onHome: () => void;
};
type Win = { goals: Goals; chest: boolean; rank: string | null };

function ClueCard({ card, lit }: { card: Card; lit?: boolean }) {
  return (
    <li data-testid="case-card" data-lit={!!lit} className={`flex items-center gap-3 rounded-2xl bg-white px-3 py-1.5 text-night ${lit ? 'ring-4 ring-pink' : ''}`}>
      <span aria-hidden="true" className="shrink-0 whitespace-nowrap text-lg font-extrabold">{card.icons}</span>
      <span className="font-bold leading-tight">{card.text}</span>
    </li>
  );
}

export default function CasePlay({ kase, latest, profileId, onSolved, onCase, onHome }: Props) {
  const { people, facts, cards, story } = kase;
  const [found, setFound] = useState<number[]>([]);
  const [searching, setSearching] = useState(true);
  const [board, setBoard] = useState<Board>(() => emptyBoard(kase));
  const [chosen, setChosen] = useState<number | null>(null);
  const [cleared, setCleared] = useState<number[]>([]); // đã chỉ nhầm
  const [alibi, setAlibi] = useState<number | null>(null); // người vừa bị chỉ nhầm
  const [hint, setHint] = useState<Hint | null>(null);
  const [win, setWin] = useState<Win | null>(null);
  const hinted = useRef(false);
  const opened = useRef(Date.now());
  const go = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const said = useRef<HTMLDivElement>(null);

  const all = found.length === cards.length;

  useEffect(() => {
    title.current?.focus({ preventScroll: true }); // vào vụ, mở bảng: nút vừa bấm đã biến mất, bàn phím đi tiếp từ tên vụ
  }, [searching]);
  useEffect(() => {
    if (!win) return;
    go.current?.focus({ preventScroll: true });
    panel.current?.scrollIntoView({ block: 'nearest' });
  }, [win]);
  // Thẻ và ô (hay hàng) được gợi ý phải nằm trong tầm nhìn.
  useEffect(() => {
    const box = list.current?.parentElement;
    const lit = list.current?.querySelector<HTMLElement>('[data-lit="true"]');
    if (box && lit) box.scrollTop = lit.offsetTop - box.clientHeight / 2 + lit.offsetHeight / 2;
    if (!hint) return;
    const at = document.querySelector('[data-focus="true"]');
    at?.closest('section')?.scrollIntoView({ block: 'nearest' }); // cả lưới, để thấy tên cột
    at?.scrollIntoView({ block: 'nearest' });
  }, [hint]);
  useEffect(() => {
    if (alibi === null) return;
    said.current?.focus({ preventScroll: true }); // nút chỉ người vừa bị khóa
    said.current?.scrollIntoView({ block: 'nearest' });
  }, [alibi]);

  const onMark = (at: Cell) => {
    setBoard(tap(board, at));
    play('tap');
    setHint(null);
  };
  const askHint = () => {
    hinted.current = true;
    setAlibi(null);
    setHint(hintFor(kase, board));
  };
  const accuse = () => {
    if (chosen === null || !all || win) return;
    setHint(null);
    setChosen(null);
    play(chosen === kase.culprit ? 'fanfare' : 'wrong');
    if (chosen !== kase.culprit) {
      setCleared([...cleared, chosen]);
      setAlibi(chosen);
      return;
    }
    const goals = goalsOf(kase, board, cleared.length);
    const save = latest();
    const old = save.stars[kase.index];
    const next = recordStars(save, kase.index, goals.stars);
    const rank = rankOf(next.stars);
    setAlibi(null);
    setWin({ goals, chest: goals.stars === 3 && old < 3, rank: rank > rankOf(save.stars) ? RANKS[rank].name : null });
    onSolved(next, goals.stars > old ? toAttempt(kase, { stars: goals.stars, wrong: cleared.length, hint: hinted.current, ms: Date.now() - opened.current }) : null);
  };
  const again = () => {
    setBoard(emptyBoard(kase));
    setCleared([]);
    setWin(null);
    hinted.current = false;
    opened.current = Date.now();
    title.current?.focus();
  };

  const tip = (() => {
    if (!hint) return null;
    if (hint.kind === 'wrong') return `A mark for ${people[hint.p].name} under “${facts[hint.c].title}” is not right. Read the cards about it again.`;
    if (hint.kind === 'accuse') return `Your board is full! Now find the one who ${story.did}.`;
    const { c, p, v } = hint.cell;
    const thing = facts[c].values[v].name.replace(/^(in|at) the |^an? /, '');
    const who = people[p].name;
    if (hint.kind === 'card') return `Read the pink card. What does it tell you about ${who} and “${thing}”?`;
    if (hint.by === 'row') return `Look at ${who}’s row. The other squares are ✗, so “${thing}” is ✓.`;
    return `Look down the “${thing}” column. The other squares are ✗, so ${who} is ✓.`;
  })();
  const lit = hint?.kind === 'card' || hint?.kind === 'accuse' ? hint.card : -1;
  const btn = 'min-h-12 min-w-11 rounded-2xl px-4 text-lg font-extrabold disabled:bg-night-3 disabled:text-lilac disabled:shadow-none';
  const goal = (ok: boolean, text: string) => (
    <li className={`flex items-center gap-2 text-lg font-bold short:text-base short:leading-tight ${ok ? 'text-mint' : 'text-lilac'}`}>
      <span aria-hidden="true">{ok ? '★' : '☆'}</span>
      {text} {ok ? '✓' : '(not yet)'}
    </li>
  );
  // Không có luật này thì thẻ không đủ để chỉ ra một người (DET-20).
  const rule = (
    <p data-testid="case-rule" className="font-bold leading-tight text-mint">
      Everyone is different: no two friends have the same answer.
    </p>
  );
  const last = found.length ? cards[found[found.length - 1]] : null;
  const upcoming = kase.index + 1 < CASE_COUNT ? kase.index + 1 : null;

  return (
    <Shell
      wide
      top={
        <button type="button" onClick={onHome} className="min-h-11 rounded-full border-2 border-lilac px-4 font-bold text-lilac">
          Case book
        </button>
      }
    >
      <h1 ref={title} tabIndex={-1} className="text-xl font-extrabold outline-none sm:text-2xl short:text-lg">
        Case {kase.id}: {story.title} <span aria-hidden="true">{story.icon}</span>
      </h1>

      <p aria-live="polite" className="sr-only">
        {win && `Case solved! It was ${people[kase.culprit].name}. ${win.goals.stars} of 3 stars.`}
      </p>

      {searching ? (
        <Split>
          <Left>
            <p className="font-bold text-lilac">
              Who could it be?{' '}
              {people.map((p) => (
                <span key={p.name} className="mr-3 inline-block text-white">
                  <span aria-hidden="true">{p.icon} </span>
                  {p.name}
                </span>
              ))}
            </p>
            {rule}
            <section aria-labelledby="case-room" className="case-room rounded-3xl p-3">
              <h2 id="case-room" className="mb-2 font-extrabold text-night">
                Tap things in the room to find clues: {found.length} of {cards.length}
              </h2>
              <div className="grid grid-cols-4 gap-2">
                {cards.map((c, i) => {
                  const on = found.includes(i);
                  return (
                    <button
                      key={c.spot.name}
                      type="button"
                      aria-label={`${c.spot.name}, ${on ? 'clue found' : 'look here'}`}
                      aria-disabled={on || undefined}
                      onClick={() => {
                        if (on) return;
                        setFound([...found, i]);
                        play('flip');
                      }}
                      className={`flex min-h-16 items-center justify-center rounded-2xl text-4xl short:min-h-12 short:text-3xl lg:min-h-24 lg:text-5xl ${on ? 'bg-mint' : 'case-spot bg-white'}`}
                    >
                      <span aria-hidden="true">{on ? '🔎' : c.spot.icon}</span>
                    </button>
                  );
                })}
              </div>
            </section>
          </Left>
          <Right>
            <div aria-live="polite" className="min-h-16">
              {last ? (
                <ul key={last.text} className="robot-bump">
                  <ClueCard card={last} />
                </ul>
              ) : (
                <p className="text-lg font-bold">One of these friends did it. Can you find out who?</p>
              )}
            </div>
            {all && (
              <button type="button" onClick={() => setSearching(false)} className={`${btn} bg-sun text-night shadow-[0_4px_0_#c99a00]`}>
                Open the case board
              </button>
            )}
            {found.length > 1 && (
              <ul aria-label="Clues found before" className="hidden flex-col gap-2 wide:flex">
                {found.slice(0, -1).reverse().map((i) => (
                  <ClueCard key={i} card={cards[i]} />
                ))}
              </ul>
            )}
          </Right>
        </Split>
      ) : win ? (
        <section ref={panel} data-testid="case-result" className="relative mx-auto flex w-full max-w-2xl scroll-my-2 flex-col gap-3 rounded-3xl bg-night-2 p-4 short:gap-1 short:p-2">
          <div aria-hidden="true" className="confetti">
            {Array.from({ length: 18 }, (_, i) => (
              <span key={i} style={{ left: `${(i * 37) % 100}%`, animationDelay: `${((i * 5) % 12) / 10}s`, background: ['#ffd23f', '#ff5fa2', '#3ee0b0', '#5ab8ff'][i % 4] }} />
            ))}
          </div>
          <div className="flex items-center gap-3">
            <span aria-hidden="true" className="robot-dance text-6xl short:text-4xl">{people[kase.culprit].icon}</span>
            <div>
              <h2 className="text-2xl font-extrabold short:text-xl">Case solved! It was {people[kase.culprit].name}.</h2>
              <p className="text-lg font-bold text-sun">“{story.end}”</p>
            </div>
          </div>
          <div className="flex flex-col gap-3 short:flex-row short:items-center short:justify-between">
            <ul>
              {goal(true, 'Solve the case')}
              {goal(win.goals.first, 'Be right the first time')}
              {goal(win.goals.board, `Put every ✓ for ${people[kase.culprit].name} on the board`)}
            </ul>
            {win.rank && <p className="rounded-xl bg-mint/20 px-3 py-2 text-lg font-extrabold text-mint">New rank: {win.rank}!</p>}
          </div>
          <Chest show={win.chest} keyId={`case:${kase.id}`} profileId={profileId} />
          <div className="flex flex-wrap gap-2">
            <button ref={go} type="button" onClick={() => (upcoming !== null ? onCase(upcoming) : onHome())} className={`${btn} flex-1 bg-sun text-night shadow-[0_4px_0_#c99a00]`}>
              {upcoming !== null ? 'Next case' : 'Back to the case book'}
            </button>
            <button type="button" onClick={again} className={`${btn} border-2 border-sky text-sky`}>
              Play again
            </button>
          </div>
        </section>
      ) : (
        <Split className="lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
          {/* Điện thoại dọc: `contents` để khung thẻ đứng yên suốt lúc bé điền bảng (DET-19). */}
          <Left className="contents wide:flex">
            <div className="sticky top-0 z-10 flex flex-col gap-1 rounded-b-2xl bg-night py-1 shadow-[0_6px_0_var(--color-night-3)] wide:shadow-none">
            <div className="flex items-center gap-3">
              <button type="button" onClick={askHint} className={`${btn} shrink-0 border-2 border-sky text-sky`}>
                Hint
              </button>
              <p data-testid="case-message" aria-live="polite" className={`font-bold leading-tight ${tip ? 'text-sun' : 'text-lilac'}`}>
                {tip ?? 'Tap a square: ✗ means no, ✓ means yes.'}
              </p>
            </div>
            <section aria-labelledby="case-cards" tabIndex={0} className="case-cards relative overflow-y-auto overscroll-contain rounded-2xl">
              <h2 id="case-cards" className="sr-only">Clue cards</h2>
              <ul ref={list} className="flex flex-col gap-1.5 p-1">
                {cards.map((c, i) => (
                  <ClueCard key={c.text} card={c} lit={i === lit} />
                ))}
              </ul>
            </section>
            </div>
          </Left>
          <Right>
            {rule}
            <CaseBoard kase={kase} board={board} onMark={onMark} focus={hint && 'cell' in hint ? hint.cell : null} wrong={hint?.kind === 'wrong' ? hint : null} />
            <section aria-labelledby="case-who" data-focus={hint?.kind === 'accuse'} className="flex scroll-mb-2 flex-col gap-2 rounded-3xl bg-night-2 p-3">
              <h2 id="case-who" className="text-xl font-extrabold text-sun">Who {story.did}?</h2>
              <div className={`grid gap-2 ${people.length === 3 ? 'grid-cols-3' : 'grid-cols-4'}`}>
                {people.map((p, i) => {
                  const no = cleared.includes(i);
                  const on = chosen === i;
                  return (
                    <button
                      key={p.name}
                      type="button"
                      aria-label={no ? `Not me! (${p.name})` : p.name}
                      aria-pressed={on}
                      disabled={no}
                      onClick={() => {
                        setChosen(on ? null : i);
                        setAlibi(null);
                      }}
                      className={`flex min-h-16 flex-col items-center justify-center rounded-2xl font-extrabold leading-tight ${no ? 'bg-night-3 text-lilac' : on ? 'bg-sun text-night ring-4 ring-pink' : 'bg-white text-night'}`}
                    >
                      <span aria-hidden="true" className="text-3xl">{p.icon}</span>
                      {no ? 'Not me!' : p.name}
                    </button>
                  );
                })}
              </div>
              <button type="button" disabled={chosen === null} onClick={accuse} className={`${btn} bg-pink text-night shadow-[0_4px_0_#c2457a]`}>
                {chosen === null ? 'Choose someone' : `It was ${people[chosen].name}!`}
              </button>
              <div aria-live="polite" ref={said} tabIndex={-1} data-testid="case-alibi" className="scroll-my-2 rounded-2xl outline-none">
                {alibi !== null && (
                  <div className="flex flex-col gap-2 rounded-2xl bg-night-3 p-3">
                    <p className="text-lg font-extrabold">
                      <span aria-hidden="true">{people[alibi].icon} </span>
                      {people[alibi].name}: “It was not me! These cards show it.”
                    </p>
                    <ul className="flex flex-col gap-1.5">
                      {proofFor(kase, alibi).map((i) => (
                        <ClueCard key={i} card={cards[i]} />
                      ))}
                    </ul>
                    <p className="font-bold text-lilac">Mark them on your board, then choose again.</p>
                  </div>
                )}
              </div>
              <p className="font-bold text-lilac">
                <span aria-hidden="true">★ </span>Extra star: before you choose, put every ✓ for that friend on the board.
              </p>
            </section>
          </Right>
        </Split>
      )}
    </Shell>
  );
}
