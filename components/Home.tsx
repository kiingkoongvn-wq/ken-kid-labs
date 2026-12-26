'use client';
// Trang đầu: mã gia đình → chọn hồ sơ → PIN → sảnh (PRF-15, PRF-19 bỏ bước PIN khi máy chủ báo pinRequired: false, HUB-01, HUB-03, HUB-04, HUB-06..HUB-08, HUB-10, HUB-11).
// GGL-20: có nút Google khi máy chủ báo google: true. Tên các bé chỉ đến từ API sau khi nhập mã gia đình hoặc đăng nhập Google; trang tĩnh không chứa dữ liệu của bé.
import { useCallback, useEffect, useState } from 'react';
import { api, profileColor, type Profile } from './api.ts';
import { Keypad, DeleteButton, useKeyboard, type KeyName } from './Keypad.tsx';
import LevelToast from './LevelToast.tsx';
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
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col px-5 py-6">
      <p className="mb-4 text-lg font-extrabold tracking-wide text-sun">
        Kids Lab <span className="ja text-sm text-lilac">あたまの体そう</span>
      </p>
      {view.name === 'loading' && <p className="text-lilac">Loading…</p>}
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
    <form
      className="flex flex-col gap-4"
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
        className="h-14 rounded-2xl border-4 border-lilac bg-white px-4 text-xl text-night"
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
  );
}

function PickProfile({ profiles, error, google, onPick }: { profiles: Profile[]; error?: string; google: boolean; onPick: (p: Profile) => void }) {
  return (
    <section className="flex flex-col gap-4">
      <h1 className="text-4xl font-extrabold">Who is playing?</h1>
      {profiles.length === 0 && <p className="text-lilac">No players yet. Ask Mom or Dad to add you.</p>}
      {error && (
        <p role="alert" className="rounded-xl bg-pink/20 px-4 py-2 font-bold text-white">
          {error}
        </p>
      )}
      <div className="grid grid-cols-2 gap-4">
        {profiles.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => onPick(p)}
            className="flex min-w-0 flex-col items-center gap-2 rounded-3xl bg-night-2 p-5 text-2xl font-extrabold [overflow-wrap:anywhere] shadow-[0_5px_0_rgba(0,0,0,.35)]"
          >
            <span aria-hidden="true" className="grid h-16 w-16 place-items-center rounded-full text-3xl text-night" style={{ background: profileColor(p.color) }}>
              {p.name.slice(0, 1).toUpperCase()}
            </span>
            {p.name}
          </button>
        ))}
      </div>
      {google && (
        <a href="/bo-me" className="mt-4 grid h-12 place-items-center self-start rounded-full border-2 border-lilac px-5 font-bold text-lilac">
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
    <section className="flex flex-col gap-4">
      <button type="button" onClick={onBack} className="min-h-11 self-start text-left text-lilac underline [overflow-wrap:anywhere]">
        ← Not {who.name}?
      </button>
      <h1 className="text-3xl font-extrabold [overflow-wrap:anywhere]">Hi {who.name}, enter your PIN</h1>
      <div className="flex items-center gap-3 rounded-2xl bg-night-2 p-3">
        <span role="img" aria-label={`${pin.length} digits entered`} className="flex gap-2 text-3xl tracking-widest">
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
      <Keypad operators={false} label="PIN keypad" onKey={key} />
      <button
        type="button"
        disabled={pin.length < 4 || busy}
        onClick={submit}
        className="mt-2 h-14 rounded-full bg-sun text-xl font-extrabold text-night shadow-[0_4px_0_#c99a00] disabled:opacity-50"
      >
        Start
      </button>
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

function Hub({ me, due, onSwitch }: { me: Profile; due: number | null; onSwitch: () => void }) {
  const color = profileColor(me.color);
  const math = mathGrade(me) ?? 7; // LVL-11
  const [badge, setBadge] = useState<Badge>(null);
  useEffect(() => setBadge(dailyBadge(me.id)), [me.id]);
  return (
    <section className="flex flex-col gap-5">
      <div className="flex items-center gap-3">
        <span aria-hidden="true" className="grid h-14 w-14 place-items-center rounded-full text-2xl font-extrabold text-night" style={{ background: color }}>
          {me.name.slice(0, 1).toUpperCase()}
        </span>
        <div>
          <h1 className="text-4xl font-extrabold">Hi, {me.name}!</h1>
          <p className="text-lilac">{due === null ? 'Checking your reviews…' : due > 0 ? `${due} to review today` : 'Nothing to review today'}</p>
        </div>
      </div>

      <LevelToast profileId={me.id} />

      <a href="/math" className="block rounded-3xl bg-sun p-5 text-night shadow-[0_6px_0_#c99a00]">
        <span className="block text-3xl font-extrabold">Math Dojo</span>
        <span className="ja block text-lg font-bold">{math <= 6 ? '算数' : '数学'}道場・{GRADE_JP[math]}</span>
        <span className="mt-1 block font-bold">{math <= 6 ? 'Numbers, shapes and word problems, step by step' : math >= 8 ? 'Letters, functions and roots, step by step' : 'Signed numbers and equations, step by step'}</span>
      </a>

      {/* BTL-09: đối kháng với máy. */}
      <a href="/battle" className="block rounded-3xl bg-[#ff6b81] p-5 text-night shadow-[0_6px_0_#b3324a]">
        <span className="block text-3xl font-extrabold">Brain Battle</span>
        <span className="ja block text-lg font-bold">対戦</span>
        <span className="mt-1 block font-bold">Pick a fighter, answer fast and knock out the monster</span>
      </a>

      {/* Liên kết thường (không next/link), giống thẻ Math Dojo (HUB-04). */}
      <a href="/memory" className="block rounded-3xl bg-mint p-5 text-night shadow-[0_6px_0_#1f9e7a]">
        <span className="block text-3xl font-extrabold">Memory Match</span>
        <span className="ja block text-lg font-bold">記憶ゲーム</span>
        <span className="mt-1 block font-bold">Flip cards, find pairs, learn science words</span>
      </a>

      <a href="/science" className="block rounded-3xl bg-sky p-5 text-night shadow-[0_6px_0_#2f86c9]">
        <span className="block text-3xl font-extrabold">Science Quiz</span>
        <span className="ja block text-lg font-bold">理科クイズ</span>
        <span className="mt-1 block font-bold">10-question stations on life, matter, Earth, body and energy</span>
      </a>

      <a href="/daily" className="block rounded-3xl bg-orange p-5 text-night shadow-[0_6px_0_#c27a12]">
        <span className="block text-3xl font-extrabold">Daily Challenge</span>
        <span className="ja block text-lg font-bold">今日のチャレンジ</span>
        <span className="mt-1 block font-bold">5 new questions every day</span>
        {badge && (
          <span className="mt-2 inline-block rounded-full bg-night px-3 py-1 text-base font-extrabold text-sun">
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
      </a>

      <a href="/logic" className="block rounded-3xl bg-grape p-5 text-night shadow-[0_6px_0_#7d55d6]">
        <span className="block text-3xl font-extrabold">Logic Lab</span>
        <span className="ja block text-lg font-bold">論理パズル</span>
        <span className="mt-1 block font-bold">Read the clues and work out who has what</span>
      </a>

      <a href="/code" className="block rounded-3xl bg-coral p-5 text-night shadow-[0_6px_0_#c9473a]">
        <span className="block text-3xl font-extrabold">Code Quest</span>
        <span className="ja block text-lg font-bold">プログラミング</span>
        <span className="mt-1 block font-bold">Read the program and guess where the robot stops</span>
      </a>

      <a href="/reading" className="block rounded-3xl bg-pink p-5 text-night shadow-[0_6px_0_#c2457a]">
        <span className="block text-3xl font-extrabold">STEM Reading</span>
        <span className="ja block text-lg font-bold">科学の読解</span>
        <span className="mt-1 block font-bold">Read short science stories, then answer 4 questions</span>
      </a>

      {/* QVT-20: game chính tả tiếng Việt, chữ trên thẻ bằng tiếng Việt. */}
      <a href="/quai-vat" lang="vi" className="block rounded-3xl bg-[#FF8A3D] p-5 text-night shadow-[0_6px_0_#c2541a]">
        <span className="block text-3xl font-extrabold">Quái Vật Tiếng Việt</span>
        <span className="block text-lg font-bold">Game chính tả tiếng Việt</span>
        <span className="mt-1 block font-bold">Dũng sĩ cầm Bút Thần, chọn chữ viết đúng để hạ quái vật</span>
      </a>

      {/* Liên kết thường (không next/link) để không prefetch RSC (STA-29). */}
      <a href="/history" className="block rounded-3xl bg-night-2 p-5 text-white shadow-[0_6px_0_rgba(0,0,0,.35)]">
        <span className="block text-3xl font-extrabold">My History</span>
        <span className="ja block text-lg font-bold">あそんだ記録</span>
        <span className="mt-1 block font-bold">Your records, battles and games</span>
      </a>

      <a href="/progress" className="block rounded-3xl bg-night-2 p-5 text-white shadow-[0_6px_0_rgba(0,0,0,.35)]">
        <span className="block text-3xl font-extrabold">My Progress</span>
        <span className="ja block text-lg font-bold">がんばりきろく</span>
        <span className="mt-1 block font-bold">See your days, points and streak</span>
      </a>

      <a href="/stickers" className="block rounded-3xl bg-night-2 p-5 text-white shadow-[0_6px_0_rgba(0,0,0,.35)]">
        <span className="block text-3xl font-extrabold">Sticker book</span>
        <span className="ja block text-lg font-bold">シールちょう</span>
        <span className="mt-1 block font-bold">Open chests after hard questions and collect them all</span>
      </a>

      <div className="mt-4 flex items-center justify-between">
        <button type="button" onClick={onSwitch} className="h-12 rounded-full border-2 border-lilac px-5 font-bold text-lilac">
          Switch player
        </button>
        <a href="/parents" className="text-sm text-lilac underline">
          For parents
        </a>
      </div>
    </section>
  );
}
