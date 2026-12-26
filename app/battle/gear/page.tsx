import type { Metadata } from 'next';
import Battle from '@/components/Battle.tsx';

export const metadata: Metadata = { title: 'My Gear · Brain Battle · Kids Lab' };

export default function Page() {
  return <Battle adventure gear />;
}
