'use client';

import { useSyncExternalStore, type ReactNode } from 'react';

import { SplitAuth } from '@/components/app/AuthFrame';
import { inputClass } from '@/components/app/ui';
import { Icon } from '@/components/icons';
import { useT } from '@/lib/i18n-client';

/** Staff sign-in and two-step pages: the split layout with a staff panel. `path` follows /[lang]. */
export function AdminAuthShell({ title, subtitle, path, children }: { title: string; subtitle?: string; path: string; children: ReactNode }) {
  const { t } = useT();
  return (
    <SplitAuth
      panel={{
        title: t('admin.authPanel.title'),
        body: t('admin.authPanel.body'),
        points: [
          { icon: 'key', text: t('admin.authPanel.mfa') },
          { icon: 'activity', text: t('admin.authPanel.audit') },
          { icon: 'file', text: t('admin.authPanel.documents') },
        ],
      }}
      title={title}
      subtitle={subtitle}
      switcherPath={path}
    >
      {children}
    </SplitAuth>
  );
}

export function Field({ label, ...input }: { label: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-semibold text-ink-2">{label}</span>
      <input {...input} className={inputClass} />
    </label>
  );
}

export function Notice({ tone, children }: { tone: 'error' | 'info'; children: ReactNode }) {
  return (
    <p
      role={tone === 'error' ? 'alert' : 'status'}
      className={`flex items-start gap-2.5 rounded-xl border px-4 py-3 text-sm font-medium ${tone === 'error' ? 'border-danger/40 bg-danger-100 text-danger' : 'border-line bg-canvas text-ink-2'}`}
    >
      <Icon name={tone === 'error' ? 'x' : 'help'} size={18} className="mt-0.5 shrink-0" />
      <span>{children}</span>
    </p>
  );
}

const noSubscribe = () => () => {};

/** True once React has taken over the page in the browser (false during server render). */
export function useHydrated() {
  return useSyncExternalStore(noSubscribe, () => true, () => false);
}

/**
 * Disabled until the page's JavaScript has loaded: a click before that would make the browser
 * submit the form itself. The forms also use method="post", so even then no password ever ends up
 * in the address bar or server logs.
 */
export function SubmitButton({ busy, children }: { busy: boolean; children: ReactNode }) {
  const hydrated = useHydrated();
  return (
    <button type="submit" disabled={busy || !hydrated} className="btn btn-primary w-full disabled:opacity-60">
      {busy ? <span aria-hidden className="h-4 w-4 animate-spin rounded-full border-2 border-current border-r-transparent" /> : children}
    </button>
  );
}
