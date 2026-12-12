import type { Metadata } from 'next';
import Daily from '@/components/Daily.tsx';

export const metadata: Metadata = { title: 'Daily Challenge · Kids Lab' };

export default function Page() {
  return <Daily />;
}
