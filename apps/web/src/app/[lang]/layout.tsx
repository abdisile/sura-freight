import type { Metadata, Viewport } from 'next';
import { Noto_Sans_Ethiopic, Plus_Jakarta_Sans, Poppins } from 'next/font/google';
import { notFound } from 'next/navigation';
import { BRAND_NAME, isLanguage, LANGUAGES } from '@freight/shared';
import { OfflineBanner } from '@/components/OfflineBanner';
import '../globals.css';

// next/font downloads these at build time and serves them from our own domain,
// so visitors' browsers never contact Google Fonts (ARCHITECTURE.md §9, the CSP allows 'self' only).
// Headings and numbers: Poppins. Body: Plus Jakarta Sans (docs/DESIGN.md).
// Neither has Ethiopic letters, so Amharic falls through to Noto Sans Ethiopic.
const display = Poppins({ variable: '--font-display-latin', subsets: ['latin', 'latin-ext'], weight: ['500', '600', '700', '800'] });
const body = Plus_Jakarta_Sans({ variable: '--font-body-latin', subsets: ['latin', 'latin-ext'] });
const notoSansEthiopic = Noto_Sans_Ethiopic({ variable: '--font-noto-sans-ethiopic', subsets: ['ethiopic'] });

export const metadata: Metadata = {
  title: BRAND_NAME,
  description: 'Operator-managed freight booking across Ethiopia.',
  robots: { index: false, follow: false }, // development/demo: keep out of search engines
};

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#1640b8' },
    { media: '(prefers-color-scheme: dark)', color: '#0a0f1c' },
  ],
};

export function generateStaticParams() {
  return LANGUAGES.map((lang) => ({ lang }));
}

export default async function RootLayout({ children, params }: LayoutProps<'/[lang]'>) {
  const { lang } = await params;
  if (!isLanguage(lang)) notFound();

  const fonts = [display, body, notoSansEthiopic].map((f) => f.variable).join(' ');
  return (
    <html lang={lang} className={`${fonts} h-full antialiased`}>
      <body className="min-h-full flex flex-col">
        {/* Without JavaScript the scroll-reveal never runs, so show everything. */}
        <noscript>
          <style>{'.reveal{opacity:1!important;transform:none!important}'}</style>
        </noscript>
        {children}
        <OfflineBanner lang={lang} />
      </body>
    </html>
  );
}
