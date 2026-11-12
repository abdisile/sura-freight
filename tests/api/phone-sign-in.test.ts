// M3.1a: phone + password sign-in through the phone-sign-in Edge Function (D-05).
import { randomInt } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { SUPABASE_ANON_KEY, SUPABASE_URL } from './helpers/env';
import { createTestUser, deleteTestUsers, serviceClient, type TestUser } from './helpers/users';

const fnUrl = `${SUPABASE_URL}/functions/v1/phone-sign-in`;

async function phoneSignIn(phone: string, password: string, ip = '203.0.113.10') {
  const res = await fetch(fnUrl, {
    method: 'POST',
    headers: {
      apikey: SUPABASE_ANON_KEY,
      // Legacy anon keys are JWTs; new publishable keys are not and must not be sent as Bearer.
      ...(SUPABASE_ANON_KEY.startsWith('sb_') ? {} : { Authorization: `Bearer ${SUPABASE_ANON_KEY}` }),
      'Content-Type': 'application/json',
      // Distinct addresses per test keep the per-address limit from leaking between tests.
      'X-Forwarded-For': ip,
    },
    body: JSON.stringify({ phone, password }),
  });
  return { status: res.status, body: (await res.json()) as Record<string, unknown> };
}

const randomPhone = () => `+2519${String(randomInt(0, 100_000_000)).padStart(8, '0')}`;

let driver: TestUser;
let admin: TestUser;

beforeAll(async () => {
  [driver, admin] = await Promise.all([createTestUser('driver'), createTestUser('admin')]);
});

afterAll(async () => {
  await serviceClient.from('phone_sign_in_attempts').delete().in('phone', [driver.phone, '+251900000001']);
  await deleteTestUsers();
});

describe('phone sign-in', () => {
  it('signs in with the right phone and password and returns a working session', async () => {
    const { status, body } = await phoneSignIn(driver.phone!, driver.password, '203.0.113.11');
    expect(status).toBe(200);
    expect(body).toHaveProperty('access_token');
    expect(body).toHaveProperty('refresh_token');
    expect(body).not.toHaveProperty('email');

    const client = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: false } });
    await client.auth.setSession({ access_token: body.access_token as string, refresh_token: body.refresh_token as string });
    const { data } = await client.from('profiles').select('id, role');
    expect(data).toEqual([{ id: driver.id, role: 'driver' }]);
  });

  it('gives the same answer for an unknown phone number and a wrong password', async () => {
    const unknown = await phoneSignIn(randomPhone(), 'whatever-password', '203.0.113.12');
    const wrong = await phoneSignIn(driver.phone!, 'wrong-password', '203.0.113.12');
    expect(unknown).toEqual({ status: 400, body: { code: 'invalid_credentials' } });
    expect(wrong).toEqual({ status: 400, body: { code: 'invalid_credentials' } });
  });

  it('rejects badly formatted input', async () => {
    expect((await phoneSignIn('0911234567', 'x', '203.0.113.13')).body).toEqual({ code: 'validation_failed' });
    expect((await phoneSignIn('+251911234567', '', '203.0.113.13')).body).toEqual({ code: 'validation_failed' });
  });

  it('does not let admins sign in by phone', async () => {
    // Admins have no phone of their own; give one to prove the role check, not the missing phone.
    const phone = '+251900000001';
    await serviceClient.from('profiles').update({ phone }).eq('id', admin.id);
    const { body } = await phoneSignIn(phone, admin.password, '203.0.113.14');
    expect(body).toEqual({ code: 'invalid_credentials' });
  });

  it('blocks a phone number after 5 failed attempts, even with the right password', async () => {
    const phone = driver.phone!;
    await serviceClient.from('phone_sign_in_attempts').delete().eq('phone', phone);
    for (let i = 0; i < 5; i++) {
      const { status } = await phoneSignIn(phone, `wrong-${i}`, `198.51.100.${i + 1}`);
      expect(status).toBe(400);
    }
    const blocked = await phoneSignIn(phone, driver.password, '198.51.100.99');
    expect(blocked).toEqual({ status: 429, body: { code: 'over_request_rate_limit' } });
  });

  it('keeps attempts private: app users cannot read the attempt log', async () => {
    const { data } = await driver.client.from('phone_sign_in_attempts').select('id');
    expect(data).toEqual([]);
    const { error } = await driver.client.rpc('phone_sign_in_lookup', { p_phone: driver.phone, p_ip: null });
    expect(error).not.toBeNull();
  });
});
