'use client';
// Phát tiếng và nút Mute dùng chung cho mọi game (specs/am-thanh.md). Trình duyệt không cho thì im lặng, game vẫn chạy.
import { useEffect, useSyncExternalStore } from 'react';
import { TUNES, beatsAt, playBeats, type TuneName } from '@/lib/game/music.ts';
import { SOUNDS, schedule, strikeSounds, type SoundName, type StrikeInfo } from '@/lib/game/sound.ts';

const KEY = 'kl_sound'; // chỉ có khi đã tắt tiếng: 'off' (SND-11)
const LATE_MS = 300; // mở khóa Web Audio lâu hơn thế thì bỏ tiếng đó (SND-04)
const VOLUME = 0.8;

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let muted: boolean | null = null;
const listeners = new Set<() => void>();
const lastAt = new Map<SoundName, number>();

function isMuted() {
  if (muted === null) {
    try {
      muted = window.localStorage.getItem(KEY) === 'off';
    } catch {
      muted = false;
    }
  }
  return muted;
}

export function setMuted(on: boolean) {
  muted = on;
  if (master) master.gain.value = on ? 0 : VOLUME;
  try {
    if (on) window.localStorage.setItem(KEY, 'off');
    else window.localStorage.removeItem(KEY);
  } catch {
    // Bộ nhớ bị chặn: chỉ tắt tiếng trong lần mở này.
  }
  listeners.forEach((f) => f());
}

// Trình duyệt chỉ cho kêu sau khi bé chạm vào trang, nên không tạo AudioContext sớm hơn.
function audio(): AudioContext | null {
  if (ctx) return ctx;
  if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return null;
  const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  const made = new Ctx();
  master = made.createGain();
  master.gain.value = isMuted() ? 0 : VOLUME;
  // Nhiều tiếng chồng nhau thì nén lại, không bị rè.
  master.connect(made.createDynamicsCompressor()).connect(made.destination);
  ctx = made;
  return ctx;
}

function unlock() {
  try {
    const c = audio();
    if (c && c.state !== 'running') void c.resume().catch(() => {});
  } catch {
    // Không có Web Audio.
  }
}

// delay: mili giây.
export function play(name: SoundName, delay = 0) {
  if (typeof window === 'undefined' || isMuted()) return;
  try {
    const c = audio();
    if (!c || !master) return;
    const out = master;
    const run = (late: number) => {
      const at = c.currentTime + Math.max(0, delay - late) / 1000;
      if (Math.abs(at - (lastAt.get(name) ?? -1)) < 0.05) return; // robot chạy nhanh: không dồn cùng một tiếng
      lastAt.set(name, at);
      schedule(c, out, SOUNDS[name], at);
    };
    if (c.state === 'running') return run(0);
    const asked = performance.now();
    void c
      .resume()
      .then(() => {
        const late = performance.now() - asked;
        if (late <= LATE_MS && !isMuted()) run(late);
      })
      .catch(() => {});
  } catch {
    // Không có Web Audio hoặc trình duyệt chặn: im lặng.
  }
}
export const playStrike = (s: StrikeInfo) => strikeSounds(s).forEach((c) => play(c.name, c.at));

// ---------- nhạc nền (SND-12..14) ----------
const PUMP_MS = 100;
const AHEAD = 0.3; // giây: xếp trước chừng này để máy bận vẽ 3D vẫn không hụt nhịp
// Chạy một bản nhạc tới khi gọi hàm trả về. Chưa ai chạm vào trang thì chờ, không tự tạo AudioContext.
export function startMusic(name: TuneName): () => void {
  const { step, wait } = TUNES[name];
  let bus: GainNode | null = null;
  let n = 0;
  let next = 0;
  const pump = () => {
    try {
      if (!ctx || !master || ctx.state !== 'running') return;
      const now = ctx.currentTime;
      if (!bus) {
        bus = ctx.createGain();
        bus.connect(master);
        next = now + wait;
      }
      if (isMuted() || document.hidden || window.speechSynthesis?.speaking) {
        next = Math.max(next, now);
        return;
      }
      if (next < now) next = now; // thẻ vừa ngủ dậy: chơi tiếp, không dồn nốt cũ
      for (; next < now + AHEAD; next += step) playBeats(ctx, bus, beatsAt(name, n++), next);
    } catch {
      // Web Audio lỗi giữa chừng: im lặng.
    }
  };
  const timer = window.setInterval(pump, PUMP_MS);
  return () => {
    window.clearInterval(timer);
    if (bus) bus.gain.value = 0;
    bus?.disconnect();
  };
}

function subscribe(f: () => void) {
  listeners.add(f);
  return () => void listeners.delete(f);
}
export const useMuted = () => useSyncExternalStore(subscribe, isMuted, () => false);

// Safari chỉ mở khóa tiếng ngay trong cú chạm, nên mở ở mọi cú chạm khi trang có nút này.
// music: nhạc nền của màn đang có nút này; null là không nhạc.
export function SoundButton({ music, label = 'Mute', className = 'border-lilac text-lilac aria-pressed:border-sun aria-pressed:bg-sun aria-pressed:text-night', children }: { music: TuneName | null; label?: string; className?: string; children?: React.ReactNode }) {
  const off = useMuted();
  useEffect(() => {
    window.addEventListener('click', unlock, true);
    window.addEventListener('keydown', unlock, true);
    return () => {
      window.removeEventListener('click', unlock, true);
      window.removeEventListener('keydown', unlock, true);
    };
  }, []);
  useEffect(() => (music ? startMusic(music) : undefined), [music]);
  return (
    <button type="button" aria-label={label} aria-pressed={off} onClick={() => setMuted(!off)} className={`flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-full border-2 font-bold ${className}`}>
      {children ?? <span aria-hidden="true">{off ? '🔇' : '🔊'}</span>}
    </button>
  );
}
