import type { Metadata } from 'next';
import Progress from '@/components/Progress.tsx';

export const metadata: Metadata = { title: 'My Progress · Kids Lab' };

// Trang dựng sẵn không chứa dữ liệu của bé; số liệu chỉ vào sau khi trình duyệt gọi /api/stats (STA-18).
export default function Page() {
  return <Progress />;
}
