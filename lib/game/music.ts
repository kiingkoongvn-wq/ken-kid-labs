// Nhạc nền của các game (specs/am-thanh.md, SND-12..14): giai điệu tự viết, trộn ngay trên máy bằng Web Audio, lặp vòng.
// Ở đây chỉ có bản nhạc và cách đánh từng nhịp; lúc nào bật, tắt nằm ở components/sound.tsx.

const NOTES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
// 'A4' → 440 Hz.
export function hz(note: string): number {
  const m = /^([A-G]#?)([1-7])$/.exec(note);
  if (!m) throw new Error(`Nốt nhạc lạ: ${note}`);
  return Math.round(44000 * 2 ** ((NOTES.indexOf(m[1]) - 9) / 12 + Number(m[2]) - 4)) / 100;
}

export const STEPS = 8; // mỗi ô nhịp có 8 nhịp nhỏ
const CHORDS = {
  Am: ['A2', 'E3', 'A3', 'C4'],
  C: ['C3', 'G3', 'C4', 'E4'],
  Dm: ['D3', 'A3', 'D4', 'F4'],
  E: ['E2', 'B2', 'E3', 'G#3'],
  Em: ['E2', 'B2', 'E3', 'G3'],
  F: ['F2', 'C3', 'F3', 'A3'],
  G: ['G2', 'D3', 'G3', 'B3'],
} as const;
type Chord = keyof typeof CHORDS;

type Sound = { wave: OscillatorType; gain: number; len: number }; // len: số nhịp nhỏ
type Tune = {
  step: number; // giây mỗi nhịp nhỏ
  wait: number; // giây chờ trước khi vào nhạc, để tiếng thắng, thua kêu xong
  chords: Chord[]; // mỗi ô nhịp một hợp âm
  lead: string[]; // mỗi ô 8 nhịp nhỏ, dấu chấm là nghỉ
  back: string; // 8 nhịp nhỏ: nốt thứ mấy của hợp âm, dấu chấm là nghỉ
  leadSound: Sound;
  backSound: Sound;
  kick: number[];
  hat: number[];
};

const battle: Tune = {
  step: 0.2,
  wait: 0,
  chords: ['Am', 'Am', 'F', 'G', 'Am', 'Am', 'F', 'E', 'C', 'G', 'C', 'Am', 'Dm', 'Am', 'F', 'E'],
  lead: [
    'A4 . E5 . C5 . B4 .', 'A4 B4 C5 . E5 . . .', 'F5 . E5 . C5 . B4 .', 'B4 C5 B4 . G4 . . .',
    'A4 . E5 . C5 . B4 .', 'A4 B4 C5 . E5 . A5 .', 'F5 . E5 . C5 . A4 .', 'B4 . G#4 . E4 . . .',
    'C5 . C5 D5 E5 . . .', 'D5 . B4 . G4 . . .', 'E5 . E5 F5 G5 . . .', 'E5 . C5 . A4 . . .',
    'F5 . E5 . D5 . C5 .', 'E5 . D5 . C5 . B4 .', 'C5 . B4 . A4 . B4 .', 'G#4 . B4 . E5 . . .',
  ],
  back: '0 0 2 0 0 2 0 1',
  leadSound: { wave: 'triangle', gain: 0.07, len: 1.8 },
  backSound: { wave: 'triangle', gain: 0.09, len: 0.9 },
  kick: [0, 4],
  hat: [2, 6, 7],
};

export const TUNES = {
  battle,
  boss: { ...battle, step: 0.16, kick: [0, 2, 4, 6], hat: [1, 3, 5, 7] }, // boss nổi giận: cùng giai điệu, dồn dập hơn
  map: {
    step: 0.25,
    wait: 2.5,
    chords: ['C', 'G', 'Am', 'F', 'C', 'G', 'F', 'C'],
    lead: [
      'E5 . G5 . E5 . C5 .', 'D5 . E5 D5 B4 . . .', 'C5 . E5 . C5 . A4 .', 'A4 . C5 . F5 . . .',
      'E5 . G5 . E5 . C5 .', 'D5 . E5 D5 G5 . . .', 'F5 . E5 . D5 . B4 .', 'C5 . . . G4 . . .',
    ],
    back: '0 . 2 . 1 . 2 .',
    leadSound: { wave: 'triangle', gain: 0.055, len: 1.6 },
    backSound: { wave: 'triangle', gain: 0.06, len: 1 },
    kick: [0],
    hat: [4],
  },
  // Lúc bé đang nghĩ: chậm, nhỏ, không trống.
  calm: {
    step: 0.36,
    wait: 1.5,
    chords: ['C', 'Am', 'F', 'G', 'C', 'Em', 'F', 'G'],
    lead: [
      'E5 . . . G5 . . .', '. . E5 . C5 . . .', 'A4 . . . C5 . . .', '. . D5 . B4 . . .',
      'E5 . . . C5 . . .', '. . B4 . G4 . . .', 'A4 . . . F5 . . .', '. . D5 . G4 . . .',
    ],
    back: '0 . 1 . 2 . 3 .',
    leadSound: { wave: 'sine', gain: 0.04, len: 3 },
    backSound: { wave: 'sine', gain: 0.035, len: 2.5 },
    kick: [],
    hat: [],
  },
} satisfies Record<string, Tune>;
export type TuneName = keyof typeof TUNES;

export type Beat = { hz: number; wave: OscillatorType; gain: number; len: number; drop?: boolean }; // drop: trống, cao độ rơi nhanh
export const lengthOf = (t: Tune) => t.lead.length * STEPS;

// Mọi nốt bắt đầu ở nhịp nhỏ thứ n (đếm mãi, tự lặp vòng).
export function beatsAt(name: TuneName, n: number): Beat[] {
  const t: Tune = TUNES[name];
  const at = n % lengthOf(t);
  const [bar, i] = [Math.floor(at / STEPS), at % STEPS];
  const out: Beat[] = [];
  const add = (note: string, s: Sound) => out.push({ hz: hz(note), wave: s.wave, gain: s.gain, len: s.len * t.step });
  const lead = t.lead[bar].split(' ')[i];
  if (lead !== '.') add(lead, t.leadSound);
  const back = t.back.split(' ')[i];
  if (back !== '.') add(CHORDS[t.chords[bar]][Number(back)], t.backSound);
  if (t.kick.includes(i)) out.push({ hz: 120, wave: 'sine', gain: 0.12, len: 0.14, drop: true });
  if (t.hat.includes(i)) out.push({ hz: 6500, wave: 'square', gain: 0.008, len: 0.03 });
  return out;
}

export function playBeats(ctx: BaseAudioContext, out: AudioNode, beats: readonly Beat[], at: number) {
  for (const b of beats) {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = b.wave;
    o.frequency.value = b.hz;
    if (b.drop) o.frequency.setTargetAtTime(45, at, 0.03);
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(b.gain, at + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, at + b.len);
    o.connect(g).connect(out);
    o.start(at);
    o.stop(at + b.len);
  }
}
