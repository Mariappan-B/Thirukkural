import type { Metadata, Viewport } from 'next';
import { Noto_Sans_Tamil, Noto_Serif_Tamil } from 'next/font/google';
import { AuthProvider } from '@/lib/auth-context';
import { I18nProvider } from '@/i18n';
import './globals.css';

const notoSerifTamil = Noto_Serif_Tamil({
  subsets: ['tamil', 'latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-tamil-serif',
  display: 'swap'
});

const notoSansTamil = Noto_Sans_Tamil({
  subsets: ['tamil', 'latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-tamil-sans',
  display: 'swap'
});

export const metadata: Metadata = {
  title: 'திருக்குறள் · Thirukkural Digital Reading Companion',
  description: 'One Kural. Every Day. Read Together. Grow Together. A calm Oolaichuvadi digital home for the 1,330 Thirukkural couplets.'
};

export const viewport: Viewport = {
  themeColor: '#E9D9B5',
  width: 'device-width',
  initialScale: 1
};

export default function RootLayout({
  children
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ta" className={`${notoSerifTamil.variable} ${notoSansTamil.variable}`}>
      <body className="font-sans antialiased text-manuscript-ink bg-manuscript-bg overflow-x-hidden">
        <AuthProvider><I18nProvider>{children}</I18nProvider></AuthProvider>
      </body>
    </html>
  );
}
