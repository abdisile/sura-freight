'use client';

import { useEffect, useSyncExternalStore } from 'react';

import { AdminAuthShell } from '@/components/admin/AdminAuthShell';
import { useT } from '@/lib/i18n-client';

const noSubscribe = () => () => {};

// Read once: the address is cleaned right after, so later reads would no longer see an error.
let linkFailed: boolean | undefined;
function readLinkFailed(): boolean {
  if (linkFailed === undefined) {
    const params = new URLSearchParams(window.location.hash.slice(1) || window.location.search.slice(1));
    linkFailed = Boolean(params.get('error') || params.get('error_code'));
  }
  return linkFailed;
}

/** Whether the link Supabase redirected to reported an error (`#error_code=...`). Client only. */
function useLinkFailed(): boolean | null {
  return useSyncExternalStore(noSubscribe, readLinkFailed, () => null);
}

/**
 * Where the "confirm your email" link lands (set as emailRedirectTo by the app's sign-up).
 * Supabase has already confirmed the address before redirecting here; this page only says so.
 * The link may carry sign-in tokens in its #fragment: they are removed from the address bar at
 * once and never used, because people sign in in the app.
 */
export default function EmailConfirmedPage() {
  const { t } = useT();
  const failed = useLinkFailed();

  useEffect(() => {
    if (window.location.hash) window.history.replaceState(null, '', window.location.pathname);
  }, []);

  if (failed === null) return <main className="theme-night min-h-screen flex-1" aria-busy="true" />;

  return (
    <AdminAuthShell
      title={t(failed ? 'auth.confirmFailedTitle' : 'auth.confirmedTitle')}
      subtitle={t(failed ? 'auth.confirmFailedBody' : 'auth.confirmedBody')}
      path="/auth/confirmed"
    >
      <div aria-hidden className={`mx-auto grid h-20 w-20 place-items-center rounded-3xl ${failed ? 'bg-white/10' : 'bg-coral'} text-navy`}>
        <svg viewBox="0 0 24 24" className="h-10 w-10" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
          {failed ? <path d="M12 8v5M12 16.5v.5M10.3 3.9 2.6 17.2A2 2 0 0 0 4.3 20h15.4a2 2 0 0 0 1.7-2.8L13.7 3.9a2 2 0 0 0-3.4 0z" stroke="#f4ede0" /> : <path d="M5 12.5l4.5 4.5L19 7.5" />}
        </svg>
      </div>
    </AdminAuthShell>
  );
}
