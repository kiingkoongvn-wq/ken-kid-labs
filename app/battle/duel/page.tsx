import type { Metadata } from 'next';
import Duel from '@/components/Duel.tsx';

export const metadata: Metadata = { title: '2 Players · Kids Lab' };

export default function Page() {
  return <Duel />;
}
