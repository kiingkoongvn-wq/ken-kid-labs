'use client';
// Bàn phím số to cho bé (MTH-10): 5 cột chữ số, phím dấu khác màu, KHÔNG có nút xóa (nút Delete nằm trong ô trả lời)
// để không bấm nhầm khi định bấm nút gửi. Kèm hook nhận phím từ bàn phím máy tính (MTH-11).
import { useEffect, useRef } from 'react';

export type KeyName = '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '-' | '/' | '.';

// Sửa chuỗi trả lời theo một phím: tối đa 12 ký tự, dấu − chỉ ở đầu hoặc sau "/", "/" chỉ một lần sau chữ số; "." cũng vậy và không đi cùng "/" (MHA-16).
export function applyKey(value: string, key: KeyName | 'Backspace', max = 12): string {
  if (key === 'Backspace') return value.slice(0, -1);
  if (value.length >= max) return value;
  if (key === '-') return value === '' || value.endsWith('/') ? value + '-' : value;
  if (key === '/' || key === '.') return /\d$/.test(value) && !/[/.]/.test(value) ? value + key : value;
  return value + key;
}

const DIGITS: KeyName[] = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'];

// decimal: thêm phím dấu chấm cho bài có đáp số thập phân (MHA-16).
// fraction = false: chỉ giữ phím dấu âm (câu trả lời là số nguyên, ví dụ Daily Challenge).
export function Keypad({ onKey, operators = true, fraction = true, decimal = false, label = 'Number keypad' }: { onKey: (k: KeyName) => void; operators?: boolean; fraction?: boolean; decimal?: boolean; label?: string }) {
  const btn =
    'h-14 low:h-12 short:h-11 rounded-2xl text-2xl font-extrabold shadow-[0_4px_0_rgba(0,0,0,.35)] active:translate-y-[3px] active:shadow-[0_1px_0_rgba(0,0,0,.35)] select-none touch-manipulation';
  return (
    <div data-testid="keypad" role="group" aria-label={label} className="grid gap-2">
      <div className="grid grid-cols-5 gap-2">
        {DIGITS.map((d) => (
          <button key={d} type="button" className={`${btn} bg-white text-night`} onClick={() => onKey(d)}>
            {d}
          </button>
        ))}
      </div>
      {operators && (
        <div className={`grid gap-2 ${fraction ? (decimal ? 'grid-cols-3' : 'grid-cols-2') : 'grid-cols-1'}`}>
          <button type="button" className={`${btn} bg-sky text-night`} onClick={() => onKey('-')}>
            − <span className="text-base font-bold">negative</span>
          </button>
          {fraction && (
            <button type="button" className={`${btn} bg-sky text-night`} onClick={() => onKey('/')}>
              / <span className="text-base font-bold">fraction</span>
            </button>
          )}
          {fraction && decimal && (
            <button type="button" className={`${btn} bg-sky text-night`} onClick={() => onKey('.')}>
              . <span className="text-base font-bold">decimal</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}

// Nhận phím từ bàn phím máy tính. Bỏ qua khi đang gõ trong ô nhập thường (ví dụ ô mã gia đình).
export function useKeyboard(handler: (k: KeyName | 'Backspace' | 'Enter') => void, enabled = true, decimal = false) {
  const ref = useRef(handler);
  ref.current = handler;
  useEffect(() => {
    if (!enabled) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (t && ((t instanceof HTMLInputElement && !t.readOnly) || t instanceof HTMLTextAreaElement)) return;
      let k: KeyName | 'Backspace' | 'Enter' | null = null;
      if (/^[0-9]$/.test(e.key)) k = e.key as KeyName;
      else if (e.key === '-' || e.key === '−' || e.key === 'Subtract') k = '-';
      else if (decimal && (e.key === '.' || e.key === 'Decimal')) k = '.';
      else if (e.key === '/' || e.key === 'Divide') k = '/';
      else if (e.key === 'Backspace') k = 'Backspace';
      else if (e.key === 'Enter') {
        // Enter trên một nút thì để nút tự xử lý.
        if (t instanceof HTMLButtonElement || t instanceof HTMLAnchorElement) return;
        k = 'Enter';
      }
      if (!k) return;
      e.preventDefault();
      ref.current(k);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [enabled, decimal]);
}

// Ô trả lời chỉ đọc (không bật bàn phím điện thoại); bấm vào để chọn ô đang nhập.
export function AnswerInput({ label, value, active, onSelect, width = 'w-24' }: { label: string; value: string; active: boolean; onSelect: () => void; width?: string }) {
  return (
    <input
      readOnly
      inputMode="none"
      aria-label={label}
      value={value}
      onFocus={onSelect}
      onClick={onSelect}
      className={`${width} h-14 low:h-12 short:h-11 rounded-xl border-4 bg-white px-2 text-center text-3xl font-extrabold text-night outline-none ${
        active ? 'border-sun' : 'border-lilac'
      }`}
    />
  );
}

export function DeleteButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="ml-auto flex h-12 items-center gap-1 rounded-full border-2 border-lilac px-3 text-base font-bold sm:px-4 sm:text-lg short:h-11 text-lilac"
    >
      <span aria-hidden="true">⌫</span> Delete
    </button>
  );
}
