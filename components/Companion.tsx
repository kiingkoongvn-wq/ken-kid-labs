// Nhân vật bạn đồng hành (CMP-02..04, CMP-08): SVG inline trang trí (aria-hidden) kèm dòng thoại bằng chữ.
// Không có phần tử bấm được, không hoạt ảnh lặp, không tài nguyên ngoài.
import { EXPRESSIONS, NAMES, type Expression, type Name } from '@/lib/game/companions.ts';

const INK = '#24143a';
const BODY: Record<Name, string> = { Mochi: '#ffb340', Pochi: '#d9a066', Hoshi: '#ffd23f', Kumo: '#d9c8ef' };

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

// Hình riêng của từng nhân vật: mèo (tai nhọn), cún (tai cụp), sao (5 cánh), mây (nhiều cụm tròn).
function Shape({ name }: { name: Name }) {
  const fill = BODY[name];
  switch (name) {
    case 'Mochi':
      return (
        <>
          <path d="M12 26 l4 -18 l14 10 z M52 26 l-4 -18 l-14 10 z" fill={fill} />
          <circle cx="32" cy="36" r="22" fill={fill} />
          <path d="M8 36 h8 M8 42 h8 M56 36 h-8 M56 42 h-8" stroke={INK} strokeWidth="1.5" strokeLinecap="round" />
        </>
      );
    case 'Pochi':
      return (
        <>
          <ellipse cx="11" cy="30" rx="8" ry="15" fill="#a8693b" />
          <ellipse cx="53" cy="30" rx="8" ry="15" fill="#a8693b" />
          <circle cx="32" cy="36" r="22" fill={fill} />
          <ellipse cx="32" cy="45" rx="7" ry="4" fill={INK} />
        </>
      );
    case 'Hoshi':
      return <path d="M32 2 L40 22 L62 24 L45 38 L51 60 L32 48 L13 60 L19 38 L2 24 L24 22 z" fill={fill} />;
    default:
      return (
        <>
          <circle cx="18" cy="38" r="14" fill={fill} />
          <circle cx="32" cy="26" r="17" fill={fill} />
          <circle cx="47" cy="38" r="14" fill={fill} />
          <rect x="18" y="38" width="29" height="14" fill={fill} />
        </>
      );
  }
}

export default function Companion({ character, expression, line }: { character: Name; expression?: string; line?: string }) {
  const name: Name = (NAMES as readonly string[]).includes(character) ? character : 'Kumo';
  const mood: Expression = (EXPRESSIONS as readonly string[]).includes(expression as string) ? (expression as Expression) : 'happy';
  return (
    <div data-testid="companion" data-companion={name.toLowerCase()} data-expression={mood} className="flex max-h-28 items-center gap-3 overflow-hidden">
      <svg viewBox="0 0 64 64" aria-hidden="true" focusable="false" className="h-16 w-16 shrink-0">
        <Shape name={name} />
        <Face expression={mood} />
      </svg>
      <p data-testid="companion-line" aria-live="polite" aria-atomic="true" className="rounded-2xl bg-night-2 px-3 py-2 text-lg font-bold text-white">
        {line}
      </p>
    </div>
  );
}
