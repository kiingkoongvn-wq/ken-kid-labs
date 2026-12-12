import type { Metadata } from 'next';
import MathDojo from '@/components/MathDojo.tsx';

export const metadata: Metadata = { title: 'Math Dojo · Kids Lab' };

export default function Page() {
  return <MathDojo />;
}
