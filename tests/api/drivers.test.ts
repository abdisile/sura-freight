// M3.3: driver details and vehicles, proven through the public API.
import { randomInt } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { addRequiredDocuments } from './helpers/documents';
import { anonClient, createTestUser, deleteTestUsers, serviceClient, type TestUser } from './helpers/users';

let driverA: TestUser;
let driverB: TestUser;
let customer: TestUser;

const plate = () => `AA${randomInt(100000, 999999)}`;

beforeAll(async () => {
  [driverA, driverB, customer] = await Promise.all([createTestUser('driver'), createTestUser('driver'), createTestUser('customer')]);
  await driverA.client
    .from('driver_profiles')
    .update({
      licence_number: 'ET-TEST-1',
      licence_expiry: '2030-01-01',
      driving_experience_years: 4,
      familiar_regions: ['amhara'],
      emergency_contact_name: 'Fake Contact',
      emergency_contact_phone: '+251911000001',
    })
    .eq('user_id', driverA.id);
  const { error } = await driverA.client
    .from('vehicles')
    .insert({ driver_id: driverA.id, category_code: 'lorry', brand: 'Fake', model: 'Truck', plate_number: plate(), capacity_kg: 20000, odometer: 1 });
  if (error) throw new Error(error.message);
});

let documentPaths: string[] = [];

afterAll(async () => {
  if (documentPaths.length) await serviceClient.storage.from('driver-documents').remove(documentPaths);
  await deleteTestUsers();
});

describe('driver details and vehicles', () => {
  it('each driver sees only their own driver profile and vehicle', async () => {
    const own = await driverA.client.from('vehicles').select('driver_id');
    expect(own.data?.map((v) => v.driver_id)).toEqual([driverA.id]);
    const other = await driverB.client.from('vehicles').select('id').eq('driver_id', driverA.id);
    expect(other.data).toEqual([]);
    const otherProfile = await driverB.client.from('driver_profiles').select('user_id').eq('user_id', driverA.id);
    expect(otherProfile.data).toEqual([]);
  });

  it('customers and anonymous visitors see no driver data', async () => {
    for (const table of ['driver_profiles', 'vehicles'] as const) {
      const asCustomer = await customer.client.from(table).select('*');
      expect(asCustomer.data).toEqual([]);
      const anonymous = await anonClient().from(table).select('*');
      expect(anonymous.data).toBeNull();
    }
  });

  it('a driver cannot approve themselves or their vehicle', async () => {
    const self = await driverA.client.from('driver_profiles').update({ approval_status: 'approved' }).eq('user_id', driverA.id);
    expect(self.error?.code).toBe('42501');
    const vehicle = await driverA.client.from('vehicles').update({ status: 'approved' }).eq('driver_id', driverA.id);
    expect(vehicle.error?.code).toBe('42501');
  });

  it('a customer cannot register a vehicle', async () => {
    const { error } = await customer.client
      .from('vehicles')
      .insert({ driver_id: customer.id, category_code: 'small_van', brand: 'X', model: 'Y', plate_number: plate(), capacity_kg: 100, odometer: 1 });
    expect(error).not.toBeNull();
  });

  it('submitting for review needs a complete registration, then locks it', async () => {
    const incomplete = await driverB.client.rpc('driver_submit_for_review');
    expect(incomplete.error?.hint).toBe('incomplete');

    const noDocuments = await driverA.client.rpc('driver_submit_for_review');
    expect(noDocuments.error?.hint).toBe('incomplete');
    expect(noDocuments.error?.details).toContain('doc_driving_licence');

    const required = await driverA.client.rpc('driver_required_documents');
    expect(required.data).toContain('health_certificate');
    documentPaths = await addRequiredDocuments(driverA);

    const submitted = await driverA.client.rpc('driver_submit_for_review');
    expect(submitted.data).toBe('pending');
    const { data } = await driverA.client.from('driver_profiles').update({ licence_number: 'CHANGED' }).eq('user_id', driverA.id).select();
    expect(data).toEqual([]);
  });
});
