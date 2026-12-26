// Năm quái vật bản 2D (specs/battle.md, BTL-24), cùng thiết kế với bản 3D. Khung 200×200 và khớp trùng Fighter.tsx
// (vai 90,124; hông 84,158 và 104,158; cổ 98,108) nên dùng chung CSS .r-*; quay mặt sang phải, phóng to quanh chân.
import { BOSS_LOOK, Chest, Horns, INK, Pad, Spikes, claw, line, type Look } from './BossArt.tsx';
import { ACTORS, isBoss, type MonsterId } from './cast.ts';
import { PLAIN, scaleOf, type FoeLook } from './looks.ts';

const LOOK: Record<MonsterId, Look> = {
  ...BOSS_LOOK,
  drago: {
    fur: '#d8402c', hand: '#d8402c', foot: '#9c2432', iris: '#ffb21a', arm: 17, eye: [118, 66], fist: claw,
    back: (
      <>
        <path d="M66 150 C30 166 4 150 6 108 C22 128 44 126 70 124 z" fill="#d8402c" {...line} />
        <path d="M6 112 C-14 96 -2 78 4 62 C10 78 26 88 10 112 z" fill="#ff8a1f" {...line} />
        <path className="r-cloth" d="M80 120 C60 84 28 60 -6 58 C8 74 8 84 4 98 C22 92 32 98 36 112 C52 106 62 112 70 128 z" fill="#ff9a3a" {...line} />
      </>
    ),
    torso: (
      <>
        <path d="M70 118 C60 146 62 170 80 176 H114 C132 168 130 140 118 114 z" fill="#d8402c" {...line} />
        <path d="M96 116 C92 140 96 166 108 174 C128 168 126 138 116 116 z" fill="#ffdf9e" {...line} strokeWidth="3" />
        <path d="M98 134 h22 M98 148 h24 M102 162 h18" stroke="#e8b56a" strokeWidth="4" />
      </>
    ),
    head: (
      <>
        <path d="M78 40 C58 36 46 20 44 2 C62 12 80 14 96 34 z M98 34 C84 22 80 8 82 -8 C96 6 110 14 116 34 z" fill="#fff3d6" {...line} />
        <path d="M62 78 L40 72 L58 62 L42 48 L66 50 z" fill="#9c2432" {...line} />
        <path d="M60 74 C58 44 82 28 108 32 C130 36 140 52 144 64 C164 64 174 74 170 88 C166 98 140 102 124 108 C90 116 62 104 60 74 z" fill="#d8402c" {...line} />
        <path d="M168 88 C150 90 136 88 126 92 C128 100 138 104 144 102 C158 98 166 96 168 88 z" fill="#6d1420" {...line} strokeWidth="3" />
        <path d="M148 89 l4 9 l5 -9 z" fill="#fff" {...line} strokeWidth="2" />
        <circle cx="160" cy="74" r="3" fill={INK} />
      </>
    ),
  },
  kongo: {
    fur: '#6b4632', hand: '#d9a57c', foot: '#d9a57c', iris: '#ff8a2a', arm: 27, eye: [116, 66],
    fist: <path d="M106 142 h26 q8 14 0 26 h-24 q-10 -12 -2 -26 z M114 156 v11 M123 156 v11" fill="#d9a57c" {...line} />,
    back: <path d="M58 120 L42 108 L56 104 L46 88 L72 98 z" fill="#4a2e24" {...line} />,
    torso: (
      <>
        <path d="M58 112 C44 140 58 172 78 178 H116 C138 168 142 138 128 108 z" fill="#6b4632" {...line} />
        <path d="M92 118 q18 -8 34 0 q6 20 -10 24 q-22 2 -24 -24 z M96 144 q14 6 26 0 l-4 14 h-20 z" fill="#d9a57c" {...line} strokeWidth="3" />
        <path d="M62 162 H130 l-4 13 H72 z" fill="#c8452f" {...line} />
        <path d="M100 160 h16 v16 h-16 z" fill="#ffcf5a" {...line} />
      </>
    ),
    head: (
      <>
        <path d="M60 76 C54 50 62 36 74 26 L78 34 L88 16 L94 28 L108 14 L112 30 C134 34 144 50 144 70 C144 96 126 110 102 110 C76 110 62 96 60 76 z" fill="#6b4632" {...line} />
        <circle cx="68" cy="72" r="11" fill="#d9a57c" {...line} />
        <path d="M92 58 C110 48 138 50 146 60 C152 70 146 78 150 86 C152 104 132 112 114 108 C98 104 92 90 92 58 z" fill="#d9a57c" {...line} />
        <path d="M90 58 C108 44 134 46 150 58 L148 66 C130 56 108 56 92 66 z" fill="#4a2e24" {...line} strokeWidth="3" />
        <path d="M108 94 q18 6 36 -2 l-2 8 q-18 6 -32 2 z" fill="#5a1a1e" {...line} strokeWidth="3" />
        <path d="M114 95 l3 8 l4 -8 z M134 94 l3 7 l3 -8 z" fill="#fff" />
        <path d="M130 82 h2 M140 82 h2" {...line} />
      </>
    ),
  },
  raiju: {
    fur: '#4a4fc4', hand: '#dfe6ff', foot: '#dfe6ff', iris: '#36c8ff', arm: 17, eye: [116, 70], fist: claw,
    back: <path className="r-cloth" d="M74 158 L44 146 L50 134 L18 112 L28 100 L2 66 L44 92 L36 104 L66 124 L60 136 L84 146 z" fill="#ffd83a" {...line} />,
    torso: (
      <>
        <path d="M72 114 C64 140 68 166 82 172 H110 C122 160 124 136 116 112 z" fill="#4a4fc4" {...line} />
        <path d="M98 116 C96 140 100 160 108 170 C122 158 122 134 114 114 z" fill="#dfe6ff" {...line} strokeWidth="3" />
      </>
    ),
    top: <path d="M54 118 L66 104 L62 92 L132 96 L140 112 L126 116 L126 132 L112 122 L104 140 L94 124 L80 136 L76 120 z" fill="#ffd83a" {...line} />,
    head: (
      <>
        <path d="M70 52 L50 4 L92 32 z M100 32 L112 -8 L128 40 z" fill="#4a4fc4" {...line} />
        <path d="M72 42 L62 18 L82 34 z M108 30 L113 8 L121 36 z" fill="#ffd83a" />
        <path d="M66 62 L42 58 L60 74 L40 84 L64 88 L54 102 L80 100 z" fill="#ffd83a" {...line} />
        <path d="M62 74 C62 46 84 32 106 34 C130 36 140 52 142 68 C158 70 166 78 162 88 C156 102 126 110 104 110 C78 110 62 98 62 74 z" fill="#4a4fc4" {...line} />
        <path d="M118 82 C130 72 156 70 163 82 C164 98 140 106 122 104 C112 100 110 90 118 82 z" fill="#dfe6ff" {...line} strokeWidth="3" />
        <path d="M130 93 q14 3 28 -4" fill="none" {...line} />
        <path d="M138 94 l3 8 l4 -9 z" fill="#fff" {...line} strokeWidth="2" />
        <ellipse cx="159" cy="77" rx="6" ry="5" fill={INK} />
        <path d="M94 34 L104 46 L98 48 L108 62 L90 48 L96 46 z" fill="#ffd83a" {...line} strokeWidth="3" />
      </>
    ),
  },
  gale: {
    fur: '#1fa79a', hand: '#1fa79a', foot: '#ffb52e', iris: '#ff8a1f', arm: 19, eye: [118, 66],
    fist: <path d="M84 120 C100 120 126 136 134 152 L120 154 L124 170 L108 160 L106 178 L94 162 L84 174 C76 156 76 136 84 120 z" fill="#0f5f6a" {...line} />,
    back: (
      <>
        <path className="r-cloth" d="M78 156 L18 136 L30 154 L10 162 L34 170 L24 184 L80 172 z" fill="#0f5f6a" {...line} />
        <path d="M112 118 C140 104 156 84 160 62 L168 84 L180 78 L176 100 L188 100 C178 126 150 142 118 142 z" fill="#59cfc0" {...line} />
      </>
    ),
    torso: (
      <>
        <path d="M70 116 C54 146 66 172 84 178 H108 C134 170 134 140 118 112 z" fill="#1fa79a" {...line} />
        <path d="M94 118 C88 144 94 168 106 176 C130 166 128 138 116 116 z" fill="#eafff6" {...line} strokeWidth="3" />
        <path d="M102 136 q5 6 10 0 M108 148 q5 6 10 0 M100 158 q5 6 10 0" fill="none" stroke="#9fe6d4" strokeWidth="4" strokeLinecap="round" />
      </>
    ),
    head: (
      <>
        <path d="M82 40 C60 34 44 20 34 0 C56 6 72 8 88 24 C84 10 84 -4 76 -20 C98 -8 110 8 112 34 z" fill="#ffb52e" {...line} />
        <path d="M136 62 C158 58 178 72 178 94 C166 86 152 90 138 90 z" fill="#ffb52e" {...line} />
        <path d="M136 88 C150 88 158 92 162 100 C150 104 138 102 130 96 z" fill="#e8861c" {...line} />
        <path d="M62 74 C60 46 82 30 104 32 C130 34 142 52 142 74 C142 98 124 110 102 110 C78 110 64 98 62 74 z" fill="#1fa79a" {...line} />
        <path d="M98 78 C100 54 118 46 136 54 C146 70 144 96 126 106 C108 106 98 96 98 78 z" fill="#eafff6" {...line} strokeWidth="3" />
      </>
    ),
  },
  golmo: {
    fur: '#48678f', hand: '#a8e6ff', foot: '#6f93bd', iris: '#25b8ff', arm: 26, eye: [116, 74],
    fist: <path d="M100 140 L128 134 L142 150 L136 170 L110 174 L98 160 z M112 140 L118 156 L112 172 M118 156 L140 152" fill="#a8e6ff" {...line} />,
    back: <path d="M66 116 L36 84 L62 92 L56 58 L84 98 z" fill="#a8e6ff" {...line} />,
    torso: (
      <>
        <path d="M58 116 L74 102 L122 102 L136 120 L128 154 L114 178 H80 L64 156 z" fill="#6f93bd" {...line} />
        <path d="M64 156 L128 152 L114 178 H80 z" fill="#48678f" {...line} />
        <path d="M108 112 L122 130 L112 152 L98 132 z" fill="#a8e6ff" {...line} />
        <path d="M110 114 L112 150" stroke="#e6fbff" strokeWidth="4" />
      </>
    ),
    head: (
      <>
        <path d="M74 50 L70 18 L90 38 L100 4 L112 38 L130 16 L128 50 z" fill="#a8e6ff" {...line} />
        <path d="M64 58 L82 42 L126 42 L144 58 L142 86 L126 108 L82 108 L66 90 z" fill="#6f93bd" {...line} />
        <path d="M94 56 L148 54 L148 66 L96 70 z M80 94 L142 88 L126 108 L84 108 z" fill="#48678f" {...line} />
        <path d="M102 90 h34 M110 90 v8 M119 90 v8 M128 89 v8" stroke="#e6fbff" strokeWidth="5" />
      </>
    ),
  },
};

function Leg({ x, part, k }: { x: number; part: 'front' | 'back'; k: Look }) {
  return (
    <g data-part={`leg-${part}`} className={`r-leg r-leg-${part}`}>
      <ellipse cx={x} cy="166" rx="16" ry="18" fill={k.fur} {...line} />
      <path d={`M${x - 14} 178 h22 q14 2 15 14 h-37 z`} fill={k.foot} {...line} />
    </g>
  );
}

export default function Monster({ who, look = PLAIN, face = 'ready', flip = false, className = '' }: { who: MonsterId; look?: FoeLook; face?: 'ready' | 'hit' | 'glad'; flip?: boolean; className?: string }) {
  const k = LOOK[who];
  const [x, y] = k.eye;
  const rank = isBoss(who) ? 0 : look.rank; // boss có hình riêng, không mặc giáp của quái vật thường
  const big = (1.2 * scaleOf(look) * (look.boss ? 1.2 : 1)).toFixed(3);
  const tone = look.rage ? 'saturate(1.5) hue-rotate(-14deg) brightness(1.08)' : rank === 1 ? 'saturate(.7) brightness(1.22)' : undefined;
  const color = look.rage ? '#ff5a2c' : ACTORS[who].color;
  return (
    <svg viewBox="0 0 200 200" data-monster={who} aria-hidden="true" focusable="false" className={`btl-rig block overflow-visible ${flip ? '-scale-x-100' : ''} ${className}`}>
      <g transform={`translate(96 192) scale(${big}) translate(-96 -192)`} style={tone ? { filter: tone } : undefined}>
        <ellipse className="r-shadow" cx="96" cy="192" rx="62" ry="9" fill="#0d1a14" opacity=".4" />
        {look.rank >= 2 && <ellipse cx="96" cy="190" rx={66 + look.rank * 5} ry={10 + look.rank} fill="none" stroke={color} strokeWidth={2 + look.rank / 2} opacity=".8" />}
        {(look.rank >= 3 || look.rage) && <circle cx="96" cy="104" r={74 + look.rank * 5} fill={color} opacity={look.rage ? 0.4 : 0.1 + look.rank * 0.03} />}
        {(rank === 5 || look.rage) && <Spikes color={color} />}
        {k.back}
        <Leg part="back" x={82} k={k} />
        <Leg part="front" x={108} k={k} />
        <path d="M112 124 L138 142" stroke={INK} strokeWidth={k.arm + 8} strokeLinecap="round" />
        <path d="M112 124 L138 142" stroke={k.fur} strokeWidth={k.arm} strokeLinecap="round" />
        <g className="r-body">
          {k.torso}
          {rank >= 3 && <Chest rank={rank} />}
        </g>
        <g data-part="head" className="r-head">
          {k.top}
          {k.head}
          {rank >= 2 && <Horns rank={rank} />}
          {rank >= 4 && <circle cx={x + 2} cy={y + 5} r="16" fill={color} opacity=".45" />}
          {face === 'ready' ? (
            <g className="r-eyes">
              <circle cx={x} cy={y + 4} r="9" fill="#fffbe8" stroke={INK} strokeWidth="3" />
              <circle cx={x + 2} cy={y + 5} r="6" fill={k.iris} />
              <ellipse cx={x + 3} cy={y + 5} rx="3" ry="5" fill={INK} />
              <path d={`M${x - 14} ${y - 10} L${x + 12} ${y}`} stroke={INK} strokeWidth="6" strokeLinecap="round" />
            </g>
          ) : (
            <path d={face === 'hit' ? `M${x - 8} ${y - 4} l14 8 l-14 8` : `M${x - 9} ${y + 8} q9 -14 18 0`} fill="none" stroke={INK} strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
          )}
        </g>
        <g data-part="arm" className="r-arm">
          <path d="M90 124 L117 146" stroke={INK} strokeWidth={k.arm + 8} strokeLinecap="round" />
          <path d="M90 124 L117 146" stroke={k.fur} strokeWidth={k.arm} strokeLinecap="round" />
          <circle cx="122" cy="148" r={k.arm * 0.55} fill={k.hand} {...line} />
          {k.fist}
          {rank >= 3 && <Pad rank={rank} />}
        </g>
      </g>
    </svg>
  );
}
