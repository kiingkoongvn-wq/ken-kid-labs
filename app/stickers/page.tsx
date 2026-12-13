import type { Metadata } from 'next';
import StickerBook from '@/components/StickerBook.tsx';

export const metadata: Metadata = { title: 'Sticker book · Kids Lab' };

// Trang dựng sẵn không chứa dữ liệu của bé; sticker chỉ đọc từ localStorage sau khi biết bé nào đăng nhập (STK-08).
export default function Page() {
  return <StickerBook />;
}
