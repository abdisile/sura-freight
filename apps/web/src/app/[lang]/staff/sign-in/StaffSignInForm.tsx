'use client';

import { authErrorKey } from '@freight/shared';
import { useRouter } from 'next/navigation';
import { useEffect, useState, type FormEvent } from 'react';

import { AdminAuthShell, Field, Notice, SubmitButton } from '@/components/admin/AdminAuthShell';
import { adminPathFor, evaluateAdmin, recheckAdminSession, useAdminSession } from '@/lib/admin-session';
import { useT } from '@/lib/i18n-client';
import { createClient } from '@/lib/supabase/client';

// Only these two failures get their own message; anything else (wrong password, unknown or
// unconfirmed account) reads the same, so the page never tells anyone which accounts exist.
const SPECIFIC = new Set(['errors.tooManyAttempts', 'errors.network']);

/**
 * Staff sign-in: email and password only (no phone, no sign-up). The authenticator code (aal2) is
 * the next step, before any staff page (admin/verify, or admin/setup-mfa the first time).
 */
export function StaffSignInForm() {
  const { lang, t } = useT();
  const router = useRouter();
  const session = useAdminSession();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // A staff member who is already part-way signed in continues where they are.
  useEffect(() => {
    if (session.status === 'needsSetup' || session.status === 'needsVerify' || session.status === 'ready') {
      router.replace(`/${lang}${adminPathFor(session)}`);
    }
  }, [session, lang, router]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setBusy(true);
    const supabase = createClient();
    const { error: signInError } = await supabase.auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
    if (signInError) {
      const key = authErrorKey(signInError);
      setPassword('');
      setBusy(false);
      setError(t(SPECIFIC.has(key) ? key : 'errors.invalidCredentials'));
      return;
    }
    const next = await evaluateAdmin(supabase);
    if (next.status === 'notAdmin') {
      // A customer or driver account: sign it out again here.
      await supabase.auth.signOut({ scope: 'local' });
      setPassword('');
      setBusy(false);
      setError(t('admin.staffOnly'));
      return;
    }
    // Next.js may keep this page alive in the background: never leave the password in it.
    setPassword('');
    setBusy(false);
    recheckAdminSession();
    router.replace(`/${lang}${adminPathFor(next) ?? '/admin'}`);
  }

  return (
    <AdminAuthShell title={t('admin.signInTitle')} subtitle={t('admin.signInSubtitle')} path="/staff/sign-in">
      <form method="post" onSubmit={submit} className="space-y-5">
        {error && <Notice tone="error">{error}</Notice>}
        <Field label={t('auth.email')} type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />
        <Field
          label={t('auth.password')}
          type="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        <SubmitButton busy={busy}>{t('auth.signIn')}</SubmitButton>
        <Notice tone="info">{t('admin.staffMonitored')}</Notice>
      </form>
    </AdminAuthShell>
  );
}
