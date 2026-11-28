// Short-lived links to private documents (MILESTONES 3.9, ARCHITECTURE.md §5, D-11).
//
// The only way staff can open a driver's document. issue_document_access() runs as the caller:
// it allows the owner or staff with verify_documents (MFA-verified), and writes an access-log row
// every time. Only then is a signed URL made, valid for storage.signed_url_ttl_s seconds (120).
//
// Request:  POST { documentId, purpose? }   a driver document
//           POST { fileId, purpose? }       a goods photo or receipt (owner, staff, or the assigned
//                                            driver for receipts after payment is verified, D-39)
//           (Authorization: Bearer <user token>)
// Response: 200 { path, mimeType, expiresIn }   path = /storage/v1/object/sign/...?token=...; the client
//           puts its own Supabase URL in front (inside a self-hosted stack the function only knows the
//           internal address, e.g. http://kong:8000, which no browser can reach).
//           400 { code: "validation_failed" | "pending_scan" }   401 { code: "not_signed_in" }
//           403 { code: "not_allowed" }
import { createClient } from 'npm:@supabase/supabase-js@2';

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
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json(405, { code: 'method_not_allowed' });

  const token = req.headers.get('Authorization')?.replace(/^Bearer\s+/i, '') ?? '';
  if (!token) return json(401, { code: 'not_signed_in' });

  let documentId = '';
  let fileId = '';
  let purpose: string | null = null;
  try {
    const body = await req.json();
    documentId = typeof body?.documentId === 'string' ? body.documentId : '';
    fileId = typeof body?.fileId === 'string' ? body.fileId : '';
    purpose = typeof body?.purpose === 'string' ? body.purpose.slice(0, 200) : null;
  } catch {
    return json(400, { code: 'validation_failed' });
  }
  if (!UUID.test(documentId) && !UUID.test(fileId)) return json(400, { code: 'validation_failed' });

  // Runs as the caller, so the database decides (owner, or verify_documents + MFA) and logs it.
  const asCaller = createClient(url, anonKey, { ...noSession, global: { headers: { Authorization: `Bearer ${token}` } } });
  const { data, error } = UUID.test(fileId)
    ? await asCaller.rpc('issue_shipment_file_access', { p_file_id: fileId, p_purpose: purpose })
    : await asCaller.rpc('issue_document_access', { p_document_id: documentId, p_purpose: purpose });
  if (error) {
    if (error.code === 'PGRST301' || error.message?.includes('JWT')) return json(401, { code: 'not_signed_in' });
    if (error.hint === 'pending_scan') return json(400, { code: 'pending_scan' });
    return json(403, { code: 'not_allowed' });
  }
  const row = Array.isArray(data) ? data[0] : data;
  if (!row) return json(403, { code: 'not_allowed' });

  const signed = await admin.storage.from(row.bucket).createSignedUrl(row.storage_path, row.ttl_seconds);
  if (signed.error || !signed.data) {
    console.error('signing failed', signed.error?.message);
    return json(500, { code: 'server_error' });
  }
  const signedUrl = new URL(signed.data.signedUrl);
  return json(200, { path: `${signedUrl.pathname}${signedUrl.search}`, mimeType: row.mime_type, expiresIn: row.ttl_seconds });
});
