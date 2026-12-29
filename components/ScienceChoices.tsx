'use client';
import { useEffect, useState } from 'react';

const GUARD_MS = 300; // SLP-08: cú bấm đúp "Next" rơi vào đáp án của câu mới (như BTL-17)
// Lưới lựa chọn trắc nghiệm dùng chung cho Science Quiz, Daily Challenge và STEM Reading (SCI-15, SCI-16, SCI-18).
// Trước khi trả lời, tên truy cập của nút đúng bằng chữ lựa chọn. Sau khi trả lời: ✓ ở đáp án đúng, ✗ ở lựa chọn bé chọn sai.
export default function ScienceChoices({
  choices,
  answer,
  picked,
  gone = [],
  onPick,
  testId = 'science-choices',
  compact = false,
}: {
  choices: string[];
  answer: number;
  picked: number | null;
  gone?: number[];
  onPick: (i: number) => void;
  testId?: string; // STEM Reading dùng lại lưới này với data-testid riêng
  compact?: boolean; // đáp án là số ngắn (toán tiểu học): lưới 2×2, chữ to
}) {
  const answered = picked !== null;
  // Khóa lưới một nhịp khi câu mới hiện ra. Trả lời xong thì khóa lại ngay, để câu hỏi lại y hệt câu vừa sai cũng được khóa.
  const question = choices.join('\n');
  const [ready, setReady] = useState<string | null>(null);
  useEffect(() => {
    if (answered) return setReady(null);
    const id = window.setTimeout(() => setReady(question), GUARD_MS);
    return () => window.clearTimeout(id);
  }, [question, answered]);
  return (
    <div data-testid={testId} className={compact ? 'grid grid-cols-2 gap-3' : 'flex flex-col gap-2'}>
      {choices.map((c, i) => {
        const right = answered && i === answer;
        const wrong = answered && i === picked && i !== answer;
        const look = right ? 'bg-mint text-night' : wrong ? 'bg-pink text-night' : answered || gone.includes(i) ? 'bg-night-2 text-lilac opacity-70' : 'bg-white text-night';
        return (
          <button
            key={i}
            type="button"
            disabled={answered || gone.includes(i) || ready !== question}
            onClick={() => onPick(i)}
            className={`min-h-14 w-full rounded-2xl px-4 py-2 font-extrabold ${compact ? 'text-center text-2xl' : 'text-left text-lg'} shadow-[0_4px_0_rgba(0,0,0,.35)] [overflow-wrap:anywhere] ${look}`}
          >
            {right && <span className="mr-2">✓</span>}
            {wrong && <span className="mr-2">✗</span>}
            {c}
          </button>
        );
      })}
    </div>
  );
}
