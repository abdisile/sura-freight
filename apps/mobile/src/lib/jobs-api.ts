// Moved to packages/shared/src/api (also used by the website). The app's client is registered in ./supabase.
import { receiptPath } from '@freight/shared/api';

import './supabase';

export * from '@freight/shared/api';

/** A short-lived, logged link to a goods receipt (document-url). */
export async function receiptLink(fileId: string): Promise<string | null> {
  const path = await receiptPath(fileId);
  return path ? `${(process.env.EXPO_PUBLIC_SUPABASE_URL ?? '').replace(/\/+$/, '')}${path}` : null;
}
