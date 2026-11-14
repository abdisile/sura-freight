// Uploads fake driver documents the same way the app does: Storage upload, then upload-finalise.
import { randomUUID } from 'node:crypto';

import { SUPABASE_ANON_KEY, SUPABASE_URL } from './env';
import type { TestUser } from './users';

/** A tiny fake PNG. Only fake files are ever uploaded (CLAUDE.md). */
export const FAKE_PNG = Buffer.from('89504e470d0a1a0a0000000d4948445200000001000000010806000000', 'hex');

export async function finaliseUpload(user: TestUser | null, body: Record<string, unknown>) {
  const token = user ? (await user.client.auth.getSession()).data.session?.access_token : undefined;
  const res = await fetch(`${SUPABASE_URL}/functions/v1/upload-finalise`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: SUPABASE_ANON_KEY, ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body),
  });
  return { status: res.status, body: (await res.json()) as { id?: string; status?: string; code?: string } };
}

/** Uploads and records one fake document; returns its storage path and row id. */
export async function addFakeDocument(user: TestUser, docType: string, expiryDate?: string) {
  const path = `${user.id}/${docType}/${randomUUID()}.png`;
  const { error } = await user.client.storage.from('driver-documents').upload(path, FAKE_PNG, { contentType: 'image/png' });
  if (error) throw new Error(`upload failed: ${error.message}`);
  const result = await finaliseUpload(user, { bucket: 'driver-documents', path, docType, expiryDate });
  if (result.status !== 200) throw new Error(`finalise failed: ${result.status} ${result.body.code}`);
  return { path, id: result.body.id! };
}

/** Uploads every document type the server currently requires. */
export async function addRequiredDocuments(user: TestUser) {
  const { data, error } = await user.client.rpc('driver_required_documents');
  if (error) throw new Error(error.message);
  const paths: string[] = [];
  for (const type of data as string[]) {
    paths.push((await addFakeDocument(user, type, type === 'driving_licence' ? '2035-01-01' : undefined)).path);
  }
  return paths;
}
