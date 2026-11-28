# Security review (M8.1)

**Date:** 2026-11-28 · **Scope:** the database (tables, row security, grants, functions), file storage, Edge Functions, sign-in settings, the website's HTTP headers and the repository. **Status:** all findings fixed except the items under "Open", which need a decision or belong to deployment.

This review is part of the launch gate AT8 ("the permission audit is signed off"). It should be repeated before launch on the production server, and after any change to policies or functions.

## How it was done

1. **Catalogue audit.** A read-only script listed:
   - every table with its row security and policies;
   - every grant to `anon` and `authenticated`, including column grants;
   - every `security definer` function with its search path and execute rights;
   - views, sequences, schema rights, default privileges and the live-update publication;
   - storage buckets and storage policies.
2. **Function review.** All 77 database functions (35 callable over the API, 42 helpers) were read in their deployed form. Two independent reviewers checked each one against the rules in `CLAUDE.md`:
   - caller and ownership checks;
   - data a role must not see;
   - the booking state machine;
   - money rules, idempotency and duplicate references;
   - SQL-level mistakes;
   - audit rows.

   Every finding was then checked against the code before it was fixed.
3. **Edge Functions** (`phone-sign-in`, `upload-finalise`, `document-url`). Read in full. The address used for the phone sign-in limit was tested against the dev project with a faked `X-Forwarded-For` header.
4. **Website.** The HTTP headers were checked. After the new headers, every browser flow was rerun with a watcher for anything the browser blocked.
5. **Repository.** Searched for keys, tokens and `.env` files.

## What was already right

- **Tables:**
  - All 31 tables have row security and at least one policy.
  - `anon` has no rights on any table, view, sequence or function, and cannot use the `app` schema.
  - Customers, drivers and staff see only their own rows, or what their staff permission allows.
  - Drivers have no access to `shipments`.
  - Bids can be read only by their own driver and by staff.
  - Quotes carry only the customer total.
- **Writes:** signed-in users can write only through column-limited grants (their own profile fields, vehicle details, a bid, a position, marking a notification read). Every status, price, fee, advance, payment and payout change goes through a function that checks the caller and the state machine and writes an audit row.
- **Privileged functions:** every `security definer` function pins `search_path` to empty and checks the caller inside.
- **API surface:** only `public` and `graphql_public` are exposed. The `app` helpers cannot be called over HTTP.
- **Storage:**
  - All five buckets are private, limited to 10 MB and to image (and PDF where needed) types.
  - Files are checked three times: in the app, by the bucket, and by their first bytes.
  - Staff open driver documents through short-lived signed links, and every opening is logged.
- **Edge Functions:**
  - Callers are identified by the sign-in server.
  - Files are read as the caller, so storage rules apply.
  - The database decides access.
  - Phone sign-in gives the same answer for an unknown number and a wrong password, never returns the email, and limits failed attempts per number and per address.
  - On Supabase cloud the gateway replaces a faked address, so the per-address limit cannot be dodged there.
- **Repository:** no keys or tokens. Only `.env.example` is tracked. `scripts/sync-env.mjs` refuses a service-role key.

## Findings and fixes

Migration `supabase/migrations/20261128160000_security_review.sql`; the website headers are in `apps/web/next.config.ts`.

| ID | Severity | Finding | Fix |
| --- | --- | --- | --- |
| S-01 | Low | Seven trigger functions kept the default "anyone may execute" right. Postgres never runs a trigger function on request, but it broke the project rule. | Rights revoked. The guard test now covers trigger functions. |
| S-02 | **Medium** | Staff MFA was required only when the setting was exactly JSON `true`. Saving `"true"` as text silently switched MFA off for all staff. Settings were saved without any type check. | MFA is now off only when the setting is exactly `false`. Settings keep their type when changed. |
| S-03 | **Medium** | The internal staff note was a column on the booking row. Customers can read every column of their own booking (and receive it live), so they could read staff notes. | Notes moved to a staff-only table, `shipment_staff_notes`. Existing notes were moved across. |
| S-04 | Low | A staff member with `manage_settings` could set "release exact addresses" to before payment. | Never before "paid": enforced when saving and when reading. |
| S-05 | Low | A payment decision sent as empty (null) counted as "verify". | Only `verify` or `reject` is accepted. |
| S-06 | Low | Two payments sent at the same moment with the same transaction reference could miss each other. The earlier payment was never flagged when its reference was reused later. | Submissions with the same reference now wait for each other, and both payments are flagged. |
| S-07 | Low | A payment could rest on a proof file the scanner had rejected. | Rejected proofs are refused. |
| S-08 | Low | A repeated payment submission was looked up before checking that the caller owns the booking. | Ownership is checked first. |
| S-09 | Low | A payout's request key was not tied to its booking and kind. Reusing the advance key for the settlement returned "done" without recording anything. A repeat arriving at the same moment got an error. | Keys belong to one booking and one kind. The key is checked again with the booking locked. |
| S-10 | Low | An expired quote's status change was always undone by the error that followed it. | Removed. The expiry time alone decides, as before. |
| S-11 | Low | Turning off "block bidding on expired documents" also skipped the check that the documents are approved at all. A driver whose licence was later rejected could still bid. | Approved documents are always required. The setting waives only the dates. |
| S-12 | Low | Goods receipts and photos were handed out even when not cleared by the scanner, or after rejection. | Only the customer may open their own uncleared or rejected file. |
| S-13 | Low | A refused status change put the customer's booking reference in the error a driver sees. The state-machine helper relied on its callers for the driver check. | Generic message. Owner check first. Drivers must hold the job. |
| S-14 | Low | An email on the staff list became an admin for anyone signing up with it during the 15-minute window. | The admin script adds a one-time code that a stranger cannot know. |
| S-15 | Low | The test-data purge did not treat an account without an email as "not a test account", and left no audit row. | Fixed. The purge is audited. |
| S-16 | Low | Photo and vehicle limits could be passed by two simultaneous requests. Payment proofs had no limit. | Counted under a lock. Payment proofs are limited by `uploads.max_payment_proofs` (5). |
| S-17 | Low (load) | Storage rules compared ids as text, so the database scanned every booking for each file. | Compared as ids, using the index. |
| S-18 | Low | The phone sign-in helpers relied only on execute rights. | They also check the caller themselves. |
| S-19 | Medium | The website sent no security headers. Another site could show the staff area in a hidden frame and trick a staff member into clicking a button. | Content Security Policy (only the site and the Supabase project), `frame-ancestors 'none'`, `X-Frame-Options`, `nosniff`, referrer and permissions policies, and HSTS in production. Every browser flow passes with no blocked request. |

**Tests added:**
- `supabase/tests/007_security_review.sql` (10 checks: notes, MFA, settings, release point, error text, driver check).
- New checks in `000_rls_enabled_everywhere.sql` and `001_foundation.sql`.
- API checks in `tests/api/finance.test.ts` (no-decision verify, flag on both payments, key reuse).

Totals: 108 database checks and 178 unit/API tests pass.

## Open

- **D-60, D-61, D-62** (policy questions, `docs/DECISIONS.md`):
  - fresh delivery photos after a send-back;
  - a suspended driver finishing a job;
  - who may change security settings.
- **Deployment (`docs/DEPLOYMENT.md`, M8.3):**
  - Email confirmation on.
  - A recent sign-in required to change a password.
  - The `app` schema not exposed.
  - The Storage S3 endpoint off unless used.
  - The proxy chain set so the phone sign-in limit sees each visitor's real address. With an untrusted proxy, everyone would share the proxy's address and 20 failed attempts would block phone sign-in for all.
- **Live updates:** when a row is deleted, Supabase Realtime sends only its id, to every subscriber of that table (it cannot check row security for deleted rows). Only test-data purges, vehicle deletions by their own driver and the nightly location purge delete rows today. No content is sent.
- **Malware scanning (D-12):** files are marked `pending_scan` when `uploads.scan_required` is on. The scanner itself is added with the production server.

## Repeating the review

- The catalogue audit queries are in the 000 guard test and above.
- Run `npm run db:test:remote` and `npm run test:api` (or the CI portability job for a self-hosted stack).
- Read any function changed since this date in `supabase/migrations/`.
