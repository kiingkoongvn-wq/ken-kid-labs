// Nhân vật bạn đồng hành (CMP-02..04, CMP-08, CMP-33): SVG inline tự vẽ (aria-hidden) kèm dòng thoại bằng chữ.
// Nhân vật riêng của Kids Lab, 3 dạng tiến hóa. Chỉ bấm được khi game truyền onTap (HLP-04); không hoạt ảnh lặp, không tài nguyên ngoài.
'use client';
import { EXPRESSIONS, isName, isStage, type Expression, type Name, type Stage } from '@/lib/game/companions.ts';
import { safeIcon } from '@/lib/game/companion-icons.ts';
import { useCompanionIcons, useCompanionName } from './useCompanionIcons.ts';

const INK = '#24143a';

// Mắt và miệng theo biểu cảm (tọa độ trong khung 64×64).
function Face({ expression }: { expression: Expression }) {
  if (expression === 'cheer')
    return (
      <>
        <path d="M22 30 q4 -6 8 0 M38 30 q4 -6 8 0" fill="none" stroke={INK} strokeWidth="3" strokeLinecap="round" />
        <path d="M24 40 q10 12 20 0 z" fill={INK} />
        <path d="M10 14 l3 6 M54 14 l-3 6 M32 6 v6" stroke="#ff5fa2" strokeWidth="3" strokeLinecap="round" />
      </>
    );
  if (expression === 'thinking')
    return (
      <>
        <circle cx="26" cy="31" r="3" fill={INK} />
        <circle cx="42" cy="31" r="3" fill={INK} />
        <path d="M28 43 h12" stroke={INK} strokeWidth="3" strokeLinecap="round" />
        <circle cx="54" cy="12" r="3" fill="#fff" />
        <circle cx="48" cy="19" r="2" fill="#fff" />
      </>
    );
  return (
    <>
      <circle cx="26" cy="31" r="3.5" fill={INK} />
      <circle cx="42" cy="31" r="3.5" fill={INK} />
      <path d="M26 40 q8 8 16 0" fill="none" stroke={INK} strokeWidth="3" strokeLinecap="round" />
    </>
  );
}

// Hình riêng của từng nhân vật theo dạng (vẽ trước mặt, mặt nằm quanh tâm 32,34).
function Shape({ name, stage }: { name: Name; stage: Stage }) {
  switch (name) {
    // Aquo → Rippo → Tsunamo: kỳ giông nước có mang hồng; dạng 2 băng đô ninja; dạng 3 xoáy nước và phi tiêu ngôi sao.
    case 'Aquo': {
      const body = stage === 3 ? '#2f8fe0' : '#5ab8ff';
      return (
        <>
          {stage === 3 && <circle cx="32" cy="35" r="29" fill="none" stroke="#3ee0b0" strokeWidth="3" strokeDasharray="7 5" />}
          {[0, 1, 2].map((i) => (
            <g key={i} fill="#ff9ecb">
              <ellipse cx={11 - i} cy={24 + i * 7} rx={stage === 1 ? 5 : 7} ry="3" transform={`rotate(${-25 + i * 25} ${11 - i} ${24 + i * 7})`} />
              <ellipse cx={53 + i} cy={24 + i * 7} rx={stage === 1 ? 5 : 7} ry="3" transform={`rotate(${25 - i * 25} ${53 + i} ${24 + i * 7})`} />
            </g>
          ))}
          <ellipse cx="32" cy="36" rx={stage === 1 ? 18 : 21} ry={stage === 1 ? 17 : 20} fill={body} />
          <ellipse cx="32" cy="46" rx="9" ry="5" fill="#bfe6ff" />
          {stage >= 2 && (
            <>
              <rect x="13" y="20" width="38" height="6" rx="3" fill={INK} />
              <rect x="27" y="20" width="10" height="6" rx="1" fill="#c0c8d8" />
              <path d="M51 22 l9 -5 M51 24 l10 2" stroke={INK} strokeWidth="3" strokeLinecap="round" />
            </>
          )}
          {stage === 3 && <path d="M55 6 l2 5 5 0 -4 3 2 5 -5 -3 -5 3 2 -5 -4 -3 5 0 z" fill="#c0c8d8" stroke={INK} strokeWidth="1" />}
        </>
      );
    }
    // Fuwa → Yurei → Phantomo: hồn ma bông tròn; dạng 2 cầm đèn lồng; dạng 3 đội vương miện, thân có sao.
    case 'Fuwa': {
      const body = stage === 3 ? '#cdb6ff' : '#ece3ff';
      return (
        <>
          <path d="M12 40 C12 16 52 16 52 40 L52 56 Q47 51 42 56 Q37 51 32 56 Q27 51 22 56 Q17 51 12 56 Z" fill={body} />
          <circle cx="20" cy="40" r="3" fill="#ffb3d1" />
          <circle cx="44" cy="40" r="3" fill="#ffb3d1" />
          {stage >= 2 && (
            <>
              <path d="M54 30 v6" stroke={INK} strokeWidth="2" />
              <rect x="50" y="36" width="9" height="12" rx="3" fill="#ffb340" stroke={INK} strokeWidth="1.5" />
              <circle cx="54.5" cy="42" r="2" fill="#fff6c2" />
            </>
          )}
          {stage === 3 && (
            <>
              <path d="M22 18 l3 -9 5 6 2 -8 2 8 5 -6 3 9 z" fill="#ffd23f" stroke={INK} strokeWidth="1" />
              <path d="M18 50 l1 2 2 0 -1.5 1.5 .5 2 -2 -1 -2 1 .5 -2 -1.5 -1.5 2 0 z M43 49 l1 2 2 0 -1.5 1.5 .5 2 -2 -1 -2 1 .5 -2 -1.5 -1.5 2 0 z" fill="#fff" />
            </>
          )}
        </>
      );
    }
    // Mebu → Leafy → Sylvagon: mầm cây; dạng 2 rồng lá nhỏ có sừng và đuôi lá; dạng 3 thêm cánh lá và hoa.
    case 'Mebu': {
      const body = stage === 1 ? '#8be06a' : stage === 2 ? '#5fcf6a' : '#3fae5a';
      return (
        <>
          {stage === 3 && (
            <>
              <path d="M14 34 C0 22 2 10 8 8 C10 18 14 24 18 28 Z" fill="#2e8b47" />
              <path d="M50 34 C64 22 62 10 56 8 C54 18 50 24 46 28 Z" fill="#2e8b47" />
            </>
          )}
          {stage >= 2 && <path d="M48 52 C60 54 62 44 58 40 C56 46 52 48 46 48 Z" fill="#a6e86f" />}
          <circle cx="32" cy="37" r={stage === 1 ? 17 : 20} fill={body} />
          <ellipse cx="32" cy="47" rx="9" ry="5" fill="#d8f7b8" />
          {stage === 1 ? (
            <path d="M32 20 C26 10 18 12 18 12 C20 20 28 22 32 20 Z M32 20 C38 10 46 12 46 12 C44 20 36 22 32 20 Z" fill="#a6e86f" />
          ) : (
            <path d="M22 20 l-3 -9 7 6 z M42 20 l3 -9 -7 6 z" fill="#f2e6b0" stroke={INK} strokeWidth="1" />
          )}
          {stage === 3 && (
            <>
              <circle cx="32" cy="14" r="4" fill="#ff5fa2" />
              <circle cx="32" cy="14" r="1.6" fill="#ffd23f" />
            </>
          )}
        </>
      );
    }
    // Pip → Voltowl → Thundra: gà con tia lửa; dạng 2 cú điện có chỏm tai và vòng mắt; dạng 3 vương miện tia chớp, cánh răng cưa.
    default: {
      const body = stage === 3 ? '#ffc21a' : '#ffd23f';
      return (
        <>
          {stage >= 2 && <path d="M17 22 l-4 -13 11 8 z M47 22 l4 -13 -11 8 z" fill="#e0a800" />}
          {stage === 3 ? (
            <path d="M14 30 l-10 8 6 1 -6 7 7 -1 -4 7 11 -9 z M50 30 l10 8 -6 1 6 7 -7 -1 4 7 -11 -9 z" fill="#ffb340" stroke={INK} strokeWidth="1" />
          ) : (
            <path d="M13 36 q-6 6 0 12 l5 -6 z M51 36 q6 6 0 12 l-5 -6 z" fill="#ffb340" />
          )}
          <circle cx="32" cy="37" r={stage === 1 ? 17 : 20} fill={body} />
          {stage >= 2 && (
            <>
              <circle cx="26" cy="31" r="6.5" fill="#fff6c2" />
              <circle cx="42" cy="31" r="6.5" fill="#fff6c2" />
            </>
          )}
          {stage === 1 && <path d="M33 11 l-6 9 h5 l-3 8 9 -11 h-5 l3 -6 z" fill="#ffb340" stroke={INK} strokeWidth="1" />}
          {stage === 3 && <path d="M20 16 l4 -8 3 5 5 -9 5 9 3 -5 4 8 z" fill="#5ab8ff" stroke={INK} strokeWidth="1" />}
          <path d="M30 37 l2 3 2 -3 z" fill="#ff7a6b" />
        </>
      );
    }
  }
}

// Hình nhân vật (không kèm lời thoại): icon bố mẹ tải lên nếu có, ngược lại SVG vẽ sẵn. Dùng cho Companion, rương và Sổ sticker.
export function CompanionArt({ character, stage, expression, icon, className = 'h-16 w-16 shrink-0' }: { character: Name; stage?: number; expression?: string; icon?: unknown; className?: string }) {
  const name: Name = isName(character) ? character : 'Pip';
  const st: Stage = isStage(stage) ? stage : 1;
  const mood: Expression = (EXPRESSIONS as readonly string[]).includes(expression as string) ? (expression as Expression) : 'happy';
  // Icon do bố mẹ tải lên (ICO-11, ICO-12): prop icon, nếu không có thì tra theo (nhân vật, dạng); sai dạng thì vẽ SVG mặc định.
  const loaded = useCompanionIcons();
  const src = safeIcon(icon ?? loaded[`${name}/${st}`], name, st);
  return src ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt="" aria-hidden="true" width={64} height={64} className={`${className} object-contain`} />
  ) : (
    <svg viewBox="0 0 64 64" aria-hidden="true" focusable="false" className={className}>
      <Shape name={name} stage={st} />
      <Face expression={mood} />
    </svg>
  );
}

export default function Companion({ character, expression, line, stage, icon, onTap }: { character: Name; expression?: string; line?: string; stage?: number; icon?: unknown; onTap?: () => void }) {
  const name: Name = isName(character) ? character : 'Pip';
  const st: Stage = isStage(stage) ? stage : 1;
  const mood: Expression = (EXPRESSIONS as readonly string[]).includes(expression as string) ? (expression as Expression) : 'happy';
  const label = useCompanionName(name, st);
  const art = <CompanionArt character={name} stage={st} expression={mood} icon={icon} />;
  return (
    <div data-testid="companion" data-companion={name.toLowerCase()} data-expression={mood} data-stage={st} className="flex max-h-28 items-center gap-3 overflow-hidden">
      {/* Chạm nhân vật nghe cổ vũ (HLP-04): chỉ có nút khi game truyền onTap. */}
      {typeof onTap === 'function' ? (
        <button type="button" onClick={onTap} aria-label={`Tap ${label} for a cheer`} className="flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-2xl focus-visible:outline-2 focus-visible:outline-sun">
          {art}
        </button>
      ) : (
        art
      )}
      <p data-testid="companion-line" aria-live="polite" aria-atomic="true" className="rounded-2xl bg-night-2 px-3 py-2 text-lg font-bold text-white">
        {line}
      </p>
    </div>
  );
}
