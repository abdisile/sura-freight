// M2.8: foundation access rules, proven through the public API (not the UI, not SQL).
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { anonClient, createTestUser, deleteTestUsers, upgradeToMfa, type TestUser } from './helpers/users';

let customer: TestUser;
let driver: TestUser;
let admin: TestUser;

beforeAll(async () => {
  [customer, driver, admin] = await Promise.all([
    createTestUser('customer'),
    createTestUser('driver'),
    createTestUser('admin', { permissions: ['manage_settings'] }),
  ]);
});

afterAll(deleteTestUsers);

describe('anonymous visitors', () => {
  it.each(['profiles', 'staff_permissions', 'app_settings', 'audit_log'])('cannot read %s', async (table) => {
    const { data, error } = await anonClient().from(table).select('*').limit(1);
    expect(data).toBeNull();
    expect(error?.code).toBe('42501');
  });

  it('cannot call admin functions', async () => {
    const { error } = await anonClient().rpc('admin_update_setting', {
      p_key: 'tracking.interval_s',
      p_value: 5,
      p_reason: 'attack',
    });
    expect(error).not.toBeNull();
  });
});

describe('customers and drivers', () => {
  it('a customer sees only their own profile', async () => {
    const { data, error } = await customer.client.from('profiles').select('id, role');
    expect(error).toBeNull();
    expect(data).toEqual([{ id: customer.id, role: 'customer' }]);
  });

  it('a driver cannot read a customer profile, even by id', async () => {
    const { data, error } = await driver.client.from('profiles').select('id').eq('id', customer.id);
    expect(error).toBeNull();
    expect(data).toEqual([]);
  });

  it('a customer cannot make themselves admin', async () => {
    const { error } = await customer.client.from('profiles').update({ role: 'admin' }).eq('id', customer.id);
    expect(error?.code).toBe('42501');
    const { data } = await customer.client.from('profiles').select('role').eq('id', customer.id).single();
    expect(data?.role).toBe('customer');
  });

  it('a customer can update their own name', async () => {
    const { error } = await customer.client.from('profiles').update({ full_name: 'Fake Renamed' }).eq('id', customer.id);
    expect(error).toBeNull();
  });

  it('only public settings are visible', async () => {
    const { data, error } = await customer.client.from('app_settings').select('key, is_public');
    expect(error).toBeNull();
    expect(data?.length).toBeGreaterThan(0);
    expect(data?.every((row) => row.is_public)).toBe(true);
  });

  it('cannot read or write the audit log', async () => {
    const { data } = await customer.client.from('audit_log').select('id');
    expect(data).toEqual([]);
    const { error } = await customer.client.from('audit_log').insert({ action: 'fake', entity: 'fake' });
    expect(error?.code).toBe('42501');
  });

  it('cannot change settings', async () => {
    const { error } = await driver.client.rpc('admin_update_setting', {
      p_key: 'tracking.interval_s',
      p_value: 5,
      p_reason: 'attack',
    });
    expect(error?.code).toBe('42501');
  });
});

describe('admins', () => {
  it('without MFA, an admin is treated like a normal user', async () => {
    const { data } = await admin.client.from('profiles').select('id').eq('id', customer.id);
    expect(data).toEqual([]);
    const { error } = await admin.client.rpc('admin_update_setting', {
      p_key: 'tracking.interval_s',
      p_value: 60,
      p_reason: 'no mfa',
    });
    expect(error?.code).toBe('42501');
  });

  it('with MFA (aal2), an admin can read profiles and change a setting, and it is audited', async () => {
    await upgradeToMfa(admin);

    const { data: profiles } = await admin.client.from('profiles').select('id').in('id', [customer.id, driver.id]);
    expect(profiles).toHaveLength(2);

    const { data: before } = await admin.client.from('app_settings').select('value').eq('key', 'tracking.interval_s').single();
    const { error } = await admin.client.rpc('admin_update_setting', {
      p_key: 'tracking.interval_s',
      p_value: before?.value, // write the same value back: the dev project's settings are unchanged
      p_reason: 'API test: audit check',
    });
    expect(error).toBeNull();

    const { data: audit } = await admin.client
      .from('audit_log')
      .select('actor_id, action, entity_id, reason')
      .eq('actor_id', admin.id);
    expect(audit).toEqual([
      { actor_id: admin.id, action: 'setting.update', entity_id: 'tracking.interval_s', reason: 'API test: audit check' },
    ]);
  });
});
