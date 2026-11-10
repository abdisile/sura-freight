import type { Metadata } from 'next';
import { Noto_Sans, Noto_Sans_Ethiopic } from 'next/font/google';
import { notFound } from 'next/navigation';
import { BRAND_NAME, isLanguage, LANGUAGES } from '@freight/shared';
import '../globals.css';

// next/font downloads these at build time and serves them from our own domain,
// so visitors' browsers never contact Google Fonts (ARCHITECTURE.md §9).
const notoSans = Noto_Sans({ variable: '--font-noto-sans', subsets: ['latin'] });
const notoEthiopic = Noto_Sans_Ethiopic({ variable: '--font-noto-ethiopic', subsets: ['ethiopic'] });

export const metadata: Metadata = {
  title: BRAND_NAME,
  description: 'Operator-managed freight booking in Ethiopia.',
  robots: { index: false, follow: false }, // development/demo: keep out of search engines
};

export function generateStaticParams() {
  return LANGUAGES.map((lang) => ({ lang }));
}

export default async function RootLayout({ children, params }: LayoutProps<'/[lang]'>) {
  const { lang } = await params;
  if (!isLanguage(lang)) notFound();

  return (
    <html lang={lang} className={`${notoSans.variable} ${notoEthiopic.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
