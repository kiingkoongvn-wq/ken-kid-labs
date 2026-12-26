// Cảnh nền của năm vùng trên bản đồ (specs/ban-do.md, MAP-12), tự vẽ bằng SVG, khung 800×600. Không ảnh, không tải gì.
const range = (n: number) => Array.from({ length: n }, (_, i) => i);
// Số giả ngẫu nhiên cố định theo i, để lần nào vẽ cũng giống nhau.
const at = (i: number, k: number) => Math.abs(Math.sin(i * 12.9898 + k * 78.233) * 43758.5453) % 1;

function Sky({ id, top, bottom }: { id: string; top: string; bottom: string }) {
  return (
    <>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={top} />
          <stop offset="1" stopColor={bottom} />
        </linearGradient>
      </defs>
      <rect width="800" height="600" fill={`url(#${id})`} />
    </>
  );
}

function Tree({ x, y, s, dark, light }: { x: number; y: number; s: number; dark: string; light: string }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <path d="M-6 0 L-4 -46 H4 L6 0 z" fill="#4d3040" />
      <circle cx="0" cy="-66" r="34" fill={dark} />
      <circle cx="-20" cy="-50" r="22" fill={dark} />
      <circle cx="22" cy="-52" r="22" fill={dark} />
      <circle cx="-8" cy="-74" r="20" fill={light} />
      <circle cx="16" cy="-60" r="11" fill={light} />
    </g>
  );
}

function Forest() {
  const tones = [['#a8322e', '#dd5a3e'], ['#b8641f', '#eb9a3c'], ['#2f6b4f', '#58a071']];
  return (
    <>
      <Sky id="map-sky-1" top="#45a9b5" bottom="#c5ecd6" />
      <path d="M0 190 L120 90 L240 180 L380 70 L540 190 L680 100 L800 170 V600 H0 z" fill="#3a8b8a" />
      <path d="M0 230 C160 170 300 240 460 200 S700 190 800 230 V600 H0 z" fill="#2f7a5a" />
      <path d="M0 330 C200 280 380 350 560 310 S740 310 800 330 V600 H0 z" fill="#3f9a62" />
      <path d="M0 470 C180 430 420 500 800 450 V600 H0 z" fill="#57b173" />
      <path d="M330 160 C420 240 250 300 380 380 S600 470 520 600 H400 C470 480 250 440 290 370 S360 250 300 160 z" fill="#4fb7cf" />
      <g transform="translate(560 190)">
        <path d="M-54 0 h10 V-84 h-10 z M44 0 h10 V-84 h-10 z M-62 -66 h124 v9 h-124 z" fill="#d8432f" />
        <path d="M-78 -100 Q0 -84 78 -100 L72 -82 Q0 -70 -72 -82 z" fill="#8f2620" />
      </g>
      {range(17).map((i) => {
        const y = 215 + i * 23;
        const [dark, light] = tones[i % 3];
        return <Tree key={i} x={i % 2 ? 60 + at(i, 1) * 250 : 500 + at(i, 2) * 280} y={y} s={0.7 + i * 0.035} dark={dark} light={light} />;
      })}
    </>
  );
}

function Gorge() {
  return (
    <>
      <Sky id="map-sky-2" top="#6cc3e8" bottom="#fbe3b0" />
      <path d="M150 600 V210 L230 150 L330 190 L430 120 L540 180 L640 150 L700 600 z" fill="#e9b574" />
      <path d="M0 80 L130 60 L190 170 L170 260 L240 350 L200 460 L270 600 H0 z" fill="#c9683d" />
      <path d="M0 80 L130 60 L150 100 L40 130 z M0 230 L160 200 L170 260 L0 300 z M0 400 L220 390 L200 460 L0 480 z" fill="#e08a55" />
      <path d="M800 40 L690 70 L640 190 L670 290 L590 380 L640 480 L580 600 H800 z" fill="#b95734" />
      <path d="M800 40 L690 70 L672 112 L800 130 z M800 220 L650 220 L668 285 L800 300 z M800 390 L600 400 L625 450 L800 480 z" fill="#d97b4a" />
      <path d="M330 600 C380 500 300 420 400 340 S420 240 440 190 L470 195 C470 260 520 330 460 400 S520 520 500 600 z" fill="#58b8d6" />
      {[[210, 120, 1], [520, 90, 0.8], [330, 250, 1.1], [560, 330, 0.9], [300, 480, 1]].map(([x, y, s], i) => (
        <path key={i} transform={`translate(${x} ${y}) scale(${s})`} d="M-70 0 H30 C62 0 62 -38 34 -36 C16 -34 18 -12 32 -14 M-50 16 H56 M-30 32 H22 C44 32 44 56 26 54" fill="none" stroke="#fff" strokeWidth="6" strokeLinecap="round" opacity="0.85" />
      ))}
      {[[90, 60], [730, 60], [620, 380]].map(([x, y], i) => (
        <g key={i} transform={`translate(${x} ${y})`}>
          <path d="M-5 0 V-40 H5 V0 z" fill="#5a3428" />
          <path d="M0 -40 L-40 -58 L-34 -72 z M0 -40 L18 -80 L32 -72 z M0 -40 L42 -24 L36 -10 z M0 -40 L-18 0 L-32 -8 z" fill="#fff4dc" />
          <circle cy="-40" r="6" fill="#d8432f" />
        </g>
      ))}
    </>
  );
}

function Ice() {
  return (
    <>
      <Sky id="map-sky-3" top="#3f6fc4" bottom="#d4f1ff" />
      <path d="M-20 420 L130 170 L230 300 L400 40 L560 300 L680 160 L820 400 V600 H-20 z" fill="#7fb0e0" />
      <path d="M400 40 L330 150 L370 135 L400 175 L440 130 L478 165 z M130 170 L86 245 L120 232 L150 262 L176 230 z M680 160 L632 225 L668 215 L700 250 L724 218 z" fill="#fff" />
      <path d="M400 40 L478 165 L560 300 L470 420 L430 260 z M130 170 L230 300 L190 400 L150 262 z M680 160 L820 400 L740 420 L700 250 z" fill="#5f92cc" opacity="0.55" />
      <path d="M0 400 C180 350 300 430 470 380 S720 370 800 410 V600 H0 z" fill="#cfeaf8" />
      <path d="M0 500 C220 460 460 530 800 480 V600 H0 z" fill="#f2fbff" />
      <path d="M250 440 C330 420 480 420 560 450 S420 510 330 490 S200 460 250 440 z" fill="#6cc0e6" />
      {range(9).map((i) => (
        <path key={i} transform={`translate(${i % 2 ? 30 + at(i, 3) * 170 : 600 + at(i, 4) * 180} ${400 + i * 21}) scale(${0.8 + at(i, 5) * 0.7})`} d="M-20 0 L-14 -46 L-4 -60 L2 -40 L10 -72 L20 -44 L24 0 z" fill="#8fdcf6" stroke="#fff" strokeWidth="3" />
      ))}
      {range(46).map((i) => (
        <circle key={i} cx={at(i, 6) * 800} cy={at(i, 7) * 560} r={2 + at(i, 8) * 4} fill="#fff" opacity="0.85" />
      ))}
    </>
  );
}

function Peak() {
  return (
    <>
      <Sky id="map-sky-4" top="#1d1547" bottom="#7a5bb8" />
      <path d="M0 330 L90 180 L170 280 L270 90 L350 230 L430 60 L540 260 L640 120 L720 260 L800 190 V600 H0 z" fill="#3c2c78" />
      <path d="M430 60 L395 135 L425 170 L450 130 L475 145 z M270 90 L240 150 L268 185 L298 140 z M640 120 L610 172 L640 200 L668 170 z" fill="#ffe26b" />
      <path d="M0 440 L140 300 L250 410 L390 290 L520 420 L660 310 L800 430 V600 H0 z" fill="#4d3a94" />
      <path d="M0 530 L200 450 L400 520 L600 440 L800 520 V600 H0 z" fill="#6551ae" />
      {[[140, 110, 1.1], [390, 60, 1], [640, 90, 1.2], [720, 250, 0.8], [60, 270, 0.8]].map(([x, y, s], i) => (
        <g key={i} transform={`translate(${x} ${y}) scale(${s})`}>
          {i < 4 && <path d="M4 14 L-22 74 H0 L-16 128 L34 58 H10 L26 14 z" fill="#ffe26b" stroke="#fff7cf" strokeWidth="3" />}
          <path d="M-70 20 a26 26 0 0 1 24 -34 a36 36 0 0 1 66 -8 a28 28 0 0 1 46 20 a20 20 0 0 1 -6 38 H-58 a18 18 0 0 1 -12 -16 z" fill="#a99ad8" />
          <path d="M-46 -14 a36 36 0 0 1 66 -8 a28 28 0 0 1 40 10 C30 -4 -10 -6 -46 -14 z" fill="#cfc4f2" />
        </g>
      ))}
    </>
  );
}

function Castle() {
  return (
    <>
      <Sky id="map-sky-5" top="#2a0b1e" bottom="#e2572b" />
      <circle cx="400" cy="210" r="150" fill="#ff9c3a" opacity="0.55" />
      <path d="M0 380 L130 210 L190 210 L290 380 z M510 390 L620 180 L690 180 L800 370 V400 z" fill="#4a1426" />
      <path d="M130 210 L150 250 L160 225 L172 268 L190 210 z M620 180 L640 235 L652 205 L668 250 L690 180 z" fill="#ffb13c" />
      <path d="M250 400 V230 h20 v-16 h18 v16 h20 v-16 h18 v16 h14 V130 L360 96 L400 60 L440 96 L460 130 V230 h14 v-16 h18 v16 h20 v-16 h18 v16 h20 V400 z" fill="#2a0f22" />
      <path d="M400 60 V24 L440 36 L400 48 z" fill="#ff5b3a" />
      <path d="M390 130 h20 v34 h-20 z M280 270 h16 v26 h-16 z M330 270 h16 v26 h-16 z M454 270 h16 v26 h-16 z M504 270 h16 v26 h-16 z M376 400 v-70 a24 24 0 0 1 48 0 v70 z" fill="#ffd23f" />
      <path d="M0 390 C200 360 600 360 800 390 V600 H0 z" fill="#5a1a28" />
      <path d="M0 500 C240 460 560 540 800 480 V600 H0 z" fill="#7a2630" />
      <path d="M370 395 C330 440 470 470 380 520 S300 580 330 600 H470 C420 570 520 540 480 500 S400 440 430 395 z" fill="#ff8a2a" />
      <path d="M388 395 C360 440 450 470 400 520 S350 580 370 600 H420 C390 570 480 530 440 490 S390 430 412 395 z" fill="#ffd23f" />
      {range(24).map((i) => (
        <circle key={i} cx={at(i, 9) * 800} cy={100 + at(i, 10) * 460} r={2 + at(i, 11) * 4} fill="#ffb13c" />
      ))}
    </>
  );
}

const SCENES = [Forest, Gorge, Ice, Peak, Castle];
export default function MapScene({ region }: { region: number }) {
  const Scene = SCENES[region];
  return (
    <svg viewBox="0 0 800 600" preserveAspectRatio="xMidYMid slice" focusable="false" className="absolute inset-0 h-full w-full">
      <Scene />
    </svg>
  );
}
