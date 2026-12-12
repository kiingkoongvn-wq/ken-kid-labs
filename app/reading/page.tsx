import type { Metadata } from 'next';
import Reading from '@/components/Reading.tsx';

export const metadata: Metadata = { title: 'STEM Reading · Kids Lab' };

export default function Page() {
  return <Reading />;
}
