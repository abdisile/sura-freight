'use client';

import { useCallback, useEffect, useState } from 'react';

import { AdminShell } from '@/components/admin/AdminShell';
import { Avatar, Button, EmptyState, Loading, Notice } from '@/components/app/ui';
import { Icon } from '@/components/icons';
import { useAdminSession } from '@/lib/admin-session';
import { useT } from '@/lib/i18n-client';
import { forgetStaffPermissions, useStaffPermissions, type StaffPermission } from '@/lib/staff-permissions';
import { createClient } from '@/lib/supabase/client';

const PERMISSIONS: StaffPermission[] = ['review_shipments', 'manage_jobs', 'verify_documents', 'verify_payments', 'record_payouts', 'manage_staff', 'manage_settings'];

type Member = { id: string; name: string; permissions: Set<StaffPermission> };
type Pending = { userId: string; permission: StaffPermission; granted: boolean };

/**
 * Staff (manage_staff): who may do what. Changes go through admin_set_staff_permission (needs a
 * reason, audited, cannot remove your own staff management). New staff come from the operator script.
 */
export default function AdminStaffPage() {
  const { t } = useT();
  const session = useAdminSession();
  const ready = session.status === 'ready';
  const permissions = useStaffPermissions(ready);
  const allowed = permissions?.includes('manage_staff') ?? null;
  const [me, setMe] = useState<string | null>(null);
  const [members, setMembers] = useState<Member[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [pending, setPending] = useState<Pending | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: 'error' | 'success'; text: string } | null>(null);

  const load = useCallback(() => {
    const supabase = createClient();
    Promise.all([
      supabase.auth.getUser(),
      supabase.from('profiles').select('id, full_name').eq('role', 'admin').order('full_name'),
      supabase.from('staff_permissions').select('user_id, permission'),
    ]).then(([user, profiles, perms]) => {
      if (profiles.error || perms.error) return setFailed(true);
      setMe(user.data.user?.id ?? null);
      setMembers(
        (profiles.data ?? []).map((p) => ({
          id: p.id as string,
          name: (p.full_name as string) || '—',
          permissions: new Set((perms.data ?? []).filter((r) => r.user_id === p.id).map((r) => r.permission as StaffPermission)),
        })),
      );
      setFailed(false);
    });
  }, []);
  useEffect(() => {
    if (ready && allowed) load();
  }, [ready, allowed, load]);

  async function confirm() {
    if (!pending) return;
    setBusy(true);
    setMessage(null);
    const { error } = await createClient().rpc('admin_set_staff_permission', {
      p_user_id: pending.userId,
      p_permission: pending.permission,
      p_granted: pending.granted,
      p_reason: reason.trim(),
    });
    setBusy(false);
    if (error) {
      const key = error.code === '42501' ? 'admin.review.errors.notAllowed' : `admin.staff.errors.${error.hint ?? 'invalid_value'}`;
      return setMessage({ tone: 'error', text: t(key) === key ? t('errors.unknown') : t(key) });
    }
    setPending(null);
    setReason('');
    setMessage({ tone: 'success', text: t('admin.staff.saved') });
    if (pending.userId === me) forgetStaffPermissions();
    load();
  }

  return (
    <AdminShell active="staff" title={t('admin.staff.title')} subtitle={t('admin.staff.subtitle')} path="/staff">
      {allowed === false && <EmptyState icon="lock" title={t('admin.staff.noPermission')} />}
      {allowed && (
        <div className="grid gap-5">
          <Notice tone="info">{t('admin.staff.newStaff')}</Notice>
          {message && <Notice tone={message.tone}>{message.text}</Notice>}
          {failed && <Notice tone="error">{t('errors.network')}</Notice>}
          {!members && !failed && <Loading rows={3} />}
          {members?.map((m, i) => (
            <section key={m.id} className="card animate-rise p-5" style={{ animationDelay: `${i * 60}ms` }}>
              <div className="flex flex-wrap items-center gap-3">
                <Avatar name={m.name} size={44} />
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-2 font-display font-semibold text-ink">
                    {m.name}
                    {m.id === me && <span className="rounded-full bg-sun-100 px-2 py-0.5 text-xs font-semibold text-[#7a5a00] dark:text-sun">{t('admin.staff.you')}</span>}
                  </p>
                  <p className="text-xs text-muted">{t('role.admin')}</p>
                </div>
              </div>
              <ul className="mt-4 flex flex-wrap gap-2">
                {PERMISSIONS.map((p) => {
                  const has = m.permissions.has(p);
                  const isPending = pending?.userId === m.id && pending.permission === p;
                  const label = t(`admin.staff.permissions.${p}`);
                  return (
                    <li key={p}>
                      <button
                        type="button"
                        aria-pressed={has}
                        aria-label={t(has ? 'admin.staff.revoke' : 'admin.staff.grant', { permission: label })}
                        onClick={() => {
                          setMessage(null);
                          setReason('');
                          setPending(isPending ? null : { userId: m.id, permission: p, granted: !has });
                        }}
                        className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-sm font-semibold transition active:scale-95 ${
                          has ? 'bg-brand-600 text-white shadow-[0_6px_14px_-8px_rgb(14_138_65/0.8)]' : 'border border-line bg-surface text-muted hover:border-brand-500 hover:text-brand-600'
                        } ${isPending ? 'ring-4 ring-sun/40' : ''}`}
                      >
                        <Icon name={has ? 'check' : 'plus'} size={14} strokeWidth={3} />
                        {label}
                      </button>
                    </li>
                  );
                })}
              </ul>
              {pending?.userId === m.id && (
                <div className="mt-4 flex flex-wrap items-end gap-2 rounded-2xl border border-sun/50 bg-sun-100 p-3">
                  <p className="w-full text-sm font-semibold text-ink">
                    {t(pending.granted ? 'admin.staff.grant' : 'admin.staff.revoke', { permission: t(`admin.staff.permissions.${pending.permission}`) })}
                  </p>
                  <input
                    aria-label={t('admin.staff.reason')}
                    placeholder={t('admin.staff.reason')}
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    className="min-w-0 flex-1 rounded-xl border border-line bg-surface px-3 py-2 text-sm text-ink outline-none placeholder:text-muted focus:border-brand-500"
                  />
                  <Button busy={busy} onClick={confirm}>
                    {t('admin.staff.confirm')}
                  </Button>
                  <Button variant="ghost" onClick={() => setPending(null)}>
                    {t('admin.staff.cancel')}
                  </Button>
                </div>
              )}
            </section>
          ))}
        </div>
      )}
    </AdminShell>
  );
}
