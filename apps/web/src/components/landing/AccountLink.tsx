'use client';

import Link from 'next/link';

import { useT } from '@/lib/i18n-client';
import { homeFor, useUserSession } from '@/lib/user-session';

/**
 * The landing header's account button: "Sign in", or "My dashboard" (their own home) for someone
 * already signed in. The landing page itself never redirects anyone. Always the solid blue fill with
 * white text (6:1 light, 5:1 dark), so it reads the same over the dark hero and the white sections.
 */
export function AccountLink({ className = '', onClick }: { className?: string; onClick?: () => void }) {
  const { lang, t } = useT();
  const session = useUserSession();
  const signedIn = session.status === 'ready';
  return (
    <Link
      href={signedIn ? `/${lang}${homeFor(session.role)}` : `/${lang}/sign-in`}
      onClick={onClick}
      className={`btn btn-primary whitespace-nowrap px-4 py-2 text-sm sm:px-5 sm:py-2.5 ${className}`}
    >
      {signedIn ? t('landing.header.dashboard') : t('auth.signIn')}
    </Link>
  );
}
