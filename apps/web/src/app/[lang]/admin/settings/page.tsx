'use client';

import { PAYMENT_METHODS } from '@freight/shared';
import { useCallback, useEffect, useState } from 'react';

import { AdminShell } from '@/components/admin/AdminShell';
import { Button, Card, Chips, EmptyState, Field, Loading, Notice, TextArea, Toggle } from '@/components/app/ui';
import { Icon } from '@/components/icons';
import { useAdminSession } from '@/lib/admin-session';
import { formatMoment } from '@/lib/format';
import { useT } from '@/lib/i18n-client';
import { useLiveRefresh } from '@/lib/realtime';
import { useStaffPermissions } from '@/lib/staff-permissions';
import { createClient } from '@/lib/supabase/client';

type Setting = { key: string; value: unknown; is_public: boolean; decision_ref: string | null; description: string; updated_at: string };
type Account = { id: string; method: string; provider: string; account_name: string; account_number: string; instructions: Record<string, string>; active: boolean; sort_order: number };

/**
 * Staff (manage_settings): settings grouped by decision, and the business payment accounts.
 * Settings change only through admin_update_setting (type-checked, needs a reason, audited).
 */
export default function AdminSettingsPage() {
  const { t } = useT();
  const session = useAdminSession();
  const ready = session.status === 'ready';
  const permissions = useStaffPermissions(ready);
  const allowed = permissions?.includes('manage_settings') ?? null;
  const [settings, setSettings] = useState<Setting[] | null>(null);
  const [accounts, setAccounts] = useState<Account[] | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(() => {
    const supabase = createClient();
    Promise.all([
      supabase.from('app_settings').select('key, value, is_public, decision_ref, description, updated_at').order('key'),
      supabase.from('payment_accounts').select('id, method, provider, account_name, account_number, instructions, active, sort_order').order('sort_order'),
    ]).then(([s, a]) => {
      if (s.error || a.error) return setFailed(true);
      setSettings(s.data as Setting[]);
      setAccounts(a.data as Account[]);
      setFailed(false);
    });
  }, []);
  useEffect(() => {
    if (ready && allowed) load();
  }, [ready, allowed, load]);
  useLiveRefresh(ready && allowed ? [{ table: 'app_settings' }, { table: 'payment_accounts' }] : null, load);

  const groups = new Map<string, Setting[]>();
  for (const s of settings ?? []) {
    const ref = s.decision_ref ?? '—';
    groups.set(ref, [...(groups.get(ref) ?? []), s]);
  }

  return (
    <AdminShell active="settings" title={t('admin.settings.title')} subtitle={t('admin.settings.subtitle')} path="/settings">
      {allowed === false && <EmptyState icon="lock" title={t('admin.settings.noPermission')} />}
      {allowed && failed && <Notice tone="error">{t('errors.network')}</Notice>}
      {allowed && !settings && !failed && <Loading rows={5} />}
      {allowed && settings && accounts && (
        <div className="grid gap-6 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
          <div className="grid content-start gap-5">
            {[...groups.entries()]
              .sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true }))
              .map(([ref, items]) => (
                <Card key={ref} title={ref === '—' ? t('admin.settings.general') : <span className="rounded-lg bg-brand-50 px-2 py-0.5 font-mono text-sm text-brand-700">{ref}</span>}>
                  <ul className="grid gap-3">
                    {items.map((s) => (
                      <SettingRow key={s.key} setting={s} onSaved={load} />
                    ))}
                  </ul>
                </Card>
              ))}
          </div>
          <div className="grid content-start gap-5">
            <Card title={t('admin.settings.accounts.title')}>
              <p className="text-sm text-muted">{t('admin.settings.accounts.body')}</p>
              <Notice tone="info">{t('admin.settings.accounts.fakeHint')}</Notice>
              {accounts.map((a) => (
                <AccountEditor key={a.id} account={a} onSaved={load} />
              ))}
              <AccountEditor onSaved={load} />
            </Card>
          </div>
        </div>
      )}
    </AdminShell>
  );
}

function SettingRow({ setting, onSaved }: { setting: Setting; onSaved: () => void }) {
  const { lang, t } = useT();
  const kind = typeof setting.value === 'boolean' ? 'boolean' : typeof setting.value === 'number' ? 'number' : typeof setting.value === 'string' ? 'string' : 'json';
  const [draft, setDraft] = useState<unknown>(setting.value);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: 'error' | 'success'; text: string } | null>(null);
  const changed = JSON.stringify(draft) !== JSON.stringify(setting.value);

  async function save() {
    if (reason.trim().length < 3) return setMessage({ tone: 'error', text: t('admin.settings.reasonRequired') });
    setBusy(true);
    setMessage(null);
    const { error } = await createClient().rpc('admin_update_setting', { p_key: setting.key, p_value: draft, p_reason: reason.trim() });
    setBusy(false);
    if (error) {
      const known = error.hint === 'invalid_value' ? 'admin.settings.errors.invalid_value' : error.code === '42501' ? 'admin.review.errors.notAllowed' : 'errors.unknown';
      return setMessage({ tone: 'error', text: t(known) });
    }
    setReason('');
    setMessage({ tone: 'success', text: t('admin.settings.saved') });
    onSaved();
  }

  return (
    <li className="rounded-2xl border border-line p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className="break-all font-mono text-xs font-semibold text-brand-700">{setting.key}</p>
          <p className="mt-1 text-sm text-ink-2">{setting.description}</p>
          <p className="mt-1 text-xs text-muted">
            {t(setting.is_public ? 'admin.settings.public' : 'admin.settings.staffOnly')} · {t('admin.settings.updated', { date: formatMoment(setting.updated_at, lang) })}
          </p>
        </div>
        <div className="shrink-0">
          {kind === 'boolean' && <Toggle checked={draft as boolean} onChange={setDraft} label={setting.key} />}
          {kind === 'number' && (
            <input
              type="number"
              aria-label={setting.key}
              value={String(draft)}
              onChange={(e) => setDraft(e.target.value === '' ? setting.value : Number(e.target.value))}
              className="num w-28 rounded-xl border border-line bg-surface px-3 py-2 text-right text-sm text-ink outline-none focus:border-brand-500"
            />
          )}
          {kind === 'json' && (
            <code className="block max-w-56 truncate rounded-lg bg-canvas px-2.5 py-1.5 font-mono text-xs text-ink-2" title={JSON.stringify(setting.value)}>
              {setting.value === null ? t('admin.settings.notSet') : JSON.stringify(setting.value)}
            </code>
          )}
        </div>
      </div>
      {kind === 'string' && (
        <input
          aria-label={setting.key}
          value={String(draft)}
          onChange={(e) => setDraft(e.target.value)}
          className="mt-3 w-full rounded-xl border border-line bg-surface px-3 py-2 text-sm text-ink outline-none focus:border-brand-500"
        />
      )}
      {changed && (
        <div className="mt-3 flex flex-wrap items-end gap-2">
          <input
            aria-label={t('admin.settings.reason')}
            placeholder={t('admin.settings.reason')}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            className="min-w-0 flex-1 rounded-xl border border-line bg-surface px-3 py-2 text-sm text-ink outline-none placeholder:text-muted focus:border-brand-500"
          />
          <Button busy={busy} onClick={save}>
            {t('admin.settings.save')}
          </Button>
          <Button variant="ghost" onClick={() => setDraft(setting.value)}>
            {t('admin.settings.undo')}
          </Button>
        </div>
      )}
      {message && (
        <div className="mt-3">
          <Notice tone={message.tone}>{message.text}</Notice>
        </div>
      )}
    </li>
  );
}

/** Edits one payment account, or adds a new one when `account` is missing. */
function AccountEditor({ account, onSaved }: { account?: Account; onSaved: () => void }) {
  const { t } = useT();
  const empty = { method: '', provider: '', account_name: '', account_number: '', en: '', om: '', am: '', active: true };
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(
    account
      ? { method: account.method, provider: account.provider, account_name: account.account_name, account_number: account.account_number, en: account.instructions.en ?? '', om: account.instructions.om ?? '', am: account.instructions.am ?? '', active: account.active }
      : empty,
  );
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: 'error' | 'success'; text: string } | null>(null);

  async function save() {
    const ok = form.method && form.provider.trim().length >= 2 && form.account_name.trim().length >= 2 && form.account_number.trim().length >= 3;
    if (!ok) return setMessage({ tone: 'error', text: t('admin.settings.accounts.invalid') });
    setBusy(true);
    setMessage(null);
    const row = {
      method: form.method,
      provider: form.provider.trim(),
      account_name: form.account_name.trim(),
      account_number: form.account_number.trim(),
      instructions: { en: form.en.trim(), om: form.om.trim(), am: form.am.trim() },
      active: form.active,
    };
    const supabase = createClient();
    const { error } = account ? await supabase.from('payment_accounts').update(row).eq('id', account.id) : await supabase.from('payment_accounts').insert(row);
    setBusy(false);
    if (error) return setMessage({ tone: 'error', text: t(error.code === '42501' ? 'admin.review.errors.notAllowed' : 'errors.unknown') });
    setMessage({ tone: 'success', text: t('admin.settings.saved') });
    if (!account) setForm(empty);
    onSaved();
  }

  if (!open) {
    return account ? (
      <button type="button" onClick={() => setOpen(true)} className="flex w-full items-center gap-3 rounded-2xl border border-line p-4 text-left transition hover:border-brand-500">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-600">
          <Icon name={account.method === 'mobile_money' ? 'phone' : 'card'} size={18} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate font-semibold text-ink">{account.provider}</span>
          <span className="num block truncate text-xs text-muted">
            {account.account_name} · {account.account_number}
          </span>
        </span>
        <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${account.active ? 'bg-brand-50 text-brand-600' : 'bg-line/60 text-muted'}`}>
          {t(account.active ? 'admin.settings.accounts.active' : 'admin.settings.accounts.inactive')}
        </span>
      </button>
    ) : (
      <Button variant="ghost" onClick={() => setOpen(true)}>
        <Icon name="plus" size={16} strokeWidth={2.5} />
        {t('admin.settings.accounts.add')}
      </Button>
    );
  }

  return (
    <div className="grid gap-3 rounded-2xl border border-brand-500/40 bg-surface p-4 shadow-soft">
      <Chips label={t('money.method')} options={PAYMENT_METHODS.map((m) => ({ value: m, label: t(`money.methods.${m}`) }))} value={form.method ? [form.method] : []} onChange={(v) => setForm({ ...form, method: v[0] ?? '' })} />
      <Field label={t('admin.settings.accounts.provider')} value={form.provider} onChange={(e) => setForm({ ...form, provider: e.target.value })} />
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={t('admin.settings.accounts.name')} value={form.account_name} onChange={(e) => setForm({ ...form, account_name: e.target.value })} />
        <Field label={t('admin.settings.accounts.number')} value={form.account_number} onChange={(e) => setForm({ ...form, account_number: e.target.value })} />
      </div>
      {(['en', 'om', 'am'] as const).map((l) => (
        <TextArea key={l} rows={2} label={t('admin.settings.accounts.instructions', { language: l.toUpperCase() })} value={form[l]} onChange={(e) => setForm({ ...form, [l]: e.target.value })} />
      ))}
      <label className="flex items-center justify-between gap-3 text-sm font-semibold text-ink-2">
        {t('admin.settings.accounts.shown')}
        <Toggle checked={form.active} onChange={(v) => setForm({ ...form, active: v })} label={t('admin.settings.accounts.shown')} />
      </label>
      {message && <Notice tone={message.tone}>{message.text}</Notice>}
      <div className="flex flex-wrap gap-2">
        <Button busy={busy} onClick={save}>
          {t('admin.settings.save')}
        </Button>
        <Button variant="ghost" onClick={() => setOpen(false)}>
          {t('admin.settings.close')}
        </Button>
      </div>
    </div>
  );
}
