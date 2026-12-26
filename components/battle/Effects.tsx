// Hiệu ứng đòn đánh (BTL-19), vẽ trong khung 200×200 đặt trùng chỗ người trúng đòn. Màu theo người ra đòn, hình theo nguyên tố của chiêu.
import type { Element } from './cast.ts';

const INK = '#1d1626';
const FLAKE = 'M0 -20 V20 M-17 -10 L17 10 M-17 10 L17 -10 M-5 -16 L0 -11 L5 -16 M-5 16 L0 11 L5 16';
const STAR = 'M0 -20 L6 -6 L20 0 L6 6 L0 20 L-6 6 L-20 0 L-6 -6 z';

// Phần riêng của từng nguyên tố (BTL-23).
function Power({ element, special }: { element: Element; special: boolean }) {
  if (element === 'fire')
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
  if (element === 'wind')
    return (
      <g className="btl-rise" fill="none" strokeLinecap="round">
        {[[186, 26], [152, 44], [116, 60], [78, 78], [38, 94]].map(([y, r], i) => (
          <g key={y}>
            <path d={`M${100 - r} ${y} a${r} ${r * 0.3} 0 1 0 ${r * 1.5} ${-r * 0.26}`} stroke={INK} strokeWidth="13" />
            <path d={`M${100 - r} ${y} a${r} ${r * 0.3} 0 1 0 ${r * 1.5} ${-r * 0.26}`} stroke={i % 2 ? '#ffffff' : '#8ff0d8'} strokeWidth="7" />
          </g>
        ))}
      </g>
    );
  if (element === 'earth')
    return (
      <g className="btl-rise" stroke={INK} strokeWidth="4" strokeLinejoin="round">
        <path d="M0 194 L14 128 L44 194 z M34 194 L62 84 L92 194 z M78 194 L112 60 L138 194 z M126 194 L160 100 L176 194 z M164 194 L190 138 L204 194 z" fill="#b48a62" />
        <path d="M62 84 L70 194 H92 z M112 60 L116 194 H138 z M160 100 L156 194 H176 z" fill="#7d5a40" />
      </g>
    );
  if (element === 'thunder')
    return (
      <g className="btl-bolt" stroke={INK} strokeWidth="4" strokeLinejoin="round">
        <path d="M96 -170 L40 20 H84 L60 190 L150 -10 H104 L140 -170 z" fill="#ffe26b" />
        <path d="M10 -60 L-10 60 H14 L4 170 L48 40 H24 L36 -60 z M170 -50 L160 60 H182 L176 170 L214 40 H192 L198 -50 z" fill="#fff" />
      </g>
    );
  if (element === 'ice')
    return (
      <g className="btl-rise">
        {special && <path d="M150 20 A84 84 0 1 0 168 150 A70 70 0 1 1 150 20 z" fill="#fff6c9" stroke={INK} strokeWidth="3" />}
        <path d="M20 194 L4 130 L42 160 L52 194 z M64 194 L52 104 L82 74 L98 194 z M108 194 L118 90 L146 116 L140 194 z M152 194 L190 134 L186 194 z" fill="#a8e6ff" stroke={INK} strokeWidth="4" strokeLinejoin="round" />
        {[[40, 40], [160, 70], [100, 30]].map(([x, y]) => (
          <g key={x} transform={`translate(${x} ${y})`} fill="none" strokeLinecap="round">
            <path d={FLAKE} stroke={INK} strokeWidth="8" />
            <path d={FLAKE} stroke="#d9f5ff" strokeWidth="4" />
          </g>
        ))}
      </g>
    );
  if (element === 'seal' || special)
    return (
      <>
        {[[60, 60], [120, 90], [80, 120], [140, 150], [50, 160]].map(([x, y], i) => (
          <g key={x} className="btl-throw" style={{ animationDelay: `${0.2 + i * 0.08}s` }}>
            {element === 'seal' ? (
              <g transform={`translate(${x} ${y}) rotate(${i * 24 - 40})`}>
                <path d="M-14 -28 h28 v56 h-28 z" fill="#fff6dc" stroke={INK} strokeWidth="3" />
                <path d="M0 -22 V-17 M0 -3 V1 M-9 -10 H-7 M7 -10 H9 M-5 -10 a5 5 0 1 0 10 0 a5 5 0 1 0 -10 0 M5 5 L-4 11 L5 14 L-5 23" fill="none" stroke="#d2202f" strokeWidth="3.5" strokeLinecap="round" />
              </g>
            ) : (
              <>
                <path transform={`translate(${x} ${y}) scale(1.3) rotate(${i * 20})`} d={STAR} fill="#dfe8f5" stroke={INK} strokeWidth="3" />
                <circle cx={x} cy={y} r="5" fill={INK} />
              </>
            )}
          </g>
        ))}
      </>
    );
  return null;
}

// Vòng phép dưới chân: hai vành và ngôi sao sáu cánh, nằm nghiêng.
export function Circle({ color }: { color: string }) {
  return (
    <svg viewBox="0 0 200 200" focusable="false" aria-hidden="true" data-testid="btl-circle" className="btl-circle absolute inset-0 h-full w-full overflow-visible">
      <g transform="translate(96 190) scale(1.25 .34)">
        <circle r="92" fill={color} fillOpacity=".25" stroke={INK} strokeWidth="11" />
        <g className="btl-spin" fill="none" stroke={color} strokeWidth="7">
          <circle r="92" stroke="#fff" />
          <circle r="70" />
          <path d="M0 -68 L59 34 H-59 z M0 68 L59 -34 H-59 z" />
        </g>
      </g>
    </svg>
  );
}

export function Slash({ element, special, flip }: { element: Element; special: boolean; flip: boolean }) {
  return (
    <svg viewBox="0 0 200 200" focusable="false" className={`absolute inset-0 h-full w-full overflow-visible ${flip ? '-scale-x-100' : ''}`}>
      <Power element={element} special={special} />
      <g className="btl-slash">
        <path d="M-6 10 C90 -30 210 40 196 176 C176 90 100 30 -6 10 z" fill="var(--btl-c)" stroke={INK} strokeWidth="3" />
        <path d="M14 10 C100 -6 186 56 190 150 C164 82 96 34 14 10 z" fill="#fff" />
        {special && <path d="M206 6 C160 100 80 170 -10 186 C70 140 150 80 206 6 z" fill="#fff" stroke="var(--btl-c)" strokeWidth="6" />}
      </g>
      <g className="btl-burst">
        <path transform={element === 'steel' ? undefined : 'translate(42 42) scale(.58)'} d="M100 40 L112 82 L150 58 L128 94 L172 104 L128 114 L148 152 L112 128 L100 172 L88 128 L50 152 L72 114 L28 104 L72 94 L50 58 L88 82 z" fill="#fff" stroke="var(--btl-c)" strokeWidth="6" strokeLinejoin="round" />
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

// Khiên lục giác khi đỡ đòn (BTL-25): lưới ô lục giác trong một quả cầu trước mặt chiến binh.
const HEX = 23;
const CELLS = [-2, -1, 0, 1, 2].flatMap((i) => [-2, -1, 0, 1, 2].map((j) => [100 + i * HEX * 1.5, 108 + (j + (i % 2 ? 0.5 : 0)) * HEX * 1.732])).filter(([x, y]) => Math.hypot(x - 100, y - 108) < 84);
export function Shield() {
  return (
    <svg viewBox="0 0 200 200" focusable="false" data-testid="btl-shield" aria-hidden="true" className="absolute inset-0 h-full w-full overflow-visible">
      <g className="btl-shield">
        <circle cx="100" cy="108" r="96" fill="#3f9cff" fillOpacity=".3" stroke={INK} strokeWidth="9" />
        <circle cx="100" cy="108" r="96" fill="none" stroke="#c8f0ff" strokeWidth="5" />
        {CELLS.map(([x, y], n) => (
          <path key={n} d={[0, 1, 2, 3, 4, 5].map((k) => `${k ? 'L' : 'M'}${(x + Math.cos((k * Math.PI) / 3) * (HEX - 2)).toFixed(1)} ${(y + Math.sin((k * Math.PI) / 3) * (HEX - 2)).toFixed(1)}`).join(' ') + ' z'} fill="#8fd8ff" fillOpacity={n % 3 ? 0.18 : 0.42} stroke="#dcf6ff" strokeWidth="3.5" strokeLinejoin="round" />
        ))}
      </g>
    </svg>
  );
}
