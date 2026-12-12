import type { Metadata } from 'next';
import MemoryMatch from '@/components/MemoryMatch.tsx';

export const metadata: Metadata = { title: 'Memory Match · Kids Lab' };

export default function Page() {
  return <MemoryMatch />;
}
