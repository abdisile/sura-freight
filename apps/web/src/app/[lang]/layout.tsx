import type { Metadata, Viewport } from 'next';
import { Noto_Sans_Ethiopic, Plus_Jakarta_Sans, Sora } from 'next/font/google';
import { notFound } from 'next/navigation';
import { BRAND_NAME, isLanguage, LANGUAGES } from '@freight/shared';
import { OfflineBanner } from '@/components/OfflineBanner';
import { LangProvider } from '@/lib/i18n-client';
import { SITE_URL } from '@/lib/supabase/env';
import { THEME_SCRIPT } from '@/lib/theme-script';
import '../globals.css';

// next/font downloads these at build time and serves them from our own domain,
// so visitors' browsers never contact Google Fonts (ARCHITECTURE.md §9, the CSP allows 'self' only).
// Headings and numbers: Sora (geometric). Body: Plus Jakarta Sans. Neither has Ethiopic letters, so
// Amharic falls through to Noto Sans Ethiopic.
// Loading (display: swap, the default, so text never waits for a font): only the basic Latin files
// are preloaded. The extended-Latin files still load by themselves if a page needs one of their
// letters, and the Ethiopic font (about 190 KB) only on pages with Amharic text, instead of being
// preloaded on every page in every language.
const display = Sora({ variable: '--font-display-latin', subsets: ['latin'], weight: ['500', '600', '700', '800'] });
const body = Plus_Jakarta_Sans({ variable: '--font-body-latin', subsets: ['latin'] });
const notoSansEthiopic = Noto_Sans_Ethiopic({ variable: '--font-noto-sans-ethiopic', subsets: ['ethiopic'], preload: false });

export const metadata: Metadata = {
  // Absolute links in metadata (NEXT_PUBLIC_SITE_URL on Vercel; localhost in development).
  metadataBase: new URL(SITE_URL || 'http://localhost:3000'),
  title: BRAND_NAME,
  description: 'Operator-managed freight booking across Ethiopia.',
  robots: { index: false, follow: false }, // development/demo: keep out of search engines
};

export const viewport: Viewport = {
  themeColor: '#ffffff',
  colorScheme: 'light',
};

export function generateStaticParams() {
  return LANGUAGES.map((lang) => ({ lang }));
}

export default async function RootLayout({ children, params }: LayoutProps<'/[lang]'>) {
  const { lang } = await params;
  if (!isLanguage(lang)) notFound();

  const fonts = [display, body, notoSansEthiopic].map((f) => f.variable).join(' ');
  return (
    // The theme script sets data-theme and color-scheme on <html> before React hydrates it.
    <html lang={lang} className={`${fonts} h-full antialiased`} suppressHydrationWarning>
      <head>
        {/* Light / Dark / System, applied before the first paint so dark never flashes white. */}
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className="min-h-full flex flex-col">
        <LangProvider lang={lang}>
          {children}
          <OfflineBanner lang={lang} />
        </LangProvider>
      </body>
    </html>
  );
}
