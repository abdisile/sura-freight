# Milestones

The backbone is the 8 milestones on page 7 of the [brief](Freight_Ethiopia_Developer_Brief.pdf). Each task is about one working session. Work one milestone at a time, in order. The next milestone starts only after you approve the current one.

**Who does each task:**
- `[CODE]` Claude writes it.
- `[YOU]` You: accounts, dashboard actions, env values, approvals.
- `[OWNER]` Sura decides.
- `[LEGAL]` Ethiopian adviser.

**Page 7 acceptance tests**, numbered for reference:
- **AT1** A customer cannot retrieve any driver post/bid or another customer's booking, even through the API.
- **AT2** A driver cannot retrieve competing bids, unrelated exact locations or another driver's documents. Unapproved accounts cannot bid.
- **AT3** A new request completes the full lifecycle with the correct reference, manual fee, advance and balance. No duplicate settlement is possible.
- **AT4** A payment screenshot alone does not mark a booking paid. Unpaid bookings cannot start delivery.
- **AT5** Tracking is restricted to the correct booking. Stale updates are labelled. Sharing stops at completion.
- **AT6** Forms validate capacity, monetary limits, dates and uploads. Errors are understandable in each language.
- **AT7** Android, iPhone and website show consistent server state. Poor connectivity, interrupted uploads and resumed sessions are tested.
- **AT8** Backups restore successfully. Private document URLs do not expose files publicly. Account permissions are verified.

---

## M1 — Confirm scope
**Goal:** agree what is being built before writing code.
**Deliverables:** approved DECISIONS.md (at least every item that blocks M2–M4), approved screen list and field list, approved data-flow plan (ARCHITECTURE.md), and a written cost quote.

### Tasks
- [x] 1.1 `[CODE]` Read the brief. Write DECISIONS.md, ARCHITECTURE.md, MILESTONES.md, PROGRESS.md and CLAUDE.md.
- [ ] 1.2 `[YOU]` Review the five planning files and send corrections.
- [x] 1.3 `[YOU]` Website approach decided: Next.js (D-03, 2026-11-10). Admin web-only kept as default (D-04).
- [ ] 1.4 `[OWNER]` Decision session 1, items blocking M3: D-05, D-06, D-07, D-08, D-09, D-10, D-11, D-13, D-14, D-15, D-16, D-17, D-18, D-19.
- [ ] 1.5 `[OWNER]` Decision session 2, items blocking M4–M6: D-21 to D-27, D-28 to D-35, D-37, D-39 to D-44, D-46.
- [ ] 1.6 `[YOU]` Record the answers in DECISIONS.md (status → APPROVED + date). `[CODE]` can update the file from your notes.
- [ ] 1.7 `[YOU]`/`[OWNER]` Optional: grant owner access to the design-reference preview (page 8) so screen layouts can follow it. Do not share credentials with Claude; take screenshots instead.
- [ ] 1.8 `[CODE]` Update ARCHITECTURE.md (fields, screens, states) to match the approved decisions.
- [ ] 1.9 `[YOU]` Written milestone quote split into prototype, website, backend, Android, iPhone and recurring hosting/provider costs (D-54).
- [ ] 1.10 `[OWNER]` Engage an Ethiopian legal adviser (D-01) so answers arrive before M8.

### Done when
- Every decision that blocks M2–M4 is `APPROVED` or explicitly `DEFAULT-IN-USE` with your sign-off.
- The screen list and field list are approved.
- No acceptance tests yet (nothing to test).

### Blocked by
D-03, D-04 and the decisions listed in 1.4 and 1.5.

### Needed from you
Approvals only. No env values.

---

## M2 — Hosting and security foundation
**Goal:** agree the hosting, database, storage, auth, permission and backup plan, and set up a working skeleton that proves it.
**Deliverables:** git repo, local Supabase stack, dev cloud project (fake data only), Expo app skeleton on web/Android/iOS, i18n from day one, foundation migration (roles, settings, audit log, RLS helpers), test harness, CI, hosting plan, and a portability spike on self-hosted Supabase.

### Tasks
- [x] 2.1 `[YOU]` Repository created: https://github.com/abdisile/sura-freight (2026-11-11). Ownership by the business is still part of D-54.
- [ ] 2.2 `[YOU]` Install **Docker Desktop** (Node 24 and git are installed; the Supabase CLI is a project dev dependency, run it with `npx supabase`).
- [x] 2.3 `[YOU]` Create the Supabase cloud **dev** project (fake data only). Give me the values listed under "Needed from you".
- [x] 2.4 `[CODE]` `git init`, `.gitignore` (all `.env*` except `.env.example`), `.env.example`, `scripts/sync-env.mjs`, README with setup steps. Connect the remote once 2.1 is done.
- [x] 2.5 `[CODE]` Scaffold the npm-workspaces monorepo: `apps/web` (Next.js App Router; `/customer`, `/driver`, `/admin` placeholder areas; Supabase browser/server clients with `@supabase/ssr`), `apps/mobile` (Expo Router; `(customer)`, `(driver)` placeholders; Supabase client), `packages/shared`.
- [x] 2.6 `[CODE]` i18n: shared `en/om/am` locale files in `packages/shared` with `needsReview` markers; i18next in both apps (expo-localization on mobile, cookie/Accept-Language on web); Noto Sans Ethiopic (bundled on mobile, self-hosted via `next/font` on web); `scripts/check-i18n.mjs` fails on missing or empty keys.
- [x] 2.7a `[CODE]` `supabase init` and `config.toml` (password ≥ 8, TOTP MFA on, 10 MiB upload cap, local site URL).
- [x] 2.7 `[CODE]` Foundation migration: enums, `profiles` + sign-up trigger (customer/driver only), `staff_permissions`, `app_settings` (seeded with every config key from DECISIONS.md), `audit_log` (append-only), `app.*` helper functions, revoke all from `anon`.
- [x] 2.8 `[CODE]` Test harness (pgTAP `000_rls_enabled_everywhere` + `scripts/run-sql-tests.mjs` done in 2.7; remaining: Vitest API helpers and fake seed users): pgTAP test `000_rls_enabled_everywhere`, Vitest API helpers (`createTestUser(role)`, `signInAs`), fake seed users, `npm test` running everything against the local stack.
- [x] 2.9 `[CODE]` CI workflow: install, lint, typecheck, start Supabase, run migrations + all tests.
- [ ] 2.9a `[YOU]` Connect the repo to Vercel for the website demo (root directory `apps/web`); add `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` in Vercel → Project → Settings → Environment Variables. Fake data only.
- [x] 2.10 `[CODE]` Portability check: `deploy/supabase` installs the pinned official self-hosted release (v0.8.4) with our settings; the "Portability" GitHub workflow runs Supabase's smoke test, a settings check, all migrations (twice), all database tests and all API tests against it on every database change.
- [x] 2.11 `[CODE]` Write `docs/HOSTING_PLAN.md`: self-hosted topology, sizing assumptions, TLS, backups (pg_dump + WAL archiving to a second Ethiopian site), storage backup, restore runbook draft, monitoring, credential ownership (D-52). *(Done in M8 as `docs/DEPLOYMENT.md` and `docs/RUNBOOK.md`.)*
- [ ] 2.12 `[YOU]`/`[OWNER]` Ask shortlisted Ethiopian providers for written evidence of where servers, replicas, backups and logs are located, and their staff-access terms (D-00). Record the replies in DECISIONS.md.
- [ ] 2.13 `[OWNER]` Approve or adjust the hosting plan and the security baseline (D-49 staff MFA).

### Done when
- `supabase start` + `npm test` pass locally and in CI. The RLS-everywhere test passes.
- The Next.js website and the Expo app (Android, iOS) open and show placeholder screens in all three languages, with Ethiopic script rendering correctly. The website demo deploys on Vercel.
- Migrations apply cleanly to a self-hosted Supabase Docker stack (spike report written).
- Hosting plan approved, or D-00 recorded as "dev continues on cloud with fake data; production host pending".
- Acceptance tests: none fully testable yet. The harness for AT1/AT2/AT8 exists.

### Blocked by
D-00 (plan only, not the build), D-03, D-52.

### Needed from you
- Repo URL and access.
- `SUPABASE_ACCESS_TOKEN`: your personal access token, from Supabase dashboard → your avatar → **Account preferences → Access Tokens**. Used only by the CLI, never committed.
- `SUPABASE_PROJECT_REF`: dev project → **Project Settings → General → Project ID**.
- `SUPABASE_DB_PASSWORD`: the password you set when creating the project (reset under **Project Settings → Database**).
- `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY`: see M3. Needed from 2.5 onward for running against cloud dev. Local development uses the keys `supabase start` prints.

---

## M3 — Accounts and forms
**Goal:** working customer accounts and driver registration, private uploads, admin approval, and the customer shipment request form.
**Deliverables:** auth for all roles, admin MFA, driver profile/vehicle/documents, driver-documents bucket + audited viewer, admin driver review, shipments + files + buckets, customer request form and booking list.

### Tasks
- [x] 3.1 `[CODE]` Profiles phone column (E.164, unique) + sign-up with email, phone and password (customer/driver) in the mobile app (web customer/driver screens: M7, D-58); email + password sign-in; sign out, reset password, session restore, role-based redirects (D-05).
- [x] 3.1a `[CODE]` `phone-sign-in` Edge Function (phone + password → session; identical errors for unknown phone or wrong password; rate limit) + phone sign-in in the mobile app + API tests (D-05).
- [x] 3.2 `[CODE]` `scripts/create-admin.ts` (local, service role). Admin TOTP MFA enrolment screen. `app.is_admin()` requires `aal2` (D-49). Tests.
- [x] 3.3 `[CODE]` Migration: `driver_profiles`, `vehicle_categories`, `vehicles` + RLS + column grants + pgTAP tests.
- [x] 3.4 `[CODE]` Driver registration form (personal, emergency contact, experience, regions) with zod validation and i18n errors.
- [x] 3.5 `[CODE]` Vehicle form (category, brand, model, plate, capacity with kg/t, cargo dimensions, odometer + unit) with positive-capacity validation.
- [x] 3.6 `[CODE]` Migration: storage buckets (all five, private, size/mime limits) + `driver_documents` + storage policies + `document_access_log`. Tests for public URL denial.
- [x] 3.7 `[CODE]` Shared upload module: client type/size check, resumable upload with retry and resume, progress, `upload-finalise` Edge Function (magic bytes; scanning hook behind D-12).
- [x] 3.8 `[CODE]` Driver documents screen (licence, health certificate, vehicle registration, expiry dates) + driver approval-status screen.
- [x] 3.9 `[CODE]` `document-url` Edge Function: permission check (owner, or `verify_documents` for identity/health documents), short-lived signed URL, access log row. Tests.
- [x] 3.10 `[CODE]` Admin web: driver list + review screen (details, document viewer, checklist, approve / request changes / reject / suspend via RPC + audit).
- [x] 3.11 `[CODE]` Migration: `shipments`, `cargo_categories` (placeholder seeds, D-19), `shipment_files`, reference generator (placeholder format, D-28), `customer_submit_shipment` RPC + RLS + tests.
- [x] 3.12 `[CODE]` Customer request form part 1: goods (description, category, weight + unit, dimensions, quantity, photos).
- [x] 3.13 `[CODE]` Customer request form part 2: pickup and delivery (maps link, use my location, lat/lng; pin picker placeholder per D-17), directions/landmarks, coords-missing flag, preferred date/window (D-18), handling notes, goods receipt, entitlement confirmation, review and submit.
- [x] 3.14 `[CODE]` Customer booking list + booking detail (status and timeline only) + support screen placeholder (D-46).
- [x] 3.15 `[CODE]` API security tests for M3 (see Done when). Run the portability check on self-hosted Docker.
- [ ] 3.16 `[YOU]` Hands-on test on web and one phone using the steps in the milestone summary. (You asked to continue on 2026-11-28; the hands-on test is still open and can be done together with M4's.)

### Done when
- **AT1 (partial):** a customer cannot read another customer's shipment, files or profile through the API.
- **AT2 (partial):** a driver gets zero rows from `shipments`, and cannot read another driver's documents, profile or vehicles. A driver cannot set their own `approval_status`.
- **AT6 (partial):** weight, capacity, dimensions, dates and uploads (type/size) are validated in client and server. Errors show in en/om/am.
- **AT8 (partial):** no storage object is reachable without a valid signed URL, signed URLs expire, health-certificate access is logged, and admin actions without MFA are rejected.
- Uploads survive a forced network drop and resume or retry.
- Migrations apply on self-hosted Docker.

### Blocked by
D-05, D-07, D-08, D-09, D-10, D-11, D-12, D-13, D-14, D-15, D-16, D-17, D-18, D-19, D-49. Anything undecided is built with its suggested default behind config.

### Needed from you
See "Env values for M3" in the session summary and `.env.example`: `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` (local scripts and function secrets only), plus `SUPABASE_PROJECT_REF`, `SUPABASE_DB_PASSWORD`, `SUPABASE_ACCESS_TOKEN` if not already given. Dashboard action: none beyond `supabase db push` / `supabase functions deploy` from the CLI. If the cloud dev project uses the default email sender, its rate limits apply; tell me whether to configure SMTP or test locally only (Inbucket).

---

## M4 — Jobs and bids
**Goal:** reviewed requests, a sanitised driver job board, private bids, and manual driver selection.

### Tasks
- [x] 4.1 `[CODE]` Migration: `allowed_transitions` (seeded), `shipment_status_history`, `app.transition_shipment()`; pgTAP test of the full (from, to) matrix.
- [x] 4.2 `[CODE]` Admin web: shipment queue + review screen (files, coords-missing flag, start review, admin note; corrections per D-21).
- [x] 4.3 `[CODE]` Migration: `job_posts` + eligibility function (D-22) + RLS. `admin_publish_job` RPC copies only sanitised fields.
- [x] 4.4 `[CODE]` Admin web: publish-job form (prefilled area-level fields, goods summary, required category, deadline per D-24).
- [x] 4.5 `[CODE]` Driver: job list + job detail screens.
- [x] 4.6 `[CODE]` Migration: `bids` + insert policy (approved driver, open job, before deadline, own approved vehicle with capacity) + column grants. Withdraw/revise RPC behind D-25. Tests.
- [x] 4.7 `[CODE]` Driver: bid form + "My bids" history.
- [x] 4.8 `[CODE]` Admin web: bid comparison (price, vehicle capacity, experience, availability) + `admin_select_driver` RPC → `assignments`, other bids `not_selected`, job `awarded`, status `driver_selected`.
- [x] 4.9 `[CODE]` In-app notifications table + list screen (driver: bid selected / not selected; customer: status changes). Payloads contain no personal data.
- [x] 4.10 `[CODE]` API security test suite for jobs and bids. Portability check.

### Done when
- **AT1:** a customer signed in through the API gets zero rows from `job_posts`, `bids` and `assignments`, and gets nothing from another customer's shipment.
- **AT2:** driver A cannot read driver B's bids on the same job. An unapproved driver (pending, rejected, suspended, or with expired documents per D-13) gets an RLS error on bid insert and sees no jobs. A driver cannot bid with someone else's vehicle, or after the deadline. `job_posts` contains no customer name, phone, coordinates or exact address (test checks columns).
- Invalid state transitions are rejected (pgTAP matrix). Every transition writes history + audit rows.

### Blocked by
D-21, D-22, D-23, D-24, D-25, D-26, D-27.

### Needed from you
Nothing new, unless D-27 adds staff accounts. Then tell me fake test staff names; never real people.

---

## M5 — Finance
**Goal:** operator quote, manual fee and advance, payment reference, payment verification, and payout records.

### Tasks
- [x] 5.1 `[CODE]` `src/lib/money.ts` (integer santim parsing/formatting, birr display, no floats) + unit tests.
- [x] 5.2 `[CODE]` Migration: `booking_finance` (generated total and balance, checks), `quotes`, `payment_accounts` (placeholder data, D-29), `payments`, `payouts` (unique per assignment + kind, idempotency keys) + RLS + pgTAP.
- [x] 5.3 `[CODE]` Admin web: quote screen. Enter fee and advance, preview total and balance, send quote (`admin_send_quote`).
- [x] 5.4 `[CODE]` Customer: quote view (total only per D-31, expiry per D-34) + accept (`customer_accept_quote`). Decline is behind D-35.
- [x] 5.5 `[CODE]` Customer: payment instructions (reference, accounts in their language) + payment submission form (method, transaction ref, amount, date, proof upload).
- [x] 5.6 `[CODE]` Admin web: payment verification queue + detail (claimed vs received, proof viewer, duplicate/under/over flags) + `admin_verify_payment` (idempotent).
- [x] 5.7 `[CODE]` Admin web: advance recording (`admin_record_advance`) + advance ledger view. Driver: view own agreed price and advance status.
- [x] 5.8 `[CODE]` API and pgTAP finance tests. Portability check.

### Done when
- **AT4:** submitting payment proof moves the booking only to `payment_review` and never to `paid`. A customer cannot call `admin_verify_payment` or update payment rows. A reused transaction reference is flagged.
- **AT6 (money):** fee < 0 and advance > driver price are rejected by the database. Floats never appear (unit tests on parsing edge cases such as `"0.1"+"0.2"`).
- Repeating `admin_verify_payment` or `admin_record_advance` with the same key changes nothing. A second advance for the same assignment is impossible.
- A customer never receives the driver price or fee (unless D-31 says so). A driver never receives the fee or customer total.
- Worked example from page 5 passes: driver price 10,000 + fee 1,500 = 11,500; advance 3,000 → balance 7,000.

### Blocked by
D-28, D-29, D-30, D-31, D-32, D-33, D-34, D-35, D-36, D-37.

### Needed from you
Fake payment account placeholders are fine for dev. No real bank details in the repo.

---

## M6 — Delivery
**Goal:** assignment details released, collection, goods documents, live tracking, delivery confirmation, final settlement, activity history.

### Tasks
- [x] 6.1 `[CODE]` `driver_assignment_details` RPC (exact locations, directions, signed goods-receipt URLs only after the release condition, D-39; never customer contact). Tests.
- [x] 6.2 `[CODE]` Driver: assignment detail + goods-document viewer + business contact.
- [x] 6.3 `[CODE]` RPCs + journey events: `driver_confirm_collection` (requires `advance_paid`), `driver_start_journey`. Driver buttons.
- [x] 6.4 `[CODE]` Migration: `location_updates` + insert/select RLS tied to status, `shipment_latest_location` RPC with `is_stale`, retention purge job (pg_cron, D-44). Tests.
- [x] 6.5 `[CODE]` Driver background tracking: EAS **development build** (not Expo Go), expo-location + TaskManager, permission prompts, offline queue with ordered upload, automatic stop on delivery or cancellation.
- [x] 6.6 `[CODE]` Customer tracking view: latest position, timestamp, stale badge, Realtime updates. Map display per D-17; until then, coordinates + "open in maps" link. Never simulated positions.
- [x] 6.7 `[CODE]` Delivery evidence upload + `driver_submit_delivery` + admin delivery review + `confirm_delivery` (per D-40).
- [x] 6.8 `[CODE]` `admin_record_settlement` (only after `delivered`, idempotent, unique) + admin payouts ledger screen + driver view of payouts.
- [x] 6.9 `[CODE]` Admin web: activity history (audit log viewer with filters).
- [x] 6.10 `[CODE]` End-to-end lifecycle API test (all 16 transitions, three roles). Portability check.
- [ ] 6.11 `[YOU]` Test tracking on one real Android and one real iPhone (dev build). Report battery and accuracy.

### Done when
- **AT2:** a driver gets no exact location for a job they are not assigned to, nor before the release condition. They never get customer name or phone.
- **AT3:** one request runs submitted → settled through the API with the correct reference, fee, advance and balance. A second settlement call does nothing or errors. Settlement before `delivered` is rejected.
- **AT4:** collection and journey start are rejected unless payment is verified and the advance is recorded.
- **AT5:** a customer cannot read another booking's locations. Positions older than the threshold are marked stale. After `delivered`, inserts are rejected and the customer read returns nothing.

### Blocked by
D-39, D-40, D-41 (tracking stop on cancellation), D-42, D-43, D-44, D-17 (map display), D-50 (map tiles).

### Needed from you
- `[YOU]` An Expo account (free) for EAS development builds: run `eas login`. Optionally an `EXPO_TOKEN` for CI.
- Physical Android and iPhone devices. iPhone dev builds need an Apple Developer account (paid) or a registered device.

---

## M7 — Languages and apps
**Goal:** complete translations, a polished responsive website, and Android and iPhone builds on the shared backend.

### Tasks
- [x] 7.1 `[CODE]` String audit: no hard-coded text, all keys in en. Server error codes mapped to i18n keys.
- [x] 7.2 `[CODE]` Machine-draft Afaan Oromo and Amharic, marked `needsReview`. Export a CSV for reviewers.
- [ ] 7.3 `[OWNER]` Fluent reviewers correct the CSV (D-48). `[CODE]` imports it and clears the markers.
- [x] 7.4 `[CODE]` Date, number and calendar formatting per D-47. Ethiopic font check on every screen.
- [x] 7.5 `[CODE]` Responsive pass on the Next.js website: customer and driver flows at phone, tablet and desktop widths. Admin desktop layout.
- [x] 7.5a `[CODE]` Customer and driver website screens required by page 2 of the brief, reusing the shared API helpers and validation from the app (moved here by D-58).
- [x] 7.6 `[CODE]` Poor-connectivity pass: offline banner, retry queue for actions, resumable uploads, session restore after app kill. Tests.
- [ ] 7.7 `[CODE]` Push notifications (if D-45 approved): `push_tokens`, `notify` Edge Function, generic payloads.
- [ ] 7.8 `[YOU]` Create business-owned Google Play and Apple Developer accounts. Confirm app identifiers (D-53, after D-02).
- [ ] 7.9 `[CODE]` EAS profiles (development, preview, production), app icons and names from config. Android internal-testing build. *(Profiles, names, placeholder icons and identifiers done 2026-11-28; the build waits for D-53 and your Expo account.)*
- [ ] 7.10 `[CODE]` iOS build to TestFlight.
- [x] 7.11 `[CODE]` Next.js standalone build + Dockerfile for an Ethiopian host (D-57); keep the Vercel demo working.
- [ ] 7.12 `[YOU]` Cross-device consistency test (same booking open on web, Android and iPhone).

### Done when
- **AT6:** every validation error is shown in en/om/am. The key-coverage test passes. Strings still marked `needsReview` are listed in the summary.
- **AT7:** the same booking shows the same status on web, Android and iPhone within seconds. Airplane-mode tests: uploads resume, queued tracking points arrive in order, and the session survives a restart.
- Installable Android build and TestFlight build, both pointing at the dev backend.

### Blocked by
D-02, D-45, D-47, D-48, D-50, D-53.

### Needed from you
Store accounts, `EXPO_TOKEN`, Apple team ID, Android keystore choice (EAS-managed recommended; credentials owned by the business).

---

## M8 — Test and launch
**Goal:** security, device and user acceptance testing, restore test, release documentation, supervised pilot on Ethiopian hosting.

### Tasks
- [x] 8.1 `[CODE]` Security review: every table and policy, every `security definer` function, grants, storage policies, Edge Function auth. Fix any findings.
- [ ] 8.2 `[YOU]`/`[OWNER]` Confirm D-00 hosting contract and written location evidence. Confirm D-01 legal review is complete.
- [x] 8.3 `[CODE]` Production deployment guide (`docs/DEPLOYMENT.md`): self-hosted Supabase compose, env vars (GoTrue, Storage, secrets), TLS, migrations, functions, web hosting.
- [ ] 8.4 `[YOU]` + `[CODE]` Deploy to the Ethiopian host. Email confirmation must be ON there (it is off on the dev project for testing, D-05). Apply migrations. Create the first admin with MFA.
- [x] 8.5 `[CODE]` Backups: pg_dump + WAL archiving + storage backup. **Restore test** onto a fresh server and run the API tests against the restored copy (AT8).
- [x] 8.6 `[CODE]` Monitoring and alerting, runbook (`docs/RUNBOOK.md`), credential register.
- [ ] 8.7 `[YOU]` Device matrix test (low-end Android, recent Android, iPhone; 3G throttled).
- [ ] 8.8 `[OWNER]` User acceptance test with staff, a few test customers and drivers (still fake data until legal sign-off).
- [x] 8.9 `[CODE]` Handover docs: API reference, role rules, admin guide, known limitations, translation files, test results.
- [ ] 8.10 `[OWNER]` Supervised pilot.

### Done when
- **AT1–AT7** pass against production-like hosting.
- **AT8:** restore drill succeeds, private URLs cannot be fetched without signing, and the permission audit is signed off.
- Hosting evidence and legal review are filed. All launch-gating decisions (D-00, D-01, D-10, D-19, D-41, D-42, D-50, D-51) are APPROVED.

### Blocked by
D-00, D-01, D-50, D-51, D-52, D-55.

### Needed from you
Production server access, domain and DNS, SMTP/SMS credentials (if chosen), production keys (stored on the server only).

## M9 — Redesign (your request, 2026-11-28)
**Goal:** a modern look for every role on the website and the app, based on your references (first green, then blue), with a proper splash screen, animations and app screenshots on the website. No behaviour or security changes.

### Tasks
- [x] 9.1 `[CODE]` App design foundation: palette, fonts (Poppins, Plus Jakarta Sans, Noto Sans Ethiopic), cards, icon tiles, stat cards, tab bar, animated splash.
- [x] 9.2 `[CODE]` App screens for every role in the new design (welcome, sign-in/up, customer home, request form, booking detail, support, account, driver status, jobs, bids, deliveries, documents).
- [x] 9.3 `[CODE]` Switch to the blue theme from your second reference: rounded header blocks, blue icons, Jobs as the drivers' first tab, milestone tracker on bookings.
- [x] 9.4 `[CODE]` Website redesign for every role (landing with app screenshots, customer, driver and staff dashboards, staff analytics, settings and staff pages). Built on branch `redesign-web`; to merge after review.
- [ ] 9.5 `[YOU]` Look at the app on your phone and the website, and approve the redesign.

### Done when
- Every screen for every role uses the new design in light and dark mode, in en/om/am.
- Typecheck, lint, translation checks and all tests pass; CI and the portability check are green after the merge.
