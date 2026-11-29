// M9: the Staff page's permission changes, proven through the public API (not the UI).
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createTestUser, deleteTestUsers, serviceClient, upgradeToMfa, type TestUser } from './helpers/users';

let manager: TestUser;
let colleague: TestUser;
let customer: TestUser;

const change = (by: TestUser, userId: string, permission: string, granted: boolean, reason = 'API test: staff page') =>
  by.client.rpc('admin_set_staff_permission', { p_user_id: userId, p_permission: permission, p_granted: granted, p_reason: reason });

beforeAll(async () => {
  [manager, colleague, customer] = await Promise.all([
    createTestUser('admin', { permissions: ['manage_staff'] }),
    createTestUser('admin'),
    createTestUser('customer'),
  ]);
  await Promise.all([upgradeToMfa(manager), upgradeToMfa(colleague)]);
});

afterAll(deleteTestUsers);

describe('staff permissions', () => {
  it('staff without manage_staff and customers cannot change permissions', async () => {
    expect((await change(colleague, colleague.id, 'verify_payments', true)).error?.code).toBe('42501');
    expect((await change(customer, colleague.id, 'verify_payments', true)).error?.code).toBe('42501');
  });

  it('a staff manager gives and removes a permission; the colleague sees the effect', async () => {
    const granted = await change(manager, colleague.id, 'verify_payments', true);
    expect(granted.error).toBeNull();
    expect(granted.data).toBe(true);
    // The colleague can now read payments (staff with verify_payments only).
    expect((await colleague.client.from('payments').select('id').limit(1)).error).toBeNull();
    const rows = await serviceClient.from('staff_permissions').select('permission, granted_by').eq('user_id', colleague.id);
    expect(rows.data).toEqual([{ permission: 'verify_payments', granted_by: manager.id }]);

    const removed = await change(manager, colleague.id, 'verify_payments', false);
    expect(removed.data).toBe(true);
    expect((await serviceClient.from('staff_permissions').select('permission').eq('user_id', colleague.id)).data).toEqual([]);
  });

  it('refuses a missing reason, a non-staff account, and removing your own staff management', async () => {
    expect((await change(manager, colleague.id, 'manage_jobs', true, '  ')).error?.hint).toBe('reason_required');
    expect((await change(manager, customer.id, 'manage_jobs', true)).error?.hint).toBe('not_staff');
    expect((await change(manager, manager.id, 'manage_staff', false)).error?.hint).toBe('self_lockout');
  });

  it('every change is in the audit log with its reason', async () => {
    const { data } = await serviceClient.from('audit_log').select('action, reason').eq('entity_id', colleague.id).like('action', 'staff.permission_%').order('at');
    expect(data).toEqual([
      { action: 'staff.permission_grant', reason: 'API test: staff page' },
      { action: 'staff.permission_revoke', reason: 'API test: staff page' },
    ]);
  });
});
