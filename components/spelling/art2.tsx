// Hình 10 quái vật mùa 2 "Lâu Đài Hỏi Ngã" (MHA-24), cùng kiểu nét với art.tsx. SVG tĩnh viết tay, không tải ảnh.
import type { ReactElement, ReactNode } from 'react';

type ArtProps = { size?: number; label?: string; className?: string };
const INK = '#141A33';
const line = { stroke: INK, strokeWidth: 2.5, strokeLinejoin: 'round', strokeLinecap: 'round' } as const;

function Frame({ size = 136, label, className, children }: ArtProps & { children: ReactNode }): ReactElement {
  return (
    <svg viewBox="0 0 120 120" width={size} height={size} role="img" aria-label={label} className={className}>
      {children}
    </svg>
  );
}

// Mặt tinh nghịch dùng chung: hai mắt có lông mày xếch, miệng cười lệch, má hồng.
function Face({ x, y, gap = 11, r = 6, smile = 7 }: { x: number; y: number; gap?: number; r?: number; smile?: number }) {
  return (
    <g>
      {[-1, 1].map((s) => (
        <g key={s}>
          <circle cx={x + s * gap} cy={y} r={r} fill="#FFFFFF" stroke={INK} strokeWidth="1.8" />
          <circle cx={x + s * gap - s * 1.5} cy={y + 1} r={r * 0.5} fill={INK} />
          <circle cx={x + s * gap - s * 1.5 + 1} cy={y - 0.6} r={r * 0.18} fill="#FFFFFF" />
          <path d={`M${x + s * (gap + r)} ${y - r - 3} L${x + s * (gap - r + 1)} ${y - r + 1}`} fill="none" {...line} strokeWidth="2.8" />
          <ellipse cx={x + s * (gap + r)} cy={y + r + 3} rx="3.4" ry="2" fill="#FF8F8F" opacity=".7" />
        </g>
      ))}
      <path d={`M${x - smile} ${y + r + 5} Q${x + 2} ${y + r + 13} ${x + smile + 1} ${y + r + 3} Z`} fill="#7A1F2B" {...line} strokeWidth="2" />
    </g>
  );
}

const DoiDao = ({ label = 'Dơi Đảo Dấu', ...p }: ArtProps) => (
  <Frame label={label} {...p}>
    <path d="M44 62 Q24 34 6 44 Q14 54 10 66 Q20 62 24 74 Q32 68 46 78 Z" fill="#5B4BB5" {...line} />
    <path d="M76 62 Q96 34 114 44 Q106 54 110 66 Q100 62 96 74 Q88 68 74 78 Z" fill="#5B4BB5" {...line} />
    <path d="M42 46 L40 22 L54 36 Z M78 46 L80 22 L66 36 Z" fill="#7C6BE0" {...line} />
    <ellipse cx="60" cy="64" rx="24" ry="30" fill="#7C6BE0" {...line} />
    <ellipse cx="60" cy="80" rx="13" ry="11" fill="#C9C0FF" />
    <Face x={60} y={54} gap={10} />
    <path d="M55 71 l2 5 l2 -5 M63 71 l2 5 l2 -5" fill="#FFFFFF" stroke={INK} strokeWidth="1.2" />
    <path d="M52 93 v8 M68 93 v8" fill="none" {...line} />
  </Frame>
);

const CuaKep = ({ label = 'Cua Kẹp Dấu', ...p }: ArtProps) => (
  <Frame label={label} {...p}>
    <path d="M32 68 Q16 62 18 46 M88 68 Q104 62 102 46" fill="none" {...line} strokeWidth="7" />
    <path d="M8 30 Q10 14 26 18 L20 32 L34 30 Q34 48 20 50 Q6 48 8 30 Z" fill="#F2604B" {...line} />
    <path d="M112 30 Q110 14 94 18 L100 32 L86 30 Q86 48 100 50 Q114 48 112 30 Z" fill="#F2604B" {...line} />
    <path d="M32 88 L16 98 M36 94 L24 108 M88 88 L104 98 M84 94 L96 108" fill="none" {...line} strokeWidth="5" />
    <path d="M24 74 Q26 48 60 48 Q94 48 96 74 Q92 100 60 100 Q28 100 24 74 Z" fill="#F2604B" {...line} />
    <path d="M34 84 Q60 98 86 84 Q80 96 60 96 Q40 96 34 84 Z" fill="#FFC2B5" />
    <Face x={60} y={67} gap={13} />
    <circle cx="38" cy="58" r="2.5" fill="#FFC2B5" />
    <circle cx="82" cy="58" r="2.5" fill="#FFC2B5" />
  </Frame>
);

const NhenDay = ({ label = 'Nhện Giăng Dây', ...p }: ArtProps) => (
  <Frame label={label} {...p}>
    <path d="M60 2 V34" fill="none" stroke="#8A93AD" strokeWidth="2.5" />
    <path d="M38 58 Q18 46 8 58 M36 66 Q16 62 6 78 M38 76 Q22 80 16 96 M44 84 Q34 94 34 108 M82 58 Q102 46 112 58 M84 66 Q104 62 114 78 M82 76 Q98 80 104 96 M76 84 Q86 94 86 108" fill="none" {...line} strokeWidth="4.5" />
    <circle cx="60" cy="66" r="29" fill="#3D4A78" {...line} />
    <path d="M60 37 Q50 44 60 50 Q70 44 60 37 Z" fill="#FFD23F" {...line} strokeWidth="1.8" />
    <Face x={60} y={64} gap={12} r={7} />
    <circle cx="44" cy="51" r="2.6" fill="#FFFFFF" />
    <circle cx="76" cy="51" r="2.6" fill="#FFFFFF" />
  </Frame>
);

const SocXet = ({ label = 'Sóc Xẹt', ...p }: ArtProps) => (
  <Frame label={label} {...p}>
    <path d="M76 98 Q118 92 108 48 Q102 16 80 28 Q98 40 88 60 Q82 74 70 80 Z" fill="#B4602B" {...line} />
    <path d="M84 36 Q104 46 96 72" fill="none" stroke="#F2B27A" strokeWidth="4" strokeLinecap="round" />
    <ellipse cx="52" cy="86" rx="25" ry="24" fill="#D67B3C" {...line} />
    <ellipse cx="50" cy="92" rx="14" ry="15" fill="#FFE3C2" />
    <path d="M30 34 L26 14 L42 26 Z M70 34 L74 14 L58 26 Z" fill="#B4602B" {...line} />
    <circle cx="50" cy="46" r="26" fill="#D67B3C" {...line} />
    <Face x={50} y={43} gap={10} />
    <path d="M46 57 h3.6 v5 h-3.6 Z M50 57 h3.6 v5 h-3.6 Z" fill="#FFFFFF" stroke={INK} strokeWidth="1.2" />
    <path d="M40 80 Q50 74 60 80 L57 94 Q50 100 43 94 Z" fill="#8C5E36" {...line} strokeWidth="2" />
    <path d="M38 81 Q50 70 62 81 Z" fill="#5A3A22" {...line} strokeWidth="2" />
  </Frame>
);

const ChonTrom = ({ label = 'Chồn Trộm Tranh', ...p }: ArtProps) => (
  <Frame label={label} {...p}>
    <path d="M82 104 Q114 104 110 76 Q100 86 82 84 Z" fill="#6B5A4E" {...line} />
    <path d="M36 60 L84 60 L88 108 L32 108 Z" fill="#8F7A6A" {...line} />
    <path d="M36 28 L32 12 L48 20 Z M84 28 L88 12 L72 20 Z" fill="#6B5A4E" {...line} />
    <ellipse cx="60" cy="42" rx="30" ry="26" fill="#8F7A6A" {...line} />
    <path d="M31 36 Q44 28 60 36 Q76 28 89 36 Q88 52 74 52 Q64 52 60 46 Q56 52 46 52 Q32 52 31 36 Z" fill="#2B2F45" />
    <Face x={60} y={41} gap={13} r={6} />
    <path d="M24 72 L70 66 L74 98 L28 104 Z" fill="#F5B800" {...line} />
    <path d="M31 77 L64 73 L67 92 L34 96 Z" fill="#CBE8FF" {...line} strokeWidth="1.8" />
    <path d="M34 95 L46 82 L54 89 L60 83 L67 91 Z" fill="#7CC46A" />
    <circle cx="80" cy="82" r="6" fill="#6B5A4E" {...line} />
  </Frame>
);

const OcNuot = ({ label = 'Ốc Nuốt Chữ', ...p }: ArtProps) => (
  <Frame label={label} {...p}>
    <path d="M12 104 Q10 88 30 84 L36 46 Q42 34 54 42 L58 82 Q90 84 108 104 Z" fill="#9BD66B" {...line} />
    <path d="M36 46 L26 24 M50 42 L52 20" fill="none" {...line} strokeWidth="4" />
    <circle cx="26" cy="21" r="7" fill="#FFFFFF" {...line} strokeWidth="2" />
    <circle cx="52" cy="17" r="7" fill="#FFFFFF" {...line} strokeWidth="2" />
    <circle cx="28" cy="22" r="3.2" fill={INK} />
    <circle cx="50" cy="18" r="3.2" fill={INK} />
    <circle cx="78" cy="68" r="31" fill="#2FA7A0" {...line} />
    <path d="M78 68 Q78 58 88 62 Q98 72 84 84 Q64 90 58 70 Q56 48 80 46" fill="none" stroke="#C9F2EA" strokeWidth="5" strokeLinecap="round" />
    <path d="M34 60 Q46 74 56 58 Q50 54 34 60 Z" fill="#7A1F2B" {...line} strokeWidth="2" />
    <text x="45" y="68" textAnchor="middle" fontSize="11" fontWeight="800" fill="#FFFFFF">
      c
    </text>
  </Frame>
);

const NganNgo = ({ label = 'Ngan Ngơ Ngẩn', ...p }: ArtProps) => (
  <Frame label={label} {...p}>
    <path d="M44 104 l-6 8 h14 Z M72 104 l-6 8 h14 Z" fill="#FF8A3D" {...line} strokeWidth="2" />
    <path d="M22 82 Q26 58 52 62 Q84 60 100 50 Q104 92 74 104 Q30 110 22 82 Z" fill="#FFFFFF" {...line} />
    <path d="M56 76 Q78 74 86 66 Q86 90 66 92 Q54 90 56 76 Z" fill="#DDE6F5" {...line} strokeWidth="2" />
    <circle cx="44" cy="46" r="25" fill="#FFFFFF" {...line} />
    <path d="M30 58 Q44 48 60 58 Q58 72 44 72 Q30 72 30 58 Z" fill="#FF8A3D" {...line} />
    <path d="M31 61 Q44 66 59 61" fill="none" {...line} strokeWidth="1.8" />
    <circle cx="34" cy="44" r="6" fill="#FFFFFF" {...line} strokeWidth="1.8" />
    <circle cx="54" cy="44" r="6" fill="#FFFFFF" {...line} strokeWidth="1.8" />
    <circle cx="36" cy="42" r="2.8" fill={INK} />
    <circle cx="51" cy="46" r="2.8" fill={INK} />
    <path d="M22 28 Q28 6 44 6 Q60 6 66 28 L70 34 L18 34 Z" fill="#F5B800" {...line} />
    <circle cx="44" cy="6" r="4" fill="#C99A00" {...line} strokeWidth="2" />
  </Frame>
);

const KienKeo = ({ label = 'Kiến Kẹp Kẹo', ...p }: ArtProps) => (
  <Frame label={label} {...p}>
    <path d="M46 78 L30 92 L32 108 M58 82 L54 108 M72 82 L82 108 M44 70 L26 72" fill="none" {...line} strokeWidth="4" />
    <ellipse cx="88" cy="74" rx="24" ry="19" fill="#C43D3D" {...line} />
    <path d="M80 57 Q86 74 80 91 M94 56 Q102 74 94 92" fill="none" stroke="#8E2424" strokeWidth="3" />
    <circle cx="58" cy="70" r="13" fill="#E05555" {...line} />
    <path d="M34 26 Q26 8 14 14 M52 24 Q56 6 70 10" fill="none" {...line} strokeWidth="3" />
    <circle cx="14" cy="14" r="4" fill="#E05555" {...line} strokeWidth="2" />
    <circle cx="70" cy="10" r="4" fill="#E05555" {...line} strokeWidth="2" />
    <circle cx="42" cy="44" r="24" fill="#E05555" {...line} />
    <Face x={42} y={41} gap={10} />
    <path d="M20 72 V104" fill="none" stroke="#FFFFFF" strokeWidth="5" />
    <path d="M17.500 72 V106 M22.500 72 V106" fill="none" stroke={INK} strokeWidth="1.6" />
    <circle cx="20" cy="72" r="13" fill="#FF9AC4" {...line} />
    <path d="M20 72 Q24 66 28 72 Q26 82 16 79 Q10 70 18 63" fill="none" stroke="#FFFFFF" strokeWidth="3" strokeLinecap="round" />
  </Frame>
);

const DieuHau = ({ label = 'Diều Hâu Líu Lưỡi', ...p }: ArtProps) => (
  <Frame label={label} {...p}>
    <path d="M38 60 Q12 40 4 56 Q14 62 8 72 Q20 72 18 84 Q32 80 42 88 Z" fill="#7A5230" {...line} />
    <path d="M82 60 Q108 40 116 56 Q106 62 112 72 Q100 72 102 84 Q88 80 78 88 Z" fill="#7A5230" {...line} />
    <path d="M50 98 L46 114 L60 106 L74 114 L70 98 Z" fill="#7A5230" {...line} />
    <ellipse cx="60" cy="72" rx="26" ry="32" fill="#A87444" {...line} />
    <path d="M46 78 q5 6 10 0 q5 6 10 0 q5 6 9 0 M49 88 q5 6 10 0 q5 6 10 0" fill="none" stroke="#F3D9B8" strokeWidth="2.6" strokeLinecap="round" />
    <path d="M36 42 Q36 16 60 14 Q84 16 84 42 Q74 58 60 58 Q46 58 36 42 Z" fill="#FFF6E8" {...line} />
    <path d="M52 15 L56 4 L62 13 L70 6 L70 17 Z" fill="#FFF6E8" {...line} />
    {[-1, 1].map((s) => (
      <g key={s}>
        <circle cx={60 + s * 11} cy="34" r="6" fill="#FFD23F" stroke={INK} strokeWidth="1.8" />
        <circle cx={60 + s * 10} cy="35" r="2.8" fill={INK} />
        <path d={`M${60 + s * 19} 25 L${60 + s * 5} 30`} fill="none" {...line} strokeWidth="3" />
      </g>
    ))}
    <path d="M52 41 Q60 36 68 41 Q66 52 58 58 Q58 50 52 41 Z" fill="#F5B800" {...line} strokeWidth="2" />
    <path d="M60 53 Q70 56 66 64 Q60 64 59 56 Z" fill="#FF6B81" {...line} strokeWidth="1.6" />
  </Frame>
);

const RongDem = ({ label = 'Rồng Bóng Đêm', ...p }: ArtProps) => (
  <Frame label={label} {...p}>
    <path d="M36 66 L4 34 L10 66 L2 82 L30 90 Z M84 66 L116 34 L110 66 L118 82 L90 90 Z" fill="#2C2A66" {...line} />
    <path d="M76 100 Q104 116 112 96 L104 94 Q96 102 80 90 Z" fill="#3F3A8C" {...line} />
    <path d="M34 72 Q34 110 60 112 Q86 110 86 72 Z" fill="#3F3A8C" {...line} />
    <path d="M46 78 Q46 106 60 108 Q74 106 74 78 Z" fill="#9C8CFF" />
    <path d="M47 86 H73 M48 95 H72" stroke="#6C5CE0" strokeWidth="2.4" />
    <path d="M36 32 Q24 20 30 4 Q40 14 46 24 Z M84 32 Q96 20 90 4 Q80 14 74 24 Z" fill="#F5B800" {...line} />
    <path d="M30 46 Q30 20 60 20 Q90 20 90 46 Q92 72 60 74 Q28 72 30 46 Z" fill="#3F3A8C" {...line} />
    <path d="M52 21 L56 10 L60 19 L64 10 L68 21 Z" fill="#9C8CFF" {...line} strokeWidth="2" />
    <Face x={60} y={43} gap={13} r={7} smile={10} />
    <path d="M54 56 l2 5 l3 -4 M66 55 l-1 5 l-3 -3" fill="#FFFFFF" stroke={INK} strokeWidth="1.2" />
    <path d="M18 14 A9 9 0 1 0 26 26 A7 7 0 0 1 18 14 Z" fill="#FFE6A3" stroke={INK} strokeWidth="1.6" />
  </Frame>
);

export const SEASON2_ART: Record<string, (p: ArtProps) => ReactElement> = {
  'doi-dao': DoiDao,
  'cua-kep': CuaKep,
  'nhen-day': NhenDay,
  'soc-xet': SocXet,
  'chon-trom': ChonTrom,
  'oc-nuot': OcNuot,
  'ngan-ngo': NganNgo,
  'kien-keo': KienKeo,
  'dieu-hau': DieuHau,
  'rong-dem': RongDem,
};
