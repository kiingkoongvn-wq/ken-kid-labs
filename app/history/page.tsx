import type { Metadata } from 'next';
import History from '@/components/History.tsx';

export const metadata: Metadata = { title: 'My History · Kids Lab' };

// Trang dựng sẵn không chứa dữ liệu của bé; số liệu chỉ vào sau khi trình duyệt gọi /api/history (SAV-15).
export default function Page() {
  return <History />;
}
