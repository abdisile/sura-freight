'use client';

import { LANGUAGE_NAMES, LANGUAGES, type Language } from '@freight/shared';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

import { SignOutButton } from '@/components/app/SignOutButton';
import { Avatar, Button, buttonClass, Card, Chips, Field, Loading, Notice } from '@/components/app/ui';
import { PageHero, UserShell, useSignedInRole } from '@/components/app/UserShell';
import { Icon, type IconName } from '@/components/icons';
import { ThemeChoice } from '@/components/ThemeMenu';
import { useT } from '@/lib/i18n-client';
import { createClient } from '@/lib/supabase/client';
import { recheckUserSession, revalidateUserSession, useUserSession } from '@/lib/user-session';

type Profile = { full_name: string | null; phone: string | null; business_name: string | null; preferred_language: Language | null };

/**
 * Customer and driver account. Name, business name and message language are saved straight to the
 * person's own profile row (the column grants allow exactly these); the phone number is used for
 * sign-in and stays read-only here.
 */
export default function AccountPage() {
  const { lang, t } = useT();
  const router = useRouter();
  const role = useSignedInRole();
  const session = useUserSession();
  const userId = session.status === 'ready' ? session.userId : null;
  const [profile, setProfile] = useState<Profile | null>(null);
  const [form, setForm] = useState({ fullName: '', businessName: '', language: '' as Language | '' });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<{ tone: 'error' | 'success'; key: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!userId) return;
    createClient()
      .from('profiles')
      .select('full_name, phone, business_name, preferred_language')
      .eq('id', userId)
      .single()
      .then(({ data, error }) => {
        if (error || !data) return setFailed(true);
        const p = data as Profile;
        setProfile(p);
        setForm({ fullName: p.full_name ?? '', businessName: p.business_name ?? '', language: p.preferred_language ?? '' });
      });
  }, [userId]);

  async function save() {
    const next: Record<string, string> = {};
    const name = form.fullName.trim();
    if (name.length < 2) next.fullName = 'errors.nameTooShort';
    else if (name.length > 100) next.fullName = 'errors.nameTooLong';
    if (form.businessName.trim().length > 120) next.businessName = 'errors.tooLong';
    setErrors(next);
    if (Object.keys(next).length || !userId) return;
    setBusy(true);
    setMessage(null);
    const { error } = await createClient()
      .from('profiles')
      .update({ full_name: name, business_name: form.businessName.trim() || null, preferred_language: form.language || null })
      .eq('id', userId);
    setBusy(false);
    if (error) return setMessage({ tone: 'error', key: 'errors.unknown' });
    setMessage({ tone: 'success', key: 'web.account.saved' });
    // The new name shows in the menu without reloading the page.
    revalidateUserSession();
  }

  async function signOut() {
    await createClient().auth.signOut({ scope: 'local' });
    recheckUserSession();
    router.replace(`/${lang}/sign-in`);
  }

  // The frame shows nothing here until the role is known.
  if (!role) return null;
  const email = session.status === 'ready' ? session.email : '';
  const shortcuts: { icon: IconName; label: string; href: string }[] = [
    { icon: 'bell', label: t('notifications.title'), href: '/notifications' },
    { icon: 'help', label: t('nav.customer.support'), href: '/support' },
    role === 'customer' ? { icon: 'list', label: t('nav.customer.bookings'), href: '/customer' } : { icon: 'file', label: t('driver.steps.documents'), href: '/driver/documents' },
  ];

  return (
    <UserShell
      active="/account"
      path="/account"
      hero={
        <PageHero
          eyebrow={t(`role.${role}`)}
          title={profile?.full_name || email || t('web.account.title')}
          body={email}
          aside={
            <span className="block rounded-full ring-8 ring-white/15">
              <Avatar name={profile?.full_name || email} size={96} />
            </span>
          }
        />
      }
    >
      {failed && <Notice tone="error">{t('errors.network')}</Notice>}
      {!profile && !failed && <Loading rows={3} />}
      {profile && (
        <div className="mt-6 grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
          <Card title={t('web.account.profile')}>
            <Field label={t('web.account.fullName')} autoComplete="name" value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} error={errors.fullName && t(errors.fullName)} />
            {role === 'customer' && (
              <Field
                label={t('web.account.businessName')}
                autoComplete="organization"
                value={form.businessName}
                onChange={(e) => setForm({ ...form, businessName: e.target.value })}
                error={errors.businessName && t(errors.businessName)}
              />
            )}
            <Chips
              label={t('web.account.language')}
              options={LANGUAGES.map((l) => ({ value: l, label: LANGUAGE_NAMES[l] }))}
              value={form.language ? [form.language] : []}
              onChange={(v) => setForm({ ...form, language: (v[0] as Language) ?? '' })}
            />
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <ReadOnly icon="phone" label={t('account.phone')} value={profile.phone ?? '—'} hint={t('web.account.phoneLocked')} />
              <ReadOnly icon="mail" label={t('account.email')} value={email || '—'} />
            </div>
            {message && <Notice tone={message.tone}>{t(message.key)}</Notice>}
            <Button busy={busy} onClick={save} className="py-3">
              {t('web.account.save')}
            </Button>
          </Card>

          <div className="grid content-start gap-5">
            <Card title={t('web.account.security')}>
              <p className="text-sm text-muted">{t('web.account.securityBody')}</p>
              <Link href={`/${lang}/forgot-password`} className="inline-flex w-fit items-center gap-2 rounded-full border border-line px-4 py-2 text-sm font-semibold text-ink transition hover:border-brand-500 hover:text-brand-600">
                <Icon name="key" size={16} />
                {t('web.account.changePassword')}
              </Link>
            </Card>
            <Card title={t('web.account.shortcuts')}>
              <ul className="grid gap-1">
                {shortcuts.map((s) => (
                  <li key={s.href}>
                    <Link href={`/${lang}${s.href}`} className="flex items-center gap-3 rounded-xl px-2 py-2.5 font-semibold text-ink-2 transition hover:bg-brand-50 hover:text-brand-700">
                      <span className="grid h-9 w-9 place-items-center rounded-xl bg-brand-50 text-brand-600">
                        <Icon name={s.icon} size={18} />
                      </span>
                      <span className="flex-1">{s.label}</span>
                      <Icon name="chevronRight" size={16} className="text-muted" />
                    </Link>
                  </li>
                ))}
              </ul>
            </Card>
            <Card title={t('web.account.appearance')}>
              <p className="text-sm text-muted">{t('web.account.appearanceBody')}</p>
              <ThemeChoice />
            </Card>
            <Card>
              <p className="text-sm text-muted">{t('web.account.signOutBody')}</p>
              <SignOutButton onSignOut={signOut} className={buttonClass('danger')}>
                <Icon name="logout" size={16} />
                {t('auth.signOut')}
              </SignOutButton>
            </Card>
          </div>
        </div>
      )}
    </UserShell>
  );
}

function ReadOnly({ icon, label, value, hint }: { icon: IconName; label: string; value: string; hint?: string }) {
  return (
    <div className="grid min-w-0 grid-cols-1 content-start gap-1.5">
      <span className="text-sm font-semibold text-ink-2">{label}</span>
      <span className="flex min-w-0 items-center gap-2 rounded-xl border border-line bg-canvas px-4 py-3 text-ink-2">
        <Icon name={icon} size={16} className="text-muted" />
        <span className="num min-w-0 truncate">{value}</span>
        <Icon name="lock" size={14} className="ml-auto shrink-0 text-muted" />
      </span>
      {hint && <span className="text-xs text-muted">{hint}</span>}
    </div>
  );
}
