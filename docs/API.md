# API reference

**Generated** by `npm run docs:api` from the database at migration `20261128160000`. Do not edit by hand.

Everything goes through Supabase with the publishable (anon) key and the user's own session; row security decides what each query returns (`docs/ARCHITECTURE.md` sections 2–3 for the rules per role, `docs/SECURITY_REVIEW.md` for how they were checked). Tables are read with normal queries (`from('table').select(...)`); every change to status, prices, payments or payouts goes through the functions below (`rpc(name, args)`), which check the caller and the state machine and write an audit row.

Errors come back as `{ code, message, hint }`. `code` 42501 means "not allowed"; the `hint` values listed per function are stable and translated in the apps (`packages/shared/src/api`, `packages/shared/src/errors.ts`).

## Customers

### `customer_accept_quote`

Accept the price; the booking then waits for payment.

- **Who:** The booking's customer
- **Arguments:** `p_quote_id uuid`
- **Returns:** `booking_status`
- **Error hints:** `quote_expired`, `quote_not_open`

### `customer_booking_timeline`

The booking's status steps with times (no names, no staff notes).

- **Who:** The booking's customer
- **Arguments:** `p_shipment_id uuid`
- **Returns:** `TABLE(status booking_status, at timestamp with time zone)`

### `customer_payments`

The customer's own payments for a booking, without staff flags or notes.

- **Who:** The booking's customer
- **Arguments:** `p_shipment_id uuid`
- **Returns:** `TABLE(id uuid, method payment_method, transaction_ref text, amount_claimed_santim bigint, paid_on date, status payment_status, rejection_reason text, created_at timestamp with time zone)`

### `customer_submit_payment`

Report a payment with its proof. It never marks the booking paid; staff verify. Same idempotency key = same result.

- **Who:** The booking's customer
- **Arguments:** `p_shipment_id uuid, p jsonb`
- **Returns:** `uuid`
- **Error hints:** `date_future`, `invalid_account`, `invalid_transition`, `key_required`, `no_quote`, `proof_required`, `txn_required`

### `customer_submit_shipment`

Create a shipment request. Repeating with the same client_key returns the same booking.

- **Who:** The booking's customer
- **Arguments:** `p jsonb`
- **Returns:** `TABLE(id uuid, reference text)`
- **Error hints:** `cargo_not_allowed`, `date_too_soon`, `entitlement_required`, `invalid_maps_url`

### `shipment_latest_location`

Latest truck position for the customer (only while on the way), with a stale flag.

- **Who:** The booking's customer, or staff (+ MFA)
- **Arguments:** `p_shipment_id uuid`
- **Returns:** `TABLE(lat numeric, lng numeric, accuracy_m numeric, recorded_at timestamp with time zone, is_stale boolean)`

## Drivers

### `driver_assignment_details`

The job for the assigned driver: exact places, directions and receipts only once released (after payment).

- **Who:** The driver (own records)
- **Arguments:** `p_assignment_id uuid`
- **Returns:** `jsonb`

### `driver_assignment_money`

Agreed price, advance and balance for the assigned driver (never the fee or customer total).

- **Who:** The driver (own records)
- **Arguments:** `p_assignment_id uuid`
- **Returns:** `TABLE(agreed_driver_price_santim bigint, advance_santim bigint, balance_santim bigint, advance_paid_at timestamp with time zone, balance_paid_at timestamp with time zone)`

### `driver_confirm_collection`

Goods collected. Only after the payment is verified and the advance recorded.

- **Who:** The driver (own records)
- **Arguments:** `p_assignment_id uuid`
- **Returns:** `booking_status`
- **Error hints:** `not_paid`

### `driver_required_documents`

Which documents a driver must upload before review.

- **Who:** Signed-in users (checked inside)
- **Arguments:** none
- **Returns:** `text[]`

### `driver_start_journey`

Start the journey (position sharing begins).

- **Who:** The driver (own records)
- **Arguments:** `p_assignment_id uuid`
- **Returns:** `booking_status`

### `driver_submit_delivery`

Submit the delivery with photos and the recipient; staff confirm it.

- **Who:** The driver (own records)
- **Arguments:** `p_assignment_id uuid, p_recipient_name text, p_note text`
- **Returns:** `booking_status`
- **Error hints:** `photo_required`, `recipient_required`

### `driver_submit_for_review`

Send the driver registration to staff; lists what is missing if incomplete.

- **Who:** The driver (own records)
- **Arguments:** none
- **Returns:** `driver_approval_status`
- **Error hints:** `already_submitted`, `incomplete`

### `driver_withdraw_bid`

Withdraw an own bid while bidding is open (if allowed by settings).

- **Who:** The driver (own records)
- **Arguments:** `p_bid_id uuid`
- **Returns:** `bid_status`
- **Error hints:** `not_withdrawable`, `withdraw_disabled`

## Staff (admin website)

### `admin_publish_job`

Publish a sanitised job for eligible drivers to bid on.

- **Who:** Staff with `manage_jobs` (+ MFA)
- **Arguments:** `p_shipment_id uuid, p jsonb`
- **Returns:** `uuid`
- **Error hints:** `deadline_past`, `invalid_category`, `invalid_transition`, `receipt_required`, `summary_required`

### `admin_record_advance`

Record the advance paid to the driver (once per job). Same idempotency key = same result.

- **Who:** Staff with `record_payouts` (+ MFA)
- **Arguments:** `p_shipment_id uuid, p_method text, p_external_reference text, p_paid_at timestamp with time zone, p_idempotency_key text`
- **Returns:** `uuid`
- **Error hints:** `already_recorded`, `date_future`, `invalid_method`, `invalid_transition`, `key_required`, `key_reused`

### `admin_record_settlement`

Record the balance paid to the driver after delivery is confirmed (once).

- **Who:** Staff with `record_payouts` (+ MFA)
- **Arguments:** `p_shipment_id uuid, p_method text, p_external_reference text, p_paid_at timestamp with time zone, p_idempotency_key text`
- **Returns:** `uuid`
- **Error hints:** `already_recorded`, `date_future`, `invalid_method`, `invalid_transition`, `key_required`, `key_reused`

### `admin_review_document`

Approve or reject one driver document.

- **Who:** Staff with `verify_documents` (+ MFA)
- **Arguments:** `p_document_id uuid, p_decision document_status, p_note text`
- **Returns:** `document_status`
- **Error hints:** `invalid_decision`, `note_required`, `pending_scan`

### `admin_review_driver`

Approve, request changes, reject or suspend a driver (checklist and documents required).

- **Who:** Staff with `verify_documents` (+ MFA)
- **Arguments:** `p_driver_id uuid, p_action text, p_note text, p_checklist jsonb`
- **Returns:** `driver_approval_status`
- **Error hints:** `invalid_transition`, `not_ready`, `note_required`

### `admin_select_driver`

Choose a driver's bid; the booking moves to driver selected.

- **Who:** Staff with `manage_jobs` (+ MFA)
- **Arguments:** `p_bid_id uuid`
- **Returns:** `uuid`
- **Error hints:** `bid_not_available`, `driver_not_eligible`, `job_not_open`, `vehicle_not_eligible`

### `admin_send_quote`

Send the customer total (driver price + fee) with the advance; integer santim.

- **Who:** Staff with `manage_jobs` (+ MFA)
- **Arguments:** `p_shipment_id uuid, p_fee_santim bigint, p_advance_santim bigint`
- **Returns:** `uuid`
- **Error hints:** `invalid_advance`, `invalid_fee`, `invalid_transition`, `no_assignment`

### `admin_set_shipment_note`

Internal staff note on a booking (staff only, never shown to customers or drivers).

- **Who:** Staff with `review_shipments` (+ MFA)
- **Arguments:** `p_shipment_id uuid, p_note text`
- **Returns:** `void`
- **Error hints:** `too_long`

### `admin_start_review`

Start reviewing a submitted request.

- **Who:** Staff with `review_shipments` (+ MFA)
- **Arguments:** `p_shipment_id uuid`
- **Returns:** `booking_status`

### `admin_update_setting`

Change a setting (type-checked, with a reason; audited).

- **Who:** Staff with `manage_settings` (+ MFA)
- **Arguments:** `p_key text, p_value jsonb, p_reason text`
- **Returns:** `app_settings`
- **Error hints:** `invalid_value`

### `admin_verify_payment`

Verify or reject a payment against the amount received. Same idempotency key = same result.

- **Who:** Staff with `verify_payments` (+ MFA)
- **Arguments:** `p_payment_id uuid, p_decision text, p_amount_received_santim bigint, p_reason text, p_note text, p_idempotency_key text`
- **Returns:** `payment_status`
- **Error hints:** `already_decided`, `amount_required`, `invalid_decision`, `key_required`, `reason_required`

### `confirm_delivery`

Confirm the delivery, or send it back to the driver with a reason.

- **Who:** Staff with `review_shipments` (+ MFA)
- **Arguments:** `p_shipment_id uuid, p_decision text, p_reason text`
- **Returns:** `booking_status`
- **Error hints:** `invalid_decision`, `reason_required`

## Used by Edge Functions and scripts

### `finalise_delivery_evidence`

Record an uploaded delivery photo (upload-finalise function only).

- **Who:** Server only (service role)
- **Arguments:** `p_driver_id uuid, p_storage_path text, p_detected_mime text`
- **Returns:** `TABLE(id uuid, status file_status)`
- **Error hints:** `file_missing`, `not_editable`, `too_large`, `too_many_files`, `type_mismatch`, `wrong_folder`

### `finalise_driver_document`

Record an uploaded driver document after its type was checked (upload-finalise function only).

- **Who:** Server only (service role)
- **Arguments:** `p_driver_id uuid, p_doc_type driver_document_type, p_storage_path text, p_detected_mime text, p_expiry_date date`
- **Returns:** `TABLE(id uuid, status document_status)`
- **Error hints:** `expired`, `expiry_required`, `file_missing`, `not_editable`, `too_large`, `type_mismatch`, `wrong_folder`

### `finalise_payment_proof`

Record an uploaded payment proof (upload-finalise function only).

- **Who:** Server only (service role)
- **Arguments:** `p_customer_id uuid, p_storage_path text, p_detected_mime text`
- **Returns:** `TABLE(id uuid, status file_status)`
- **Error hints:** `file_missing`, `not_editable`, `too_large`, `too_many_files`, `type_mismatch`, `wrong_folder`

### `finalise_shipment_file`

Record an uploaded goods photo or receipt (upload-finalise function only).

- **Who:** Server only (service role)
- **Arguments:** `p_customer_id uuid, p_bucket text, p_storage_path text, p_detected_mime text`
- **Returns:** `TABLE(id uuid, status file_status)`
- **Error hints:** `file_missing`, `not_editable`, `too_large`, `too_many_files`, `type_mismatch`, `wrong_folder`

### `issue_document_access`

Allow one short-lived link to a driver document; every opening is logged. Used by the document-url function.

- **Who:** The driver (own records), or staff with `verify_documents` (+ MFA)
- **Arguments:** `p_document_id uuid, p_purpose text`
- **Returns:** `TABLE(bucket text, storage_path text, mime_type text, ttl_seconds integer)`
- **Error hints:** `not_allowed`, `pending_scan`

### `issue_shipment_file_access`

Allow one short-lived link to a goods photo or receipt; logged. Used by the document-url function.

- **Who:** The booking's customer, or the driver (own records), or staff (+ MFA)
- **Arguments:** `p_file_id uuid, p_purpose text`
- **Returns:** `TABLE(bucket text, storage_path text, mime_type text, ttl_seconds integer)`
- **Error hints:** `not_allowed`

### `phone_sign_in_lookup`

Find the account for a phone number, with failed-attempt limits (phone-sign-in function only).

- **Who:** Server only (service role)
- **Arguments:** `p_phone text, p_ip text`
- **Returns:** `text`
- **Error hints:** `rate_limited`

### `phone_sign_in_record`

Record a phone sign-in attempt (phone-sign-in function only).

- **Who:** Server only (service role)
- **Arguments:** `p_phone text, p_ip text, p_succeeded boolean`
- **Returns:** `void`

### `purge_test_shipments`

Remove fake test bookings (@example.test accounts only; test scripts).

- **Who:** Server only (service role)
- **Arguments:** `p_customer_ids uuid[]`
- **Returns:** `integer`

## Edge Functions

Called at `<SUPABASE_URL>/functions/v1/<name>` with `Authorization: Bearer <user session or anon key>`. Each runs the database functions above as the caller or, where marked, as the server.

### `document-url`

```text
Short-lived links to private documents (MILESTONES 3.9, ARCHITECTURE.md §5, D-11).

The only way staff can open a driver's document. issue_document_access() runs as the caller:
it allows the owner or staff with verify_documents (MFA-verified), and writes an access-log row
every time. Only then is a signed URL made, valid for storage.signed_url_ttl_s seconds (120).

Request:  POST { documentId, purpose? }   a driver document
          POST { fileId, purpose? }       a goods photo or receipt (owner, staff, or the assigned
                                           driver for receipts after payment is verified, D-39)
          (Authorization: Bearer <user token>)
Response: 200 { path, mimeType, expiresIn }   path = /storage/v1/object/sign/...?token=...; the client
          puts its own Supabase URL in front (inside a self-hosted stack the function only knows the
          internal address, e.g. http://kong:8000, which no browser can reach).
          400 { code: "validation_failed" | "pending_scan" }   401 { code: "not_signed_in" }
          403 { code: "not_allowed" }
```

### `phone-sign-in`

```text
Phone + password sign-in (DECISIONS D-05, MILESTONES 3.1a).

Supabase Auth's own phone sign-in needs an SMS provider, which is off on purpose (an SMS
provider would send phone numbers abroad, D-50). People sign up with email + phone + password,
so this function finds the account for a phone number and signs in with the password through
Supabase Auth, returning the normal session.

Security:
- Unknown phone and wrong password give the same answer (and both run a password check),
  so the function cannot be used to find out who is registered.
- The account's email is never returned.
- Failed attempts are limited per phone number and per network address (app_settings).
- Admin accounts cannot sign in here; they use the website with MFA.

Request:  POST { "phone": "+251911234567", "password": "..." }
Response: 200 { access_token, refresh_token, expires_in, expires_at, token_type }
          400 { code: "invalid_credentials" | "validation_failed" }
          429 { code: "over_request_rate_limit" }
```

### `upload-finalise`

```text
Upload finalising (MILESTONES 3.7, ARCHITECTURE.md §5, D-12).

After the app uploads a file to Storage, it calls this function. The file is then checked a
third time (after the app and the bucket): its first bytes must match the type it was uploaded
as. Only then is it recorded. A file that fails the check is deleted.

Security:
- The caller is identified from their own session token; the token is also used to read the
  file, so Storage's own rules decide whether the caller may see it at all.
- Recording goes through finalise_driver_document(), which only the service role can call and
  which re-checks ownership, folder, expiry and size.
- Malware scanning: when uploads.scan_required is on, files are recorded as pending_scan.
  PLACEHOLDER(D-12): the self-hosted ClamAV scanner that moves them on is added before launch.

Request:  POST { bucket: "driver-documents", path, docType, expiryDate? }
          POST { bucket: "shipment-photos" | "goods-receipts" | "payment-proofs" | "delivery-evidence", path }
          (Authorization: Bearer <user token>)
Response: 200 { id, status }
          400 { code: "validation_failed" | "unsupported_bucket" | "expired" | "expiry_required" | "too_large" | "too_many_files" }
          401 { code: "not_signed_in" }   403 { code: "not_allowed" | "wrong_folder" }
          404 { code: "file_missing" }    422 { code: "file_type_mismatch" }
```

