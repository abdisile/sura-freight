// M3.15: the remaining "Done when" checks for milestone 3 (MILESTONES.md), through the public API.
// Most checks live with their feature (storage, drivers, driver-review, shipments, foundation);
// this file adds signed-link expiry and an interrupted, resumed upload.
import { randomUUID } from 'node:crypto';
import { Upload } from 'tus-js-client';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { FAKE_PNG, finaliseUpload } from './helpers/documents';
import { SUPABASE_ANON_KEY, SUPABASE_URL } from './helpers/env';
import { createTestUser, deleteTestUsers, serviceClient, type TestUser } from './helpers/users';

const BUCKET = 'driver-documents';
const CHUNK = 6 * 1024 * 1024; // Supabase Storage's resumable chunk size
let driver: TestUser;
const paths: string[] = [];

beforeAll(async () => {
  driver = await createTestUser('driver');
});

afterAll(async () => {
  if (paths.length) await serviceClient.storage.from(BUCKET).remove(paths);
  await deleteTestUsers();
});

describe('AT8: signed links expire', () => {
  it('a link works while valid and stops working after it expires', async () => {
    const path = `${driver.id}/other/${randomUUID()}.png`;
    expect((await driver.client.storage.from(BUCKET).upload(path, FAKE_PNG, { contentType: 'image/png' })).error).toBeNull();
    paths.push(path);

    const { data } = await driver.client.storage.from(BUCKET).createSignedUrl(path, 3);
    expect((await fetch(data!.signedUrl)).ok).toBe(true);
    await new Promise((r) => setTimeout(r, 5000));
    expect((await fetch(data!.signedUrl)).ok).toBe(false);
  }, 20_000);
});

describe('uploads survive an interruption and resume', () => {
  it('an upload cut off after the first chunk continues from there, not from zero', async () => {
    const token = (await driver.client.auth.getSession()).data.session!.access_token;
    // A fake 7 MB "photo": real PNG header (so the type check passes) followed by zeros.
    const file = Buffer.concat([FAKE_PNG, Buffer.alloc(7 * 1024 * 1024 - FAKE_PNG.length)]);
    const path = `${driver.id}/other/${randomUUID()}.png`;
    paths.push(path);
    const options = {
      endpoint: `${SUPABASE_URL}/storage/v1/upload/resumable`,
      chunkSize: CHUNK,
      retryDelays: null,
      headers: { authorization: `Bearer ${token}`, apikey: SUPABASE_ANON_KEY, 'x-upsert': 'false' },
      metadata: { bucketName: BUCKET, objectName: path, contentType: 'image/png', cacheControl: '3600' },
    };

    // First attempt: the "connection drops" right after the first chunk arrives.
    const uploadUrl = await new Promise<string>((resolve, reject) => {
      const first: Upload = new Upload(file, {
        ...options,
        onChunkComplete: (_size, accepted) => {
          if (accepted >= CHUNK) {
            void first.abort();
            resolve(first.url!);
          }
        },
        onSuccess: () => reject(new Error('should have been interrupted')),
        onError: reject,
      });
      first.start();
    });

    // Second attempt with the same upload address: only the rest is sent.
    const sentInResume: number[] = [];
    await new Promise<void>((resolve, reject) => {
      new Upload(file, {
        ...options,
        uploadUrl,
        onChunkComplete: (size) => sentInResume.push(size),
        onSuccess: () => resolve(),
        onError: reject,
      }).start();
    });
    const resumedBytes = sentInResume.reduce((a, b) => a + b, 0);
    expect(resumedBytes).toBe(file.length - CHUNK);

    // The completed file is whole and passes the server check.
    const recorded = await finaliseUpload(driver, { bucket: BUCKET, path, docType: 'other' });
    expect(recorded.status).toBe(200);
    const { data } = await driver.client.from('driver_documents').select('size_bytes').eq('id', recorded.body.id!).single();
    expect(data?.size_bytes).toBe(file.length);
  }, 120_000);
});
