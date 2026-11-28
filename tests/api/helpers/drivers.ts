// Builds fake approved drivers the real way: details, vehicle, documents, submit, staff review.
import { randomInt } from 'node:crypto';

import { addRequiredDocuments } from './documents';
import type { TestUser } from './users';

export async function makeApprovedDriver(
  driver: TestUser,
  reviewer: TestUser,
  vehicle: { category_code: string; capacity_kg: number },
): Promise<{ vehicleId: string; paths: string[] }> {
  const details = await driver.client
    .from('driver_profiles')
    .update({
      licence_number: `ET-FAKE-${randomInt(1000, 9999)}`,
      licence_expiry: '2031-01-01',
      driving_experience_years: 5,
      familiar_regions: ['oromia'],
      emergency_contact_name: 'Fake Contact',
      emergency_contact_phone: '+251911000009',
    })
    .eq('user_id', driver.id);
  if (details.error) throw new Error(details.error.message);

  const { data: v, error } = await driver.client
    .from('vehicles')
    .insert({ driver_id: driver.id, brand: 'Fake', model: 'Truck', plate_number: `AA${randomInt(100000, 999999)}`, odometer: 1, ...vehicle })
    .select('id')
    .single();
  if (error) throw new Error(error.message);

  const paths = await addRequiredDocuments(driver);
  const submitted = await driver.client.rpc('driver_submit_for_review');
  if (submitted.error) throw new Error(submitted.error.message);

  const { data: docs } = await reviewer.client.from('driver_documents').select('id').eq('driver_id', driver.id);
  for (const doc of docs ?? []) {
    const r = await reviewer.client.rpc('admin_review_document', { p_document_id: doc.id, p_decision: 'approved' });
    if (r.error) throw new Error(r.error.message);
  }
  const { data: setting } = await reviewer.client.from('app_settings').select('value').eq('key', 'driver_approval.checklist').single();
  const checklist = Object.fromEntries((setting!.value as string[]).map((item) => [item, true]));
  const approved = await reviewer.client.rpc('admin_review_driver', { p_driver_id: driver.id, p_action: 'approve', p_checklist: checklist });
  if (approved.error) throw new Error(approved.error.message);
  return { vehicleId: v.id, paths };
}
