'use client';

import { authErrorKey, fieldErrors, newPasswordSchema } from '@freight/shared';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useEffect, useState, type FormEvent } from 'react';

import { AuthFrame } from '@/components/app/AuthFrame';
import { Button, Field, Notice } from '@/components/app/ui';
import { useT } from '@/lib/i18n-client';
import { createClient } from '@/lib/supabase/client';
import { recheckUserSession } from '@/lib/user-session';

/** Opened from the reset email (?code=…): exchanges the one-time code, then sets a new password. */
export function ResetPasswordForm() {
  const { lang, t } = useT();
  const params = useSearchParams();
  const code = params.get('code');
  const [state, setState] = useState<'checking' | 'ready' | 'invalid' | 'done'>('checking');
  const [form, setForm] = useState({ password: '', confirmPassword: '' });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const supabase = createClient();
    const exchange = code ? supabase.auth.exchangeCodeForSession(code) : supabase.auth.getSession();
    exchange.then(({ data, error }) => setState(!error && data.session ? 'ready' : 'invalid'));
  }, [code]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const parsed = newPasswordSchema.safeParse(form);
    if (!parsed.success) {
      setErrors(fieldErrors(parsed.error));
      return;
    }
    setErrors({});
    setBusy(true);
    const { error } = await createClient().auth.updateUser({ password: parsed.data.password });
    setBusy(false);
    setForm({ password: '', confirmPassword: '' });
    if (error) {
      setMessage(authErrorKey(error));
      return;
    }
    setState('done');
    recheckUserSession();
  }

  return (
    <AuthFrame title={t('auth.newPasswordTitle')} path="/reset-password">
      {state === 'checking' && <p className="text-sm text-muted">…</p>}
      {state === 'invalid' && <Notice tone="error">{t('auth.resetLinkInvalid')}</Notice>}
      {state === 'done' && <Notice tone="success">{t('auth.passwordUpdated')}</Notice>}
      {state === 'ready' && (
        <form method="post" onSubmit={submit} className="grid gap-5">
          {message && <Notice tone="error">{t(message)}</Notice>}
          <Field label={t('auth.password')} hint={t('auth.passwordHint')} type="password" autoComplete="new-password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} error={errors.password && t(errors.password)} />
          <Field label={t('auth.confirmPassword')} type="password" autoComplete="new-password" value={form.confirmPassword} onChange={(e) => setForm({ ...form, confirmPassword: e.target.value })} error={errors.confirmPassword && t(errors.confirmPassword)} />
          <Button type="submit" busy={busy} className="w-full py-3">
            {t('auth.saveNewPassword')}
          </Button>
        </form>
      )}
      <Link href={`/${lang}/${state === 'done' ? '' : 'sign-in'}`} className="text-center text-sm font-semibold text-muted hover:text-current">
        {t(state === 'done' ? 'app.name' : 'auth.backToSignIn')}
      </Link>
    </AuthFrame>
  );
}
