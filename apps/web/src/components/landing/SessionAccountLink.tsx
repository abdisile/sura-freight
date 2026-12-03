'use client';

import Link from 'next/link';

import { useT } from '@/lib/i18n-client';
import { homeFor, useUserSession } from '@/lib/user-session';

import { accountLinkClass } from './AccountLink';

/** AccountLink for a browser with a session cookie (loaded on demand, with the Supabase client). */
export default function SessionAccountLink({ className = '', onClick }: { className?: string; onClick?: () => void }) {
  const { lang, t } = useT();
  const session = useUserSession();
  const signedIn = session.status === 'ready';
  return (
    <Link href={signedIn ? `/${lang}${homeFor(session.role)}` : `/${lang}/sign-in`} onClick={onClick} className={`${accountLinkClass} ${className}`}>
      {signedIn ? t('landing.header.dashboard') : t('auth.signIn')}
    </Link>
  );
}
