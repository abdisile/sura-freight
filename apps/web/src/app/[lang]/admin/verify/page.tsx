'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState, type FormEvent } from 'react';

import { AdminAuthShell, Field, Notice, SubmitButton } from '@/components/admin/AdminAuthShell';
import { adminPathFor, recheckAdminSession, useAdminSession } from '@/lib/admin-session';
import { useT } from '@/lib/i18n-client';
import { createClient } from '@/lib/supabase/client';

/** Every admin sign-in: enter the code from the authenticator app (upgrades the session to aal2). */
export default function AdminVerifyPage() {
  const { lang, t } = useT();
  const router = useRouter();
  const session = useAdminSession();
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (session.status !== 'loading' && session.status !== 'needsVerify') {
      router.replace(`/${lang}${adminPathFor(session) ?? '/admin'}`);
    }
  }, [session, lang, router]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setBusy(true);
    const supabase = createClient();
    const { data: factors } = await supabase.auth.mfa.listFactors();
    const factor = factors?.totp?.[0];
    const result = factor
      ? await supabase.auth.mfa.challengeAndVerify({ factorId: factor.id, code: code.replace(/\s/g, '') })
      : { error: new Error('no factor') };
    setBusy(false);
    if (result.error) {
      setError(t('admin.codeInvalid'));
      return;
    }
    setCode('');
    recheckAdminSession();
    router.replace(`/${lang}/admin`);
  }

  return (
    <AdminAuthShell title={t('admin.verifyTitle')} subtitle={t('admin.verifyBody')} path="/admin/verify">
      <form method="post" onSubmit={submit} className="space-y-5">
        {error && <Notice tone="error">{error}</Notice>}
        <Field
          label={t('admin.codeLabel')}
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9 ]{6,7}"
          maxLength={7}
          required
          autoFocus
          value={code}
          onChange={(e) => setCode(e.target.value)}
        />
        <SubmitButton busy={busy}>{t('admin.verify')}</SubmitButton>
      </form>
    </AdminAuthShell>
  );
}
