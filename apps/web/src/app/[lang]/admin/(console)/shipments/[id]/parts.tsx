'use client';

import type { ReactNode } from 'react';

import { Spinner } from '@/components/app/ui';
import { Icon, type IconName } from '@/components/icons';
import { useT } from '@/lib/i18n-client';
import type { StaffPermission } from '@/lib/staff-permissions';

// Small building blocks shared by the parts of the staff booking page.

export const inputCls =
  'w-full min-w-0 rounded-lg border border-line bg-surface px-3 py-2.5 text-sm text-ink outline-none transition placeholder:text-muted focus:border-brand-500 focus:ring-4 focus:ring-brand-500/15';

/** A titled section of the page. */
export function Section({ title, icon, action, children, className = '' }: { title: ReactNode; icon?: IconName; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`card p-5 sm:p-6 ${className}`}>
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 font-display text-base font-semibold text-ink">
          {icon && <Icon name={icon} size={17} className="text-muted" />}
          {title}
        </h2>
        {action}
      </div>
      {children}
    </section>
  );
}

/** A label and its value, on one line (wraps on phones). */
export function Item({ label, children, warn }: { label: ReactNode; children: ReactNode; warn?: boolean }) {
  const empty = children === null || children === undefined || children === '';
  return (
    <div className="grid grid-cols-[minmax(0,9.5rem)_minmax(0,1fr)] gap-3 border-t border-line py-2.5 text-sm first:border-t-0 first:pt-0 last:pb-0">
      <dt className="text-muted">{label}</dt>
      <dd className={`min-w-0 break-words ${warn ? 'font-medium text-danger' : 'text-ink'}`}>{empty ? '—' : children}</dd>
    </div>
  );
}

export function Items({ children }: { children: ReactNode }) {
  return <dl className="grid">{children}</dl>;
}

/** A labelled form control. */
export function Labelled({ label, hint, error, children }: { label: ReactNode; hint?: ReactNode; error?: ReactNode; children: ReactNode }) {
  return (
    <label className="grid min-w-0 gap-1.5 text-sm">
      <span className="font-medium text-ink-2">{label}</span>
      {children}
      {error ? <span className="text-xs font-medium text-danger">{error}</span> : hint ? <span className="text-xs text-muted">{hint}</span> : null}
    </label>
  );
}

export function PrimaryButton({ children, onClick, busy, submit, disabled }: { children: ReactNode; onClick?: () => void; busy?: boolean; submit?: boolean; disabled?: boolean }) {
  return (
    <button
      type={submit ? 'submit' : 'button'}
      onClick={onClick}
      disabled={busy || disabled}
      className="inline-flex items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2.5 font-display text-sm font-semibold text-white transition-colors hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-60"
    >
      {busy ? <Spinner /> : children}
    </button>
  );
}

export function SecondaryButton({ children, onClick, busy, disabled }: { children: ReactNode; onClick?: () => void; busy?: boolean; disabled?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={busy || disabled}
      className="inline-flex items-center justify-center gap-2 rounded-lg border border-line-strong bg-surface px-4 py-2.5 font-display text-sm font-semibold text-ink transition-colors hover:border-ink-2 disabled:cursor-not-allowed disabled:opacity-60"
    >
      {busy ? <Spinner /> : children}
    </button>
  );
}

/** The result of an action: an error stays, a confirmation fades after a while (set by the caller). */
export function Message({ message }: { message: { tone: 'error' | 'success'; text: string } | null }) {
  if (!message) return null;
  return (
    <p
      role={message.tone === 'error' ? 'alert' : 'status'}
      className={`flex items-start gap-2 rounded-lg px-3 py-2.5 text-sm font-medium ${message.tone === 'error' ? 'bg-danger-100 text-danger' : 'bg-success-100 text-success-ink'}`}
    >
      <Icon name={message.tone === 'error' ? 'x' : 'checkCircle'} size={16} className="mt-0.5 shrink-0" />
      {message.text}
    </p>
  );
}

/** Shown instead of an action the signed-in staff member may not take (the database refuses it too). */
export function NoPermission({ permission }: { permission: StaffPermission }) {
  const { t } = useT();
  return (
    <p className="flex items-start gap-2.5 rounded-lg border border-line bg-wash px-3.5 py-3 text-sm text-ink-2">
      <Icon name="lock" size={16} className="mt-0.5 shrink-0 text-muted" />
      <span>{t('admin.detail.noPermission', { permission: t(`admin.staff.permissions.${permission}`) })}</span>
    </p>
  );
}

/** Today's date and time for datetime-local inputs. */
export const nowLocal = () => {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
