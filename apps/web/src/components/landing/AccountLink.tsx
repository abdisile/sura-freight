'use client';

import Link from 'next/link';
import { lazy, Suspense, useSyncExternalStore } from 'react';

import { useT } from '@/lib/i18n-client';

/*
 * The landing header's account button: "Sign in", or "My dashboard" (their own home) for someone
 * already signed in. The landing page itself never redirects anyone. Always the solid blue fill with
 * white text (6:1 light, 5:1 dark).
 *
 * Speed: finding out who is signed in needs the Supabase client (about 70 KB of compressed
 * JavaScript). Most visitors of the landing page are not signed in, so that code is only fetched
 * when the browser holds a Supabase session cookie (@supabase/ssr keeps the session in a readable
 * `sb-<project>-auth-token` cookie). Everyone else gets the plain "Sign in" link and no Supabase code.
 */
const SessionAccountLink = lazy(() => import('./SessionAccountLink'));

const SESSION_COOKIE = /(?:^|;\s*)sb-[^=;]*-auth-token(?:\.\d+)?=/;
const never = () => () => {};
const hasSessionCookie = () => SESSION_COOKIE.test(document.cookie);

export const accountLinkClass = 'btn btn-primary whitespace-nowrap px-4 py-2 text-sm sm:px-5 sm:py-2.5';

export function AccountLink({ className = '', onClick }: { className?: string; onClick?: () => void }) {
  const { lang, t } = useT();
  const maybeSignedIn = useSyncExternalStore(never, hasSessionCookie, () => false);
  const signIn = (
    <Link href={`/${lang}/sign-in`} onClick={onClick} className={`${accountLinkClass} ${className}`}>
      {t('auth.signIn')}
    </Link>
  );
  if (!maybeSignedIn) return signIn;
  return (
    <Suspense fallback={signIn}>
      <SessionAccountLink className={className} onClick={onClick} />
    </Suspense>
  );
}
