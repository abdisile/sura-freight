'use client';

import { authErrorKey } from '@freight/shared';
import { useRouter } from 'next/navigation';
import { useEffect, useState, type FormEvent } from 'react';

import { AdminAuthShell, Field, Notice, SubmitButton } from '@/components/admin/AdminAuthShell';
import { adminPathFor, evaluateAdmin, recheckAdminSession, useAdminSession } from '@/lib/admin-session';
import { useT } from '@/lib/i18n-client';
import { createClient } from '@/lib/supabase/client';

export default function AdminSignInPage() {
  const { lang, t } = useT();
  const router = useRouter();
  const session = useAdminSession();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Already signed in as an admin: continue where they are in the process.
  useEffect(() => {
    if (session.status === 'needsSetup' || session.status === 'needsVerify' || session.status === 'ready') {
      router.replace(`/${lang}/admin${adminPathFor(session)}`);
    }
  }, [session, lang, router]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setBusy(true);
    const supabase = createClient();
    const { error: signInError } = await supabase.auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
    if (signInError) {
      setBusy(false);
      setError(t(authErrorKey(signInError)));
      return;
    }
    const next = await evaluateAdmin(supabase);
    if (next.status === 'notAdmin') {
      await supabase.auth.signOut({ scope: 'local' });
      setBusy(false);
      setError(t('admin.notAdmin'));
      return;
    }
    // Next.js may keep this page alive in the background: never leave the password in it.
    setPassword('');
    setBusy(false);
    recheckAdminSession();
    router.replace(`/${lang}/admin${adminPathFor(next) ?? ''}`);
  }

  return (
    <AdminAuthShell title={t('admin.signInTitle')} subtitle={t('admin.signInSubtitle')} path="/sign-in">
      <form method="post" onSubmit={submit} className="space-y-5">
        {error && <Notice tone="error">{error}</Notice>}
        <Field label={t('auth.email')} type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        <Field
          label={t('auth.password')}
          type="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        <SubmitButton busy={busy}>{t('auth.signIn')}</SubmitButton>
      </form>
    </AdminAuthShell>
  );
}
