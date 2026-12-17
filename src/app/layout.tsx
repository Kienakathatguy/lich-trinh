import './globals.css';
import { ToastProvider } from '@/components/ui';
import { Be_Vietnam_Pro } from 'next/font/google';
const font = Be_Vietnam_Pro({
  weight: ['400', '500', '600', '700', '800'],
  subsets: ['latin', 'vietnamese'],
  variable: '--font-be-vietnam-pro',
  display: 'swap',
});
export const metadata = {
  title: 'Lịch Trình · Du lịch & Hẹn hò',
  description: 'Cùng nhau lên kế hoạch cho từng chuyến đi và buổi hẹn.',
};
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="vi" className={font.variable}>
      <body>
        <ToastProvider>{children}</ToastProvider>
      </body>
    </html>
  );
}
