'use client';
// Math Dojo 中1 (MTH-04..10, MTH-14, MTH-19): khởi động 百ます → 例題 → 類題 từng bước, chẩn đoán lỗi, 類題 làm lại khi sai,
// kết quả vào hàng đợi trên máy rồi gửi /api/attempts.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api, type Profile } from './api.ts';
import { enter } from './saveSync.ts';
import Shell, { Split, Left, Right } from './GameShell.tsx';
import { Keypad, AnswerInput, DeleteButton, useKeyboard, applyKey, type KeyName } from './Keypad.tsx';
import Warmup from './Warmup.tsx';
import ScienceChoices from './ScienceChoices.tsx';
import HelpCompanion from './HelpCompanion.tsx';
import { useHelps, type Helps } from './useHelps.ts';
import Celebration from './Celebration.tsx';
import BoostBurst, { useBoost } from './Boost.tsx';
import Chest from './Chest.tsx';
import { earnsChest } from '@/lib/game/stickers.ts';
import { isHard } from '@/lib/game/boost.ts';
import { companionFor, pickLine } from '@/lib/game/companions.ts';
import { generate, isTemplate, TEMPLATE_INFO, TIER_NAME, answerText, fmt, linText, tierRange, type Problem, type Template, type Tier } from '@/lib/game/templates.ts';
import { checkValue, checkStep1, checkStep2, checkLinear, linearAnswer, checkRoot, rootAnswer, ERROR_MESSAGES, type Check } from '@/lib/game/answer.ts';
import { planSession, insertRetry, skipItem, warmupNeeded, type PlanItem } from '@/lib/game/plan.ts';
import { mathGrade } from '@/lib/game/kid-levels.ts';
import { tokyoToday } from '@/lib/game/schedule.ts';
import { recordMark, type Mark } from '@/lib/game/tier.ts';
import { createQueue } from '@/lib/game/queue.ts';

// warmup: ngày giờ Nhật bé đã xong hoặc bỏ qua khởi động (MDO-02); chung bản ghi tiến độ, không thêm khóa mới.
type Local = { learned: string[]; tiers: Partial<Record<string, Tier>>; history: Record<string, Mark[]>; warmup?: string };
const localKey = (id: string) => `kl_progress_${id}`;
function loadLocal(id: string): Local {
  try {
    const v = JSON.parse(localStorage.getItem(localKey(id)) || '{}');
    return { learned: Array.isArray(v.learned) ? v.learned : [], tiers: v.tiers && typeof v.tiers === 'object' ? v.tiers : {}, history: v.history && typeof v.history === 'object' ? v.history : {}, warmup: typeof v.warmup === 'string' ? v.warmup : undefined };
  } catch {
    return { learned: [], tiers: {}, history: {} };
  }
}
function saveLocal(id: string, v: Local) {
  try {
    localStorage.setItem(localKey(id), JSON.stringify(v));
  } catch {
    // bộ nhớ bị chặn: bỏ qua
  }
}

// Math Dojo chưa có sao riêng: quy theo tỉ lệ đúng ngay lần đầu (chỉ để chúc mừng, không ghi đi đâu).
const mathStars = (right: number, total: number) => (total < 1 ? 0 : right === total ? 3 : right / total >= 0.8 ? 2 : right / total >= 0.6 ? 1 : 0);

type Field = 'value' | 'coef' | 'rhs' | 'x' | 'lcoef' | 'lconst' | 'rcoef' | 'rad' | 'rconst';
type Attempt = Record<string, unknown>;
type Feedback = Check & { reveal?: string };

export default function MathDojo() {
  const [me, setMe] = useState<Profile | null>(null);
  const [state, setState] = useState<'loading' | 'signin' | 'warmup' | 'lesson' | 'done'>('loading');
  const [items, setItems] = useState<PlanItem[]>([]);
  const [index, setIndex] = useState(0);
  const [seed, setSeed] = useState(1);
  const [score, setScore] = useState({ right: 0, total: 0 });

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
      if (!r?.ok || !r.data) return setState('signin');
      const profile = r.data as unknown as Profile;
      setMe(profile);
      const q = new URLSearchParams(window.location.search);
      const s = Number(q.get('seed'));
      const sd = Number.isInteger(s) && s > 0 ? s : Math.floor(Math.random() * 2 ** 30) + 1;
      const skill = q.get('skill');
      const rv = await api.reviews().catch(() => null);
      const due = Array.isArray(rv?.data?.due) ? (rv!.data!.due as { skill: string }[]).map((d) => d.skill) : [];
      const local = loadLocal(profile.id);
      const grade = mathGrade(profile); // LVL-06
      setSeed(sd);
      setItems(planSession({ due, learned: local.learned, tiers: local.tiers, seed: sd, focus: isTemplate(skill) ? skill : undefined, grade }));
      // 百ます có số âm nên không dành cho level lớp 1–6 (LVL-07).
      setState((grade === null || grade > 6) && warmupNeeded(local.warmup, tokyoToday()) ? 'warmup' : 'lesson');
    })();
  }, []);

  useEffect(() => {
    if (!queue) return;
    flush();
    const online = () => flush();
    window.addEventListener('online', online);
    return () => window.removeEventListener('online', online);
  }, [queue, flush]);

  // Hiệu ứng động viên (BST-09..13): chuỗi đúng giữ qua các bài, nên hook nằm ở đây; ProblemView báo kết quả lên.
  const [judged, setJudged] = useState<{ key: string; ok: boolean | null; hard: boolean }>({ key: '', ok: null, hard: false });
  const boost = useBoost(judged.key, judged.ok, judged.hard);
  const helps = useHelps();
  const [skipUsed, setSkipUsed] = useState(false); // Skip: một lần mỗi lần mở Math Dojo (SKP-05)

  if (state === 'loading') return <Shell><p className="text-lilac">Loading…</p></Shell>;
  if (state === 'signin')
    return (
      <Shell>
        <h1 className="text-3xl font-extrabold">Math Dojo</h1>
        <p className="text-lilac">Please choose your player first.</p>
        <a href="/" className="mt-4 inline-block rounded-full bg-sun px-6 py-3 text-xl font-extrabold text-night">
          Go to start
        </a>
      </Shell>
    );
  if (state === 'warmup') return <Shell wide><Warmup
            seed={seed}
            profileId={me?.id ?? ''}
            onDone={() => {
              if (me) saveLocal(me.id, { ...loadLocal(me.id), warmup: tokyoToday() });
              setState('lesson');
            }}
          /></Shell>;
  if (state === 'done' || index >= items.length)
    return (
      <Shell>
        <h1 className="text-4xl font-extrabold">Great work{me ? `, ${me.name}` : ''}!</h1>
        <p className="ja mt-2 text-xl text-sun">よくできました！</p>
        <p className="mt-3 text-lg">
          {score.right} of {score.total} problems right on the first try.
        </p>
        {me && <Celebration game="math" profileId={me.id} result={{ correct: score.right, total: Math.max(1, score.total), stars: mathStars(score.right, score.total) }} />}
        <a href="/" className="mt-6 inline-block rounded-full bg-sun px-6 py-3 text-xl font-extrabold text-night shadow-[0_4px_0_#c99a00]">
          Back to lobby
        </a>
      </Shell>
    );

  const item = items[index];
  return (
    <Shell wide top={<Progress index={index} total={items.length} />}>
      {item.type === 'example' ? (
        <Example key={index} item={item} onNext={() => setIndex(index + 1)} />
      ) : (
        <ProblemView
          key={`${index}:${item.seed}`}
          index={index}
          item={item}
          onJudged={(key, ok) => setJudged({ key, ok, hard: isHard('math', item.tier) })}
          boostSlot={<BoostBurst boost={boost.boost} streak={boost.streak} character="Aquo" />}
          /* Sửa 12/2026 (STK-13): chuỗi đúng đạt 5, 10, … thì có rương ngay trên nút Next. */
          chestSlot={<Chest show={judged.ok === true && earnsChest('math', item.tier, boost.streak)} keyId={`math:${judged.key}`} profileId={me?.id ?? ''} />}
          stage={boost.stage}
          helps={helps}
          skip={{ used: skipUsed, onSkip: () => { setItems((xs) => skipItem(xs, index)); setSkipUsed(true); } }}
          onFinish={(attempts, allCorrect) => {
            if (me) {
              queue?.add(attempts);
              flush();
              const local = loadLocal(me.id);
              const t = item.template;
              // 10 bài gần nhất của dạng quyết định đổi tầng; đúng nhờ thẻ Hint không tính để lên tầng (MHA-01, MHA-02).
              const mark: Mark = !allCorrect ? false : attempts.some((a) => a.hint_used) ? 'hint' : true;
              const moved = recordMark(local, t, mark, ...tierRange(t)) as Pick<Local, 'tiers' | 'history'>;
              const learned = local.learned.includes(t) ? local.learned : [...local.learned, t];
              saveLocal(me.id, { ...local, ...moved, learned });
            }
            setScore((s) => ({ right: s.right + (allCorrect ? 1 : 0), total: s.total + 1 }));
            if (!allCorrect && !item.retry) setItems((xs) => insertRetry(xs, index));
          }}
          onNext={() => setIndex((i) => i + 1)}
        />
      )}
    </Shell>
  );
}


function Progress({ index, total }: { index: number; total: number }) {
  return (
    <div className="h-3 flex-1 overflow-hidden rounded-full bg-night-2" role="progressbar" aria-label="Lesson progress" aria-valuemin={0} aria-valuemax={total} aria-valuenow={index}>
      <div className="h-full rounded-full bg-mint" style={{ width: `${(index / Math.max(1, total)) * 100}%` }} />
    </div>
  );
}

function Heading({ template, tier, label }: { template: Template; tier: Tier; label: React.ReactNode }) {
  return (
    <div>
      <p className="font-bold text-lilac">
        {label} · <span className="ja">{TIER_NAME[tier]}</span>
      </p>
      <h1 className="text-2xl font-extrabold">
        {TEMPLATE_INFO[template].en} <span className="ja block text-lg text-sun">{TEMPLATE_INFO[template].ja}</span>
      </h1>
    </div>
  );
}

// Thuật ngữ Nhật ở cuối đề tiểu học, ví dụ "(ひき算の筆算)", xuống dòng riêng, chữ nhỏ: phép tính không bị ngắt giữa chừng.
const splitPrompt = (text: string) => text.match(/^(.+?) (\([^()]*[\u3040-\u30ff\u4e00-\u9fff][^()]*\))$/)?.slice(1) ?? [text];
const promptSize = (text: string) => (splitPrompt(text)[0].length > 30 ? 'text-xl' : 'text-3xl');
function Prompt({ text }: { text: string }) {
  const [main, tag] = splitPrompt(text);
  return (
    <>
      {main}
      {tag && <span className="ja block text-base font-bold"> {tag}</span>}
    </>
  );
}

function Example({ item, onNext }: { item: PlanItem; onNext: () => void }) {
  const p = useMemo(() => generate(item.template, item.tier, item.seed), [item]);
  return (
    <Split>
      <Left>
      <Heading template={item.template} tier={item.tier} label={<><span className="ja">例題</span> Worked example</>} />
      <p className={`rounded-2xl bg-white p-4 text-center low:p-3 short:p-3 font-extrabold text-night ${promptSize(p.prompt)}`}><Prompt text={p.prompt} /></p>
      </Left>
      <Right>
      <ol className="flex flex-col gap-2 rounded-2xl bg-night-2 p-4 text-xl">
        {p.steps.map((s, i) => (
          <li key={i} className="tabular-nums">
            {s}
          </li>
        ))}
      </ol>
      {p.kind === 'equation' && (
        <p className="text-lilac">
          Step 1: move terms (<span className="ja">移項</span>) to get □x = □. Step 2: divide to find x.
        </p>
      )}
      <button type="button" onClick={onNext} className="h-14 rounded-full low:h-12 short:h-11 bg-sun text-xl font-extrabold text-night shadow-[0_4px_0_#c99a00]">
        Got it
      </button>
      </Right>
    </Split>
  );
}

function ProblemView({
  item,
  index,
  onFinish,
  onNext,
  onJudged,
  boostSlot,
  chestSlot,
  stage,
  helps,
  skip,
}: {
  item: PlanItem;
  index: number;
  onFinish: (a: Attempt[], allCorrect: boolean) => void;
  onNext: () => void;
  onJudged: (key: string, ok: boolean | null) => void;
  boostSlot: React.ReactNode;
  chestSlot?: React.ReactNode;
  stage: number;
  helps: Helps;
  skip: { used: boolean; onSkip: () => void };
}) {
  const p: Problem = useMemo(() => generate(item.template, item.tier, item.seed), [item]);
  const isEq = p.kind === 'equation';
  const isLin = p.kind === 'linear';
  const isRoot = p.kind === 'root';
  const isChoice = p.kind === 'choice';
  const [picked, setPicked] = useState<number | null>(null);
  const nextRef = useRef<HTMLButtonElement>(null);
  // Lời giải làm trang dài ra: nút Next vẫn phải thấy được trên điện thoại (GDN-12).
  useEffect(() => {
    if (picked === null) return;
    // Khung động viên hiện sau một nhịp và đẩy nút xuống, nên kiểm lại vài lần như Chest.tsx.
    const show = () => nextRef.current?.scrollIntoView({ block: 'nearest' });
    const frame = requestAnimationFrame(show);
    const timers = [150, 450].map((ms) => setTimeout(show, ms));
    return () => {
      cancelAnimationFrame(frame);
      timers.forEach(clearTimeout);
    };
  }, [picked]);
  const rootConst = p.kind === 'root' && p.solution.constant !== 0;
  const [step, setStep] = useState<1 | 2>(1);
  const [vals, setVals] = useState<Record<Field, string>>({ value: '', coef: '', rhs: '', x: '', lcoef: '', lconst: '', rcoef: '', rad: '', rconst: '' });
  const [active, setActive] = useState<Field>(isEq ? 'coef' : isLin ? 'lcoef' : isRoot ? 'rcoef' : 'value');
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [finished, setFinished] = useState(false);
  const attempts = useRef<Attempt[]>([]);
  const started = useRef(Date.now());
  // Số thẻ Hint đã dùng khi bắt đầu bước này: tăng lên nghĩa là bước này có dùng gợi ý (MHA-03).
  const hintsBefore = useRef(helps.used);

  const record = (stepNo: number | null, answer: string, res: Check) => {
    attempts.current.push({
      game: 'math',
      skill: p.template,
      template: p.template,
      tier: item.tier,
      params: p.params,
      step: stepNo,
      answer: answer.slice(0, 40),
      correct: res.correct,
      error_code: res.error,
      time_ms: Math.min(3600000, Date.now() - started.current),
      hint_used: helps.used > hintsBefore.current,
    });
    hintsBefore.current = helps.used;
    started.current = Date.now();
  };

  // Bài tiểu học: bấm lựa chọn là chấm ngay (LVL-07).
  const pick = (i: number) => {
    if (p.kind !== 'choice' || feedback) return;
    const res: Check = { correct: i === p.answer, error: i === p.answer ? null : 'other' };
    record(null, p.choices[i], res);
    setPicked(i);
    setFeedback({ ...res, reveal: answerText(p) });
    onJudged(`${index}:1`, res.correct);
    setFinished(true);
    onFinish(attempts.current, res.correct);
  };

  const check = () => {
    if (feedback || isChoice) return;
    let res: Check;
    let reveal: string | undefined;
    if (isLin) {
      // Khung □x + □: còn ô trống thì không gửi (MTH-14).
      if (!vals.lcoef || !vals.lconst) return;
      res = checkLinear(p, vals.lcoef, vals.lconst);
      record(null, linearAnswer(vals.lcoef, vals.lconst), res);
      reveal = p.kind === 'linear' ? linText(p.solution.coef, p.solution.constant) : undefined;
    } else if (isRoot) {
      // Khung □√□ (+ □): ô trước căn để trống là 1, ô khác còn trống thì không gửi (MHA-17).
      const rcoef = vals.rcoef || '1';
      if (!vals.rad || (rootConst && !vals.rconst)) return;
      res = checkRoot(p, rcoef, vals.rad, vals.rconst);
      record(null, rootAnswer(rcoef, vals.rad, vals.rconst), res);
      reveal = answerText(p);
    } else if (!isEq) {
      if (!vals.value) return;
      res = checkValue(p, vals.value);
      record(null, vals.value, res);
      // Đề dạng câu (代入, 比例) thì chỉ hiện đáp số.
      const sentence = /[a-z]{3}/i.test(p.prompt);
      reveal = !sentence && (p.template.startsWith('neg.') || p.template.startsWith('sqrt.')) ? `${p.prompt} = ${answerText(p)}` : answerText(p);
    } else if (step === 1) {
      if (!vals.coef || !vals.rhs) return;
      res = checkStep1(p, vals.coef, vals.rhs);
      record(1, `${vals.coef}x=${vals.rhs}`, res);
      reveal = p.kind === 'equation' ? `${p.solution.coef === 1 ? '' : fmt(p.solution.coef)}x = ${fmt(p.solution.constant)}` : undefined;
    } else {
      if (!vals.x) return;
      res = checkStep2(p, vals.x);
      record(2, `x=${vals.x}`, res);
      reveal = p.kind === 'equation' ? `x = ${fmt(p.solution.x)}` : undefined;
    }
    setFeedback({ ...res, reveal });
    onJudged(`${index}:${step}`, res.correct);
    if (!isEq || step === 2) {
      const all = attempts.current.every((a) => a.correct);
      setFinished(true);
      onFinish(attempts.current, all);
    }
  };

  const next = () => {
    if (!feedback) return;
    if (isEq && step === 1) {
      setStep(2);
      setActive('x');
      setFeedback(null);
      onJudged(`${index}:2`, null);
      return;
    }
    onJudged(`${index}:next`, null);
    onNext();
  };

  const key = (k: KeyName | 'Backspace' | 'Enter') => {
    if (k === 'Enter') return feedback ? next() : check();
    if (feedback || isChoice) return;
    setVals((v) => ({ ...v, [active]: applyKey(v[active], k) }));
  };
  useKeyboard(key, true, p.template === 'neg.mix');

  const msg = feedback && !feedback.correct ? ERROR_MESSAGES[feedback.error ?? 'other'] : null;
  const stepLine = p.kind === 'equation' ? `${p.solution.coef === 1 ? '' : p.solution.coef === -1 ? '−' : fmt(p.solution.coef)}x = ${fmt(p.solution.constant)}` : '';

  // Nhân vật: câu start khi chưa kiểm tra, correct/wrong sau khi kiểm tra (CMP-09..11).
  const who = companionFor('math');
  const mood = feedback ? (feedback.correct ? 'correct' : 'wrong') : 'start';
  return (
    <Split>
      <Left>
      <Heading template={p.template} tier={item.tier} label={<><span className="ja">類題</span> {item.retry ? 'Try a similar one' : 'Practice'}</>} />
      <HelpCompanion helps={helps} game="math" character={who} stage={stage} expression={feedback ? (feedback.correct ? 'cheer' : 'thinking') : 'thinking'} line={pickLine(who, mood, index + step)} answered={!!feedback} questionKey={`${index}:${step}`} skip={{ used: skip.used, canSkip: step === 1, onSkip: skip.onSkip }} />
      {boostSlot}
      <p data-testid="prompt" className={`rounded-2xl bg-white p-4 text-center low:p-3 short:p-3 font-extrabold text-night tabular-nums ${promptSize(p.prompt)}`}>
        <Prompt text={p.prompt} />
      </p>
      </Left>
      <Right>

      {p.kind === 'choice' ? (
        <ScienceChoices testId="math-choices" compact={p.choices.every((c) => c.length <= 9)} choices={p.choices} answer={p.answer} picked={picked} onPick={pick} />
      ) : (
        <div data-testid="answer-box" className="flex flex-wrap items-center gap-2 rounded-2xl bg-night-2 p-3 text-2xl short:p-2 font-extrabold">
          {isLin && (
            <>
              <span className="w-full text-base font-bold text-lilac">
                Write the answer as □x + □
              </span>
              <span>=</span>
              <AnswerInput label="Coefficient of x" value={vals.lcoef} active={active === 'lcoef'} onSelect={() => setActive('lcoef')} width="w-20" />
              <span>x +</span>
              <AnswerInput label="Constant term" value={vals.lconst} active={active === 'lconst'} onSelect={() => setActive('lconst')} width="w-24" />
            </>
          )}
          {isRoot && (
            <>
              <span className="w-full text-base font-bold text-lilac">
                Write the answer as {rootConst ? '□√□ + □' : '□√□'}, with the smallest number inside √ (√2 = 1√2)
              </span>
              <span>=</span>
              <AnswerInput label="Number in front of the root" value={vals.rcoef} active={active === 'rcoef'} onSelect={() => setActive('rcoef')} width="w-16" />
              <span>√</span>
              <AnswerInput label="Number inside the root" value={vals.rad} active={active === 'rad'} onSelect={() => setActive('rad')} width="w-16" />
              {rootConst && (
                <>
                  <span>+</span>
                  <AnswerInput label="Whole number" value={vals.rconst} active={active === 'rconst'} onSelect={() => setActive('rconst')} width="w-16" />
                </>
              )}
            </>
          )}
          {!isEq && !isLin && !isRoot && (
            <>
              <span>{p.template.startsWith('prop.') ? 'y =' : '='}</span>
              <AnswerInput label="Answer" value={vals.value} active onSelect={() => setActive('value')} width="w-32" />
            </>
          )}
          {isEq && step === 1 && (
            <>
              <span className="w-full text-base font-bold text-lilac">
                Step 1 · <span className="ja">移項</span>: make it □x = □
              </span>
              <AnswerInput label="Coefficient of x" value={vals.coef} active={active === 'coef'} onSelect={() => setActive('coef')} width="w-20" />
              <span>x =</span>
              <AnswerInput label="Number on the right" value={vals.rhs} active={active === 'rhs'} onSelect={() => setActive('rhs')} width="w-24" />
            </>
          )}
          {isEq && step === 2 && (
            <>
              <span className="w-full text-base font-bold text-lilac">
                Step 2 · {stepLine}, so divide: x = □
              </span>
              <span>x =</span>
              <AnswerInput label="Value of x" value={vals.x} active onSelect={() => setActive('x')} width="w-28" />
            </>
          )}
          <DeleteButton onClick={() => key('Backspace')} />
        </div>
      )}

      {feedback && (
        <div role="status" className={`rounded-2xl p-3 text-lg font-bold ${feedback.correct ? 'bg-mint/20 text-mint' : 'bg-pink/15 text-pink'}`}>
          {feedback.correct ? (
            <p>
              Correct! <span className="ja">せいかい！</span>
            </p>
          ) : (
            <>
              <p>{isChoice ? 'Not quite. Here is how:' : msg?.en}</p>
              <p className="ja">{isChoice ? 'とき方を見てみよう' : msg?.ja}</p>
              {feedback.reveal && <p className="mt-1 text-white">Answer: {feedback.reveal}</p>}
              {p.kind === 'choice' && (
                <div data-testid="math-why" className="mt-1 text-white">
                  {p.steps.map((s, i) => (
                    <p key={i}>{s}</p>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* Đã kiểm tra thì bàn phím nhường chỗ cho lời giải thích và nút Next (GDN-05). */}
      {!feedback && !isChoice && <Keypad onKey={key} fraction={!isRoot} decimal={p.template === 'neg.mix'} />}

      {feedback && chestSlot}
      {feedback ? (
        <button ref={nextRef} type="button" onClick={next} className="scroll-mb-4 h-14 rounded-full low:h-12 short:h-11 bg-mint text-xl font-extrabold text-night shadow-[0_4px_0_#1f9e7a]">
          Next
        </button>
      ) : isChoice ? null : (
        <button type="button" onClick={check} className="h-14 rounded-full low:h-12 short:h-11 bg-sun text-xl font-extrabold text-night shadow-[0_4px_0_#c99a00]">
          Check this step
        </button>
      )}
      {finished && <span className="sr-only">Problem finished.</span>}
      </Right>
    </Split>
  );
}
