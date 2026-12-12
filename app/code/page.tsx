import type { Metadata } from 'next';
import CodeQuest from '@/components/CodeQuest.tsx';

export const metadata: Metadata = { title: 'Code Quest · Kids Lab' };

export default function Page() {
  return <CodeQuest />;
}
