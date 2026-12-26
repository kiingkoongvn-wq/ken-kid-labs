// Chiến binh của Brain Battle (specs/battle.md, BTL-19): dáng người đầu to, tự vẽ bằng SVG, không tài nguyên ngoài.
// Khung 200×200, chân chạm y = 192, quay mặt sang phải; đối thủ lật bằng CSS. Mỗi bộ phận là một nhóm data-part riêng
// để CSS (.r-* trong app/globals.css) xoay quanh khớp. Khớp vai 90,124; hông 84,158 và 104,158; cổ 98,108.
import type { ReactNode } from 'react';

export type FighterId = 'ren' | 'sora' | 'yuki' | 'tora';
export const FIGHTER_IDS: FighterId[] = ['ren', 'sora', 'yuki', 'tora'];
export const isFighter = (v: unknown): v is FighterId => FIGHTER_IDS.includes(v as FighterId);

export type FighterInfo = { name: string; kind: string; ja: string; move: string; moveJa: string; hits: [string, string]; color: string; glow: string };
export const FIGHTERS: Record<FighterId, FighterInfo> = {
  ren: { name: 'Ren', kind: 'Samurai', ja: '侍', move: 'Crimson Slash', moveJa: '紅蓮斬', hits: ['一文字!', '燕返し!'], color: '#ff7a45', glow: '#b3261e' },
  sora: { name: 'Sora', kind: 'Ninja', ja: '忍者', move: 'Shuriken Storm', moveJa: '手裏剣嵐', hits: ['苦無突き!', '影走り!'], color: '#7ff0c8', glow: '#4b3a9e' },
  yuki: { name: 'Yuki', kind: 'Snow guard', ja: '雪の番人', move: 'Snow Moon', moveJa: '雪月花', hits: ['薙ぎ払い!', '氷月!'], color: '#a9e4ff', glow: '#2b7fb8' },
  tora: { name: 'Tora', kind: 'Oni', ja: '鬼', move: 'Thunder Drum', moveJa: '雷神太鼓', hits: ['鬼殴り!', '地割れ!'], color: '#ffe26b', glow: '#b86a00' },
};

const INK = '#1d1626';
const line = { stroke: INK, strokeWidth: 4, strokeLinejoin: 'round', strokeLinecap: 'round' } as const;

type Look = { skin: string; sleeve: string; leg: string; foot: string; back?: ReactNode; torso: ReactNode; hair: ReactNode; hairBack?: ReactNode; shoulder?: ReactNode; weapon: ReactNode };

const LOOK: Record<FighterId, Look> = {
  ren: {
    skin: '#f6c9a0',
    sleeve: '#d8392f',
    leg: '#3a2b3f',
    foot: '#e8dcc4',
    hairBack: <path className="r-cloth" d="M66 42 C44 18 24 24 12 44 C26 42 30 50 24 66 C42 62 56 60 68 56 z" fill="#3b2230" {...line} />,
    torso: (
      <>
        <path d="M74 112 H114 L124 164 H66 z" fill="#c22f28" {...line} />
        <path d="M70 128 H118 M68 142 H121" stroke="#ffcf5a" strokeWidth="4" />
        <path d="M66 148 h58 v9 h-58 z" fill="#2c2238" {...line} />
        <path d="M88 112 l10 14 l10 -14" fill="#fff3dc" {...line} />
      </>
    ),
    hair: (
      <>
        <path d="M56 84 C48 40 74 24 102 24 C130 24 146 42 143 62 L130 52 L122 64 L108 50 L94 66 L84 56 L76 72 L74 90 z" fill="#3b2230" {...line} />
        <path d="M57 58 C84 44 118 42 143 54 L143 63 C116 52 86 54 58 68 z" fill="#ff5a3c" {...line} strokeWidth="3" />
      </>
    ),
    shoulder: <path d="M74 112 h30 l6 20 h-38 z" fill="#e8483a" {...line} />,
    weapon: (
      <>
        <path d="M108 152 L132 136" stroke={INK} strokeWidth="11" strokeLinecap="round" />
        <path d="M109 151 L130 137" stroke="#2f6f8f" strokeWidth="5" strokeLinecap="round" />
        <path d="M130 130 C158 118 184 98 200 70 C196 104 172 128 138 144 z" fill="#eef4fb" {...line} />
        <path d="M140 137 C166 124 184 106 195 86" fill="none" stroke="#9fb4cc" strokeWidth="4" />
        <path d="M126 126 L140 148" stroke={INK} strokeWidth="11" strokeLinecap="round" />
        <path d="M127 128 L139 146" stroke="#ffcf5a" strokeWidth="5" strokeLinecap="round" />
      </>
    ),
  },
  sora: {
    skin: '#f3c39a',
    sleeve: '#4a3f86',
    leg: '#3a3170',
    foot: '#2a2350',
    back: (
      <>
        <path className="r-cloth" d="M80 112 C54 104 36 116 8 104 C16 120 8 126 2 134 C32 142 58 134 84 124 z" fill="#35d6a0" {...line} />
        <path d="M52 170 L78 100" stroke={INK} strokeWidth="11" strokeLinecap="round" />
        <path d="M53 168 L77 102" stroke="#8d6b4a" strokeWidth="5" strokeLinecap="round" />
      </>
    ),
    torso: (
      <>
        <path d="M74 112 H114 L120 164 H68 z" fill="#4a3f86" {...line} />
        <path d="M78 114 L112 148 M110 114 L76 148" stroke="#2a2350" strokeWidth="6" />
        <path d="M67 146 h54 v11 h-54 z" fill="#35d6a0" {...line} />
      </>
    ),
    hair: (
      <>
        {/* Mũ trùm kín, chỉ hở mắt. */}
        <path fillRule="evenodd" d="M54 78 C50 36 74 22 102 22 C132 22 148 46 144 76 C142 104 122 114 98 113 C70 112 56 102 54 78 z M88 64 C104 58 128 58 143 64 L142 86 C126 92 102 92 88 86 z" fill="#4a3f86" {...line} />
        <path d="M86 40 h54 v15 h-56 z" fill="#c9d3e6" {...line} />
        <path d="M112 41 l3 5 l5 2 l-5 2 l-3 5 l-3 -5 l-5 -2 l5 -2 z" fill={INK} />
        <path d="M70 108 C86 118 116 118 130 106 L126 122 C108 128 88 128 72 122 z" fill="#35d6a0" {...line} />
      </>
    ),
    weapon: (
      <>
        <path d="M112 150 L134 136" stroke={INK} strokeWidth="11" strokeLinecap="round" />
        <path d="M113 149 L133 137" stroke="#35d6a0" strokeWidth="5" strokeLinecap="round" />
        <path d="M134 122 L176 108 L144 144 z" fill="#dfe8f5" {...line} />
        <path d="M140 134 L172 111" stroke="#8fa3c0" strokeWidth="4" />
        <circle cx="108" cy="153" r="6" fill="none" {...line} />
      </>
    ),
  },
  yuki: {
    skin: '#fbdcc6',
    sleeve: '#cfeeff',
    leg: '#2b5f8c',
    foot: '#f4f7ff',
    hairBack: <path className="r-cloth" d="M62 60 C36 88 44 128 26 158 C48 160 70 146 80 118 z" fill="#dfe6f5" {...line} />,
    torso: (
      <>
        <path d="M74 112 H114 L128 168 H62 z" fill="#8fd4f5" {...line} />
        <path d="M64 160 L127 160" stroke="#fff" strokeWidth="6" />
        <path d="M68 140 h54 v13 h-54 z" fill="#2b5f8c" {...line} />
        <path d="M72 110 C84 122 108 122 120 110 L124 122 C106 134 84 134 68 122 z" fill="#fff" {...line} />
      </>
    ),
    hair: (
      <>
        <path d="M56 92 C44 44 72 22 102 22 C132 22 148 46 143 74 L134 58 C116 60 98 54 90 48 C88 62 80 74 74 96 C70 106 60 104 56 92 z" fill="#f2f5ff" {...line} />
        <path d="M66 36 l5 -11 l5 11 l11 0 l-8 8 l5 11 l-13 -6 l-12 6 l4 -11 l-8 -8 z" fill="#6fd0ff" {...line} strokeWidth="3" />
      </>
    ),
    weapon: (
      <>
        <path d="M66 178 L172 106" stroke={INK} strokeWidth="11" strokeLinecap="round" />
        <path d="M66 178 L172 106" stroke="#7a4fae" strokeWidth="5" strokeLinecap="round" />
        <path d="M164 98 C186 96 206 80 212 54 C222 88 206 114 178 118 z" fill="#eef9ff" {...line} />
        <path d="M178 109 C198 104 210 90 213 72" fill="none" stroke="#8cc7e6" strokeWidth="4" />
        <path d="M160 100 L172 118" stroke="#6fd0ff" strokeWidth="7" strokeLinecap="round" />
      </>
    ),
  },
  tora: {
    skin: '#e9a06c',
    sleeve: '#e9a06c',
    leg: '#4a3324',
    foot: '#2d2018',
    torso: (
      <>
        <path d="M74 112 H114 L122 164 H68 z" fill="#e9a06c" {...line} />
        <path d="M74 112 L94 112 L112 164 H68 z" fill="#ffc53d" {...line} />
        <path d="M74 126 l12 5 M72 140 l15 4 M100 130 l-9 7" stroke={INK} strokeWidth="5" strokeLinecap="round" />
        <path d="M66 146 h58 v13 h-58 z" fill="#8e2f8f" {...line} />
      </>
    ),
    hair: (
      <>
        <path d="M54 92 L46 70 L56 66 L48 44 L64 46 L66 24 L82 34 L94 14 L104 30 L124 16 L126 36 L144 38 L143 62 L130 52 L120 62 L108 50 L96 64 L86 54 L78 78 L74 92 z" fill="#f0622d" {...line} />
        <path d="M80 34 L72 4 L98 28 z M116 28 L132 2 L134 34 z" fill="#fff1c9" {...line} />
        <path d="M120 97 l4 9 l4 -10 z" fill="#fff" stroke={INK} strokeWidth="2" />
      </>
    ),
    shoulder: <path d="M96 140 l12 -13 l12 11 l-13 13 z" fill="#8e2f8f" {...line} strokeWidth="3" />,
    weapon: (
      <>
        <path d="M106 154 L142 128" stroke={INK} strokeWidth="13" strokeLinecap="round" />
        <path d="M107 153 L140 129" stroke="#c98b4a" strokeWidth="6" strokeLinecap="round" />
        <path d="M130 118 L178 62 C192 52 214 72 206 88 L152 142 C142 146 126 132 130 118 z" fill="#5d6684" {...line} />
        {[[150, 114], [166, 96], [182, 78], [160, 126], [178, 108], [195, 90]].map(([x, y]) => (
          <circle key={x} cx={x} cy={y} r="4.5" fill="#ffe26b" stroke={INK} strokeWidth="2.5" />
        ))}
      </>
    ),
  },
};

function Leg({ part, x, look }: { part: 'front' | 'back'; x: number; look: Look }) {
  return (
    <g data-part={`leg-${part}`} className={`r-leg r-leg-${part}`}>
      <path d={`M${x - 9} 152 h18 l1 32 h-20 z`} fill={look.leg} {...line} />
      <path d={`M${x - 11} 180 h18 q12 1 13 12 h-31 z`} fill={look.foot} {...line} />
    </g>
  );
}

export default function Fighter({ who, face = 'ready', flip = false, className = '' }: { who: FighterId; face?: 'ready' | 'hit' | 'glad'; flip?: boolean; className?: string }) {
  const k = LOOK[who];
  return (
    <svg viewBox="0 0 200 200" aria-hidden="true" focusable="false" className={`btl-rig block overflow-visible ${flip ? '-scale-x-100' : ''} ${className}`}>
      <ellipse className="r-shadow" cx="96" cy="192" rx="56" ry="9" fill="#0d1a14" opacity=".4" />
      {k.back}
      <Leg part="back" x={82} look={k} />
      <Leg part="front" x={106} look={k} />
      <path d="M108 122 L132 140" stroke={INK} strokeWidth="21" strokeLinecap="round" />
      <path d="M108 122 L132 140" stroke={k.sleeve} strokeWidth="13" strokeLinecap="round" />
      <g className="r-body">
        {k.hairBack}
        {k.torso}
        <path d="M74 114 L66 164 H84 L86 114 z" fill={INK} opacity=".22" />
      </g>
      <g data-part="head" className="r-head">
        <path d="M58 72 C58 44 78 32 101 32 C128 32 144 50 144 73 C144 98 124 111 101 111 C76 111 58 98 58 72 z" fill={k.skin} {...line} />
        <path d="M60 82 C68 100 88 108 118 109 C92 116 62 106 60 82 z" fill={INK} opacity=".16" />
        {face === 'ready' && (
          <g className="r-eyes" fill={INK}>
            <ellipse cx="110" cy="77" rx="4.5" ry="8" />
            <ellipse cx="131" cy="77" rx="4" ry="8" />
            <path d="M102 65 L116 69 M126 69 L138 65" stroke={INK} strokeWidth="4" strokeLinecap="round" />
          </g>
        )}
        {face === 'hit' && <path d="M104 70 l11 7 l-11 7 M138 70 l-10 7 l10 7" fill="none" stroke={INK} strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />}
        {face === 'glad' && <path d="M103 79 q7 -11 14 0 M125 79 q6 -11 13 0" fill="none" stroke={INK} strokeWidth="4.5" strokeLinecap="round" />}
        {who !== 'sora' && <path d={face === 'ready' ? 'M116 95 h10' : face === 'glad' ? 'M112 91 q9 14 18 0 z' : 'M113 97 q7 -8 14 0'} fill={face === 'glad' ? '#8e2433' : 'none'} stroke={INK} strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />}
        {k.hair}
      </g>
      <g data-part="arm" className="r-arm">
        <g data-part="weapon">{k.weapon}</g>
        <path d="M90 124 L117 144" stroke={INK} strokeWidth="24" strokeLinecap="round" />
        <path d="M90 124 L115 142" stroke={k.sleeve} strokeWidth="16" strokeLinecap="round" />
        <circle cx="121" cy="145" r="8.5" fill={k.skin} {...line} />
        {k.shoulder}
      </g>
    </svg>
  );
}
