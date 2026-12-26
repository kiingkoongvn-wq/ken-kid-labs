// Cảnh đền mùa thu của Brain Battle (BTL-20): trời xanh ngọc, rừng lá đỏ, cổng torii, suối, bãi cát. Tự vẽ bằng SVG.
// Khung 800×400: đường chân cỏ ở y = 150, chỗ hai chiến binh đứng ở y khoảng 220.
const INK = '#2a2433';

// Tán lá: vòng răng cưa quanh một elip, độ lồi lõm theo số thứ tự nên lần nào vẽ cũng giống nhau.
function leaves(cx: number, cy: number, rx: number, ry: number, k: number) {
  const n = 30;
  return Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2;
    const r = (i % 2 ? 0.86 : 1.04) + 0.1 * Math.sin(i * 2.7 + k);
    return `${i ? 'L' : 'M'}${Math.round(cx + rx * r * Math.cos(a))} ${Math.round(cy + ry * r * Math.sin(a))}`;
  }).join(' ') + ' z';
}

const TONE = {
  red: ['#8f1f2b', '#c8372f', '#e8604a'],
  gold: ['#b4531f', '#e07a30', '#f5a94a'],
  green: ['#235c4c', '#3a8463', '#62ab7c'],
};
type Tone = keyof typeof TONE;

function Tree({ x, y, s, tone, k }: { x: number; y: number; s: number; tone: Tone; k: number }) {
  const [dark, mid, light] = TONE[tone];
  return (
    <g>
      <path d={`M${x - 5 * s} ${y} L${x - 3 * s} ${y - 95 * s} h${6 * s} L${x + 5 * s} ${y} z M${x} ${y - 60 * s} l${20 * s} ${-28 * s} l${4 * s} ${3 * s} l${-22 * s} ${34 * s} z`} fill="#4d3d4c" />
      <path d={leaves(x, y - 118 * s, 46 * s, 36 * s, k)} fill={dark} />
      <path d={leaves(x - 8 * s, y - 126 * s, 34 * s, 25 * s, k + 1)} fill={mid} />
      <path d={leaves(x + 26 * s, y - 108 * s, 20 * s, 15 * s, k + 2)} fill={mid} />
      <path d={leaves(x - 14 * s, y - 134 * s, 18 * s, 11 * s, k + 3)} fill={light} />
    </g>
  );
}

const TREES: [number, number, number, Tone][] = [
  [24, 158, 1.05, 'red'], [96, 150, 0.95, 'green'], [160, 156, 1.1, 'green'], [232, 150, 0.95, 'gold'],
  [290, 146, 0.8, 'red'], [512, 146, 0.8, 'green'], [570, 152, 1, 'red'], [640, 156, 1.1, 'green'], [710, 150, 0.95, 'gold'], [778, 158, 1.1, 'red'],
];
const ROCKS: [number, number, number][] = [[96, 208, 1.1], [246, 180, 0.6], [566, 176, 0.8], [716, 214, 1], [40, 318, 1.8], [768, 300, 1.7]];
const TUFTS: [number, number][] = [[150, 190], [190, 232], [118, 262], [240, 304], [330, 330], [470, 336], [580, 296], [640, 232], [690, 262], [610, 196], [180, 352], [560, 360]];
const PETALS: [number, number, string][] = [[70, 40, '#ffd9a0'], [180, 20, '#ff9c7a'], [260, 60, '#ffe9c9'], [340, 10, '#ff9c7a'], [430, 40, '#ffd9a0'], [520, 20, '#ffe9c9'], [600, 70, '#ff9c7a'], [700, 30, '#ffd9a0'], [760, 60, '#ffe9c9']];

export default function Stage() {
  return (
    <svg aria-hidden="true" focusable="false" viewBox="0 0 800 400" preserveAspectRatio="xMidYMid slice" className="btl-stage absolute inset-x-0 top-0 w-full">
      <defs>
        <linearGradient id="btl-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#3fb3b8" />
          <stop offset="1" stopColor="#a9ecdc" />
        </linearGradient>
      </defs>
      <rect x="-40" y="-40" width="880" height="480" fill="url(#btl-sky)" />
      <path d="M-40 128 L60 70 L150 104 L260 48 L380 104 L500 56 L620 108 L720 64 L840 118 V170 H-40 z" fill="#2f8d8e" />
      <path d="M-40 140 L90 104 L220 132 L360 98 L520 134 L660 100 L840 140 V180 H-40 z" fill="#256f72" />
      <rect x="-40" y="148" width="880" height="300" fill="#3f9a62" />
      <path d="M-40 160 C120 150 260 168 400 158 S680 150 840 162 V176 C680 166 560 176 400 174 S120 166 -40 176 z" fill="#d9cd9d" />
      <path d="M-40 164 C120 154 260 172 400 162 S680 154 840 166 V173 C680 162 560 172 400 170 S120 162 -40 173 z" fill="#2c7f9c" />
      <path d="M-20 168 C80 160 160 166 230 168 M560 165 C640 160 720 164 790 170" stroke="#9fe3ea" strokeWidth="1.5" fill="none" />
      {TREES.map(([x, y, s, t], i) => (
        <Tree key={x} x={x} y={y} s={s} tone={t} k={i} />
      ))}
      {/* Chính điện sau cổng. */}
      <g stroke={INK} strokeWidth="2.5" strokeLinejoin="round">
        <path d="M322 158 h156 v-10 h-156 z M334 148 h132 v-8 h-132 z" fill="#8b8794" />
        <path d="M346 140 V90 H454 V140 z" fill="#5b3f3a" />
        <path d="M354 138 V100 H388 V138 z M412 138 V100 H446 V138 z" fill="#efe0bd" />
        <path d="M365 100 V138 M377 100 V138 M354 119 H388 M423 100 V138 M435 100 V138 M412 119 H446" stroke="#5b3f3a" />
        <path d="M388 138 V98 H412 V138 z" fill="#2a1d24" />
        <path d="M322 96 C346 88 356 70 372 54 H428 C444 70 454 88 478 96 C470 102 330 102 322 96 z" fill="#3f4a5e" />
        <path d="M366 60 H434 M352 78 H448" stroke="#5d6b84" />
      </g>
      {/* Cổng torii. */}
      <g stroke={INK} strokeWidth="3" strokeLinejoin="round">
        <path d="M322 172 L330 34 H343 L339 172 z M478 172 L470 34 H457 L461 172 z" fill="#d1442f" />
        <path d="M316 172 h29 v-12 h-29 z M455 172 h29 v-12 h-29 z" fill="#3b3140" />
        <path d="M318 58 H482 V70 H318 z" fill="#d1442f" />
        <path d="M296 20 C340 30 460 30 504 20 L500 40 H300 z" fill="#d1442f" />
        <path d="M290 10 C340 22 460 22 510 10 L506 24 C460 32 340 32 294 24 z" fill="#3b3140" />
        <path d="M389 38 h22 v24 h-22 z" fill="#ffcf5a" />
      </g>
      {/* Đèn đá hai bên. */}
      {[272, 528].map((x) => (
        <g key={x} stroke={INK} strokeWidth="2.5" strokeLinejoin="round" fill="#9a97a3">
          <path d={`M${x - 12} 176 h24 v-6 h-24 z M${x - 5} 170 v-22 h10 v22 z M${x - 11} 148 v-16 h22 v16 z M${x - 18} 132 L${x} 118 L${x + 18} 132 z`} />
          <path className="btl-flame" d={`M${x - 5} 146 v-10 h10 v10 z`} fill="#ffe26b" stroke="none" />
        </g>
      ))}
      {/* Bóng cây và bãi cát giao đấu. */}
      <path d="M-40 214 L120 196 L230 214 L180 240 L-40 250 z M840 206 L690 194 L600 214 L660 244 L840 254 z M-40 340 L160 318 L250 350 L120 400 H-40 z M840 344 L640 326 L560 356 L640 400 H840 z" fill="#2f7f54" />
      <path d="M206 196 L330 184 L470 184 L604 200 L566 226 L624 256 L470 262 L420 300 L330 268 L190 256 L240 224 z" fill="#d9cd9d" />
      <path d="M250 206 l60 -8 M500 212 l56 6 M300 254 l46 4 M430 268 l40 -4" stroke="#b7a878" strokeWidth="3" strokeLinecap="round" />
      {ROCKS.map(([x, y, s]) => (
        <g key={x} stroke={INK} strokeWidth="2.5" strokeLinejoin="round">
          <path d={`M${x - 36 * s} ${y + 12 * s} L${x - 24 * s} ${y - 14 * s} L${x + 8 * s} ${y - 20 * s} L${x + 34 * s} ${y - 4 * s} L${x + 38 * s} ${y + 12 * s} z`} fill="#8f8b97" />
          <path d={`M${x - 36 * s} ${y + 12 * s} L${x - 10 * s} ${y + 2 * s} L${x + 38 * s} ${y + 12 * s} z`} fill="#6b6777" stroke="none" />
        </g>
      ))}
      <path d={TUFTS.map(([x, y]) => `M${x} ${y} l-5 -9 M${x + 3} ${y} v-11 M${x + 6} ${y} l5 -9`).join(' ')} stroke="#8fd08a" strokeWidth="2.5" strokeLinecap="round" />
      {PETALS.map(([x, y, c], i) => (
        <path key={x} className="btl-petal" style={{ animationDelay: `${-i * 1.3}s` }} d={`M${x} ${y} q7 -5 9 3 q-3 7 -9 -3 z`} fill={c} />
      ))}
    </svg>
  );
}
