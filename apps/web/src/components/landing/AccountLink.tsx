'use client';

import Link from 'next/link';

import { useT } from '@/lib/i18n-client';
import { homeFor, useUserSession } from '@/lib/user-session';

/**
 * The landing header's account button: "Sign in", or "My dashboard" (their own home) for someone
 * already signed in. The landing page itself never redirects anyone.
 */
export function AccountLink() {
  const { lang, t } = useT();
  const session = useUserSession();
  const signedIn = session.status === 'ready';
  return (
    <Link
      // White on the blue hero; the blue fill once the header turns into a bar.
      href={signedIn ? `/${lang}${homeFor(session.role)}` : `/${lang}/sign-in`}
      className="btn whitespace-nowrap bg-white px-4 py-2 text-sm text-[#1640b8] ring-1 ring-black/5 group-data-[scrolled=true]:bg-primary group-data-[scrolled=true]:text-white sm:px-5 sm:py-2.5"
    >
      {signedIn ? t('landing.header.dashboard') : t('auth.signIn')}
    </Link>
  );
}
