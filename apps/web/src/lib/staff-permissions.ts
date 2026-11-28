'use client';

import { useEffect, useState } from 'react';

import { createClient } from './supabase/client';

export type StaffPermission =
  | 'review_shipments'
  | 'manage_jobs'
  | 'verify_documents'
  | 'verify_payments'
  | 'record_payouts'
  | 'manage_staff'
  | 'manage_settings';

let cache: { userId: string; permissions: StaffPermission[] } | null = null;

/** Forget the cached list (sign-out, or after changing permissions). */
export function forgetStaffPermissions() {
  cache = null;
}

/**
 * The signed-in staff member's own permissions (staff may read their own rows). For the menu only:
 * every staff action is checked again by the database (app.has_perm).
 */
export function useStaffPermissions(enabled: boolean): StaffPermission[] | null {
  const [permissions, setPermissions] = useState<StaffPermission[] | null>(cache?.permissions ?? null);
  useEffect(() => {
    if (!enabled) return;
    let active = true;
    const supabase = createClient();
    supabase.auth.getUser().then(async ({ data }) => {
      const userId = data.user?.id;
      if (!userId) return;
      if (cache?.userId === userId) {
        if (active) setPermissions(cache.permissions);
        return;
      }
      const { data: rows } = await supabase.from('staff_permissions').select('permission').eq('user_id', userId);
      const list = (rows ?? []).map((r) => r.permission as StaffPermission);
      cache = { userId, permissions: list };
      if (active) setPermissions(list);
    });
    return () => {
      active = false;
    };
  }, [enabled]);
  return permissions;
}
