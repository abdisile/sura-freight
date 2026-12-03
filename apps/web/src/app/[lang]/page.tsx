import Image, { type StaticImageData } from 'next/image';

import type { IconName } from '@/components/icons';
import { Audience } from '@/components/landing/Audience';
import { Faq } from '@/components/landing/Faq';
import { Features } from '@/components/landing/Features';
import { FinalCta } from '@/components/landing/FinalCta';
import { Hero } from '@/components/landing/Hero';
import { How } from '@/components/landing/How';
import { InView } from '@/components/landing/InView';
import { Marquee } from '@/components/landing/Marquee';
import { Showcase } from '@/components/landing/Showcase';
import { SiteFooter } from '@/components/landing/SiteFooter';
import { SiteHeader } from '@/components/landing/SiteHeader';
import { Trust } from '@/components/landing/Trust';
import { Container, SectionHead, type SectionProps } from '@/components/landing/ui';
import { getLanguage, getT } from '@/lib/i18n';

import '@/components/landing/landing.css';

// Real screenshots from the app, with fake example data. Imported, so the build knows their size
// (no layout shift), makes a tiny blurred placeholder, and serves them through the image optimiser
// as small WebP files at the size each screen needs, instead of the 250 KB PNG originals.
import bookingShot from '@/assets/marketing/app-booking.png';
import homeShot from '@/assets/marketing/app-home.png';
import jobsShot from '@/assets/marketing/app-jobs.png';
import trackingShot from '@/assets/marketing/app-tracking.png';

// A blurred copy of each screenshot shows while it loads (made by the build from the import).
const BLUR = 'blur';

const SCREENS: { key: 'home' | 'booking' | 'tracking' | 'jobs'; image: StaticImageData; icon: IconName }[] = [
  { key: 'home', image: homeShot, icon: 'home' },
  { key: 'booking', image: bookingShot, icon: 'list' },
  { key: 'tracking', image: trackingShot, icon: 'route' },
  { key: 'jobs', image: jobsShot, icon: 'truck' },
];

/**
 * The public landing page: what the service does, for whom and how, without invented numbers,
 * reviews or partner logos. Signed-in visitors stay here too (the header offers their dashboard).
 *
 * Look: white (charcoal in the dark theme) with solid colour blocks only: hairline borders, soft
 * shadows, one brand blue, amber only on the main call to action, one solid dark band. No gradients
 * and no grid or dot patterns. Motion: CSS (transform and opacity, plus a few stroke drawings) and
 * IntersectionObserver; loops stop off screen and reduced motion shows everything finished and still.
 *
 * Speed: the page is rendered on the server; the moving parts are small client islands (the header,
 * the map, the screenshot tabs, the how-it-works switch and one shared observer). Sections reveal
 * themselves with CSS scroll-driven animations where the browser has them, so no content ever waits
 * for JavaScript to appear.
 */
export default async function LandingPage() {
  const [lang, t] = await Promise.all([getLanguage(), getT()]);
  const props: SectionProps = { t, lang };

  return (
    <div className="l-page flex flex-1 flex-col bg-canvas">
      <SiteHeader />

      <main>
        <Hero {...props} />
        <Marquee {...props} />

        <InView as="section" id="app" className="l-section scroll-mt-24">
          <Container>
            <Showcase
              head={<SectionHead eyebrow={t('landing.showcase.eyebrow')} title={t('landing.showcase.row1.title')} lead={t('landing.showcase.row1.body')} />}
              slides={SCREENS.map((s) => ({
                key: s.key,
                icon: s.icon,
                title: t(`landing.screens.${s.key}.title`),
                body: t(`landing.screens.${s.key}.body`),
                screen: (
                  <Image
                    src={s.image}
                    alt={t(`landing.showcase.alt.${s.key}`)}
                    sizes="(min-width: 640px) 264px, 232px"
                    placeholder={BLUR}
                    className="block h-full w-full object-cover object-top"
                  />
                ),
              }))}
              note={t('landing.showcase.note')}
              labels={{ tabs: t('landing.showcase.eyebrow'), pause: t('landing.showcase.pause'), play: t('landing.showcase.play') }}
            />
          </Container>
        </InView>

        <How {...props} />
        <Features {...props} />
        <Audience {...props} />
        <Trust {...props} />
        <Faq {...props} />
        <FinalCta {...props} />
      </main>

      <SiteFooter {...props} />
    </div>
  );
}
