// Năm boss bản 2D (specs/ban-do.md, MAP-21) và phần mọc thêm khi quái vật lên cấp (MAP-18), cùng khung 200×200 với Monster.tsx.
import type { ReactNode } from 'react';
import type { BossId } from './cast.ts';

export const INK = '#1d1626';
export const line = { stroke: INK, strokeWidth: 4, strokeLinejoin: 'round', strokeLinecap: 'round' } as const;
export type Look = { fur: string; hand: string; foot: string; iris: string; arm: number; eye: [number, number]; back: ReactNode; torso: ReactNode; head: ReactNode; top?: ReactNode; fist?: ReactNode };
export const claw = <path d="M118 150 l3 13 l5 -11 l5 10 l3 -13" fill="#fff3d6" {...line} strokeWidth="3" />;

export const BOSS_LOOK: Record<BossId, Look> = {
  kaede: {
    fur: '#8a5a3a', hand: '#5b3826', foot: '#5b3826', iris: '#ffcf3a', arm: 22, eye: [116, 72], fist: claw,
    back: <path d="M60 128 C40 124 34 104 46 92 C40 76 58 66 70 74 L82 104 z" fill="#d8432f" {...line} />,
    torso: (
      <>
        <path d="M66 108 C58 132 60 156 52 178 H132 C126 156 128 132 124 106 z" fill="#8a5a3a" {...line} />
        <path d="M78 118 V172 M92 114 V146 M112 116 V174" stroke="#5b3826" strokeWidth="5" strokeLinecap="round" />
        <path d="M58 142 q36 14 72 0 v12 q-36 14 -72 0 z" fill="#fff1cf" {...line} />
        <path d="M82 158 l8 8 l-6 4 l8 10 M106 158 l8 8 l-6 4 l8 10" fill="none" stroke="#fff" strokeWidth="5" />
      </>
    ),
    head: (
      <>
        <path d="M70 48 C72 40 128 40 134 50 C142 74 138 96 126 108 C108 114 88 112 76 106 C64 90 64 68 70 48 z" fill="#8a5a3a" {...line} />
        <path d="M52 20 L38 -10 M46 8 L30 6 M138 18 L156 -8 M146 8 L160 10" stroke={INK} strokeWidth="11" strokeLinecap="round" />
        <path d="M52 20 L38 -10 M46 8 L30 6 M138 18 L156 -8 M146 8 L160 10" stroke="#5b3826" strokeWidth="5" strokeLinecap="round" />
        <path d="M50 58 C30 52 32 28 50 26 C48 4 78 -10 92 4 C104 -14 136 -4 134 16 C156 16 162 42 144 54 C130 62 118 48 104 56 C88 64 72 50 50 58 z" fill="#d8432f" {...line} />
        <path d="M58 44 C50 34 62 24 70 32 C74 20 90 22 90 34 C82 46 68 48 58 44 z M112 30 C116 18 132 22 130 34 C124 44 114 40 112 30 z" fill="#f08a2e" />
        <path d="M100 60 L146 62 L142 74 L102 70 z" fill="#5b3826" {...line} strokeWidth="3" />
        <path d="M108 94 q14 8 26 0" fill="none" {...line} />
        <path d="M84 108 C90 98 104 104 108 110 C116 100 130 102 130 110 C124 124 92 126 84 108 z" fill="#f08a2e" {...line} />
      </>
    ),
  },
  tengu: {
    fur: '#24505e', hand: '#d43f33', foot: '#a8744a', iris: '#ffd83a', arm: 20, eye: [116, 66],
    fist: <path d="M122 146 C130 118 150 102 172 98 C170 108 178 112 184 112 C178 122 184 128 190 132 C178 136 178 144 182 152 C164 158 142 156 122 146 z" fill="#1f8a76" {...line} />,
    back: <path className="r-cloth" d="M80 126 C56 92 28 62 -8 46 C-4 62 -4 70 -10 82 C4 82 8 90 6 102 C20 100 26 108 26 120 C38 116 46 122 50 134 C60 128 70 132 76 144 z" fill="#2a2740" {...line} />,
    torso: (
      <>
        <path d="M72 112 C64 138 60 160 54 176 H130 C126 156 122 134 116 110 z" fill="#24505e" {...line} />
        <path d="M80 112 L102 146 L124 112" fill="none" stroke="#f6f1e4" strokeWidth="9" />
        <circle cx="90" cy="128" r="7" fill="#ff9d3c" {...line} strokeWidth="3" />
        <circle cx="114" cy="128" r="7" fill="#ff9d3c" {...line} strokeWidth="3" />
        <path d="M62 148 h64 v12 h-66 z" fill="#ffc53d" {...line} />
      </>
    ),
    head: (
      <>
        <path d="M84 34 L52 22 L62 40 L32 42 L52 56 L26 70 L52 76 L36 96 L62 94 L72 108 L96 60 z" fill="#f6f1e4" {...line} />
        <path d="M64 72 C62 46 84 32 106 34 C130 36 142 52 142 72 C142 96 126 110 104 110 C80 110 66 96 64 72 z" fill="#d43f33" {...line} />
        <path d="M134 68 C152 66 176 66 192 72 C194 80 188 84 182 84 C164 84 150 88 136 86 z" fill="#e85a48" {...line} />
        <path d="M96 100 q18 4 36 -2 L128 130 L118 116 L110 136 L102 114 z" fill="#f6f1e4" {...line} />
        <path d="M94 54 L146 46 L142 57 L100 63 z" fill="#f6f1e4" {...line} strokeWidth="3" />
        <path d="M96 34 L102 12 H120 L124 36 z" fill="#2a2740" {...line} />
      </>
    ),
  },
  setsuga: {
    fur: '#eef6ff', hand: '#5b8fd0', foot: '#5b8fd0', iris: '#7df3ff', arm: 29, eye: [116, 68],
    fist: <path d="M106 142 h26 q8 14 0 26 h-24 q-10 -12 -2 -26 z M126 146 l16 2 l-12 7 l14 4 l-14 6" fill="#5b8fd0" {...line} />,
    back: <path d="M64 126 L26 108 L56 106 L32 72 L70 92 L64 56 L90 98 z" fill="#8fdcff" {...line} />,
    torso: (
      <>
        <path d="M54 112 C42 138 56 164 62 178 L74 168 L84 180 L96 168 L108 180 L118 168 L130 176 C142 156 140 132 130 108 z" fill="#eef6ff" {...line} />
        <path d="M92 118 q20 -8 36 0 q6 20 -12 24 q-24 2 -24 -24 z" fill="#5b8fd0" {...line} strokeWidth="3" />
        <path d="M58 150 q36 12 76 0 v11 q-38 12 -74 0 z" fill="#2f5fa8" {...line} />
        <path d="M100 148 l10 -8 l10 8 l-10 20 z" fill="#e6fbff" {...line} strokeWidth="3" />
      </>
    ),
    head: (
      <>
        <path d="M74 44 C48 46 34 28 36 2 C48 18 62 20 86 28 z M124 36 C146 34 158 18 156 -6 C146 10 130 12 112 22 z" fill="#8fdcff" {...line} />
        <path d="M60 78 L46 66 L58 58 L52 42 L70 44 L76 24 L90 34 L102 16 L112 32 L130 26 L132 44 C146 54 148 72 144 86 C138 104 122 112 102 112 L92 122 L86 110 L70 114 L70 100 L54 96 z" fill="#eef6ff" {...line} />
        <path d="M94 62 C112 52 138 54 146 64 C150 84 144 104 122 106 C102 104 92 88 94 62 z" fill="#5b8fd0" {...line} />
        <path d="M92 58 C108 46 134 48 150 58 L146 68 C130 58 108 58 94 66 z" fill="#eef6ff" {...line} strokeWidth="3" />
        <path d="M108 92 q18 8 34 -2 l-4 10 q-16 6 -28 0 z" fill="#1c2f5c" {...line} strokeWidth="3" />
        <path d="M112 100 l4 -11 l5 11 z M130 99 l4 -11 l4 9 z" fill="#fff" />
      </>
    ),
  },
  narukami: {
    fur: '#5a3bb0', hand: '#2f1f6b', foot: '#ffcf3d', iris: '#fff25a', arm: 22, eye: [116, 74],
    back: (
      <>
        <circle cx="84" cy="92" r="82" fill="none" stroke={INK} strokeWidth="12" />
        <circle cx="84" cy="92" r="82" fill="none" stroke="#ffcf3d" strokeWidth="5" />
        {[[3, 82], [14, 46], [40, 20], [128, 22], [154, 46], [165, 88], [8, 122]].map(([x, y]) => (
          <g key={x}>
            <circle cx={x} cy={y} r="17" fill="#b8402f" {...line} />
            <circle cx={x} cy={y} r="10" fill="#fff1cf" />
            <circle cx={x} cy={y} r="3.5" fill="#2f1f6b" />
          </g>
        ))}
      </>
    ),
    torso: (
      <>
        <path d="M68 112 L62 178 H132 L122 110 z" fill="#2f1f6b" {...line} />
        <path d="M72 116 h50 l2 14 h-54 z M70 132 h56 l2 13 h-60 z M66 158 h64 l4 18 h-72 z" fill="#5a3bb0" {...line} />
        <path d="M64 146 h64 v11 h-65 z" fill="#ffcf3d" {...line} />
        <circle cx="102" cy="130" r="8" fill="#ffcf3d" {...line} strokeWidth="3" />
      </>
    ),
    top: <path d="M62 108 h32 l4 26 h-40 z" fill="#ffcf3d" {...line} />,
    head: (
      <>
        <path d="M68 66 L46 102 L70 110 L82 96 z" fill="#5a3bb0" {...line} />
        <path d="M68 72 C68 50 86 40 106 40 C130 40 142 56 142 74 C142 96 126 108 104 108 C82 108 68 94 68 72 z" fill="#7fb4ff" {...line} />
        <path d="M94 92 h48 q-4 20 -24 20 q-20 0 -24 -20 z" fill="#2f1f6b" {...line} />
        <path d="M106 96 h26 l-4 6 h-18 z" fill="#fff6dc" />
        <path d="M58 60 C58 28 82 16 104 16 C130 16 150 34 150 60 z" fill="#5a3bb0" {...line} />
        <path d="M54 54 h100 v9 h-100 z" fill="#ffcf3d" {...line} />
        <path d="M112 50 L78 36 L88 24 L58 -8 L104 14 L98 26 L120 42 z M120 50 L146 32 L138 22 L166 -8 L132 8 L134 22 L116 38 z" fill="#ffcf3d" {...line} />
        <circle cx="117" cy="48" r="7" fill="#ff6a5a" {...line} strokeWidth="3" />
      </>
    ),
  },
  ryuo: {
    fur: '#4a2038', hand: '#4a2038', foot: '#2a1226', iris: '#ff4a2a', arm: 19, eye: [118, 66], fist: claw,
    back: (
      <>
        <path d="M66 150 C30 166 0 148 2 102 C20 124 44 126 70 122 z" fill="#4a2038" {...line} />
        <path d="M2 108 C-22 88 -8 66 0 46 C8 66 28 80 8 108 z" fill="#ff6a1f" {...line} />
        <path className="r-cloth" d="M80 120 C62 74 26 40 -18 34 C-4 54 -4 68 -10 86 C12 78 26 86 30 104 C48 96 62 104 70 128 z" fill="#ff6a1f" {...line} />
        <path className="r-cloth" d="M76 116 C60 88 36 66 8 58 C16 70 16 76 14 84 C28 80 36 86 40 96 C52 92 62 98 70 116 z" fill="#ffc53d" />
      </>
    ),
    torso: (
      <>
        <path d="M68 118 C58 146 60 170 80 176 H114 C134 168 132 140 120 114 z" fill="#4a2038" {...line} />
        <path d="M96 116 C92 140 96 166 108 174 C128 168 126 138 116 116 z" fill="#ffc53d" {...line} strokeWidth="3" />
        <path d="M98 134 h22 M98 148 h24 M102 162 h18" stroke="#ff6a1f" strokeWidth="4" />
        <path d="M106 112 l9 10 l-9 11 l-9 -11 z" fill="#ff3b2f" {...line} strokeWidth="3" />
      </>
    ),
    head: (
      <>
        <path d="M78 42 C54 34 40 14 38 -12 C58 2 80 8 98 34 z M98 34 C84 18 80 0 84 -22 C100 -2 114 8 118 34 z" fill="#ffe9b8" {...line} />
        <path d="M62 80 L34 76 L56 64 L32 50 L60 50 L44 32 L74 42 z" fill="#ff6a1f" {...line} />
        <path d="M60 74 C58 44 82 28 108 32 C130 36 140 52 144 64 C164 64 174 74 170 88 C166 98 140 102 124 108 C90 116 62 104 60 74 z" fill="#4a2038" {...line} />
        <path d="M168 88 C150 90 136 88 126 92 C128 100 138 104 144 102 C158 98 166 96 168 88 z" fill="#8a1a14" {...line} strokeWidth="3" />
        <path d="M148 89 l4 9 l5 -9 z M134 91 l4 8 l4 -9 z" fill="#fff" {...line} strokeWidth="2" />
        <path d="M82 42 L78 16 L92 28 L102 8 L112 28 L126 16 L124 42 z" fill="#ffc53d" {...line} />
        <circle cx="103" cy="34" r="5" fill="#ff3b2f" />
        <path d="M158 80 C176 76 184 62 178 48" fill="none" stroke="#ffc53d" strokeWidth="5" strokeLinecap="round" />
      </>
    ),
  },
};

// Sừng, giáp, vân sáng và gai năng lượng vẽ chồng lên quái vật thường; tọa độ theo khớp chung. Chỉ số là cấp 0–5.
const METAL = ['', '', '#c9b48a', '#aeb9cf', '#3f4468', '#2b2036'];
const TRIM = ['', '', '#fff3d6', '#ffcf5a', '#7dffe0', '#ffc53d'];
export const Spikes = ({ color }: { color: string }) => <path d="M80 128 L-4 104 L52 100 L4 50 L64 80 L42 6 L88 74 z" fill={color} opacity=".75" stroke="#fff" strokeWidth="3" strokeLinejoin="round" />;
export const Chest = ({ rank }: { rank: number }) => (
  <>
    <path d="M80 114 L128 112 L130 138 L106 156 L82 140 z" fill={METAL[rank]} {...line} />
    <path d="M106 122 l8 9 l-8 10 l-8 -10 z" fill={TRIM[rank]} {...line} strokeWidth="3" />
    {rank >= 4 && <path d="M86 122 l8 16 M126 120 l-7 16" stroke={TRIM[rank]} strokeWidth="4" strokeLinecap="round" />}
  </>
);
export const Pad = ({ rank }: { rank: number }) => (
  <>
    {rank >= 4 && <path d="M74 112 L60 92 L84 102 L88 82 L98 104 z" fill={TRIM[rank]} {...line} strokeWidth="3" />}
    <path d="M66 128 C64 106 80 98 92 100 C108 102 114 116 112 130 z" fill={METAL[rank]} {...line} />
    <path d="M65 126 h48" stroke={TRIM[rank]} strokeWidth="5" strokeLinecap="round" />
  </>
);
export const Horns = ({ rank }: { rank: number }) => (
  <>
    <path d="M66 56 C44 54 30 40 32 18 C44 32 58 36 78 42 z M126 42 C146 38 154 24 150 4 C140 16 128 22 112 32 z" fill={rank > 3 ? TRIM[rank] : '#efe2c0'} {...line} />
    {rank >= 4 && <path d="M64 56 C82 38 120 36 144 52 L142 60 C120 46 84 48 66 64 z" fill={METAL[rank]} {...line} />}
  </>
);
