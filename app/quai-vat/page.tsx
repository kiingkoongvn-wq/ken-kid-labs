import type { Metadata } from 'next';
import SpellingMonsters from '@/components/SpellingMonsters.tsx';

export const metadata: Metadata = { title: 'Quái Vật Tiếng Việt · Kids Lab' };

export default function Page() {
  return <SpellingMonsters />;
}
