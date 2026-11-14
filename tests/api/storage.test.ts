// M3.6: private storage and driver documents, proven through the public API (supabase-js + Storage).
import { Upload } from 'tus-js-client';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { SUPABASE_ANON_KEY, SUPABASE_URL } from './helpers/env';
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

/** Calls upload-finalise as this user (or anonymously) and returns the HTTP status and body. */
async function finalise(user: TestUser | null, body: Record<string, unknown>) {
  const token = user ? (await user.client.auth.getSession()).data.session?.access_token : undefined;
  const res = await fetch(`${SUPABASE_URL}/functions/v1/upload-finalise`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: SUPABASE_ANON_KEY, ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body),
  });
  return { status: res.status, body: (await res.json()) as { id?: string; status?: string; code?: string } };
}

const doc = (path: string, docType = 'health_certificate', expiryDate?: string) => ({ bucket: BUCKET, path, docType, expiryDate });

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

    const recorded = await finalise(driverA, doc(ownPath));
    expect(recorded.status).toBe(200);
    documentId = recorded.body.id!;
    // dev runs without malware scanning (uploads.scan_required = false), so it goes straight to review
    expect(recorded.body.status).toBe('pending_review');

    const again = await finalise(driverA, doc(ownPath));
    expect(again.body.id).toBe(documentId);

    const { data } = await driverA.client.from('driver_documents').select('mime_type, size_bytes, status').eq('id', documentId).single();
    expect(data).toEqual({ mime_type: 'image/png', size_bytes: PNG.length, status: 'pending_review' });
  });

  it("a driver cannot upload into another driver's folder or record their file", async () => {
    const { error } = await upload(driverB, pathFor(driverA, 'driving_licence'));
    expect(error).not.toBeNull();
    const claim = await finalise(driverB, doc(ownPath));
    expect(claim.body.code).toBe('wrong_folder');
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

  it('nobody can record a document without the server check', async () => {
    const direct = await driverA.client.rpc('finalise_driver_document', {
      p_driver_id: driverA.id, p_doc_type: 'other', p_storage_path: ownPath, p_detected_mime: 'image/png',
    });
    expect(direct.error).not.toBeNull();
    expect((await finalise(null, doc(ownPath))).status).toBe(401);
  });

  it('a file whose content does not match its type is refused and deleted', async () => {
    const path = pathFor(driverA, 'other');
    const fake = Buffer.from('<html><script>alert(1)</script></html>');
    const { error } = await driverA.client.storage.from(BUCKET).upload(path, fake, { contentType: 'image/png' });
    expect(error).toBeNull();
    uploaded.push(path);
    const result = await finalise(driverA, doc(path, 'other'));
    expect(result).toEqual({ status: 422, body: { code: 'file_type_mismatch' } });
    expect((await driverA.client.storage.from(BUCKET).download(path)).data).toBeNull();
  });

  it('a licence needs an expiry date in the future', async () => {
    const path = pathFor(driverA, 'driving_licence');
    expect((await upload(driverA, path)).error).toBeNull();
    expect((await finalise(driverA, doc(path, 'driving_licence'))).body.code).toBe('expiry_required');
    expect((await finalise(driverA, doc(path, 'driving_licence', '2020-01-01'))).body.code).toBe('expired');
    expect((await finalise(driverA, doc(path, 'driving_licence', '2035-01-01'))).status).toBe(200);
  });

  it('resumable (TUS) uploads work with the same rules', async () => {
    const token = (await driverA.client.auth.getSession()).data.session!.access_token;
    const tusUpload = (objectName: string) =>
      new Promise<number | 'ok'>((resolve) => {
        new Upload(PNG, {
          endpoint: `${SUPABASE_URL}/storage/v1/upload/resumable`,
          chunkSize: 6 * 1024 * 1024,
          retryDelays: null,
          uploadDataDuringCreation: true,
          headers: { authorization: `Bearer ${token}`, apikey: SUPABASE_ANON_KEY, 'x-upsert': 'false' },
          metadata: { bucketName: BUCKET, objectName, contentType: 'image/png', cacheControl: '3600' },
          onSuccess: () => resolve('ok'),
          onError: (err) => resolve((err as { originalResponse?: { getStatus(): number } }).originalResponse?.getStatus() ?? 0),
        }).start();
      });
    const own = pathFor(driverA, 'vehicle_registration');
    expect(await tusUpload(own)).toBe('ok');
    uploaded.push(own);
    expect((await finalise(driverA, doc(own, 'vehicle_registration'))).status).toBe(200);
    expect(await tusUpload(pathFor(driverB, 'other'))).not.toBe('ok');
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
