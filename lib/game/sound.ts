// Âm thanh của các game (specs/am-thanh.md): mỗi tiếng là vài lớp sóng hay tiếng ồn, trộn ngay trên máy bằng Web Audio.
// Ở đây chỉ có công thức và nhịp; phát tiếng và nút Mute ở components/sound.tsx.

// from → to: cao độ của sóng (Hz), hay tần số bộ lọc khi là tiếng ồn. at, len: giây.
type Voice = { wave: OscillatorType | 'noise'; from: number; to?: number; at?: number; len: number; gain: number; attack?: number; filter?: BiquadFilterType };

const tone = (from: number, at: number, len: number, gain: number, wave: OscillatorType = 'triangle'): Voice => ({ wave, from, at, len, gain, attack: 0.008 });
const slide = (from: number, to: number, at: number, len: number, gain: number, wave: OscillatorType = 'sine'): Voice => ({ wave, from, to, at, len, gain });
const noise = (filter: BiquadFilterType, from: number, to: number, at: number, len: number, gain: number, attack?: number): Voice => ({ wave: 'noise', filter, from, to, at, len, gain, attack });

export const ELEMENTS = ['steel', 'fire', 'wind', 'earth', 'thunder', 'ice', 'seal'] as const;
type Element = (typeof ELEMENTS)[number];

const voices = {
  // ---------- trận đấu ----------
  count: [slide(180, 70, 0, 0.25, 0.7), tone(660, 0, 0.12, 0.18)],
  go: [slide(170, 45, 0, 0.55, 0.9), noise('bandpass', 900, 300, 0, 0.15, 0.4), tone(523, 0, 0.4, 0.16), tone(784, 0, 0.45, 0.16)],
  whoosh: [noise('bandpass', 500, 2600, 0, 0.2, 1, 0.1)],
  'hit-steel': [noise('highpass', 5000, 3000, 0, 0.12, 0.4), tone(2400, 0, 0.4, 0.15), tone(3650, 0, 0.3, 0.09), slide(165, 60, 0, 0.18, 0.6)],
  'hit-fire': [noise('lowpass', 2400, 180, 0, 0.65, 0.8, 0.03), slide(115, 40, 0, 0.4, 0.7), noise('highpass', 3800, 5200, 0.12, 0.08, 0.2), noise('highpass', 4300, 3500, 0.27, 0.07, 0.16)],
  'hit-wind': [noise('bandpass', 450, 3000, 0, 0.26, 1, 0.12), noise('bandpass', 2600, 500, 0.18, 0.4, 1, 0.05), slide(760, 1250, 0.02, 0.3, 0.07)],
  'hit-earth': [slide(92, 32, 0, 0.6, 1), noise('lowpass', 520, 80, 0, 0.5, 0.9), noise('lowpass', 900, 200, 0.2, 0.16, 0.4), noise('lowpass', 700, 160, 0.34, 0.16, 0.3)],
  'hit-thunder': [noise('highpass', 3000, 6000, 0, 0.09, 0.6), slide(1800, 60, 0, 0.24, 0.16, 'sawtooth'), noise('lowpass', 1400, 90, 0.05, 0.8, 1)],
  'hit-ice': [tone(2093, 0, 0.35, 0.13), tone(2637, 0.05, 0.35, 0.12), tone(3136, 0.1, 0.35, 0.11), tone(4186, 0.15, 0.4, 0.09), noise('highpass', 6500, 8000, 0, 0.12, 0.3), slide(150, 60, 0, 0.16, 0.45)],
  'hit-seal': [slide(880, 1320, 0, 0.1, 0.1, 'square'), slide(1320, 640, 0.08, 0.35, 0.22), noise('bandpass', 3000, 1800, 0, 0.07, 0.5), slide(140, 65, 0.06, 0.18, 0.45)],
  charge: [{ ...slide(110, 440, 0, 0.42, 0.1, 'sawtooth'), attack: 0.3 }, { ...slide(222, 880, 0, 0.42, 0.18), attack: 0.3 }, noise('bandpass', 400, 3500, 0, 0.42, 0.4, 0.3)],
  boom: [slide(125, 28, 0, 1, 1), noise('lowpass', 3000, 80, 0, 0.95, 1), noise('highpass', 4000, 6000, 0, 0.14, 0.35)],
  block: [tone(1250, 0, 0.4, 0.4), tone(1890, 0, 0.32, 0.25), noise('bandpass', 2500, 2000, 0, 0.05, 1)],
  hurt: [slide(230, 60, 0, 0.26, 0.8), noise('lowpass', 950, 150, 0, 0.18, 0.7), slide(310, 95, 0.02, 0.2, 0.06, 'square')],
  ko: [slide(105, 25, 0, 1.2, 1), noise('lowpass', 1500, 60, 0, 1, 0.8), slide(392, 98, 0, 0.8, 0.16, 'triangle')],
  windup: [{ ...slide(62, 135, 0, 0.5, 0.16, 'sawtooth'), attack: 0.3 }, noise('bandpass', 220, 900, 0, 0.5, 1, 0.3)],
  tick: [tone(1000, 0, 0.06, 0.2, 'square')],
  rage: [{ ...slide(90, 50, 0, 0.9, 0.22, 'sawtooth'), attack: 0.12 }, { ...slide(97, 54, 0, 0.9, 0.2, 'sawtooth'), attack: 0.12 }, noise('lowpass', 750, 200, 0, 0.9, 0.7, 0.12)],
  win: [tone(523, 0, 0.14, 0.24), tone(523, 0.15, 0.14, 0.24), tone(659, 0.3, 0.16, 0.24), tone(784, 0.46, 0.16, 0.24), tone(1047, 0.62, 0.8, 0.28), tone(659, 0.62, 0.8, 0.14), tone(784, 0.62, 0.8, 0.14), slide(160, 50, 0.62, 0.5, 0.6)],
  lose: [tone(440, 0, 0.26, 0.2), tone(392, 0.24, 0.26, 0.2), tone(349, 0.48, 0.3, 0.2), tone(330, 0.76, 0.7, 0.2)],
  draw: [tone(587, 0, 0.2, 0.2), tone(784, 0.2, 0.2, 0.2), tone(587, 0.4, 0.5, 0.2)],
  // ---------- mọi game ----------
  correct: [tone(784, 0, 0.14, 0.24), tone(1175, 0.1, 0.35, 0.24)],
  wrong: [tone(330, 0, 0.18, 0.24), tone(262, 0.16, 0.32, 0.24)],
  streak: [tone(659, 0, 0.12, 0.22), tone(784, 0.08, 0.12, 0.22), tone(988, 0.16, 0.12, 0.22), tone(1319, 0.24, 0.45, 0.24)],
  levelup: [slide(300, 1200, 0, 0.35, 0.18), tone(1047, 0.3, 0.6, 0.2), tone(1319, 0.36, 0.6, 0.18), tone(1568, 0.42, 0.7, 0.18)],
  fanfare: [tone(587, 0, 0.14, 0.22), tone(740, 0.13, 0.14, 0.22), tone(880, 0.26, 0.14, 0.22), tone(1175, 0.4, 0.8, 0.26), tone(740, 0.4, 0.8, 0.13), tone(880, 0.4, 0.8, 0.13)],
  chest: [tone(660, 0, 0.25, 0.26), tone(880, 0.11, 0.3, 0.26)],
  rare: [tone(662, 0, 0.25, 0.26), tone(882, 0.11, 0.25, 0.26), tone(1100, 0.22, 0.25, 0.26), tone(1320, 0.33, 0.45, 0.26)],
  tap: [slide(700, 900, 0, 0.06, 0.2)],
  flip: [noise('bandpass', 1800, 3500, 0, 0.08, 0.45), slide(600, 800, 0, 0.07, 0.14)],
  match: [tone(988, 0, 0.14, 0.24), tone(1319, 0.1, 0.4, 0.24)],
  miss: [slide(300, 215, 0, 0.22, 0.35)],
  step: [tone(415, 0, 0.09, 0.22)],
  turn: [slide(470, 640, 0, 0.09, 0.2)],
  slide: [slide(520, 950, 0, 0.14, 0.18)],
  gem: [tone(1568, 0, 0.12, 0.2), tone(2094, 0.07, 0.35, 0.2)],
  bump: [slide(145, 60, 0, 0.18, 0.7), noise('lowpass', 600, 200, 0, 0.08, 0.5)],
} satisfies Record<string, Voice[]>;

export type SoundName = keyof typeof voices;
export const SOUNDS: Record<SoundName, Voice[]> = voices;

let hiss: { ctx: BaseAudioContext; buffer: AudioBuffer } | null = null;
function noiseBuffer(ctx: BaseAudioContext) {
  if (hiss?.ctx !== ctx) {
    const buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    hiss = { ctx, buffer };
  }
  return hiss.buffer;
}

// Xếp mọi lớp của một tiếng vào ctx, bắt đầu ở giây `start` của ctx.
export function schedule(ctx: BaseAudioContext, out: AudioNode, list: readonly Voice[], start: number) {
  for (const v of list) {
    const at = start + (v.at ?? 0);
    const end = at + v.len;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(v.gain, at + (v.attack ?? 0.004));
    g.gain.exponentialRampToValueAtTime(0.0001, end);
    g.connect(out);
    const sweep = (f: AudioParam) => {
      f.setValueAtTime(v.from, at);
      if (v.to) f.exponentialRampToValueAtTime(v.to, end);
    };
    if (v.wave === 'noise') {
      const src = ctx.createBufferSource();
      src.buffer = noiseBuffer(ctx);
      src.loop = true;
      const f = ctx.createBiquadFilter();
      f.type = v.filter ?? 'bandpass';
      sweep(f.frequency);
      src.connect(f).connect(g);
      src.start(at);
      src.stop(end);
    } else {
      const o = ctx.createOscillator();
      o.type = v.wave;
      sweep(o.frequency);
      o.connect(g);
      o.start(at);
      o.stop(end);
    }
  }
}

// ---------- nhịp tiếng của một đòn (SND-03) ----------
// Số khớp với hình: HIT ở arena3d/magic.ts, BLOCK và FINISH ở arena3d/clips.ts, bản 2D ở globals.css (.btl-special) và BLOCK_MS.flat.
const HIT = 380;
const LIFT = 180; // vung trước khi trúng
export type Cue = { name: SoundName; at: number };
export type StrikeInfo = { by: 'me' | 'foe'; element: Element; special: boolean; blocked: boolean; solid: boolean; ko: boolean };
export function strikeSounds({ by, element, special, blocked, solid, ko }: StrikeInfo): Cue[] {
  const from = blocked ? (solid ? 300 : 600) : 0;
  const hit = from + (special && !solid ? 500 : HIT);
  const last = special ? from + (solid ? 960 : 500) : hit;
  const cues: Cue[] = [];
  if (blocked) cues.push({ name: 'block', at: solid ? 100 : HIT });
  cues.push(special ? { name: 'charge', at: from } : { name: 'whoosh', at: hit - LIFT });
  cues.push({ name: `hit-${element}`, at: hit });
  if (special) cues.push({ name: 'boom', at: last });
  if (by === 'foe') cues.push({ name: 'hurt', at: last });
  if (ko) cues.push({ name: 'ko', at: last + 250 });
  return cues;
}

// Tiếng khi hết trận, cho Brain Battle và đấu 2 người.
export const RESULT_SOUND = { won: 'win', lost: 'lose', draw: 'draw' } as const satisfies Record<string, SoundName>;
