import type { Metadata } from 'next';
import { Instrument_Serif, Inter_Tight, Noto_Sans_Ethiopic, Noto_Serif_Ethiopic } from 'next/font/google';
import { notFound } from 'next/navigation';
import { BRAND_NAME, isLanguage, LANGUAGES } from '@freight/shared';
import '../globals.css';

// next/font downloads these at build time and serves them from our own domain,
// so visitors' browsers never contact Google Fonts (ARCHITECTURE.md §9).
// Inter Tight + Instrument Serif have no Ethiopic letters, so Amharic falls through to Noto Ethiopic.
const interTight = Inter_Tight({ variable: '--font-inter-tight', subsets: ['latin', 'latin-ext'] });
const instrumentSerif = Instrument_Serif({
  variable: '--font-instrument-serif',
  subsets: ['latin', 'latin-ext'],
  weight: '400',
  style: ['normal', 'italic'],
});
const notoSansEthiopic = Noto_Sans_Ethiopic({ variable: '--font-noto-sans-ethiopic', subsets: ['ethiopic'] });
const notoSerifEthiopic = Noto_Serif_Ethiopic({ variable: '--font-noto-serif-ethiopic', subsets: ['ethiopic'] });

export const metadata: Metadata = {
  title: BRAND_NAME,
  description: 'Operator-managed freight booking across Ethiopia.',
  robots: { index: false, follow: false }, // development/demo: keep out of search engines
};

export function generateStaticParams() {
  return LANGUAGES.map((lang) => ({ lang }));
}

export default async function RootLayout({ children, params }: LayoutProps<'/[lang]'>) {
  const { lang } = await params;
  if (!isLanguage(lang)) notFound();

  const fonts = [interTight, instrumentSerif, notoSansEthiopic, notoSerifEthiopic].map((f) => f.variable).join(' ');
  return (
    <html lang={lang} className={`${fonts} h-full antialiased`}>
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
