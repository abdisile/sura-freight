'use client';

import { useEffect, useState } from 'react';

import { Card } from '@/components/app/ui';
import { PageHero, UserShell, useSignedInRole } from '@/components/app/UserShell';
import { Icon, type IconName } from '@/components/icons';
import { useT } from '@/lib/i18n-client';
import { createClient } from '@/lib/supabase/client';

type Contact = { phone: string | null; hours: string | null } | null;

const FAQ = {
  customer: ['pay', 'address', 'phone', 'track', 'price'],
  driver: ['approve', 'bid', 'paid', 'address', 'phone'],
} as const;

/**
 * Support for customers and drivers: the business contact (public setting `support.contact`,
 * PLACEHOLDER(D-46) until the support channel is decided), how it works, questions and answers,
 * and safety rules. The answers describe how the service works today; no promises beyond it.
 */
export default function SupportPage() {
  const { t } = useT();
  const role = useSignedInRole();
  const [contact, setContact] = useState<Contact | undefined>(undefined);

  useEffect(() => {
    if (!role) return;
    createClient()
      .from('app_settings')
      .select('value')
      .eq('key', 'support.contact')
      .maybeSingle()
      .then(({ data }) => {
        const v = (data?.value ?? null) as { phone?: string | null; hours?: string | null } | null;
        setContact(v ? { phone: v.phone ?? null, hours: v.hours ?? null } : null);
      });
  }, [role]);

  if (!role) return <main className="min-h-screen flex-1 bg-wash" aria-busy="true" />;

  const how: { icon: IconName; title: string; body: string }[] =
    role === 'customer'
      ? (['s1', 's2', 's3', 's4'] as const).map((s, i) => ({ icon: (['pin', 'users', 'card', 'route'] as IconName[])[i], title: t(`landing.how.${s}.title`), body: t(`landing.how.${s}.body`) }))
      : (['p1', 'p2', 'p3', 'p4'] as const).map((p, i) => ({ icon: (['truck', 'list', 'wallet', 'checkCircle'] as IconName[])[i], title: t(`landing.drivers.${p}`), body: '' }));

  return (
    <UserShell
      active="/support"
      path="/support"
      hero={
        <PageHero
          eyebrow={t('nav.customer.support')}
          title={t('web.support.title')}
          body={t('web.support.body')}
          aside={
            <span className="grid h-28 w-28 place-items-center rounded-[2rem] bg-white/15 text-white ring-1 ring-white/20">
              <Icon name="message" size={52} strokeWidth={1.6} />
            </span>
          }
        />
      }
    >
      <div className="mt-6 grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
        <div className="grid content-start gap-5">
          <Card title={t('web.support.contact')}>
            {contact === undefined ? (
              <div className="skeleton h-20" />
            ) : contact?.phone ? (
              <div className="grid gap-3">
                <a href={`tel:${contact.phone.replace(/\s+/g, '')}`} className="flex items-center gap-3 rounded-2xl bg-hero p-4 text-white transition hover:brightness-110">
                  <span className="grid h-11 w-11 place-items-center rounded-xl bg-white/20">
                    <Icon name="phone" size={20} />
                  </span>
                  <span>
                    <span className="block text-xs font-semibold text-white/80">{t('web.support.call')}</span>
                    <span className="num text-lg font-bold">{contact.phone}</span>
                  </span>
                </a>
                {contact.hours && (
                  <p className="flex items-center gap-2 text-sm text-ink-2">
                    <Icon name="clock" size={16} className="text-brand-600" />
                    <span className="font-semibold">{t('web.support.hours')}:</span> {contact.hours}
                  </p>
                )}
              </div>
            ) : (
              <div className="flex gap-3 rounded-2xl border border-dashed border-line bg-canvas p-4">
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-sun-100 text-[#7a5a00] dark:text-sun">
                  <Icon name="hourglass" size={20} />
                </span>
                <div>
                  <p className="font-semibold text-ink">{t('web.support.notSet')}</p>
                  <p className="mt-1 text-sm text-muted">{t('web.support.notSetBody')}</p>
                </div>
              </div>
            )}
          </Card>

          <Card title={t('web.support.safetyTitle')}>
            <ul className="grid gap-3">
              {(['phones', 'accounts', 'password', 'report'] as const)
                .filter((k) => role === 'customer' || k !== 'accounts')
                .map((k) => (
                  <li key={k} className="flex items-start gap-3 text-sm text-ink-2">
                    <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-brand-100 text-brand-700">
                      <Icon name="shield" size={15} />
                    </span>
                    {t(`web.support.safety.${k}`)}
                  </li>
                ))}
            </ul>
          </Card>
        </div>

        <div className="grid content-start gap-5">
          <Card title={t('web.support.faqTitle')}>
            <div className="grid gap-2">
              {FAQ[role].map((k, i) => (
                <details key={k} className="group rounded-2xl border border-line bg-surface open:border-brand-500/40 open:bg-brand-50/40" open={i === 0}>
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3.5 font-semibold text-ink [&::-webkit-details-marker]:hidden">
                    {t(`web.support.faq.${role}.${k}.q`)}
                    <Icon name="chevronDown" size={18} className="shrink-0 text-muted transition-transform duration-300 group-open:rotate-180" />
                  </summary>
                  <p className="px-4 pb-4 text-sm leading-relaxed text-ink-2">{t(`web.support.faq.${role}.${k}.a`)}</p>
                </details>
              ))}
            </div>
          </Card>

          <Card title={t('web.support.howTitle')}>
            <ol className="grid gap-3 sm:grid-cols-2">
              {how.map((step, i) => (
                <li key={i} className="flex gap-3 rounded-2xl bg-canvas p-4">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-hero text-white">
                    <Icon name={step.icon} size={18} />
                  </span>
                  <div>
                    <p className="font-semibold text-ink">{step.title}</p>
                    {step.body && <p className="mt-1 text-sm text-muted">{step.body}</p>}
                  </div>
                </li>
              ))}
            </ol>
          </Card>
        </div>
      </div>
    </UserShell>
  );
}
