// M3.6: private storage and driver documents, proven through the public API (supabase-js + Storage).
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { anonClient, createTestUser, deleteTestUsers, serviceClient, upgradeToMfa, type TestUser } from './helpers/users';

const BUCKET = 'driver-documents';
// A tiny fake PNG: only fake files are ever uploaded (CLAUDE.md).
const PNG = Buffer.from('89504e470d0a1a0a0000000d4948445200000001000000010806000000', 'hex');

let driverA: TestUser;
let driverB: TestUser;
let customer: TestUser;
let admin: TestUser;
const uploaded: string[] = [];

const pathFor = (user: TestUser, type: string) => `${user.id}/${type}/${crypto.randomUUID()}.png`;

async function upload(user: TestUser, path: string, contentType = 'image/png') {
  const result = await user.client.storage.from(BUCKET).upload(path, PNG, { contentType });
  if (!result.error) uploaded.push(path);
  return result;
}

beforeAll(async () => {
  [driverA, driverB, customer, admin] = await Promise.all([
    createTestUser('driver'),
    createTestUser('driver'),
    createTestUser('customer'),
    createTestUser('admin', { permissions: ['verify_documents'] }),
  ]);
  await upgradeToMfa(admin);
});

afterAll(async () => {
  if (uploaded.length) await serviceClient.storage.from(BUCKET).remove(uploaded);
  await deleteTestUsers();
});

describe('driver documents storage', () => {
  let ownPath: string;
  let documentId: string;

  it('a driver uploads into their own folder and records it; size and type come from Storage', async () => {
    ownPath = pathFor(driverA, 'health_certificate');
    const { error } = await upload(driverA, ownPath);
    expect(error).toBeNull();

    const recorded = await driverA.client.rpc('driver_add_document', { p_doc_type: 'health_certificate', p_storage_path: ownPath });
    expect(recorded.error).toBeNull();
    documentId = recorded.data as string;

    const { data } = await driverA.client.from('driver_documents').select('mime_type, size_bytes, status').eq('id', documentId).single();
    expect(data).toEqual({ mime_type: 'image/png', size_bytes: PNG.length, status: 'pending_review' });
  });

  it("a driver cannot upload into another driver's folder or record their file", async () => {
    const { error } = await upload(driverB, pathFor(driverA, 'driving_licence'));
    expect(error).not.toBeNull();
    const claim = await driverB.client.rpc('driver_add_document', { p_doc_type: 'health_certificate', p_storage_path: ownPath });
    expect(claim.error?.hint).toBe('wrong_folder');
  });

  it("a driver cannot read, list or sign another driver's documents", async () => {
    const download = await driverB.client.storage.from(BUCKET).download(ownPath);
    expect(download.data).toBeNull();
    const signed = await driverB.client.storage.from(BUCKET).createSignedUrl(ownPath, 60);
    expect(signed.data).toBeNull();
    const listed = await driverB.client.storage.from(BUCKET).list(driverA.id);
    expect(listed.data ?? []).toEqual([]);
    const rows = await driverB.client.from('driver_documents').select('id').eq('id', documentId);
    expect(rows.data).toEqual([]);
  });

  it('customers and anonymous visitors cannot upload or read documents', async () => {
    expect((await upload(customer, pathFor(customer, 'other'))).error).not.toBeNull();
    expect((await customer.client.storage.from(BUCKET).download(ownPath)).data).toBeNull();
    expect((await customer.client.from('driver_documents').select('id')).data).toEqual([]);
    expect((await anonClient().storage.from(BUCKET).download(ownPath)).data).toBeNull();
    expect((await anonClient().from('driver_documents').select('id')).data).toBeNull();
  });

  it('there is no public link to any file', async () => {
    const { data } = anonClient().storage.from(BUCKET).getPublicUrl(ownPath);
    const response = await fetch(data.publicUrl);
    expect(response.ok).toBe(false);
  });

  it('the bucket refuses file types it does not allow', async () => {
    const { error } = await upload(driverA, `${driverA.id}/other/${crypto.randomUUID()}.html`, 'text/html');
    expect(error).not.toBeNull();
  });

  it('a driver can sign a short-lived link to their own file', async () => {
    const { data, error } = await driverA.client.storage.from(BUCKET).createSignedUrl(ownPath, 60);
    expect(error).toBeNull();
    expect((await fetch(data!.signedUrl)).ok).toBe(true);
  });

  it('staff see document records but cannot open files directly (only via the audited function)', async () => {
    const rows = await admin.client.from('driver_documents').select('id').eq('id', documentId);
    expect(rows.data).toEqual([{ id: documentId }]);
    const download = await admin.client.storage.from(BUCKET).download(ownPath);
    expect(download.data).toBeNull();
  });

  it('a recorded document cannot be deleted, and a submitted driver cannot upload', async () => {
    await driverA.client.storage.from(BUCKET).remove([ownPath]);
    const stillThere = await driverA.client.storage.from(BUCKET).download(ownPath);
    expect(stillThere.data).not.toBeNull();

    await serviceClient.from('driver_profiles').update({ approval_status: 'pending' }).eq('user_id', driverA.id);
    const { error } = await upload(driverA, pathFor(driverA, 'other'));
    expect(error).not.toBeNull();
  });
});
