'use client';
// Tên nhân vật đang dùng (ICO-17): tên bố mẹ đặt nếu có, ngược lại tên mặc định. text: câu bao quanh tên.
import { useCompanionName } from './useCompanionIcons.ts';
import type { Name, Stage } from '@/lib/game/companions.ts';

export default function CompanionName({ character, stage, text }: { character: Name; stage: Stage; text?: (name: string) => string }) {
  const name = useCompanionName(character, stage);
  return <>{text ? text(name) : name}</>;
}
