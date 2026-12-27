// Hình vẽ trên thẻ của sảnh (HUB-19): SVG inline tự vẽ, mỗi game một cảnh lấy từ chính trò đó; ẩn với trình đọc màn hình, không tải ảnh.
import type { ReactNode } from 'react';

const INK = '#24143a';
const W = '#fff';
const line = { fill: 'none', stroke: INK, strokeWidth: 4, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;
const shape = { stroke: INK, strokeWidth: 3.5, strokeLinejoin: 'round' } as const;

// Khung 80×72, đáy hình ở khoảng y = 69.
const ART = {
  // Tờ lịch có 5 ô câu hỏi của hôm nay.
  daily: (
    <>
      <rect x="8" y="12" width="62" height="54" rx="9" fill={W} {...shape} />
      <path d="M8 30 V21 a9 9 0 0 1 9 -9 H61 a9 9 0 0 1 9 9 V30 Z" fill="#ff5fa2" {...shape} />
      <path d="M24 6 v12 M54 6 v12" {...line} />
      <g fill="#ffd23f" {...shape} strokeWidth="2.5">
        <circle cx="21" cy="41" r="5" />
        <circle cx="39" cy="41" r="5" />
        <circle cx="57" cy="41" r="5" />
        <circle cx="21" cy="55" r="5" />
      </g>
      <path d="M36 54 l4 5 8 -10" {...line} />
    </>
  ),
  // Cân thăng bằng: x ở một bên, các quả cân ở bên kia, như lúc giải phương trình.
  math: (
    <>
      <path d="M40 14 V64 M24 66 H56 M12 24 L68 18" {...line} />
      <path d="M2 48 H26 a12 12 0 0 1 -24 0 Z M54 42 H78 a12 12 0 0 1 -24 0 Z" fill={W} {...shape} />
      <path d="M12 24 L3 48 M12 24 L25 48 M68 18 L55 42 M68 18 L77 42" {...line} strokeWidth="2.5" />
      <rect x="6" y="32" width="16" height="16" rx="3" fill="#ff5fa2" {...shape} />
      <path d="M11 37 l6 6 M17 37 l-6 6" stroke={W} strokeWidth="3" strokeLinecap="round" />
      <circle cx="61" cy="36" r="5" fill="#3ee0b0" {...shape} strokeWidth="2.5" />
      <circle cx="71" cy="36" r="5" fill="#3ee0b0" {...shape} strokeWidth="2.5" />
      <circle cx="40" cy="13" r="5" fill={W} {...shape} />
    </>
  ),
  // Quái vật trúng đòn.
  battle: (
    <>
      <path d="M18 34 L10 12 L30 22 Z M58 34 L66 14 L48 22 Z" fill="#ffd23f" {...shape} />
      <path d="M10 69 V46 a28 28 0 0 1 56 0 V69 Z" fill="#8f5cf0" {...shape} />
      <path d="M22 38 l10 6 M54 38 l-10 6" {...line} />
      <circle cx="29" cy="49" r="4" fill={W} />
      <circle cx="47" cy="49" r="4" fill={W} />
      <path d="M26 60 H50 l-4 7 -4 -5 -4 5 -4 -5 -4 5 Z" fill={W} {...shape} strokeWidth="2.5" />
      <path d="M62 24 l3 8 8 -4 -3 8 8 3 -8 4 3 8 -8 -3 -4 8 -3 -8 -8 2 4 -7 -7 -5 8 -2 -1 -8 6 5 Z" fill="#ffd23f" {...shape} strokeWidth="2.5" />
    </>
  ),
  // Hai thẻ: một thẻ úp, một thẻ đã lật.
  memory: (
    <>
      <rect x="8" y="18" width="34" height="46" rx="6" fill="#8f5cf0" {...shape} transform="rotate(-10 25 41)" />
      <path d="M20 35 a6 6 0 1 1 8 6 q-3 1 -3 5" fill="none" stroke={W} strokeWidth="4" strokeLinecap="round" />
      <circle cx="26" cy="53" r="2.6" fill={W} />
      <rect x="38" y="16" width="34" height="46" rx="6" fill={W} {...shape} transform="rotate(9 55 39)" />
      <path d="M44 50 C40 32 54 26 67 27 C68 42 58 53 44 50 Z" fill="#3fae5a" {...shape} strokeWidth="2.5" />
      <path d="M46 48 L60 34" {...line} strokeWidth="2.5" />
    </>
  ),
  // Bình thí nghiệm đang sủi bọt.
  science: (
    <>
      <path d="M31 14 V32 L11 60 a6 6 0 0 0 5 9 H64 a6 6 0 0 0 5 -9 L49 32 V14 Z" fill={W} {...shape} />
      <path d="M21 48 H59 L67 60 a5 5 0 0 1 -4 7 H17 a5 5 0 0 1 -4 -7 Z" fill="#3ee0b0" />
      <path d="M31 14 V32 L11 60 a6 6 0 0 0 5 9 H64 a6 6 0 0 0 5 -9 L49 32 V14 M26 13 H54" {...line} />
      <circle cx="33" cy="57" r="4" fill={W} />
      <circle cx="46" cy="53" r="3" fill={W} />
      <circle cx="43" cy="38" r="3.5" fill="#3ee0b0" {...shape} strokeWidth="2.5" />
      <circle cx="58" cy="8" r="4" fill="#ffd23f" {...shape} strokeWidth="2.5" />
    </>
  ),
  // Bảng suy luận: có và không.
  logic: (
    <>
      <rect x="8" y="8" width="62" height="58" rx="8" fill={W} {...shape} />
      <path d="M29 8 V66 M49 8 V66 M8 27 H70 M8 47 H70" stroke={INK} strokeWidth="2.5" />
      <rect x="30.5" y="28.5" width="17" height="17" fill="#ffd23f" />
      <path d="M33 37 l4 5 7 -9 M14 17 l4 4 6 -8" {...line} strokeWidth="3.5" />
      <g stroke="#d6296f" strokeWidth="3.5" strokeLinecap="round">
        <path d="M36 14 l7 7 M43 14 l-7 7 M56 33 l7 7 M63 33 l-7 7 M15 53 l7 7 M22 53 l-7 7" />
      </g>
    </>
  ),
  // Robot và đường đi của nó.
  code: (
    <>
      <path d="M4 66 H28" {...line} strokeDasharray="1 8" />
      <path d="M53 6 v9" {...line} />
      <circle cx="53" cy="6" r="4" fill="#ffd23f" {...shape} strokeWidth="2.5" />
      <rect x="32" y="15" width="42" height="29" rx="9" fill={W} {...shape} />
      <rect x="39" y="22" width="28" height="14" rx="7" fill={INK} />
      <circle cx="47" cy="29" r="3" fill="#3ee0b0" />
      <circle cx="59" cy="29" r="3" fill="#3ee0b0" />
      <path d="M38 46 H68 V60 H38 Z" fill="#5ab8ff" {...shape} />
      <circle cx="44" cy="64" r="6" fill={W} {...shape} />
      <circle cx="62" cy="64" r="6" fill={W} {...shape} />
      <path d="M8 50 l8 -8 8 8 M16 43 V56" {...line} />
    </>
  ),
  // Sách mở, một hành tinh bay ra từ trang giấy.
  reading: (
    <>
      <path d="M40 42 C30 34 16 34 5 37 V65 C16 62 30 62 40 69 C50 62 64 62 75 65 V37 C64 34 50 34 40 42 Z" fill={W} {...shape} />
      <path d="M40 42 V68 M13 46 q9 -2 18 3 M13 55 q9 -2 18 3 M67 46 q-9 -2 -18 3 M67 55 q-9 -2 -18 3" {...line} strokeWidth="2.5" />
      <circle cx="40" cy="18" r="12" fill="#ffd23f" {...shape} />
      <path d="M29 23 C16 30 18 32 34 26 C52 19 66 9 51 13" {...line} strokeWidth="3" />
    </>
  ),
  // Bút Thần và quái vật xanh.
  spelling: (
    <>
      <path d="M12 69 C5 40 20 26 36 26 C52 26 64 42 58 69 Z" fill="#3d9be8" {...shape} />
      <circle cx="28" cy="45" r="7" fill={W} {...shape} strokeWidth="2.5" />
      <circle cx="45" cy="45" r="7" fill={W} {...shape} strokeWidth="2.5" />
      <circle cx="30" cy="46" r="2.5" fill={INK} />
      <circle cx="47" cy="46" r="2.5" fill={INK} />
      <path d="M28 64 q8 -8 16 0" {...line} strokeWidth="3" />
      <path d="M44 24 L66 4 L75 14 L53 34 L42 36 Z" fill="#ffd23f" {...shape} />
      <path d="M60 9 L69 19" {...line} strokeWidth="3" />
      <path d="M44 24 L53 34 L42 36 Z" fill={W} {...shape} strokeWidth="2.5" />
    </>
  ),
  history: (
    <>
      <circle cx="40" cy="36" r="27" fill="#5ab8ff" {...shape} />
      <circle cx="40" cy="36" r="19" fill={W} />
      <path d="M40 24 V37 L49 43" {...line} strokeWidth="5" />
    </>
  ),
  progress: (
    <>
      <rect x="10" y="42" width="16" height="24" rx="4" fill="#ff5fa2" {...shape} />
      <rect x="32" y="26" width="16" height="40" rx="4" fill="#ffd23f" {...shape} />
      <rect x="54" y="8" width="16" height="58" rx="4" fill="#3ee0b0" {...shape} />
    </>
  ),
  stickers: <path d="M40 5 l9 19 21 3 -15 15 4 21 -19 -10 -19 10 4 -21 -15 -15 21 -3 Z" fill="#ffd23f" stroke={W} strokeWidth="6" strokeLinejoin="round" />,
} satisfies Record<string, ReactNode>;

export type ArtName = keyof typeof ART;

export default function HubArt({ name, className }: { name: ArtName; className?: string }) {
  return (
    <svg viewBox="0 0 80 72" aria-hidden="true" focusable="false" className={className}>
      {ART[name]}
    </svg>
  );
}
