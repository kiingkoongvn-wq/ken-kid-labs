import type { Metadata } from 'next';
import Science from '@/components/Science.tsx';

export const metadata: Metadata = { title: 'Science Quiz · Kids Lab' };

export default function Page() {
  return <Science />;
}
