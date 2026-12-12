import type { Metadata } from 'next';
import LogicLab from '@/components/LogicLab.tsx';

export const metadata: Metadata = { title: 'Logic Lab · Kids Lab' };

export default function Page() {
  return <LogicLab />;
}
