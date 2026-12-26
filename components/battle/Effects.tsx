// Hiệu ứng đòn đánh (BTL-19), vẽ trong khung 200×200 đặt trùng chỗ người trúng đòn. Màu theo chiến binh ra đòn.
import type { FighterId } from './Fighter.tsx';

const INK = '#1d1626';
const FLAKE = 'M0 -20 V20 M-17 -10 L17 10 M-17 10 L17 -10 M-5 -16 L0 -11 L5 -16 M-5 16 L0 11 L5 16';
const STAR = 'M0 -20 L6 -6 L20 0 L6 6 L0 20 L-6 6 L-20 0 L-6 -6 z';

// Phần riêng của từng tuyệt chiêu.
function Special({ who }: { who: FighterId }) {
  if (who === 'ren')
    return (
      <g className="btl-rise">
        {[[40, 190, 1], [84, 196, 1.5], [130, 194, 1.2], [168, 188, 0.9]].map(([x, y, s]) => (
          <g key={x} transform={`translate(${x} ${y}) scale(${s})`}>
            <path d="M0 0 C-30 -16 -22 -46 -4 -84 C0 -58 12 -62 14 -76 C34 -44 26 -12 0 0 z" fill="#ff5a2c" stroke={INK} strokeWidth="3" />
            <path d="M0 -4 C-14 -16 -10 -32 0 -52 C6 -34 14 -18 0 -4 z" fill="#ffd45a" />
          </g>
        ))}
      </g>
    );
  if (who === 'sora')
    return (
      <>
        {[[60, 60], [120, 90], [80, 120], [140, 150], [50, 160]].map(([x, y], i) => (
          <g key={x} className="btl-throw" style={{ animationDelay: `${0.2 + i * 0.08}s` }}>
            <path transform={`translate(${x} ${y}) scale(1.3) rotate(${i * 20})`} d={STAR} fill="#dfe8f5" stroke={INK} strokeWidth="3" />
            <circle cx={x} cy={y} r="5" fill={INK} />
          </g>
        ))}
      </>
    );
  if (who === 'yuki')
    return (
      <g className="btl-rise">
        <path d="M150 20 A84 84 0 1 0 168 150 A70 70 0 1 1 150 20 z" fill="#fff6c9" stroke={INK} strokeWidth="3" />
        {[[40, 40], [160, 70], [70, 130], [130, 170], [20, 110]].map(([x, y]) => (
          <g key={x} transform={`translate(${x} ${y})`} fill="none" strokeLinecap="round">
            <path d={FLAKE} stroke={INK} strokeWidth="8" />
            <path d={FLAKE} stroke="#d9f5ff" strokeWidth="4" />
          </g>
        ))}
      </g>
    );
  return (
    <g className="btl-bolt" stroke={INK} strokeWidth="4" strokeLinejoin="round">
      <path d="M96 -170 L40 20 H84 L60 190 L150 -10 H104 L140 -170 z" fill="#ffe26b" />
      <path d="M10 -60 L-10 60 H14 L4 170 L48 40 H24 L36 -60 z M170 -50 L160 60 H182 L176 170 L214 40 H192 L198 -50 z" fill="#fff" />
    </g>
  );
}

export function Slash({ who, special, flip }: { who: FighterId; special: boolean; flip: boolean }) {
  return (
    <svg viewBox="0 0 200 200" focusable="false" className={`absolute inset-0 h-full w-full overflow-visible ${flip ? '-scale-x-100' : ''}`}>
      {special && <Special who={who} />}
      <g className="btl-slash">
        <path d="M-6 10 C90 -30 210 40 196 176 C176 90 100 30 -6 10 z" fill="var(--btl-c)" stroke={INK} strokeWidth="3" />
        <path d="M14 10 C100 -6 186 56 190 150 C164 82 96 34 14 10 z" fill="#fff" />
        {special && <path d="M206 6 C160 100 80 170 -10 186 C70 140 150 80 206 6 z" fill="#fff" stroke="var(--btl-c)" strokeWidth="6" />}
      </g>
      <g className="btl-burst">
        <path d="M100 40 L112 82 L150 58 L128 94 L172 104 L128 114 L148 152 L112 128 L100 172 L88 128 L50 152 L72 114 L28 104 L72 94 L50 58 L88 82 z" fill="#fff" stroke="var(--btl-c)" strokeWidth="6" strokeLinejoin="round" />
      </g>
      <ellipse className="btl-ring" cx="100" cy="150" rx="86" ry="30" fill="none" stroke="#fff" strokeWidth="7" />
      <Dust />
    </svg>
  );
}

function Dust() {
  return (
    <g className="btl-dust" fill="#eadfbd" stroke={INK} strokeWidth="3">
      {[[30, 184, 14], [58, 190, 18], [142, 190, 18], [172, 184, 13]].map(([x, y, r]) => (
        <circle key={x} cx={x} cy={y} r={r} />
      ))}
    </g>
  );
}

// Thuật thế thân khi đỡ đòn: người biến mất trong khói, còn lại khúc gỗ.
export function Decoy() {
  return (
    <svg viewBox="0 0 200 200" focusable="false" data-testid="btl-log" className="absolute inset-0 h-full w-full overflow-visible">
      <g className="btl-log" stroke={INK} strokeWidth="4" strokeLinejoin="round">
        <path d="M72 84 h50 v104 h-50 z" fill="#a9713f" />
        <path d="M84 108 v60 M100 98 v44 M110 126 v52" stroke="#6f4526" strokeLinecap="round" />
        <ellipse cx="97" cy="84" rx="25" ry="11" fill="#f0cf9a" />
        <ellipse cx="97" cy="84" rx="12" ry="5" fill="none" stroke="#a9713f" />
        <path d="M122 118 l20 -14 l6 9 l-26 20 z" fill="#a9713f" />
      </g>
      <g className="btl-smoke" fill="#efeaf6" stroke={INK} strokeWidth="3">
        {[[60, 170, 30], [100, 178, 34], [140, 168, 30], [76, 128, 32], [122, 122, 34], [98, 84, 30]].map(([x, y, r]) => (
          <circle key={x} cx={x} cy={y} r={r} />
        ))}
      </g>
    </svg>
  );
}
