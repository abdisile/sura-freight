// Upload finalising (MILESTONES 3.7, ARCHITECTURE.md §5, D-12).
//
// After the app uploads a file to Storage, it calls this function. The file is then checked a
// third time (after the app and the bucket): its first bytes must match the type it was uploaded
// as. Only then is it recorded. A file that fails the check is deleted.
//
// Security:
// - The caller is identified from their own session token; the token is also used to read the
//   file, so Storage's own rules decide whether the caller may see it at all.
// - Recording goes through finalise_driver_document(), which only the service role can call and
//   which re-checks ownership, folder, expiry and size.
// - Malware scanning: when uploads.scan_required is on, files are recorded as pending_scan.
//   PLACEHOLDER(D-12): the self-hosted ClamAV scanner that moves them on is added before launch.
//
// Request:  POST { bucket: "driver-documents", path, docType, expiryDate? }
//           POST { bucket: "shipment-photos" | "goods-receipts" | "payment-proofs" | "delivery-evidence", path }
//           (Authorization: Bearer <user token>)
// Response: 200 { id, status }
//           400 { code: "validation_failed" | "unsupported_bucket" | "expired" | "expiry_required" | "too_large" | "too_many_files" }
//           401 { code: "not_signed_in" }   403 { code: "not_allowed" | "wrong_folder" }
//           404 { code: "file_missing" }    422 { code: "file_type_mismatch" }
import { createClient } from 'npm:@supabase/supabase-js@2';

import { detectMimeType, MAGIC_BYTES_NEEDED } from '../_shared/magic.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
}

const url = Deno.env.get('SUPABASE_URL') ?? '';
const anonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
const noSession = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } };
const admin = createClient(url, serviceKey, noSession);

const DOC_TYPES = new Set(['driving_licence', 'health_certificate', 'vehicle_registration', 'other']);
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Database hints from finalise_driver_document() → HTTP answers. */
const HINTS: Record<string, [number, string]> = {
  not_editable: [403, 'not_allowed'],
  wrong_folder: [403, 'wrong_folder'],
  file_missing: [404, 'file_missing'],
  type_mismatch: [422, 'file_type_mismatch'],
  expired: [400, 'expired'],
  expiry_required: [400, 'expiry_required'],
  too_large: [400, 'too_large'],
  too_many_files: [400, 'too_many_files'],
};

/** Reads only the first bytes of the object, as the caller (Storage rules apply). */
async function readHead(bucket: string, path: string, token: string): Promise<Uint8Array | null> {
  const encoded = path.split('/').map(encodeURIComponent).join('/');
  const res = await fetch(`${url}/storage/v1/object/authenticated/${bucket}/${encoded}`, {
    headers: { Authorization: `Bearer ${token}`, apikey: anonKey, Range: `bytes=0-${MAGIC_BYTES_NEEDED - 1}` },
  });
  if (!res.ok || !res.body) return null;
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let length = 0;
  while (length < MAGIC_BYTES_NEEDED) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    length += value.length;
  }
  await reader.cancel().catch(() => {});
  const head = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) {
    head.set(chunk, offset);
    offset += chunk.length;
  }
  return head.subarray(0, MAGIC_BYTES_NEEDED);
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json(405, { code: 'method_not_allowed' });

  const token = req.headers.get('Authorization')?.replace(/^Bearer\s+/i, '') ?? '';
  const { data: auth } = token ? await admin.auth.getUser(token) : { data: { user: null } };
  const user = auth.user;
  if (!user) return json(401, { code: 'not_signed_in' });

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return json(400, { code: 'validation_failed' });
  }
  const bucket = body.bucket;
  const path = typeof body.path === 'string' ? body.path : '';
  const docType = typeof body.docType === 'string' ? body.docType : '';
  const expiryDate = body.expiryDate == null ? null : String(body.expiryDate);

  const shipmentFile = bucket === 'shipment-photos' || bucket === 'goods-receipts';
  const paymentProof = bucket === 'payment-proofs';
  const deliveryEvidence = bucket === 'delivery-evidence';
  if (bucket !== 'driver-documents' && !shipmentFile && !paymentProof && !deliveryEvidence) return json(400, { code: 'unsupported_bucket' });
  if (!path || path.length > 300 || path.includes('..')) return json(400, { code: 'validation_failed' });
  if (bucket === 'driver-documents') {
    if (!DOC_TYPES.has(docType) || (expiryDate && !ISO_DATE.test(expiryDate))) return json(400, { code: 'validation_failed' });
    if (!path.startsWith(`${user.id}/`)) return json(403, { code: 'wrong_folder' });
  }

  const head = await readHead(bucket, path, token);
  if (!head) return json(404, { code: 'file_missing' });
  const detected = detectMimeType(head);

  const { data, error } = deliveryEvidence
    ? await admin.rpc('finalise_delivery_evidence', { p_driver_id: user.id, p_storage_path: path, p_detected_mime: detected })
    : paymentProof
    ? await admin.rpc('finalise_payment_proof', { p_customer_id: user.id, p_storage_path: path, p_detected_mime: detected })
    : shipmentFile
    ? await admin.rpc('finalise_shipment_file', {
        p_customer_id: user.id,
        p_bucket: bucket,
        p_storage_path: path,
        p_detected_mime: detected,
      })
    : await admin.rpc('finalise_driver_document', {
        p_driver_id: user.id,
        p_doc_type: docType,
        p_storage_path: path,
        p_detected_mime: detected,
        p_expiry_date: expiryDate,
      });

  if (error) {
    const [status, code] = HINTS[error.hint ?? ''] ?? [500, 'server_error'];
    // A file whose content is not what it claims to be is removed, never kept.
    if (code === 'file_type_mismatch') await admin.storage.from(bucket).remove([path]);
    if (status === 500) console.error('finalise failed', error.code, error.message);
    return json(status, { code });
  }
  const row = Array.isArray(data) ? data[0] : data;
  return json(200, { id: row?.id, status: row?.status });
});
