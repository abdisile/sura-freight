// M3.9 audited document links and M3.10 staff review of drivers, through the public API.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { addFakeDocument, addRequiredDocuments } from './helpers/documents';
import { SUPABASE_ANON_KEY, SUPABASE_URL } from './helpers/env';
import { createTestUser, deleteTestUsers, serviceClient, upgradeToMfa, type TestUser } from './helpers/users';

let driver: TestUser;
let otherDriver: TestUser;
let customer: TestUser;
let reviewer: TestUser; // verify_documents + MFA
let reviewerNoMfa: TestUser; // verify_documents, password only
let otherStaff: TestUser; // MFA but no verify_documents
const paths: string[] = [];
let healthDocId: string;

async function documentUrl(user: TestUser | null, documentId: string) {
  const token = user ? (await user.client.auth.getSession()).data.session?.access_token : undefined;
  const res = await fetch(`${SUPABASE_URL}/functions/v1/document-url`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: SUPABASE_ANON_KEY, ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify({ documentId, purpose: 'driver review' }),
  });
  const body = (await res.json()) as { path?: string; expiresIn?: number; mimeType?: string; code?: string };
  // The function returns the link's path; like the website, put our own Supabase URL in front.
  return { status: res.status, body: { ...body, url: body.path ? `${SUPABASE_URL}${body.path}` : undefined } };
}

const review = (user: TestUser, action: string, note?: string, checklist: Record<string, boolean> = {}) =>
  user.client.rpc('admin_review_driver', { p_driver_id: driver.id, p_action: action, p_note: note ?? null, p_checklist: checklist });

beforeAll(async () => {
  [driver, otherDriver, customer, reviewer, reviewerNoMfa, otherStaff] = await Promise.all([
    createTestUser('driver'),
    createTestUser('driver'),
    createTestUser('customer'),
    createTestUser('admin', { permissions: ['verify_documents'] }),
    createTestUser('admin', { permissions: ['verify_documents'] }),
    createTestUser('admin', { permissions: ['review_shipments'] }),
  ]);
  await Promise.all([upgradeToMfa(reviewer), upgradeToMfa(otherStaff)]);

  // A complete, submitted registration with fake documents.
  await driver.client
    .from('driver_profiles')
    .update({
      licence_number: 'ET-REVIEW-1',
      licence_expiry: '2031-01-01',
      driving_experience_years: 3,
      familiar_regions: ['sidama'],
      emergency_contact_name: 'Fake Contact',
      emergency_contact_phone: '+251911000002',
    })
    .eq('user_id', driver.id);
  await driver.client
    .from('vehicles')
    .insert({ driver_id: driver.id, category_code: 'small_van', brand: 'Fake', model: 'Van', plate_number: `AA${Date.now() % 1000000}`, capacity_kg: 1500, odometer: 5 });
  paths.push(...(await addRequiredDocuments(driver)));
  const { data } = await driver.client.from('driver_documents').select('id').eq('doc_type', 'health_certificate').single();
  healthDocId = data!.id;
  const submitted = await driver.client.rpc('driver_submit_for_review');
  if (submitted.error) throw new Error(submitted.error.message);
});

afterAll(async () => {
  if (paths.length) await serviceClient.storage.from('driver-documents').remove(paths);
  await deleteTestUsers();
});

describe('document-url: audited, short-lived links', () => {
  it('a reviewer with MFA gets a working link that expires within 2 minutes, and the access is logged', async () => {
    const { status, body } = await documentUrl(reviewer, healthDocId);
    expect(status).toBe(200);
    expect(body.expiresIn).toBeLessThanOrEqual(120);
    expect((await fetch(body.url!)).ok).toBe(true);

    // The signed link's token itself carries the expiry.
    const token = new URL(body.url!).searchParams.get('token')!;
    const claims = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString());
    expect(claims.exp - claims.iat).toBeLessThanOrEqual(120);

    const log = await reviewer.client.from('document_access_log').select('actor_id, purpose').eq('document_id', healthDocId);
    expect(log.data).toContainEqual({ actor_id: reviewer.id, purpose: 'driver review' });
  });

  it('the owner can open their own document', async () => {
    expect((await documentUrl(driver, healthDocId)).status).toBe(200);
  });

  it('nobody else gets a link: other drivers, customers, staff without the permission or without MFA, visitors', async () => {
    for (const user of [otherDriver, customer, otherStaff, reviewerNoMfa]) {
      expect((await documentUrl(user, healthDocId)).body.code).toBe('not_allowed');
    }
    expect((await documentUrl(null, healthDocId)).status).toBe(401);
  });

  it('staff cannot read the file directly from Storage, only through the logged link', async () => {
    const { data } = await reviewer.client.from('driver_documents').select('storage_path').eq('id', healthDocId).single();
    expect((await reviewer.client.storage.from('driver-documents').download(data!.storage_path)).data).toBeNull();
    expect((await reviewer.client.storage.from('driver-documents').createSignedUrl(data!.storage_path, 60)).data).toBeNull();
  });
});

describe('staff review of a driver', () => {
  it('only MFA-verified staff with verify_documents can review', async () => {
    for (const user of [driver, customer, otherStaff, reviewerNoMfa]) {
      expect((await review(user, 'request_changes', 'x')).error?.code).toBe('42501');
      expect((await user.client.rpc('admin_review_document', { p_document_id: healthDocId, p_decision: 'approved' })).error?.code).toBe('42501');
    }
  });

  it('cannot approve before the checklist and every required document are approved', async () => {
    const { error } = await review(reviewer, 'approve');
    expect(error?.hint).toBe('not_ready');
    expect(error?.details).toContain('check_licence_valid');
    expect(error?.details).toContain('doc_driving_licence');
  });

  it('request changes needs a reason, then lets the driver edit and add documents again', async () => {
    expect((await review(reviewer, 'request_changes')).error?.hint).toBe('note_required');
    expect((await review(reviewer, 'request_changes', 'Licence photo is blurry')).data).toBe('changes_requested');

    const { data } = await driver.client.from('driver_profiles').select('approval_status, review_note').single();
    expect(data).toEqual({ approval_status: 'changes_requested', review_note: 'Licence photo is blurry' });
    paths.push((await addFakeDocument(driver, 'driving_licence', '2032-01-01')).path);
    expect((await driver.client.rpc('driver_submit_for_review')).data).toBe('pending');
  });

  it('rejecting a document needs a reason; the driver sees it', async () => {
    const { data: docs } = await reviewer.client
      .from('driver_documents').select('id, doc_type').eq('driver_id', driver.id).order('created_at', { ascending: false });
    const other = await addFakeDocument(otherDriver, 'other');
    paths.push(other.path);
    expect((await reviewer.client.rpc('admin_review_document', { p_document_id: other.id, p_decision: 'rejected' })).error?.hint).toBe('note_required');
    expect((await reviewer.client.rpc('admin_review_document', { p_document_id: other.id, p_decision: 'rejected', p_note: 'Not readable' })).data).toBe('rejected');
    const seen = await otherDriver.client.from('driver_documents').select('status, review_note').eq('id', other.id).single();
    expect(seen.data).toEqual({ status: 'rejected', review_note: 'Not readable' });

    // Approve the newest of each type for the driver under review.
    const newest = new Map<string, string>();
    for (const d of docs ?? []) if (!newest.has(d.doc_type)) newest.set(d.doc_type, d.id);
    for (const id of newest.values()) {
      expect((await reviewer.client.rpc('admin_review_document', { p_document_id: id, p_decision: 'approved' })).error).toBeNull();
    }
  });

  it('approves with the full checklist; the vehicle is approved too and the decision is audited', async () => {
    const { data: setting } = await reviewer.client.from('app_settings').select('value').eq('key', 'driver_approval.checklist').single();
    const checklist = Object.fromEntries((setting!.value as string[]).map((item) => [item, true]));
    const { data, error } = await review(reviewer, 'approve', null as unknown as string, checklist);
    expect(error).toBeNull();
    expect(data).toBe('approved');

    const vehicle = await driver.client.from('vehicles').select('status').single();
    expect(vehicle.data?.status).toBe('approved');
    const audit = await reviewer.client.from('audit_log').select('actor_id').eq('action', 'driver.approve').eq('entity_id', driver.id);
    expect(audit.data).toEqual([{ actor_id: reviewer.id }]);
  });

  it('only allowed transitions: approved can be suspended (with a reason), not rejected', async () => {
    expect((await review(reviewer, 'reject', 'x')).error?.hint).toBe('invalid_transition');
    expect((await review(reviewer, 'suspend', 'Paused for a check')).data).toBe('suspended');
  });
});
