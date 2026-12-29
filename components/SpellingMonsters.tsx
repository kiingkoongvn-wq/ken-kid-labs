'use client';
// Quái Vật Tiếng Việt (specs/quai-vat.md, QVT-15..20): màn bắt đầu → truyện 3 khung → bản đồ → chiến đấu → thắng / nghỉ ôn tập.
// Dựng theo mockup (máy tính bảng ngang và điện thoại dọc 390 x 844).
// Sửa 12/2026: tiến độ lưu ở localStorage và trên máy chủ (/api/spelling, QVT-27); từng câu trả lời gửi /api/attempts qua hàng đợi;
// dạng Ghép chữ / Ghép câu (QVT-30); rương sticker khi chuỗi đúng đạt 5, 10, … (QVT-23).
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { api, type Profile } from './api.ts';
import { SoundButton, play as playSound } from './sound.tsx';
import { Split, Left, Right } from './GameShell.tsx';
import Chest from './Chest.tsx';
import { earnsChest } from '@/lib/game/stickers.ts';
import { createQueue } from '@/lib/game/queue.ts';
import { Hero, Sparrow, MONSTER_ART, MaLang, RongHaiDau, PhuThuy } from './spelling/art.tsx';
import {
  SEASONS,
  BOSS,
  HEARTS,
  SCARVES,
  SCARF_NAMES,
  MAX_NAME,
  DEFAULT_NAME,
  questionById,
  monsterById,
  isMonster,
  newBattle,
  answer,
  canUseLens,
  useLens as lensOn,
  rest,
  drinkPotion,
  starsFor,
  diffParts,
  emptyProgress,
  loadProgress,
  saveProgress,
  setHero,
  recordWin,
  isUnlocked,
  pagesWon,
  stripWord,
  wordsOf,
  rightSpelling,
  isTiles,
  tilesOf,
  joinTiles,
  cleanProgress,
  mergeProgress,
  collectCoins,
  toAttempt,
  potionsLeft,
  usePotion as spendPotion,
  type BuildQ,
  type OrderQ,
  type Battle,
  type Monster,
  type Outcome,
  type Progress,
  type Question,
} from '@/lib/game/spelling.ts';

type View = 'loading' | 'signin' | 'start' | 'story' | 'map' | 'book' | 'battle' | 'win' | 'rest';
type Feedback = { qid: string; options: string[]; chosen: string; outcome: Outcome; line: string; chest: boolean };
type WinInfo = { stars: 1 | 2 | 3; coins: number; newCard: boolean; potion: boolean; correct: number; answered: number; best: number };

const INK = '#141A33';
const NEXT_MS = 1000; // QVT-17: chọn đúng thì câu tiếp tự hiện sau khoảng 1 giây
const PRAISE = ['Giỏi quá!', 'Mắt tinh ghê!', 'Chuẩn luôn!', 'Bút Thần sáng rực!'];
const randomSeed = () => Math.floor(Math.random() * 2 ** 30) + 1;
const storage = () => window.localStorage;
const FLUSH_EVERY = 10; // QVT-27: gửi kết quả khi thắng, khi nghỉ, hoặc đủ 10 câu

// ---------- Mảnh giao diện dùng chung ----------

function Btn({ children, onClick, kind = 'primary', className = '', ...rest }: { children: ReactNode; onClick?: () => void; kind?: 'primary' | 'orange' | 'ghost'; className?: string } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  const look =
    kind === 'primary'
      ? 'bg-[#4027B8] text-white shadow-[0_6px_0_#141A33]'
      : kind === 'orange'
        ? 'bg-[#FF8A3D] text-[#1B2340] shadow-[0_6px_0_#141A33]'
        : 'bg-white text-[#4027B8] shadow-[0_4px_0_#141A33]';
  return (
    <button type="button" onClick={onClick} className={`min-h-14 rounded-2xl border-[3px] border-[#141A33] px-5 text-2xl font-extrabold active:translate-y-1 ${look} ${className}`} {...rest}>
      {children}
    </button>
  );
}

function Stars({ n, size = 'text-2xl' }: { n: number; size?: string }) {
  return (
    <span className={`${size} leading-none`}>
      <span aria-hidden="true">
        {[1, 2, 3].map((i) => (
          <span key={i} className={i <= n ? 'text-[#F5B800]' : 'text-[#C9D2E3]'}>
            ★
          </span>
        ))}
      </span>
      <span className="sr-only">{n} sao</span>
    </span>
  );
}

function Art({ id, size }: { id: string; size: number }) {
  const A = MONSTER_ART[id];
  return A ? <A size={size} /> : null;
}

// ---------- Các màn ----------

function StartScreen({ onPlay, initial }: { onPlay: (name: string, scarf: string) => void; initial: Progress['hero'] }) {
  const [name, setName] = useState(initial?.name ?? '');
  const [scarf, setScarf] = useState<string>(initial?.scarf ?? SCARVES[0]);
  return (
    <main className="qvt relative min-h-dvh overflow-hidden bg-[#DCEBFF]">
      <div aria-hidden="true" className="qvt-burst absolute left-1/2 top-40 h-[640px] w-[640px] -translate-x-1/2 rounded-full" />
      <div aria-hidden="true" className="absolute -bottom-40 left-1/2 h-[520px] w-[900px] -translate-x-1/2 rounded-[50%] bg-[#7CC46A]" />
      <div className="relative mx-auto flex max-w-xl flex-col items-center gap-4 px-5 pb-8 pt-3 wide:grid wide:max-w-5xl wide:grid-cols-2 wide:gap-x-8">
        <a href="/" className="inline-flex min-h-11 items-center self-start font-extrabold text-[#4027B8] underline wide:col-span-2 short:-mb-4">
          ← Kids Lab
        </a>
        <div className="flex w-full flex-col items-center gap-4 short:gap-1">
        <h1 className="text-center text-5xl font-extrabold leading-[1.05] short:text-3xl text-[#4027B8] [text-shadow:0_4px_0_#141A33]">Quái Vật Tiếng Việt</h1>
        <p className="text-center text-lg font-bold">Viết đúng chữ, hạ gục quái vật!</p>
        <div className="relative flex h-60 w-full items-end justify-center short:h-48 short:[&>svg]:h-44 short:[&>svg]:w-auto">
          <span className="qvt-idle absolute left-0 top-0">
            <MaLang size={96} label="Ma Lang Thang bay lơ lửng" />
          </span>
          <span className="qvt-idle absolute right-0 top-0">
            <RongHaiDau size={110} label="Rồng Hai Đầu ló ra" />
          </span>
          <Hero size={230} scarf={scarf} />
        </div>
        </div>
        <form
          className="w-full rounded-3xl border-[3px] border-[#141A33] bg-white p-5 short:p-3 shadow-[0_6px_0_#141A33]"
          onSubmit={(e) => {
            e.preventDefault();
            onPlay(name, scarf);
          }}
        >
          <label htmlFor="qvt-name" className="block text-lg font-extrabold">
            Tên dũng sĩ của bé
          </label>
          <input
            id="qvt-name"
            value={name}
            maxLength={MAX_NAME}
            autoComplete="off"
            onChange={(e) => setName(e.target.value)}
            placeholder="Ví dụ: Bin"
            aria-describedby="qvt-name-hint"
            className="mt-2 h-14 w-full rounded-2xl border-[3px] border-[#4027B8] px-4 text-2xl font-extrabold text-[#1B2340] placeholder:text-[#5A6380]"
          />
          <p id="qvt-name-hint" className="mt-1 text-sm font-bold text-[#3A4258]">
            Đặt biệt danh, không cần tên thật.
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <span className="text-lg font-extrabold" id="qvt-scarf">
              Khăn quàng:
            </span>
            <div role="group" aria-labelledby="qvt-scarf" className="flex gap-3">
              {SCARVES.map((c, i) => (
                <button
                  key={c}
                  type="button"
                  aria-label={`Khăn quàng ${SCARF_NAMES[i]}`}
                  aria-pressed={scarf === c}
                  onClick={() => setScarf(c)}
                  className="h-12 w-12 rounded-full border-4"
                  style={{ background: c, borderColor: scarf === c ? INK : '#FFFFFF', boxShadow: '0 0 0 1px #C9D2E3' }}
                />
              ))}
            </div>
          </div>
          <Btn kind="orange" type="submit" className="mt-5 w-full text-3xl">
            Chơi ngay
          </Btn>
        </form>
      </div>
    </main>
  );
}

const STORY = [
  { title: 'Vương quốc Chữ Việt', text: 'Các con chữ và dấu thanh sống vui vẻ bên nhau. Sách Thần giữ cho mọi chữ luôn đúng chỗ.' },
  { title: 'Phép Xáo Trộn', text: 'Phù Thủy Lẫn Lộn đọc sai thần chú. Dấu hỏi bay sang chỗ dấu ngã, Sách Thần rách thành 10 trang, mỗi trang hóa thành một quái vật!' },
  { title: 'Bút Thần', text: 'Bà Tiên Chữ trao Bút Thần cho NAME. Mỗi chữ viết đúng là một tia sáng làm quái vật yếu đi. Lấy lại đủ 10 trang nhé!' },
];

function StoryScreen({ name, scarf, onDone }: { name: string; scarf: string; onDone: () => void }) {
  const [i, setI] = useState(0);
  const s = STORY[i];
  return (
    <main className="qvt min-h-dvh bg-[#FFF3D6]">
      <div className="mx-auto flex max-w-xl flex-col gap-5 px-5 py-8 short:grid short:max-w-4xl short:grid-cols-2 short:gap-x-5 short:gap-y-2 short:py-3">
        <p className="text-lg font-extrabold text-[#7A2E0E] short:col-span-2">
          Khung {i + 1}/{STORY.length}
        </p>
        <div className="flex h-56 items-center short:row-span-3 short:h-64 justify-center rounded-3xl border-[3px] border-[#141A33] bg-white">
          {i === 0 && <Sparrow size={170} />}
          {i === 1 && <PhuThuy size={190} />}
          {i === 2 && <Hero size={200} scarf={scarf} />}
        </div>
        <h1 className="text-4xl font-extrabold text-[#4027B8]">{s.title}</h1>
        <p className="text-xl font-bold leading-relaxed">{s.text.split('NAME').join(name)}</p>
        <div className="flex gap-3">
          <Btn kind="ghost" onClick={onDone} className="flex-1">
            Bỏ qua
          </Btn>
          <Btn onClick={() => (i + 1 < STORY.length ? setI(i + 1) : onDone())} className="flex-1">
            {i + 1 < STORY.length ? 'Tiếp' : 'Lên đường!'}
          </Btn>
        </div>
      </div>
    </main>
  );
}

function MapScreen({ progress, onFight, onBook }: { progress: Progress; onFight: (m: Monster) => void; onBook: () => void }) {
  // Chương nên đánh tiếp của từng mùa (MHA-24); dòng nhắc ở đầu trang theo mùa 1 trước.
  const nexts = SEASONS.map((s) => s.find((m) => isUnlocked(progress, m.id) && !(progress.stars[m.id] > 0)));
  const next = nexts[0] ?? nexts[1];
  return (
    <main className="qvt min-h-dvh bg-[#C2E5A8]">
      <header className="sticky short:static top-0 z-10 border-b-[3px] border-[#141A33] bg-[#F4FBEF]/95 px-4 py-3">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-2">
          <div>
            <a href="/" className="-my-3 inline-flex min-h-11 items-center text-sm font-extrabold text-[#4027B8] underline">
              ← Kids Lab
            </a>
            <h1 className="text-3xl font-extrabold text-[#24561A]">Vương quốc Chữ Việt</h1>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full border-2 border-[#141A33] bg-white px-3 py-1 font-extrabold">Trang sách {pagesWon(progress)}/10</span>
            <a href="#mua-2" className="flex min-h-11 items-center rounded-full border-2 border-[#141A33] bg-[#CFC4F5] px-3 font-extrabold">
              Lâu đài {pagesWon(progress, 1)}/10
            </a>
            <span className="rounded-full border-2 border-[#141A33] bg-white px-3 py-1 font-extrabold text-[#7A4B00]">{progress.coins} xu</span>
            <Btn onClick={onBook} className="min-h-12 text-lg">
              Sổ Bí Kíp
            </Btn>
          </div>
        </div>
        {next && (
          <p className="mx-auto mt-2 max-w-5xl rounded-2xl border-2 border-[#141A33] bg-white px-3 py-2 font-bold">
            <b>{next.land}:</b> {next.short} {next === nexts[0] ? `đang giữ trang sách số ${next.chapter}` : 'đang canh lâu đài'}. Chạm ô cam để đánh!
          </p>
        )}
      </header>
      {SEASONS.map((monsters, season) => (
      <section key={season} aria-labelledby={`qvt-season-${season}`} id={`mua-${season + 1}`} data-testid={`qvt-season-${season + 1}`} className={season === 1 ? 'scroll-mt-72 border-t-[3px] border-[#141A33] bg-[#CFC4F5]' : ''}>
      <h2 id={`qvt-season-${season}`} className="mx-auto max-w-5xl px-4 pt-5 text-2xl font-extrabold text-[#1B2340]">
        {season === 0 ? 'Mùa 1: Lấy lại Sách Thần' : 'Mùa 2: Lâu Đài Hỏi Ngã'}
      </h2>
      <ol className="mx-auto grid max-w-5xl grid-cols-1 gap-3 px-4 py-4 min-[600px]:grid-cols-5">
        {monsters.map((m, i) => {
          const open = isUnlocked(progress, m.id);
          const stars = progress.stars[m.id] ?? 0;
          const isNext = nexts[season]?.id === m.id;
          // Điện thoại: đường zích zắc (lệch trái, phải); máy tính bảng: lưới 5 cột.
          const zig = i % 2 === 0 ? 'mr-auto' : 'ml-auto';
          return (
            <li key={m.id} className={`w-[78%] min-[600px]:w-auto ${zig} min-[600px]:m-0`}>
              <button
                type="button"
                disabled={!open}
                onClick={() => onFight(m)}
                className={`flex w-full items-center gap-3 rounded-3xl border-[3px] border-[#141A33] p-3 text-left min-[600px]:flex-col min-[600px]:text-center ${
                  !open ? 'bg-[#E2E6EE] text-[#3A4258]' : isNext ? 'bg-[#FF8A3D] shadow-[0_6px_0_#141A33]' : 'bg-white shadow-[0_6px_0_#141A33]'
                }`}
              >
                <span className={`shrink-0 ${open ? '' : 'opacity-40 grayscale'}`} aria-hidden="true">
                  <Art id={m.id} size={64} />
                </span>
                <span className="flex flex-col">
                  <span className="text-sm font-extrabold">Chương {m.chapter}</span>
                  <span className="text-lg font-extrabold leading-tight">{m.land}</span>
                  {open ? (
                    <span className="text-sm font-bold">
                      {m.short} · {m.error}
                    </span>
                  ) : (
                    <span className="text-sm font-bold">Còn sương mù che</span>
                  )}
                  {stars > 0 && <Stars n={stars} size="text-xl" />}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
      </section>
      ))}
    </main>
  );
}

function BookScreen({ progress, onBack }: { progress: Progress; onBack: () => void }) {
  return (
    <main className="qvt min-h-dvh bg-[#F2EAFF]">
      <div className="mx-auto max-w-5xl px-4 py-6">
        <div className="flex items-center justify-between gap-3">
          <h1 className="text-4xl font-extrabold text-[#4027B8]">Sổ Bí Kíp</h1>
          <Btn kind="ghost" onClick={onBack} className="text-lg">
            Về bản đồ
          </Btn>
        </div>
        <p className="mt-1 font-bold">
          {potionsLeft(progress)} Bình Tim
        </p>
        {SEASONS.map((monsters, season) => (
        <section key={season} aria-labelledby={`qvt-book-${season}`} data-testid={`qvt-book-${season + 1}`}>
        <h2 id={`qvt-book-${season}`} className="mt-5 text-2xl font-extrabold">
          Mùa {season + 1} · Đã có {monsters.filter((m) => progress.cards.includes(m.id)).length}/10 Thẻ Quái Vật
        </h2>
        <ul className="mt-4 grid grid-cols-1 gap-3 min-[600px]:grid-cols-2">
          {monsters.map((m) => {
            const has = progress.cards.includes(m.id);
            return (
              <li key={m.id} className="flex gap-3 rounded-3xl border-[3px] border-[#141A33] bg-white p-4">
                {has ? (
                  <>
                    <span aria-hidden="true" className="shrink-0">
                      <Art id={m.id} size={80} />
                    </span>
                    <div>
                      <h3 className="text-xl font-extrabold">{m.name}</h3>
                      <p className="text-sm font-extrabold text-[#4027B8]">
                        Chương {m.chapter} · {m.error}
                      </p>
                      <p className="mt-1">{m.tip}</p>
                    </div>
                  </>
                ) : (
                  <>
                    <span aria-hidden="true" className="flex h-20 w-20 shrink-0 items-center justify-center rounded-2xl bg-[#E2E6EE] text-4xl font-extrabold text-[#5A6380]">
                      ?
                    </span>
                    <div>
                      <h3 className="text-xl font-extrabold">Chương {m.chapter}</h3>
                      <p>Chưa có thẻ. Hạ quái vật ở {m.land} để nhận thẻ.</p>
                    </div>
                  </>
                )}
              </li>
            );
          })}
        </ul>
        </section>
        ))}
      </div>
    </main>
  );
}

function Hearts({ n }: { n: number }) {
  return (
    <span className="flex items-center gap-1 rounded-2xl border-2 border-[#141A33] bg-white px-2 py-1">
      <span aria-hidden="true" className="text-xl leading-none">
        {Array.from({ length: HEARTS }, (_, i) => (
          <span key={i} className={i < n ? 'text-[#E5484D]' : 'text-[#C9D2E3]'}>
            ♥
          </span>
        ))}
      </span>
      <span className="text-sm font-extrabold">
        Tim: {n}/{HEARTS}
      </span>
    </span>
  );
}

function HpBar({ m, hp, max }: { m: Monster; hp: number; max: number }) {
  return (
    <span className="flex items-center gap-2 rounded-2xl border-2 border-[#141A33] bg-white px-2 py-1">
      <span className="text-sm font-extrabold">
        Máu {m.short}: {hp}/{max}
      </span>
      <span aria-hidden="true" className="flex gap-[2px]">
        {Array.from({ length: max }, (_, i) => (
          <span key={i} className={`h-4 ${max > 5 ? 'w-2' : 'w-4'} rounded-sm border border-[#141A33] ${i < hp ? 'bg-[#30A46C]' : 'bg-[#E2E6EE]'}`} />
        ))}
      </span>
    </span>
  );
}

function Word({ right, wrong }: { right: string; wrong: string }) {
  return (
    <>
      {diffParts(right, wrong).map((p, i) =>
        p.diff ? (
          <mark key={i} className="rounded bg-[#FFE1E1] px-0.5 text-[#C2252B]">
            {p.text}
          </mark>
        ) : (
          <span key={i}>{p.text}</span>
        ),
      )}
    </>
  );
}

function QuestionView({
  q,
  options,
  disabled,
  removed,
  feedback,
  onPick,
}: {
  q: Question;
  options: string[];
  disabled: boolean;
  removed: string | null;
  feedback: Feedback | null;
  onPick: (o: string) => void;
}) {
  if (isTiles(q)) return <TilesView key={q.id} q={q} options={options} disabled={disabled} removed={removed} feedback={feedback} onPick={onPick} />;
  const right = correctFor(q);
  const optClass = (o: string) => {
    const base = 'min-h-[68px] rounded-2xl border-[3px] border-[#141A33] px-3 text-[28px] font-extrabold leading-tight shadow-[0_5px_0_#4027B8] active:translate-y-1';
    if (feedback && o === right) return `${base} bg-[#D5F5E3]`;
    if (feedback && o === feedback.chosen) return `${base} bg-[#FFE1E1]`;
    if (removed === o) return `${base} bg-[#E2E6EE] text-[#5A6380] line-through`;
    return `${base} bg-white`;
  };
  if (q.type === 'find') {
    return (
      <>
        <p className="text-center text-lg font-extrabold text-[#4027B8]">Bấm vào chữ viết sai trong câu</p>
        <div data-testid="qvt-options" className="mt-3 flex flex-wrap justify-center gap-2">
          {wordsOf(q).map((w, i) => {
            const v = stripWord(w);
            return (
              <button key={i} type="button" disabled={disabled} onClick={() => onPick(v)} className={optClass(v)}>
                {w}
              </button>
            );
          })}
        </div>
      </>
    );
  }
  if (q.type === 'sentence') {
    return (
      <>
        <p className="text-center text-lg font-extrabold text-[#4027B8]">Chọn câu viết đúng hoàn toàn</p>
        <div data-testid="qvt-options" className="mt-3 flex flex-col gap-3">
          {options.map((o) => (
            <button key={o} type="button" disabled={disabled || removed === o} onClick={() => onPick(o)} className={optClass(o)}>
              {o}
            </button>
          ))}
        </div>
      </>
    );
  }
  // Câu fill (MHA-23): ô trống nằm trong chữ, trả lời xong thì thấy cả chữ.
  const fill = q.type === 'fill';
  const [s1, s2] = q.text.split(fill ? '_' : '___');
  return (
    <>
      <p className="text-center text-lg font-extrabold text-[#4027B8]">{fill ? 'Điền phần còn thiếu của chữ để tấn công' : 'Chọn chữ viết đúng để tấn công'}</p>
      <p data-testid="qvt-text" className="mt-2 text-center text-2xl font-bold leading-snug">
        {s1}
        <span className={`inline-block border-b-4 ${fill ? 'min-w-6' : 'mx-1 min-w-16'} border-[#4027B8] text-center font-extrabold text-[#4027B8]`}>{feedback ? right : '?'}</span>
        {s2}
      </p>
      <div data-testid="qvt-options" className={`mt-4 grid gap-3 ${options.length === 3 ? 'grid-cols-3' : 'grid-cols-2'} min-[600px]:mx-auto min-[600px]:max-w-lg`}>
        {options.map((o) => (
          <button key={o} type="button" disabled={disabled || removed === o} onClick={() => onPick(o)} className={optClass(o)}>
            {o}
          </button>
        ))}
      </div>
    </>
  );
}

// QVT-30: Ghép chữ / Ghép câu. Bé chạm mảnh theo thứ tự, mảnh đã chạm bị khóa; đủ số mảnh thì tự chấm.
function TilesView({ q, options, disabled, removed, feedback, onPick }: { q: BuildQ | OrderQ; options: string[]; disabled: boolean; removed: string | null; feedback: Feedback | null; onPick: (o: string) => void }) {
  const [picked, setPicked] = useState<number[]>([]);
  const need = tilesOf(q).length;
  const tap = (i: number) => {
    if (disabled || picked.includes(i)) return;
    const next = [...picked, i];
    setPicked(next);
    if (next.length === need) onPick(joinTiles(q, next.map((k) => options[k])));
  };
  const shown = feedback ? (feedback.outcome.correct ? q.answer : feedback.chosen) : joinTiles(q, picked.map((k) => options[k]));
  const tile = 'min-h-[60px] min-w-[60px] rounded-2xl border-[3px] border-[#141A33] px-3 text-[28px] font-extrabold leading-tight shadow-[0_5px_0_#4027B8] active:translate-y-1 disabled:shadow-none';
  const parts = q.type === 'build' ? q.text.split('___') : null;
  return (
    <>
      <p className="text-center text-lg font-extrabold text-[#4027B8]">{q.type === 'build' ? 'Ghép các mảnh thành chữ đúng' : 'Ghép các từ thành câu đúng chính tả'}</p>
      {parts && (
        <p className="mt-2 text-center text-2xl font-bold leading-snug">
          {parts[0]}
          <span className="mx-1 inline-block min-w-16 border-b-4 border-[#4027B8] text-center font-extrabold text-[#4027B8]">{feedback ? q.answer : '?'}</span>
          {parts[1]}
        </p>
      )}
      <p
        data-testid="qvt-build"
        aria-label={q.type === 'build' ? 'Chữ đang ghép' : 'Câu đang ghép'}
        className={`mx-auto mt-3 flex min-h-[64px] w-full max-w-lg items-center justify-center rounded-2xl border-[3px] border-dashed px-3 text-center text-[28px] font-extrabold ${feedback ? (feedback.outcome.correct ? 'border-[#1F7A47] bg-[#D5F5E3]' : 'border-[#C2252B] bg-[#FFE1E1]') : 'border-[#4027B8] bg-[#F3F0FF]'}`}
      >
        {shown || <span className="text-lg font-bold text-[#5A6380]">Chạm mảnh bên dưới</span>}
      </p>
      <div data-testid="qvt-options" className="mt-3 flex flex-wrap justify-center gap-2">
        {options.map((o, i) => {
          const used = picked.includes(i);
          const off = removed === o;
          return (
            <button key={`${o}-${i}`} type="button" disabled={disabled || used || off} onClick={() => tap(i)} className={`${tile} ${off ? 'bg-[#E2E6EE] text-[#5A6380] line-through' : used ? 'bg-[#E2E6EE] text-[#5A6380]' : 'bg-white'}`}>
              {o}
            </button>
          );
        })}
      </div>
      {!feedback && (
        <div className="mt-2 flex justify-center">
          <button type="button" disabled={picked.length === 0} onClick={() => setPicked(picked.slice(0, -1))} className="min-h-12 rounded-2xl border-2 border-[#141A33] bg-white px-4 font-extrabold text-[#4027B8] disabled:text-[#5A6380]">
            Xóa mảnh cuối
          </button>
        </div>
      )}
    </>
  );
}

// Lựa chọn đúng để tô màu: câu "tìm từ sai" là chữ sai cần bấm.
const correctFor = (q: Question) => (q.type === 'find' ? q.wrong : q.answer);

function BattleScreen({
  battle,
  profileId,
  progress,
  feedback,
  fx,
  onPick,
  onNext,
  onLens,
  onPotion,
  onMap,
}: {
  battle: Battle;
  profileId: string;
  progress: Progress;
  feedback: Feedback | null;
  fx: number;
  onPick: (o: string) => void;
  onNext: () => void;
  onLens: () => void;
  onPotion: () => void;
  onMap: () => void;
}) {
  const m = monsterById(battle.monster) as Monster;
  const qid = feedback?.qid ?? battle.current;
  const q = questionById(qid);
  const options = feedback?.options ?? battle.options;
  const hero = progress.hero ?? { name: DEFAULT_NAME, scarf: SCARVES[0] };
  const ok = feedback?.outcome.correct;
  const monsterAnim = feedback ? (ok ? 'qvt-hit' : 'qvt-dance') : 'qvt-idle';
  const heroAnim = feedback ? (ok ? 'qvt-dance' : feedback.outcome.shieldUsed ? '' : 'qvt-hit') : '';
  const bigFx = feedback ? (ok ? (feedback.outcome.combo ? 'Đòn Bút Thần!' : battle.streak % 2 ? 'Bụp!' : 'Cốp!') : feedback.outcome.shieldUsed ? 'Khiên Chữ!' : 'Boing!') : null;
  const sparrow = feedback ? feedback.line : m.taunt;
  // Trả lời sai: lời giải thích đẩy nút xuống, cuộn vừa đủ để thấy nút "Câu tiếp" (GDN-12).
  const nextBox = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (feedback) nextBox.current?.scrollIntoView({ block: 'nearest' });
  }, [feedback]);
  return (
    <main className="qvt min-h-dvh bg-[#FFD8BF]">
      <div className="mx-auto flex max-w-5xl flex-col gap-2 px-3 pb-6 pt-3 wide:max-w-6xl short:pt-1 short:pb-2">
        <div className="flex flex-col gap-2 wide:flex-row wide:flex-wrap wide:items-center wide:justify-between short:gap-1">
        <div className="flex items-center justify-between gap-2 wide:gap-4">
          <button type="button" onClick={onMap} className="min-h-12 shrink-0 whitespace-nowrap rounded-2xl border-2 border-[#141A33] bg-white px-3 font-extrabold text-[#4027B8]">
            ← Bản đồ
          </button>
          <h1 className="text-center text-lg font-extrabold text-[#7A2E0E]">
            Chương {m.chapter} · {m.land}
          </h1>
          <SoundButton music="map" label="Tắt tiếng" className="border-[#141A33] bg-white aria-pressed:bg-[#FFE6A3]" />
        </div>
        <div className="flex flex-wrap justify-between gap-2">
          <Hearts n={battle.hearts} />
          <HpBar m={m} hp={battle.hp} max={battle.maxHp} />
        </div>
        </div>

        <Split>
        <Left>
        <div data-testid="qvt-scene" className="qvt-scene relative h-[300px] overflow-hidden rounded-3xl border-[3px] border-[#141A33] bg-[#FFD8BF] min-[600px]:h-[260px] low:h-[230px]">
          <div aria-hidden="true" className="absolute inset-x-0 bottom-0 h-[38%] bg-[#C9805A]" />
          <div aria-hidden="true" className="qvt-burst absolute -right-10 -top-10 h-[300px] w-[300px] rounded-full" />
          <div className={`qvt-foe absolute right-2 top-2 min-[600px]:right-[22%] wide:right-3 ${monsterAnim}`} key={`m${fx}`}>
            <Art id={m.id} size={170} />
          </div>
          <div className={`qvt-hero absolute bottom-2 left-2 min-[600px]:left-[22%] wide:left-3 ${heroAnim}`} key={`h${fx}`}>
            <Hero size={150} scarf={hero.scarf} label={`Dũng sĩ ${hero.name}`} />
            {feedback && !ok && !feedback.outcome.shieldUsed && (
              <span aria-hidden="true" className="absolute left-12 top-10 rotate-[-12deg] rounded bg-[#FFF3A8] px-1 text-sm font-extrabold shadow">
                {feedback.chosen}
              </span>
            )}
          </div>
          <div className="absolute left-2 top-2 flex items-center gap-1">
            <Sparrow size={56} label="Chim Sẻ Dấu" />
            {battle.streak >= 3 && !feedback?.outcome.shieldUsed && (
              <span className="qvt-pop rounded-full border-2 border-[#141A33] bg-[#4027B8] px-3 py-1 text-lg font-extrabold text-white">Combo x{battle.streak}!</span>
            )}
            {battle.shield && <span className="rounded-full border-2 border-[#141A33] bg-[#FFE6A3] px-2 py-1 text-sm font-extrabold">Khiên Chữ</span>}
          </div>
          {bigFx && (
            <span key={`f${fx}`} className="qvt-pop absolute left-1/2 top-1/3 -translate-x-1/2 rounded-2xl border-[3px] border-[#141A33] bg-white px-3 py-1 text-3xl font-extrabold text-[#C2252B]" aria-hidden="true">
              {bigFx}
            </span>
          )}
          {feedback && (
            <span className="absolute bottom-2 right-2 max-w-[60%] rounded-xl bg-white/90 px-2 py-1 text-right text-sm font-bold">
              {ok ? m.hit : feedback.outcome.shieldUsed ? 'Khiên Chữ chặn được chữ sai!' : m.miss}
            </span>
          )}
        </div>

        <p className="rounded-2xl border-[3px] border-[#141A33] bg-white px-3 py-2 font-bold">
          <b>Sẻ Dấu:</b> {sparrow}
        </p>
        </Left>
        <Right>

        <section data-testid="qvt-question" data-qid={qid} className="rounded-3xl border-[3px] border-[#141A33] bg-white p-4 shadow-[0_6px_0_#141A33]">
          <QuestionView key={`${qid}:${battle.turn}`} q={q} options={options} disabled={!!feedback} removed={feedback ? null : battle.removed} feedback={feedback} onPick={onPick} />
          <div aria-live="polite" className="mt-3 text-center">
            {feedback &&
              (ok ? (
                <p className="text-2xl font-extrabold text-[#1F7A47]">Chính xác!</p>
              ) : (
                <div>
                  <p className="text-2xl font-extrabold text-[#C2252B]">{feedback.outcome.shieldUsed ? 'Khiên Chữ đỡ giúp rồi!' : 'Suýt nữa thôi!'}</p>
                  <p className="mt-1 text-xl font-bold">
                    Viết đúng là:{' '}
                    <span className={`${q.type === 'sentence' || q.type === 'order' ? 'text-2xl' : 'text-3xl'} font-extrabold text-[#1F7A47]`}>
                      {q.type === 'find' ? <Word right={q.answer} wrong={q.wrong} /> : q.type === 'pick' || q.type === 'build' ? <Word right={q.answer} wrong={feedback.chosen} /> : rightSpelling(q)}
                    </span>
                  </p>
                  <p className="mt-1">{q.why}</p>
                </div>
              ))}
          </div>
          {feedback?.chest && (
            <div className="mt-3">
              <Chest show keyId={`${battle.seed}:${fx}`} profileId={profileId} lang="vi" />
            </div>
          )}
          {feedback && (!ok || feedback.chest) && (
            <div ref={nextBox} className="scroll-my-2 pt-3">
              <Btn onClick={onNext} className="w-full">
                Câu tiếp
              </Btn>
            </div>
          )}
        </section>

        {!feedback && (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={!canUseLens(battle)}
              onClick={onLens}
              className="min-h-12 flex-1 rounded-2xl border-2 border-[#141A33] bg-white px-3 font-extrabold text-[#4027B8] disabled:text-[#5A6380]"
            >
              Kính Lúp {battle.lensUsed ? '(đã dùng)' : '(1 lần)'}
            </button>
            {potionsLeft(progress) > 0 && (
              <button
                type="button"
                disabled={battle.hearts >= HEARTS}
                onClick={onPotion}
                className="min-h-12 flex-1 rounded-2xl border-2 border-[#141A33] bg-white px-3 font-extrabold text-[#C2252B] disabled:text-[#5A6380]"
              >
                Bình Tim ({potionsLeft(progress)})
              </button>
            )}
          </div>
        )}
        </Right>
        </Split>
      </div>
    </main>
  );
}

function WinScreen({ m, info, hero, onNext, onAgain }: { m: Monster; info: WinInfo; hero: { name: string; scarf: string }; onNext: () => void; onAgain: () => void }) {
  // Cú bấm đúp "Câu tiếp" rơi vào nút ở đây thì bỏ qua, để bé kịp thấy phần thưởng (SLP-08).
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const id = window.setTimeout(() => setReady(true), 300);
    return () => window.clearTimeout(id);
  }, []);
  return (
    <main className="qvt relative min-h-dvh overflow-hidden bg-[#FFF3D6]">
      <div aria-hidden="true" className="qvt-burst absolute left-1/2 top-20 h-[700px] w-[700px] -translate-x-1/2 rounded-full" />
      <div className="relative mx-auto flex max-w-4xl flex-col gap-4 px-4 py-6 min-[600px]:grid min-[600px]:grid-cols-2">
        <div className="flex flex-col items-center gap-2">
          <Stars n={info.stars} size="text-5xl" />
          <h1 className="text-5xl font-extrabold text-[#4027B8]">Chiến thắng!</h1>
          <p className="font-extrabold">
            {hero.name} đã hạ {m.name}
          </p>
          <div className="flex items-end gap-2">
            <span className="qvt-dance">
              <Hero size={150} scarf={hero.scarf} label={`Dũng sĩ ${hero.name}`} />
            </span>
            <span className="rotate-3 rounded-2xl border-[3px] border-[#141A33] bg-white p-2">
              <Art id={m.id} size={120} />
            </span>
          </div>
          <p className="rounded-2xl border-[3px] border-[#FF8A3D] bg-white px-3 py-2 font-bold">
            {m.short}: &ldquo;{m.lose} Ta chỉ đùa thôi mà!&rdquo;
          </p>
        </div>
        <div className="flex flex-col gap-3">
          <section className="rounded-3xl border-[3px] border-[#141A33] bg-white p-4">
            <h2 className="text-2xl font-extrabold text-[#4027B8]">Phần thưởng</h2>
            <div className="mt-2 rounded-2xl border-2 border-dashed border-[#FF8A3D] bg-[#FFF1E6] p-3">
              <p className="font-extrabold">
                Thẻ Quái Vật: {m.name}
                {info.newCard ? ' (thẻ mới!)' : ''}
              </p>
              <p>{m.tip}</p>
            </div>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <p className="rounded-2xl bg-[#FFF3D6] p-2 text-center">
                <b className="block text-2xl text-[#7A4B00]">+{info.coins} xu</b>
              </p>
              <p className="rounded-2xl bg-[#FFE1E1] p-2 text-center">
                <b className="block text-xl text-[#C2252B]">{info.potion ? 'Bình Tim' : 'Bình Tim'}</b>
                <span className="text-sm">{info.potion ? 'Thêm 1 tim trận sau' : 'Thắng 3 sao để nhận nhé'}</span>
              </p>
            </div>
            <p className="mt-2 text-sm font-bold">
              Đúng {info.correct}/{info.answered} câu · Combo dài nhất: {info.best}
            </p>
          </section>
          <Btn disabled={!ready} onClick={onNext}>Đi tiếp</Btn>
          <Btn kind="ghost" disabled={!ready} onClick={onAgain}>
            Chơi lại
          </Btn>
        </div>
      </div>
    </main>
  );
}

function RestScreen({ battle, hero, onGo }: { battle: Battle; hero: { name: string; scarf: string }; onGo: () => void }) {
  // Mỗi câu chỉ ôn một lần (lần trượt gần nhất).
  const seen = new Map<string, string>();
  for (const x of battle.missed) seen.set(x.id, x.chosen);
  const list = [...seen.entries()].slice(-5);
  return (
    <main className="qvt min-h-dvh bg-[#DCE6FF]">
      <div className="mx-auto flex max-w-3xl flex-col gap-3 px-4 py-6">
        <h1 className="text-4xl font-extrabold leading-tight text-[#4027B8]">Dũng sĩ mệt rồi, nghỉ chút nhé!</h1>
        <p className="font-bold">Sẻ Dấu ôn lại các chữ vừa trượt.</p>
        <div className="flex items-center justify-center gap-4">
          <span className="relative">
            <span className="qvt-sleep inline-block">
              <Hero size={130} scarf={hero.scarf} label={`Dũng sĩ ${hero.name} đang ngủ`} />
            </span>
            <span aria-hidden="true" className="qvt-idle absolute -top-2 right-0 text-3xl font-extrabold text-[#4027B8]">
              z
            </span>
          </span>
          <Sparrow size={90} label="Chim Sẻ Dấu" />
        </div>
        <ul className="flex flex-col gap-2">
          {list.map(([id, chosen]) => {
            const q = questionById(id);
            const right = rightSpelling(q);
            const shown = q.type === 'find' ? q.wrong : q.type === 'fill' ? q.full.replace(q.answer, chosen) : chosen;
            return (
              <li key={id} className="flex gap-3 rounded-2xl border-[3px] border-[#141A33] bg-white p-3">
                <div className="min-w-24">
                  <p className="text-3xl font-extrabold text-[#1F7A47]">{q.type === 'sentence' || q.type === 'order' ? 'Câu đúng' : right}</p>
                  {q.type !== 'sentence' && q.type !== 'order' && (
                    <p className="font-bold text-[#C2252B] line-through">
                      <span className="sr-only">bé đã chọn </span>
                      {shown}
                    </p>
                  )}
                </div>
                <p>
                  {(q.type === 'sentence' || q.type === 'order') && <b className="block">{right}</b>}
                  {q.why}
                </p>
              </li>
            );
          })}
        </ul>
        <p className="rounded-2xl bg-white p-3">
          <b>Yên tâm:</b> quái vật vẫn giữ số máu đã mất. Bé được hồi đủ {HEARTS} tim.
        </p>
        <Btn onClick={onGo} className="text-3xl">
          Chiến tiếp
        </Btn>
      </div>
    </main>
  );
}

// ---------- Điều phối ----------

export default function SpellingMonsters() {
  const [me, setMe] = useState<Profile | null>(null);
  const [view, setView] = useState<View>('loading');
  const [progress, setProgress] = useState<Progress>(emptyProgress());
  const [battle, setBattle] = useState<Battle | null>(null);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [fx, setFx] = useState(0);
  const [win, setWin] = useState<WinInfo | null>(null);
  const progressRef = useRef(progress);
  progressRef.current = progress;
  const meRef = useRef<Profile | null>(null);
  meRef.current = me;

  const queue = useMemo(() => (me && typeof window !== 'undefined' ? createQueue<Record<string, unknown>>(storage(), `kl_queue_${me.id}`, true) : null), [me]);
  const flush = useCallback(() => {
    void queue?.flush(async (batch) => {
      const r = await api.attempts(batch, me?.id);
      // 400: dữ liệu hỏng, bỏ để hàng đợi không kẹt mãi; lỗi khác thì giữ lại gửi sau.
      return r.ok || r.status === 400;
    });
  }, [queue, me]);
  useEffect(() => {
    if (!queue) return;
    flush();
    const online = () => flush();
    window.addEventListener('online', online);
    return () => window.removeEventListener('online', online);
  }, [queue, flush]);
  const shownAt = useRef(Date.now());

  // QVT-27: lưu ở máy rồi gửi lên máy chủ; máy chủ gộp và trả bản cuối (mạng lỗi thì giữ bản trên máy).
  // Tab khác (Daily cộng xu) có thể vừa ghi: gộp với bản trên máy trước (SLP-10).
  const fresh = useCallback(() => (meRef.current ? mergeProgress(progressRef.current, loadProgress(storage(), meRef.current.id)) : progressRef.current), []);
  const save = useCallback((next: Progress) => {
    const who = meRef.current;
    const p = who ? mergeProgress(next, loadProgress(storage(), who.id)) : next;
    progressRef.current = p;
    setProgress(p);
    if (!who) return;
    saveProgress(storage(), who.id, p);
    void api.spellingPut(p, who.id).catch(() => null);
  }, []);

  const fight = useCallback((monster: string, seed = randomSeed()) => {
    setFeedback(null);
    setWin(null);
    setBattle(newBattle(monster, seed, monster === BOSS ? progressRef.current.missed : []));
    shownAt.current = Date.now();
    setView('battle');
  }, []);

  useLayoutEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const monster = q.get('monster');
    const s = Number(q.get('seed'));
    const seed = Number.isInteger(s) && s > 0 ? s : randomSeed();
    (async () => {
      const r = await api.me().catch(() => null);
      if (!r?.ok || !r.data) return setView('signin');
      const profile = r.data as unknown as Profile;
      meRef.current = profile;
      setMe(profile);
      const local = loadProgress(storage(), profile.id);
      // QVT-27: gộp bản trên máy chủ với bản trên máy; máy chủ lỗi thì dùng bản trên máy.
      const r2 = await api.spellingGet().catch(() => null);
      const server = r2?.ok && r2.data?.progress ? cleanProgress(r2.data.progress) : null;
      const merged = server ? mergeProgress(server, local) : local;
      // MHA-21: xu Daily Challenge còn chờ, chỉ cộng khi đã đọc được bản trên máy chủ.
      const p = r2?.ok ? collectCoins(storage(), profile.id, merged) : merged;
      progressRef.current = p;
      setProgress(p);
      saveProgress(storage(), profile.id, p);
      if (r2?.ok && JSON.stringify(p) !== JSON.stringify(server)) void api.spellingPut(p, profile.id).catch(() => null);
      if (isMonster(monster)) return fight(monster, seed);
      setView(p.hero ? 'map' : 'start');
    })();
  }, [fight]);

  // Chọn đúng: câu tiếp tự hiện sau ~1 giây (trừ khi có rương: bé mở rương rồi bấm "Câu tiếp", QVT-23).
  useEffect(() => {
    if (!feedback?.outcome.correct || feedback.chest) return;
    const id = window.setTimeout(() => next(), NEXT_MS);
    return () => window.clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [feedback]);

  function next() {
    setFeedback(null);
    shownAt.current = Date.now();
    if (!battle) return;
    if (battle.status === 'won') {
      setView('win');
      playSound('fanfare');
    } else if (battle.status === 'rest') {
      setView('rest');
    }
  }

  function pick(choice: string) {
    if (!battle || feedback || battle.status !== 'play') return;
    const qid = battle.current;
    const options = battle.options;
    const r = answer(battle, choice);
    const q = questionById(qid);
    // QVT-27: ghi kết quả câu này vào hàng đợi; gửi khi thắng, khi nghỉ, hoặc đủ 10 câu.
    if (queue) {
      queue.add([toAttempt(battle, choice, r.outcome.correct, Date.now() - shownAt.current)]);
      if (r.battle.status !== 'play' || queue.size() >= FLUSH_EVERY) flush();
    }
    // Quái hết máu là ghi thắng ngay: bé rời trang lúc rương còn mở vẫn có sao và xu (SLP-07). Màn thắng hiện sau, ở next().
    if (r.battle.status === 'won') {
      const { heartsLost, monster, missed, correct, answered, bestStreak } = r.battle;
      const stars = starsFor(heartsLost);
      const { progress: p, reward } = recordWin(fresh(), monster, stars, missed.map((x) => x.id));
      save(p);
      setWin({ stars, coins: reward.coins, newCard: reward.newCard, potion: reward.potion, correct, answered, best: bestStreak });
    }
    const chest = r.outcome.correct && earnsChest('spelling', 1, r.battle.streak);
    const line = r.outcome.correct
      ? r.outcome.combo
        ? 'Ngầu! Combo x3, Đòn Bút Thần!'
        : r.outcome.shieldGained
          ? 'Đúng 5 câu liền! Nhận Khiên Chữ!'
          : PRAISE[r.battle.turn % PRAISE.length]
      : q.why;
    // Đúng: tiếng báo đúng rồi đòn trúng quái; sai: quái đánh trúng hoặc Khiên Chữ đỡ (SND-09).
    if (r.outcome.correct) {
      playSound('correct');
      playSound(r.outcome.combo ? 'boom' : 'bump', 200);
    } else playSound(r.outcome.shieldUsed ? 'block' : 'hurt');
    setBattle(r.battle);
    setFx((n) => n + 1);
    setFeedback({ qid, options, chosen: choice, outcome: r.outcome, line, chest });
  }

  if (view === 'loading') return <main className="qvt min-h-dvh bg-[#DCEBFF]" aria-busy="true" />;
  if (view === 'signin')
    return (
      <main lang="vi" className="qvt flex min-h-dvh flex-col items-center justify-center gap-4 bg-[#DCEBFF] p-6 text-center">
        <h1 className="text-4xl font-extrabold text-[#4027B8]">Quái Vật Tiếng Việt</h1>
        <p className="text-xl font-bold">Hãy chọn người chơi trước.</p>
        <a href="/" className="rounded-2xl border-[3px] border-[#141A33] bg-[#4027B8] px-5 py-3 text-xl font-extrabold text-white">
          Về sảnh Kids Lab
        </a>
      </main>
    );

  const hero = progress.hero ?? { name: DEFAULT_NAME, scarf: SCARVES[0] };
  let screen: ReactNode = null;
  if (view === 'start')
    screen = (
      <StartScreen
        initial={progress.hero}
        onPlay={(name, scarf) => {
          const p = setHero(progress, name, scarf);
          save(p);
          setView(p.story ? 'map' : 'story');
        }}
      />
    );
  else if (view === 'story')
    screen = (
      <StoryScreen
        name={hero.name}
        scarf={hero.scarf}
        onDone={() => {
          save({ ...progressRef.current, story: true });
          setView('map');
        }}
      />
    );
  else if (view === 'map') screen = <MapScreen progress={progress} onFight={(m) => fight(m.id)} onBook={() => setView('book')} />;
  else if (view === 'book') screen = <BookScreen progress={progress} onBack={() => setView('map')} />;
  else if (view === 'battle' && battle)
    screen = (
      <BattleScreen
        battle={battle}
        profileId={me?.id ?? ''}
        progress={progress}
        feedback={feedback}
        fx={fx}
        onPick={pick}
        onNext={next}
        onLens={() => setBattle(lensOn(battle))}
        onPotion={() => {
          if (potionsLeft(progress) <= 0 || battle.hearts >= HEARTS) return;
          setBattle(drinkPotion(battle));
          save(spendPotion(progress));
        }}
        onMap={() => setView('map')}
      />
    );
  else if (view === 'win' && battle && win)
    screen = <WinScreen m={monsterById(battle.monster) as Monster} info={win} hero={hero} onNext={() => setView('map')} onAgain={() => fight(battle.monster)} />;
  else if (view === 'rest' && battle)
    screen = (
      <RestScreen
        battle={battle}
        hero={hero}
        onGo={() => {
          setBattle(rest(battle));
          setView('battle');
        }}
      />
    );
  return <div lang="vi">{screen}</div>;
}

