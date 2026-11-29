'use client';

import { authErrorKey, fieldErrors, normalizeEthiopianPhone, signInWithEmailSchema, signInWithPhoneSchema } from '@freight/shared';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState, type FormEvent } from 'react';

import { AuthFrame } from '@/components/app/AuthFrame';
import { Button, Field, Notice } from '@/components/app/ui';
import { useT } from '@/lib/i18n-client';
import { createClient } from '@/lib/supabase/client';
import { homeFor, recheckUserSession, useUserSession } from '@/lib/user-session';

/** Customer and driver sign-in: email + password, or phone + password (D-05). */
export function SignInForm() {
  const { lang, t } = useT();
  const router = useRouter();
  const params = useSearchParams();
  const session = useUserSession();
  const [mode, setMode] = useState<'email' | 'phone'>('email');
  const [form, setForm] = useState({ email: '', phone: '', password: '' });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Signed in already (or just now): go to the right area, or back to the page that sent them here.
  useEffect(() => {
    if (session.status !== 'ready') return;
    const next = params.get('next');
    const safeNext = next && next.startsWith('/') && !next.startsWith('//') && next.startsWith(homeFor(session.role)) ? next : homeFor(session.role);
    router.replace(`/${lang}${safeNext}`);
  }, [session, params, lang, router]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setMessage(null);
    const parsed = mode === 'email' ? signInWithEmailSchema.safeParse(form) : signInWithPhoneSchema.safeParse(form);
    if (!parsed.success) {
      setErrors(fieldErrors(parsed.error));
      return;
    }
    setErrors({});
    setBusy(true);
    const supabase = createClient();
    if (mode === 'email') {
      const { error } = await supabase.auth.signInWithPassword({ email: form.email.trim().toLowerCase(), password: form.password });
      if (error) setMessage(authErrorKey(error));
    } else {
      const phone = normalizeEthiopianPhone(form.phone) ?? form.phone;
      const { data, error } = await supabase.functions.invoke<{ access_token: string; refresh_token: string }>('phone-sign-in', { body: { phone, password: form.password } });
      if (error || !data?.access_token) {
        const body = ((await (error as { context?: Response } | null)?.context?.json().catch(() => ({}))) ?? {}) as { code?: string };
        setMessage(body.code === 'over_request_rate_limit' ? 'errors.tooManyAttempts' : body.code ? 'errors.invalidPhoneCredentials' : 'errors.network');
      } else {
        const { error: sessionError } = await supabase.auth.setSession({ access_token: data.access_token, refresh_token: data.refresh_token });
        if (sessionError) setMessage('errors.unknown');
      }
    }
    setForm((f) => ({ ...f, password: '' }));
    setBusy(false);
    recheckUserSession();
  }

  return (
    <AuthFrame
      title={t('auth.signInTitle')}
      subtitle={t('auth.signInSubtitle')}
      path="/sign-in"
      footer={
        <>
          {t('auth.noAccount')}{' '}
          <Link href={`/${lang}/sign-up`} className="font-semibold text-brand-600 underline-offset-2 hover:underline">
            {t('auth.createAccount')}
          </Link>
        </>
      }
    >
      <div role="tablist" className="grid grid-cols-2 rounded-full bg-brand-50 p-1 ring-1 ring-brand-100">
        {(['email', 'phone'] as const).map((m) => (
          <button
            key={m}
            type="button"
            role="tab"
            aria-selected={mode === m}
            onClick={() => {
              setMode(m);
              setErrors({});
              setMessage(null);
            }}
            className={`rounded-full py-2 text-sm font-semibold ${mode === m ? 'bg-surface text-brand-700 shadow-soft' : 'text-muted hover:text-ink'}`}
          >
            {t(m === 'email' ? 'auth.withEmail' : 'auth.withPhone')}
          </button>
        ))}
      </div>
      <form method="post" onSubmit={submit} className="grid gap-5">
        {message && <Notice tone="error">{t(message)}</Notice>}
        {mode === 'email' ? (
          <Field label={t('auth.email')} type="email" autoComplete="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} error={errors.email && t(errors.email)} />
        ) : (
          <Field label={t('auth.phone')} hint={t('auth.phoneHint')} type="tel" autoComplete="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} error={errors.phone && t(errors.phone)} />
        )}
        <Field label={t('auth.password')} type="password" autoComplete="current-password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} error={errors.password && t(errors.password)} />
        <Button type="submit" busy={busy} className="w-full py-3">
          {t('auth.signIn')}
        </Button>
        <Link href={`/${lang}/forgot-password`} className="text-center text-sm font-semibold text-muted hover:text-current">
          {t('auth.forgotPassword')}
        </Link>
      </form>
    </AuthFrame>
  );
}
