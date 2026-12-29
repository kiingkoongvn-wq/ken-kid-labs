'use client';
// Trang đầu: mã gia đình → chọn hồ sơ → PIN → sảnh (PRF-15, PRF-19 bỏ bước PIN khi máy chủ báo pinRequired: false, HUB-01, HUB-03, HUB-04, HUB-06..HUB-08, HUB-10, HUB-11, HUB-15..HUB-19).
// GGL-20: có nút Google khi máy chủ báo google: true. Tên các bé chỉ đến từ API sau khi nhập mã gia đình hoặc đăng nhập Google; trang tĩnh không chứa dữ liệu của bé.
import { useCallback, useEffect, useState } from 'react';
import { api, profileColor, type Profile } from './api.ts';
import { Keypad, DeleteButton, useKeyboard, type KeyName } from './Keypad.tsx';
import LevelToast from './LevelToast.tsx';
import HubArt, { type ArtName } from './HubArt.tsx';
import { dailyKey, loadDaily } from '@/lib/game/daily.ts';
import { addDays } from '@/lib/game/schedule.ts';
import { GRADE_JP, mathGrade } from '@/lib/game/kid-levels.ts';

type View = { name: 'loading' } | { name: 'code'; google: boolean; familyCode: boolean } | { name: 'pick'; profiles: Profile[]; noPin: boolean; google: boolean; error?: string } | { name: 'pin'; profiles: Profile[]; google: boolean; who: Profile } | { name: 'hub'; me: Profile; due: number | null };

export default function Home() {
  const [view, setView] = useState<View>({ name: 'loading' });

  const toHub = useCallback(async (me: Profile) => {
    setView({ name: 'loading' }); // mạng chậm thì bé thấy đang tải, không đứng ở màn PIN trống
    // SAV-11: huy hiệu và thông báo ở sảnh đọc bản trên máy, nên đồng bộ xong mới hiện. Tải riêng để màn đăng nhập nhẹ.
    await import('./saveSync.ts').then((m) => m.syncSave(me.id)).catch(() => {});
    setView({ name: 'hub', me, due: null });
    const r = await api.reviews().catch(() => null);
    const skills = Array.isArray(r?.data?.due) ? (r!.data!.due as { skill: string }[]).map((x) => x.skill) : [];
    // LVL-06: chỉ đếm bài sẽ gặp trong Math Dojo.
    const due = skills.length ? (await import('@/lib/game/plan.ts')).dueFor(skills, mathGrade(me)).length : 0;
    setView({ name: 'hub', me, due });
  }, []);

  const toProfiles = useCallback(async () => {
    const r = await api.profiles().catch(() => null);
    if (r?.ok && r.data?.setup === true) return window.location.assign('/bo-me'); // GGL-34
    if (r?.ok && Array.isArray(r.data?.profiles)) setView({ name: 'pick', profiles: r.data!.profiles as Profile[], noPin: r.data!.pinRequired === false, google: r.data!.google === true });
    else setView({ name: 'code', google: r?.data?.google === true, familyCode: r?.data?.familyCode !== false });
  }, []);

  // PRF-19: chế độ thử nhanh, chọn hồ sơ là đăng nhập luôn.
  const quickLogin = useCallback(
    async (profiles: Profile[], google: boolean, who: Profile) => {
      const r = await api.login(who.id).catch(() => null);
      const me = r?.ok ? await api.me().catch(() => null) : null;
      if (me?.ok && me.data) await toHub(me.data as unknown as Profile);
      else setView({ name: 'pick', profiles, noPin: true, google, error: 'Cannot start right now. Try again soon.' });
    },
    [toHub],
  );

  useEffect(() => {
    (async () => {
      const me = await api.me().catch(() => null);
      if (me?.ok && me.data) await toHub(me.data as unknown as Profile);
      else await toProfiles();
    })();
  }, [toHub, toProfiles]);

  return (
    <main className="mx-auto flex min-h-svh max-w-6xl flex-col px-4 py-4 wide:px-6 low:py-3 short:py-2">
      {view.name !== 'hub' && <Brand />}
      {view.name === 'loading' && <p className="mt-4 text-lilac">Loading…</p>}
      {view.name === 'code' && <FamilyCode google={view.google} familyCode={view.familyCode} onDone={(profiles, noPin) => setView({ name: 'pick', profiles, noPin, google: view.google })} />}
      {view.name === 'pick' && (
        <PickProfile
          profiles={view.profiles}
          error={view.error}
          onPick={(who) => (view.noPin ? quickLogin(view.profiles, view.google, who) : setView({ name: 'pin', profiles: view.profiles, google: view.google, who }))}
          google={view.google}
        />
      )}
      {view.name === 'pin' && (
        <PinPad
          who={view.who}
          onBack={() => setView({ name: 'pick', profiles: view.profiles, noPin: false, google: view.google })}
          onDone={async () => {
            const me = await api.me().catch(() => null);
            if (me?.ok && me.data) await toHub(me.data as unknown as Profile);
          }}
        />
      )}
      {view.name === 'hub' && (
        <Hub
          me={view.me}
          due={view.due}
          onSwitch={async () => {
            await api.logout().catch(() => null);
            await toProfiles();
          }}
        />
      )}
    </main>
  );
}

function FamilyCode({ google, familyCode, onDone }: { google: boolean; familyCode: boolean; onDone: (p: Profile[], noPin: boolean) => void }) {
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <div className="my-auto grid grid-cols-1 items-center gap-10 py-4 wide:grid-cols-2 wide:gap-16 short:gap-8 short:py-0">
      <form
        className="flex w-full max-w-md mx-auto flex-col gap-4 wide:mx-0 short:gap-3"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!code.trim() || busy) return;
          setBusy(true);
          setError('');
          const r = await api.family(code.trim()).catch(() => null);
          setBusy(false);
          if (r?.ok && Array.isArray(r.data?.profiles)) onDone(r.data!.profiles as Profile[], r.data!.pinRequired === false);
          else if (r?.status === 429) setError('Too many tries. Wait a minute, then try again.');
          else if (r?.status === 401) setError('That code is not right. Ask Mom or Dad.');
          else setError('Cannot connect right now. Try again soon.');
        }}
      >
        <h1 className="text-4xl font-extrabold">Welcome!</h1>
        {google && (
          <>
            <p className="text-lilac">{familyCode ? 'Mom or Dad: sign in once on this device.' : 'Ask Mom or Dad to sign in to start playing.'}</p>
            {/* Liên kết thường: máy chủ chuyển sang trang của Google (GGL-03). */}
            <a href="/api/session/google" className="grid h-14 place-items-center rounded-full bg-white text-xl font-extrabold text-night shadow-[0_4px_0_rgba(0,0,0,.35)]">
              Sign in with Google
            </a>
            {familyCode && <p className="flex items-center gap-3 text-lilac before:h-px before:flex-1 before:bg-lilac/50 after:h-px after:flex-1 after:bg-lilac/50">or</p>}
          </>
        )}
        {familyCode && (
          <>
        <p className="text-lilac">Enter the family code once on this device.</p>
        <label htmlFor="family-code" className="text-lg font-bold">
          Family code
        </label>
        <input
          id="family-code"
          type="password"
          autoComplete="off"
          maxLength={100}
          value={code}
          onChange={(e) => setCode(e.target.value)}
          className="h-14 min-w-0 rounded-2xl border-4 border-lilac bg-white px-4 text-xl text-night"
        />
        {error && (
          <p role="alert" className="rounded-xl bg-pink/20 px-4 py-2 font-bold text-white">
            {error}
          </p>
        )}
        <button type="submit" disabled={busy} className="h-14 rounded-full bg-sun text-xl font-extrabold text-night shadow-[0_4px_0_#c99a00] disabled:opacity-60">
          Continue
        </button>
          </>
        )}
        {google && (
          <a href="/privacy" className="self-center py-3 text-lilac underline">
            Privacy · Quyền riêng tư
          </a>
        )}
      </form>
      {/* Hình các game cho khách mới thấy trong này có gì (chỉ trang trí, HUB-19). */}
      <div aria-hidden="true" className="mx-auto grid w-full max-w-md grid-cols-3 gap-3 short:max-w-72 short:gap-2">
        {GAMES.map((g) => (
          <span key={g.href} className="grid place-items-center rounded-2xl p-3 short:p-1.5" style={{ background: g.color, boxShadow: `0 4px 0 ${g.edge}` }}>
            <HubArt name={g.art} className="w-full max-w-20 short:max-w-14" />
          </span>
        ))}
      </div>
    </div>
  );
}

function PickProfile({ profiles, error, google, onPick }: { profiles: Profile[]; error?: string; google: boolean; onPick: (p: Profile) => void }) {
  return (
    <section className="mx-auto flex w-full max-w-md flex-1 flex-col gap-4 pt-6 wide:my-auto wide:max-w-4xl wide:flex-none wide:items-center wide:pt-0 short:gap-3">
      <h1 className="text-4xl font-extrabold short:text-3xl">Who is playing?</h1>
      {profiles.length === 0 && <p className="text-lilac">No players yet. Ask Mom or Dad to add you.</p>}
      {error && (
        <p role="alert" className="rounded-xl bg-pink/20 px-4 py-2 font-bold text-white">
          {error}
        </p>
      )}
      <div className="grid grid-cols-2 gap-4 wide:flex wide:w-full wide:flex-wrap wide:justify-center">
        {profiles.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => onPick(p)}
            className="flex min-w-0 flex-col items-center gap-2 rounded-3xl bg-night-2 p-5 text-2xl font-extrabold [overflow-wrap:anywhere] wide:w-52 short:p-3 shadow-[0_5px_0_rgba(0,0,0,.35)]"
          >
            <span aria-hidden="true" className="grid h-16 w-16 place-items-center rounded-full text-3xl text-night" style={{ background: profileColor(p.color) }}>
              {p.name.slice(0, 1).toUpperCase()}
            </span>
            {p.name}
          </button>
        ))}
      </div>
      {google && (
        <a href="/bo-me" className="mt-4 grid h-12 place-items-center self-start rounded-full border-2 border-lilac px-5 wide:self-center short:mt-1 font-bold text-lilac">
          Parents · Bố mẹ
        </a>
      )}
    </section>
  );
}

function PinPad({ who, onBack, onDone }: { who: Profile; onBack: () => void; onDone: () => void }) {
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    if (pin.length < 4 || busy) return;
    setBusy(true);
    setError('');
    const r = await api.login(who.id, pin).catch(() => null);
    setBusy(false);
    setPin('');
    if (r?.ok) return onDone();
    if (r?.status === 423) setError('Too many wrong PINs. Wait 15 minutes, or ask Mom or Dad.');
    else if (r?.status === 429) setError('Too many tries. Wait a minute.');
    else if (r?.status === 401) setError('Wrong PIN. Try again!');
    else setError('Cannot connect right now. Try again soon.');
  };
  const key = (k: KeyName | 'Backspace' | 'Enter') => {
    if (k === 'Enter') return void submit();
    if (k === 'Backspace') return setPin((p) => p.slice(0, -1));
    if (/^\d$/.test(k)) setPin((p) => (p.length < 6 ? p + k : p));
  };
  useKeyboard(key);
  return (
    <section className="mx-auto grid w-full max-w-md gap-4 pt-2 wide:my-auto wide:max-w-4xl wide:grid-cols-2 wide:items-center wide:gap-10 wide:pt-0">
      <div className="flex min-w-0 flex-col gap-4 short:gap-2">
        <button type="button" onClick={onBack} className="min-h-11 self-start text-left text-lilac underline [overflow-wrap:anywhere]">
          ← Not {who.name}?
        </button>
        <h1 className="text-3xl font-extrabold [overflow-wrap:anywhere]">Hi {who.name}, enter your PIN</h1>
        <div className="flex items-center gap-3 rounded-2xl bg-night-2 p-3">
          <span role="img" aria-label={`${pin.length} digits entered`} className="flex gap-1 text-2xl tracking-widest sm:gap-2 sm:text-3xl short:gap-1 short:text-2xl">
            {Array.from({ length: Math.max(4, pin.length) }, (_, i) => (
              <span key={i} aria-hidden="true" className={i < pin.length ? 'text-sun' : 'text-night-3'}>
                ●
              </span>
            ))}
          </span>
          <DeleteButton onClick={() => setPin((p) => p.slice(0, -1))} />
        </div>
        {error && (
          <p role="alert" className="rounded-xl bg-pink/20 px-4 py-2 font-bold text-white">
            {error}
          </p>
        )}
      </div>
      <div className="flex flex-col gap-4 short:gap-3">
        <Keypad operators={false} label="PIN keypad" onKey={key} />
        <button
          type="button"
          disabled={pin.length < 4 || busy}
          onClick={submit}
          className="mt-2 h-14 rounded-full bg-sun text-xl font-extrabold text-night shadow-[0_4px_0_#c99a00] disabled:opacity-50"
        >
          Start
        </button>
      </div>
    </section>
  );
}

// Huy hiệu Daily (HUB-08): đọc localStorage của máy, theo ngày giờ Nhật; không gọi API.
type Badge = { kind: 'done' } | { kind: 'streak'; streak: number } | null;
function dailyBadge(profileId: string): Badge {
  const rec = loadDaily(window.localStorage, profileId);
  const today = dailyKey();
  if (!rec) return null;
  if (rec.lastDate === today) return { kind: 'done' };
  if (rec.lastDate === addDays(today, -1) && rec.streak >= 1) return { kind: 'streak', streak: rec.streak };
  return null;
}

// Thứ tự trên sảnh: Daily đứng đầu (điện thoại dọc: rộng cả hàng), rồi tới các game. Màu đậm là cạnh dưới của thẻ.
type Card = { href: string; art: ArtName; title: string; sub: string; text: string; color: string; edge: string; lang?: string };
const GAMES: Card[] = [
  { href: '/daily', art: 'daily', title: 'Daily Challenge', sub: '今日のチャレンジ', text: '5 new questions every day', color: '#ffb340', edge: '#c27a12' },
  { href: '/math', art: 'math', title: 'Math Dojo', sub: '数学道場・中1', text: 'Signed numbers and equations, step by step', color: '#ffd23f', edge: '#c99a00' },
  // BTL-09: đối kháng với máy.
  { href: '/battle', art: 'battle', title: 'Brain Battle', sub: '対戦', text: 'Answer fast and knock out the monster', color: '#ff6b81', edge: '#b3324a' },
  { href: '/memory', art: 'memory', title: 'Memory Match', sub: '記憶ゲーム', text: 'Flip cards, find pairs, learn science words', color: '#3ee0b0', edge: '#1f9e7a' },
  { href: '/science', art: 'science', title: 'Science Quiz', sub: '理科クイズ', text: 'Life, matter, Earth, body and energy', color: '#5ab8ff', edge: '#2f86c9' },
  { href: '/logic', art: 'logic', title: 'Logic Lab', sub: '論理パズル', text: 'Find clues and solve the case', color: '#b388ff', edge: '#7d55d6' },
  { href: '/code', art: 'code', title: 'Code Quest', sub: 'プログラミング', text: 'Lead your robot to the treasure', color: '#ff7a6b', edge: '#c9473a' },
  { href: '/reading', art: 'reading', title: 'STEM Reading', sub: '科学の読解', text: 'Short science stories with 4 questions', color: '#ff5fa2', edge: '#c2457a' },
  // QVT-20: game chính tả tiếng Việt, chữ trên thẻ bằng tiếng Việt.
  { href: '/quai-vat', art: 'spelling', title: 'Quái Vật Tiếng Việt', sub: 'Chính tả', text: 'Cầm Bút Thần, chọn chữ viết đúng', color: '#ff8a3d', edge: '#c2541a', lang: 'vi' },
];
// LVL-11: thẻ Math Dojo theo level toán của bé; lớp 7–9 chưa đặt level thì như cũ.
function mathCard(me: Profile): Partial<Card> {
  const g = mathGrade(me);
  if (g === null || g === 7) return {};
  return { sub: `${g <= 6 ? '算数' : '数学'}道場・${GRADE_JP[g]}`, text: g <= 6 ? 'Numbers, shapes and word problems' : 'Letters, functions and roots, step by step' };
}
const SHELF: { href: string; art: ArtName; title: string; sub: string }[] = [
  { href: '/history', art: 'history', title: 'My History', sub: 'あそんだ記録' },
  { href: '/progress', art: 'progress', title: 'My Progress', sub: 'がんばりきろく' },
  { href: '/stickers', art: 'stickers', title: 'Sticker book', sub: 'シールちょう' },
];

function Brand() {
  return (
    <p className="text-lg font-extrabold tracking-wide whitespace-nowrap text-sun">
      Kids Lab <span className="ja text-sm text-lilac max-sm:hidden short:max-[800px]:hidden">あたまの体そう</span>
    </p>
  );
}

// Liên kết thường (không next/link) để không prefetch RSC (HUB-04, STA-29).
function GameCard({ card, badge }: { card: Card; badge?: Badge }) {
  const daily = card.href === '/daily';
  return (
    <a
      href={card.href}
      lang={card.lang}
      style={{ background: card.color, boxShadow: `0 5px 0 ${card.edge}` }}
      className={`relative flex flex-col rounded-3xl p-3 text-night transition-transform active:translate-y-1 sm:p-4 low:p-3 short:rounded-2xl short:p-2.5 ${daily ? 'hub-daily col-span-2 min-h-24 wide:col-span-1 wide:min-h-28 low:min-h-20 short:min-h-20' : 'min-h-28 low:min-h-24 short:min-h-20 max-[340px]:min-h-36!'}`}
    >
      <span className="block text-xl leading-6 font-extrabold sm:text-3xl sm:leading-8 low:text-xl low:leading-6 wide:low:text-2xl short:text-lg short:leading-5 max-[340px]:text-lg max-[340px]:leading-5">{card.title}</span>
      <span className={`${card.lang ? 'hub-text' : 'ja'} block text-sm leading-5 font-bold sm:text-lg sm:leading-7 low:text-sm low:leading-5 short:text-sm short:leading-5`}>{card.sub}</span>
      <span className="hub-text hidden leading-5 text-balance font-bold sm:block short:hidden wide:low:text-sm">{card.text}</span>
      {badge && (
        <span className="mt-auto self-start rounded-full bg-night px-3 py-0.5 font-extrabold text-sun short:px-2 short:py-0 short:text-sm">
          {badge.kind === 'done' ? (
            'Done today ✓'
          ) : (
            <>
              <span aria-hidden="true">🔥 {badge.streak}</span>
              <span className="sr-only">{badge.streak} day streak</span>
            </>
          )}
        </span>
      )}
      <HubArt name={card.art} className="hub-art" />
    </a>
  );
}

function Hub({ me, due, onSwitch }: { me: Profile; due: number | null; onSwitch: () => void }) {
  const math = mathCard(me); // LVL-11
  const [badge, setBadge] = useState<Badge>(null);
  useEffect(() => setBadge(dailyBadge(me.id)), [me.id]);
  return (
    <section className="flex flex-1 flex-col gap-3 wide:gap-4 low:gap-3 short:gap-2">
      <header className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-2 wide:gap-x-6 wide:grid-cols-[auto_1fr_auto]">
        <Brand />
        <div className="flex items-center gap-3 max-[340px]:gap-1 wide:order-last">
          <a href="/parents" className="grid min-h-11 place-items-center px-1 font-bold whitespace-nowrap text-lilac underline max-[340px]:text-sm">
            For parents
          </a>
          <button type="button" onClick={onSwitch} className="h-11 rounded-full border-2 border-lilac px-3 font-bold whitespace-nowrap text-lilac max-[340px]:px-2 max-[340px]:text-sm sm:px-4">
            Switch player
          </button>
        </div>
        <div className="col-span-2 flex min-w-0 items-center gap-3 wide:col-span-1">
          <span aria-hidden="true" className="grid h-12 w-12 shrink-0 place-items-center rounded-full text-2xl font-extrabold text-night short:h-10 short:w-10" style={{ background: profileColor(me.color) }}>
            {me.name.slice(0, 1).toUpperCase()}
          </span>
          <div className="min-w-0">
            <h1 className={`leading-tight font-extrabold [overflow-wrap:anywhere] short:text-xl ${me.name.length > 10 ? 'text-xl' : 'text-3xl'}`}>Hi, {me.name}!</h1>
            <p className="leading-5 text-lilac short:text-sm short:leading-4">{due === null ? 'Checking your reviews…' : due > 0 ? `${due} to review today` : 'Nothing to review today'}</p>
          </div>
        </div>
      </header>

      <LevelToast profileId={me.id} />

      <nav aria-label="Games" className="grid flex-1 wide:max-h-[44rem] auto-rows-fr grid-cols-2 gap-x-3 gap-y-3.5 grid-rows-[auto] wide:grid-cols-3 wide:grid-rows-none wide:gap-x-4 low:gap-y-3 short:gap-x-3 short:gap-y-2.5">
        {GAMES.map((g) => (
          <GameCard key={g.href} card={g.href === '/math' ? { ...g, ...math } : g} badge={g.href === '/daily' ? badge : null} />
        ))}
      </nav>

      <nav aria-label="My things" className="mt-1 grid grid-cols-3 gap-2 wide:gap-4">
        {SHELF.map((s) => (
          <a
            key={s.href}
            href={s.href}
            className="flex min-h-14 flex-col items-center justify-center gap-1 rounded-2xl bg-night-2 p-2 text-center text-white shadow-[0_4px_0_rgba(0,0,0,.35)] sm:flex-row sm:gap-3 sm:text-left"
          >
            <HubArt name={s.art} className="h-8 w-9 shrink-0" />
            <span className="min-w-0 leading-5">
              <span className="block text-sm font-extrabold sm:text-lg">{s.title}</span>
              <span className="ja hidden text-sm font-bold text-lilac sm:block">{s.sub}</span>
            </span>
          </a>
        ))}
      </nav>
    </section>
  );
}
