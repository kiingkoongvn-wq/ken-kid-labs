import type { Metadata, Viewport } from 'next';
import { Baloo_2, Zen_Maru_Gothic } from 'next/font/google';
import './globals.css';

// Font được Next.js tải lúc build và phục vụ từ chính ứng dụng: trình duyệt của bé không gọi Google Fonts.
const baloo = Baloo_2({ subsets: ['latin', 'vietnamese'], weight: ['500', '700', '800'], variable: '--font-baloo', display: 'swap' });
const zen = Zen_Maru_Gothic({ weight: ['500', '700'], variable: '--font-zen', display: 'swap', preload: false });

export const metadata: Metadata = {
  title: 'Kids Lab',
  description: 'Brain training and Japanese-style math for our family.',
  robots: { index: false, follow: false },
};

export const viewport: Viewport = { themeColor: '#24143a', width: 'device-width', initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${baloo.variable} ${zen.variable}`}>
      <body>{children}</body>
    </html>
  );
}
