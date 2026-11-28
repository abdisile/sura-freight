'use client';

import { fieldErrors, resetRequestSchema } from '@freight/shared';
import Link from 'next/link';
import { useState, type FormEvent } from 'react';

import { AuthFrame } from '@/components/app/AuthFrame';
import { Button, Field, Notice } from '@/components/app/ui';
import { useT } from '@/lib/i18n-client';
import { createClient } from '@/lib/supabase/client';
import { SITE_URL } from '@/lib/supabase/env';

/** Sends a password reset link. The same answer is shown whether or not the address has an account. */
export default function ForgotPasswordPage() {
  const { lang, t } = useT();
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const parsed = resetRequestSchema.safeParse({ email });
    if (!parsed.success) {
      setError(fieldErrors(parsed.error).email ?? 'errors.emailInvalid');
      return;
    }
    setError(null);
    setBusy(true);
    await createClient().auth.resetPasswordForEmail(parsed.data.email, { redirectTo: `${SITE_URL || window.location.origin}/${lang}/reset-password` });
    setBusy(false);
    setSent(parsed.data.email);
  }

  return (
    <AuthFrame title={t('auth.resetTitle')} subtitle={t('auth.resetSubtitle')} path="/forgot-password">
      {sent ? (
        <Notice tone="success">{t('auth.resetSent', { email: sent })}</Notice>
      ) : (
        <form method="post" onSubmit={submit} className="grid gap-5">
          <Field label={t('auth.email')} type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} error={error && t(error)} />
          <Button type="submit" busy={busy} className="w-full py-3">
            {t('auth.sendResetLink')}
          </Button>
        </form>
      )}
      <Link href={`/${lang}/sign-in`} className="text-center text-sm font-semibold text-muted hover:text-current">
        {t('auth.backToSignIn')}
      </Link>
    </AuthFrame>
  );
}
