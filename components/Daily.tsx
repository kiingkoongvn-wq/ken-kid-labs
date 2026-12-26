'use client';
// Daily Challenge (DLY-13..19): 5 câu giống nhau cho mọi bé trong ngày (2 toán, 2 khoa học, 1 dãy số), chơi một lần mỗi ngày.
// Kết quả vào hàng đợi rồi gửi /api/attempts một lần sau câu 5. Chuỗi ngày và kết quả hôm nay lưu trong localStorage và đồng bộ với máy chủ (saveSync.ts).
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api, type Profile } from './api.ts';
import { enter } from './saveSync.ts';
import { Keypad, AnswerInput, DeleteButton, useKeyboard, applyKey, type KeyName } from './Keypad.tsx';
import ScienceChoices from './ScienceChoices.tsx';
import Companion from './Companion.tsx';
import Celebration from './Celebration.tsx';
import BoostBurst, { useBoost } from './Boost.tsx';
import Chest from './Chest.tsx';
import { earnsChest } from '@/lib/game/stickers.ts';
import { isHard } from '@/lib/game/boost.ts';
import { companionFor, pickLine } from '@/lib/game/companions.ts';
import { createQueue } from '@/lib/game/queue.ts';
import { dailyKey, buildDaily, canPlay, streakAfter, finishDaily, loadDaily, saveDaily, toAttempts, buildBoss, bossAttempt, dailyCoins, type DailyAnswer, type DailyQuestion, type DailyRecord } from '@/lib/game/daily.ts';
import { giveCoins, settleCoins } from './dailyCoins.ts';
import { fmt } from '@/lib/game/templates.ts';

type Attempt = Record<string, unknown>;
type Fb = { ok: boolean; reveal?: string; note?: string; pick?: number };
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;

// ?date=YYYY-MM-DD thay cho ngày hôm nay (DLY-17); không hợp lệ thì dùng hôm nay.
function pickDate(): string {
  const d = new URLSearchParams(window.location.search).get('date');
  if (d) {
    try {
      buildDaily(d);
      return d;
    } catch {
      // ngày không hợp lệ: dùng hôm nay
    }
  }
  return dailyKey();
}

export default function Daily() {
  const [me, setMe] = useState<Profile | null>(null);
  const [view, setView] = useState<'loading' | 'signin' | 'intro' | 'play' | 'result'>('loading');
  const [today, setToday] = useState('');
  const [record, setRecord] = useState<DailyRecord | null>(null);
  const [deck, setDeck] = useState<DailyQuestion[]>([]);
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<DailyAnswer[]>([]);
  const [fb, setFb] = useState<Fb | null>(null);
  const [typed, setTyped] = useState('');
  const shownAt = useRef(Date.now());
  const nextRef = useRef<HTMLButtonElement>(null);

  const queue = useMemo(() => (me && typeof window !== 'undefined' ? createQueue<Attempt>(window.localStorage, `kl_queue_${me.id}`, true) : null), [me]);
  const flush = useCallback(() => {
    queue?.flush(async (batch) => {
      const r = await api.attempts(batch, me?.id);
      // 400: dữ liệu hỏng, bỏ để hàng đợi không kẹt mãi; lỗi khác thì giữ lại gửi sau.
      return r.ok || r.status === 400;
    });
  }, [queue, me]);

  useEffect(() => {
    (async () => {
      const r = await enter().catch(() => null);
      if (!r?.ok || !r.data) return setView('signin');
      const profile = r.data as unknown as Profile;
      setMe(profile);
      settleCoins(profile.id); // xu còn chờ từ lần trước
      const day = pickDate();
      const rec = loadDaily(window.localStorage, profile.id);
      setToday(day);
      setRecord(rec);
      setView(canPlay(rec, day) ? 'intro' : 'result'); // đã chơi hôm nay: hiện ngay kết quả đã lưu (DLY-16)
    })();
  }, []);

  useEffect(() => {
    if (!queue) return;
    flush();
    const online = () => flush();
    window.addEventListener('online', online);
    return () => window.removeEventListener('online', online);
  }, [queue, flush]);

  // Sau khi trả lời, nút Next/Finish nhận focus (DLY-14).
  useEffect(() => {
    if (fb) nextRef.current?.focus();
  }, [fb]);

  const q = deck[index];
  const numeric = view === 'play' && !!q && q.type !== 'science' && !fb;

  const record5 = (given: string, correct: boolean, reveal?: Fb['reveal'], note?: string, pick?: number) => {
    const a: DailyAnswer = { given, correct, time_ms: Date.now() - shownAt.current };
    const all = [...answers, a];
    setAnswers(all);
    setFb({ ok: correct, reveal, note, pick });
    // Xong câu 5: gửi 5 kết quả một lần và lưu chuỗi ngày (DLY-15, DLY-18).
    const res = finishDaily(all);
    if (res && me) {
      queue?.add(toAttempts(deck, all));
      flush();
      const s = streakAfter(record, today);
      const rec: DailyRecord = { ...s, correct: res.correct, stars: res.stars };
      saveDaily(window.localStorage, me.id, rec);
      setRecord(rec);
      // Xu của ngày (MHA-21): chỉ cộng ở đây, ngay khi xong câu 5, nên mở lại trang không cộng lần nữa.
      if (res.correct > 0) giveCoins(me.id, dailyCoins(res.correct));
    }
  };

  const onBoss = (correct: boolean, attempt: Attempt) => {
    if (!me || !record) return;
    queue?.add([attempt]);
    flush();
    if (correct && record.correct > 0) giveCoins(me.id, dailyCoins(record.correct));
  };

  const submit = () => {
    if (!q || fb || q.type === 'science' || !/^-?\d+$/.test(typed)) return;
    const ok = Number(typed) === q.answer;
    record5(typed, ok, ok ? undefined : fmt(q.answer), q.type === 'logic' ? q.explain : undefined);
  };

  const onKey = (k: KeyName | 'Backspace' | 'Enter') => {
    if (k === 'Enter') return submit();
    if (k === '/') return;
    setTyped((v) => applyKey(v, k));
  };
  useKeyboard(onKey, numeric);

  const onNext = () => {
    if (index >= 4) return setView('result');
    setIndex(index + 1);
    setFb(null);
    setTyped('');
    shownAt.current = Date.now();
  };

  const begin = () => {
    setDeck(buildDaily(today));
    setIndex(0);
    setAnswers([]);
    setFb(null);
    setTyped('');
    shownAt.current = Date.now();
    setView('play');
  };

  // Hiệu ứng động viên (BST-09..13): Daily không có câu khó, chỉ có comeback và chuỗi đúng.
  const boost = useBoost(String(index), view === 'play' && fb ? fb.ok : null, isHard('daily', index));

  if (view === 'loading') return <Shell><p className="text-lilac">Loading…</p></Shell>;
  if (view === 'signin')
    return (
      <Shell>
        <h1 className="text-3xl font-extrabold">Daily Challenge</h1>
        <p className="text-lilac">Please choose your player first.</p>
        <a href="/" className="mt-4 inline-block self-start rounded-full bg-sun px-6 py-3 text-xl font-extrabold text-night">
          Go to start
        </a>
      </Shell>
    );
  if (view === 'intro')
    return (
      <Shell>
        <h1 className="text-3xl font-extrabold">
          Daily Challenge <span className="ja block text-lg text-sun">今日のチャレンジ</span>
        </h1>
        <p className="text-lg text-lilac">5 questions</p>
        <p className="text-lilac">Math, science and a number pattern. Everyone gets the same questions today. One try per day!</p>
        <button type="button" onClick={begin} className="h-14 rounded-full bg-sun text-xl font-extrabold text-night shadow-[0_4px_0_#c99a00]">
          Start
        </button>
      </Shell>
    );
  if (view === 'result' && record) {
    return (
      <Shell>
        {/* Chỉ chúc mừng khi vừa chơi xong trong lượt này, không phải khi mở lại kết quả đã lưu. */}
        {answers.length === 5 && <Celebration game="daily" profileId={me?.id ?? ''} result={{ correct: record.correct, total: 5, stars: record.stars }} />}
        <ResultCard record={record} />
        {answers.length === 5 && <Boss date={today} coins={dailyCoins(record.correct)} onAnswer={onBoss} />}
        <a href="/" className="inline-block self-start rounded-full bg-sun px-6 py-3 text-xl font-extrabold text-night shadow-[0_4px_0_#c99a00]">
          Back to lobby
        </a>
      </Shell>
    );
  }
  if (!q) return <Shell><p className="text-lilac">Loading…</p></Shell>;

  // Nhân vật: câu start khi chưa trả lời, correct/wrong sau khi trả lời (CMP-09..11).
  const who = companionFor('daily');
  const mood = fb ? (fb.ok ? 'correct' : 'wrong') : 'start';
  return (
    <Shell>
      <p className="font-bold text-lilac">Question {q.n} of 5</p>
      <Companion character={who} stage={boost.stage} expression={fb ? (fb.ok ? 'cheer' : 'thinking') : 'thinking'} line={pickLine(who, mood, index)} />
      <BoostBurst boost={boost.boost} streak={boost.streak} character={who} />
      {q.type === 'science' ? (
        <>
          <p data-testid="daily-question" className="rounded-2xl bg-white p-4 text-xl font-extrabold text-night">
            {q.question}
          </p>
          <ScienceChoices
            choices={q.choices}
            answer={q.answer}
            picked={fb ? fb.pick ?? null : null}
            onPick={(i) => {
              if (fb) return;
              record5(String(i), i === q.answer, undefined, q.explanation, i);
            }}
          />
        </>
      ) : (
        <>
          <p className="text-lg font-bold text-lilac">{q.type === 'logic' ? 'What number comes next?' : 'Work it out:'}</p>
          <p data-testid="daily-question" className={`rounded-2xl bg-white p-4 text-center font-extrabold text-night tabular-nums ${(q.type === 'math' ? q.prompt.length : 20) > 24 ? 'text-xl' : 'text-3xl'}`}>
            {q.type === 'logic' ? `${q.seq.join(', ')}, ?` : q.prompt}
          </p>
          <div className="flex flex-wrap items-center gap-2 rounded-2xl bg-night-2 p-3 text-2xl font-extrabold">
            <span>=</span>
            <AnswerInput label="Answer" value={typed} active={!fb} onSelect={() => {}} width="w-32" />
            <DeleteButton onClick={() => !fb && onKey('Backspace')} />
          </div>
          {!fb && <Keypad onKey={onKey} fraction={false} />}
          {!fb && (
            <button
              type="button"
              disabled={!/^-?\d+$/.test(typed)}
              onClick={submit}
              className="h-14 rounded-full bg-sun text-xl font-extrabold text-night shadow-[0_4px_0_#c99a00] disabled:opacity-50"
            >
              Submit
            </button>
          )}
        </>
      )}

      <div aria-live="polite" className="min-h-12">
        {fb && (
          <div className={`rounded-2xl p-3 text-lg font-bold ${fb.ok ? 'bg-mint/20 text-mint' : 'bg-pink/15 text-pink'}`}>
            <p>{fb.ok ? 'Correct ✓' : 'Not quite ✗'}</p>
            {fb.reveal && <p className="mt-1 text-white">Answer: {fb.reveal}</p>}
            {fb.note && <p className="mt-1 text-white">{fb.note}</p>}
          </div>
        )}
      </div>
      {/* Sửa 12/2026 (STK-13): đúng cả 5 câu liền thì có rương ngay trên nút Next. */}
      <Chest show={!!fb?.ok && earnsChest('daily', 1, boost.streak)} keyId={`daily:${index}`} profileId={me?.id ?? ''} />
      {fb && (
        <button ref={nextRef} type="button" onClick={onNext} className="h-14 rounded-full bg-mint text-xl font-extrabold text-night shadow-[0_4px_0_#1f9e7a]">
          {index >= 4 ? 'Finish' : 'Next'}
        </button>
      )}
    </Shell>
  );
}

// Câu Trùm (MHA-21): mời một lần sau 5 câu; đúng thì số xu của ngày nhân đôi, sai không mất gì.
function Boss({ date, coins, onAnswer }: { date: string; coins: number; onAnswer: (correct: boolean, attempt: Attempt) => void }) {
  const q = useMemo(() => buildBoss(date), [date]);
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<number | null>(null);
  const shownAt = useRef(Date.now());
  const ok = picked === q.answer;
  const note = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (picked !== null) note.current?.scrollIntoView({ block: 'nearest' });
  }, [picked]);
  return (
    <section data-testid="daily-boss" className="flex flex-col gap-3 rounded-3xl border-4 border-sun bg-night-2 p-4">
      <h2 className="text-2xl font-extrabold">
        <span aria-hidden="true">👑 </span>
        <span lang="vi">Câu Trùm</span> <span className="text-base font-bold text-lilac">Boss question</span>
      </h2>
      <p lang="vi" className="text-lg font-bold text-sun">
        {picked === null ? `Hôm nay bé được ${coins} xu.` : ok ? `Bé được ${coins * 2} xu!` : `Bé vẫn giữ ${coins} xu.`}
      </p>
      {!open ? (
        <>
          <p lang="vi">{coins > 0 ? 'Khó hơn một bậc. Trả lời đúng thì xu nhân đôi, sai không mất gì.' : 'Khó hơn một bậc. Thử sức nhé, sai không mất gì.'}</p>
          <button
            type="button"
            lang="vi"
            onClick={() => {
              shownAt.current = Date.now();
              setOpen(true);
            }}
            className="h-14 rounded-full bg-sun text-xl font-extrabold text-night shadow-[0_4px_0_#c99a00]"
          >
            Đấu Trùm
          </button>
        </>
      ) : (
        <>
          <p data-testid="boss-question" className="rounded-2xl bg-white p-4 text-xl font-extrabold text-night">
            {q.question}
          </p>
          <ScienceChoices
            choices={q.choices}
            answer={q.answer}
            picked={picked}
            onPick={(i) => {
              if (picked !== null) return;
              setPicked(i);
              onAnswer(i === q.answer, bossAttempt(q, i, Date.now() - shownAt.current));
            }}
          />
        </>
      )}
      <div ref={note} aria-live="polite" className="scroll-mb-6">
        {picked !== null && (
          <div className={`rounded-2xl bg-night p-3 text-lg font-bold ${ok ? 'text-mint' : 'text-pink'}`}>
            <p>{ok ? 'Correct ✓' : 'Not quite ✗'}</p>
            <p className="mt-1 text-white">{q.explanation}</p>
          </div>
        )}
      </div>
    </section>
  );
}

// Màn kết quả (DLY-15, DLY-16). Có cả ngay sau câu 5, cạnh nút Finish. Các dòng cách nhau bằng khoảng trắng cho trình đọc màn hình.
function ResultCard({ record }: { record: DailyRecord }) {
  return (
    <section data-testid="daily-result" className="flex flex-col gap-2 rounded-3xl bg-night-2 p-4">
      <h1 className="text-2xl font-extrabold">
        Today&apos;s challenge is done! <span className="ja text-sun">よくできました！</span>
      </h1>
      <p className="text-xl font-bold">{record.correct} of 5 correct </p>
      <p className="text-xl font-bold">
        <span aria-hidden="true" className="mr-2 text-sun">
          {'★'.repeat(record.stars)}
          {'☆'.repeat(3 - record.stars)}
        </span>
        <span>{plural(record.stars, 'star')}</span>{' '}
      </p>
      {record.stars === 0 && <p className="text-lg text-lilac">Good effort! Every day you practice, your brain gets stronger. </p>}
      <p className="text-lg font-bold">Streak: {plural(record.streak, 'day')} </p>
      <p className="text-lilac">Best: {plural(record.best, 'day')} </p>
      <p className="mt-1 text-lg font-extrabold text-sun">Come back tomorrow</p>
    </section>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col gap-4 px-5 py-5">
      <a href="/" className="self-start text-lg font-extrabold text-sun">
        ← Kids Lab
      </a>
      {children}
    </main>
  );
}
