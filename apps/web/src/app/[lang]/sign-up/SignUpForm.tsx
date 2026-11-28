'use client';

import { authErrorKey, fieldErrors, signUpSchema } from '@freight/shared';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState, type FormEvent } from 'react';

import { AuthFrame } from '@/components/app/AuthFrame';
import { Button, Field, Notice } from '@/components/app/ui';
import { Icon } from '@/components/icons';
import { useT } from '@/lib/i18n-client';
import { createClient } from '@/lib/supabase/client';
import { SITE_URL } from '@/lib/supabase/env';
import { homeFor, recheckUserSession, useUserSession } from '@/lib/user-session';

/** Customer or driver sign-up: email + phone + password (D-05). Admins are never created here. */
export function SignUpForm() {
  const { lang, t } = useT();
  const router = useRouter();
  const params = useSearchParams();
  const session = useUserSession();
  const requested = params.get('role');
  const [form, setForm] = useState({
    role: requested === 'driver' || requested === 'customer' ? requested : '',
    fullName: '',
    email: '',
    phone: '',
    password: '',
    confirmPassword: '',
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (session.status === 'ready') router.replace(`/${lang}${homeFor(session.role)}`);
  }, [session, lang, router]);

  const set = (key: keyof typeof form) => (value: string) => {
    setForm((f) => ({ ...f, [key]: value }));
    setErrors((prev) => {
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  async function submit(event: FormEvent) {
    event.preventDefault();
    setMessage(null);
    const parsed = signUpSchema.safeParse({ ...form, language: lang });
    if (!parsed.success) {
      setErrors(fieldErrors(parsed.error));
      return;
    }
    setBusy(true);
    const { data, error } = await createClient().auth.signUp({
      email: parsed.data.email,
      password: parsed.data.password,
      options: {
        // Read by the database sign-up trigger, which only accepts customer or driver.
        data: { role: parsed.data.role, full_name: parsed.data.fullName, phone: parsed.data.phone, preferred_language: lang },
        emailRedirectTo: `${SITE_URL || window.location.origin}/${lang}/auth/confirmed`,
      },
    });
    setBusy(false);
    setForm((f) => ({ ...f, password: '', confirmPassword: '' }));
    if (error) {
      setMessage(authErrorKey(error));
      return;
    }
    if (!data.session) setSentTo(parsed.data.email);
    else recheckUserSession();
  }

  if (sentTo) {
    return (
      <AuthFrame title={t('auth.checkEmailTitle')} subtitle={t('auth.checkEmailBodyWeb', { email: sentTo })} path="/sign-up">
        <Link href={`/${lang}/sign-in`} className="text-center text-sm font-semibold text-brand-600">
          {t('auth.backToSignIn')}
        </Link>
      </AuthFrame>
    );
  }

  const err = (key: string) => (errors[key] ? t(errors[key]) : null);
  return (
    <AuthFrame
      title={t('auth.signUpTitle')}
      subtitle={t('auth.signUpSubtitle')}
      path="/sign-up"
      footer={
        <>
          {t('auth.haveAccount')}{' '}
          <Link href={`/${lang}/sign-in`} className="font-semibold text-brand-600 underline-offset-2 hover:underline">
            {t('auth.signIn')}
          </Link>
        </>
      }
    >
      <form method="post" onSubmit={submit} className="grid gap-5">
        {message && <Notice tone="error">{t(message)}</Notice>}
        <fieldset className="grid gap-2">
          <legend className="mb-1 text-sm font-semibold text-ink-2">{t('auth.iAm')}</legend>
          <div className="grid grid-cols-2 gap-3">
            {(
              [
                ['customer', 'package', 'auth.roleCustomerHint'],
                ['driver', 'truck', 'auth.roleDriverHint'],
              ] as const
            ).map(([role, icon, hint]) => {
              const selected = form.role === role;
              return (
                <button
                  key={role}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => set('role')(selected ? '' : role)}
                  className={`flex flex-col items-start gap-2 rounded-2xl border-2 p-4 text-left transition active:scale-[0.98] ${
                    selected ? 'border-brand-600 bg-brand-50 shadow-soft' : 'border-line bg-surface hover:border-brand-500/60'
                  }`}
                >
                  <span className={`grid h-10 w-10 place-items-center rounded-xl ${selected ? 'bg-brand-600 text-white' : 'bg-brand-50 text-brand-600'}`}>
                    <Icon name={icon} size={20} />
                  </span>
                  <span className="font-display font-semibold text-ink">{t(`role.${role}`)}</span>
                  <span className="text-xs text-muted">{t(hint)}</span>
                </button>
              );
            })}
          </div>
          {err('role') && <span className="text-sm font-medium text-danger">{err('role')}</span>}
        </fieldset>
        <Field label={t('auth.fullName')} autoComplete="name" value={form.fullName} onChange={(e) => set('fullName')(e.target.value)} error={err('fullName')} />
        <Field label={t('auth.email')} type="email" autoComplete="email" value={form.email} onChange={(e) => set('email')(e.target.value)} error={err('email')} />
        <Field label={t('auth.phone')} hint={t('auth.phoneHint')} type="tel" autoComplete="tel" value={form.phone} onChange={(e) => set('phone')(e.target.value)} error={err('phone')} />
        <Field label={t('auth.password')} hint={t('auth.passwordHint')} type="password" autoComplete="new-password" value={form.password} onChange={(e) => set('password')(e.target.value)} error={err('password')} />
        <Field label={t('auth.confirmPassword')} type="password" autoComplete="new-password" value={form.confirmPassword} onChange={(e) => set('confirmPassword')(e.target.value)} error={err('confirmPassword')} />
        <Button type="submit" busy={busy} className="w-full py-3">
          {t('auth.createAccount')}
        </Button>
      </form>
    </AuthFrame>
  );
}
