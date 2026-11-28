'use client';

// Website uploads: the same three checks as the app (here, the bucket's limits, and upload-finalise
// reading the file's real type). Files are at most 10 MB, so a plain upload with retries is used.
import { checkUploadFile, extensionForMime, normaliseMimeType, uploadErrorKey, type UploadBucket } from '@freight/shared';

import { createClient } from './supabase/client';

export class UploadError extends Error {
  constructor(public readonly key: string) {
    super(key);
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Uploads a file into <folder>/<random>.<ext> of a private bucket and records it through
 * upload-finalise (extra = docType/expiryDate for driver documents). Returns the new record's id.
 * Throws UploadError with an i18n key.
 */
export async function uploadFile(bucket: UploadBucket, folder: string, file: File, extra: Record<string, unknown> = {}): Promise<string> {
  const mimeType = normaliseMimeType(file.type, file.name);
  const problem = checkUploadFile(bucket, { mimeType, size: file.size });
  if (problem) throw new UploadError(problem);
  const supabase = createClient();
  const path = `${folder}/${crypto.randomUUID()}.${extensionForMime(mimeType!)}`;

  for (let attempt = 0; ; attempt++) {
    const { error } = await supabase.storage.from(bucket).upload(path, file, { contentType: mimeType!, upsert: false });
    if (!error || /exists/i.test(error.message)) break;
    const status = Number((error as { statusCode?: string | number }).statusCode ?? 0);
    if ((status >= 400 && status < 500 && status !== 408 && status !== 429) || attempt >= 4) {
      throw new UploadError(status === 413 ? 'upload.errors.tooLarge' : status === 415 ? 'upload.errors.type' : 'upload.errors.failed');
    }
    await sleep(1000 * 2 ** attempt);
  }

  for (let attempt = 0; ; attempt++) {
    const { data, error } = await supabase.functions.invoke<{ id: string }>('upload-finalise', { body: { bucket, path, ...extra } });
    if (!error && data?.id) return data.id;
    const response = (error as { context?: Response } | null)?.context;
    if (response && response.status < 500) {
      const body = (await response.json().catch(() => ({}))) as { code?: string };
      throw new UploadError(uploadErrorKey(body.code));
    }
    if (attempt >= 4) throw new UploadError('upload.errors.network');
    await sleep(1000 * 2 ** attempt);
  }
}
