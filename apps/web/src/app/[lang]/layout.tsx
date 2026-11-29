import type { Metadata, Viewport } from 'next';
import { Instrument_Serif, Noto_Sans_Ethiopic, Plus_Jakarta_Sans, Sora } from 'next/font/google';
import { notFound } from 'next/navigation';
import { BRAND_NAME, isLanguage, LANGUAGES } from '@freight/shared';
import { OfflineBanner } from '@/components/OfflineBanner';
import { SITE_URL } from '@/lib/supabase/env';
import { THEME_SCRIPT } from '@/lib/theme-script';
import '../globals.css';

// next/font downloads these at build time and serves them from our own domain,
// so visitors' browsers never contact Google Fonts (ARCHITECTURE.md §9, the CSP allows 'self' only).
// Headings and numbers: Sora (bold, geometric). Body: Plus Jakarta Sans. A few highlighted words in
// headlines: Instrument Serif italic. None has Ethiopic letters, so Amharic falls through to Noto Sans Ethiopic.
const display = Sora({ variable: '--font-display-latin', subsets: ['latin', 'latin-ext'], weight: ['500', '600', '700', '800'] });
const accent = Instrument_Serif({ variable: '--font-accent-latin', subsets: ['latin', 'latin-ext'], weight: '400', style: 'italic' });
const body = Plus_Jakarta_Sans({ variable: '--font-body-latin', subsets: ['latin', 'latin-ext'] });
const notoSansEthiopic = Noto_Sans_Ethiopic({ variable: '--font-noto-sans-ethiopic', subsets: ['ethiopic'] });

export const metadata: Metadata = {
  // Absolute links in metadata (NEXT_PUBLIC_SITE_URL on Vercel; localhost in development).
  metadataBase: new URL(SITE_URL || 'http://localhost:3000'),
  title: BRAND_NAME,
  description: 'Operator-managed freight booking across Ethiopia.',
  robots: { index: false, follow: false }, // development/demo: keep out of search engines
};

export const viewport: Viewport = {
  themeColor: '#1640b8',
  colorScheme: 'light',
};

export function generateStaticParams() {
  return LANGUAGES.map((lang) => ({ lang }));
}

export default async function RootLayout({ children, params }: LayoutProps<'/[lang]'>) {
  const { lang } = await params;
  if (!isLanguage(lang)) notFound();

  const fonts = [display, accent, body, notoSansEthiopic].map((f) => f.variable).join(' ');
  return (
    // The theme script sets data-theme and color-scheme on <html> before React hydrates it.
    <html lang={lang} className={`${fonts} h-full antialiased`} suppressHydrationWarning>
      <head>
        {/* Light / Dark / System, applied before the first paint so dark never flashes white. */}
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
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
