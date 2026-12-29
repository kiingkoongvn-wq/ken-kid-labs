// Lịch ôn ngắt quãng (PRG-05): đúng thì tăng mức, sai thì về mức 1. Ngày tính theo giờ Nhật.
export const INTERVALS = [1, 3, 7, 14, 30];
export const MASTERED_LEVEL = 4;

export type Review = { level: number; due_on: string };

export function addDays(day: string, n: number): string {
  const t = Date.parse(`${day}T00:00:00Z`) + n * 86400000;
  return new Date(t).toISOString().slice(0, 10);
}

// Đồng hồ máy bé có thể sai: trang lấy giờ của máy chủ trong mỗi phản hồi (components/api.ts, SLP-02). Trên máy chủ thì lệch luôn là 0.
let offset = 0;
export function setServerTime(header: string | null): void {
  const t = Date.parse(header ?? '');
  if (!Number.isNaN(t)) offset = t - Date.now();
}

export function tokyoToday(now: Date = new Date(Date.now() + offset)): string {
  return new Date(now.getTime() + 9 * 3600000).toISOString().slice(0, 10);
}

export function applyResult(prev: Review | null, correct: boolean, today: string): Review {
  const level = correct ? Math.min(INTERVALS.length, (prev?.level ?? 0) + 1) : 1;
  return { level, due_on: addDays(today, INTERVALS[level - 1]) };
}

export const isMastered = (level: number) => level >= MASTERED_LEVEL;
