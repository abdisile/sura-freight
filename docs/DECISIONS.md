# Decisions register

Source of truth: [Freight_Ethiopia_Developer_Brief.pdf](Freight_Ethiopia_Developer_Brief.pdf) (v1.0, 7 October 2026).

The brief uses three labels. **Confirmed** means the owner asked for it and it is not listed here. **Recommended** means a proposed safeguard that still needs approval. **Open decision** means nothing has been agreed. This file lists every Recommended and Open item, the "Decisions still required from Sura" table (page 8), and a few decisions the chosen tech stack adds.

**Rule:** no policy gets invented in code. If work depends on an open decision, it is built behind a server-side setting in the `app_settings` table (key shown as `config:`) or a clearly marked `PLACEHOLDER(D-xx)` comment, and the setting's default is the "Suggested default" below until someone decides otherwise.

**Status values:** `OPEN` (not decided) · `DEFAULT-IN-USE` (still open, but development uses the suggested default behind config) · `APPROVED` (decided; write the answer and date) · `REJECTED`.

**Who decides:** Owner = Sura Soboka. You = project lead / developer contact. Legal = Ethiopian legal or regulatory adviser.

---

## Summary table

| ID | Decision | Decided by | Blocks | Status |
|---|---|---|---|---|
| D-00 | Production hosting in Ethiopia | Owner + You | M8 launch gate (plan in M2) | OPEN (demo: Supabase cloud + Vercel, fake data) |
| D-01 | Legal and regulatory review before real data | Owner + Legal | M8 launch gate | OPEN |
| D-02 | Brand, name, domain, launch scope | Owner | M7 (store listings), M8 | OPEN |
| D-03 | Website approach: Expo web vs Next.js | You | M2 | APPROVED 2026-11-10: Next.js |
| D-04 | Admin on web only, or also in the app | Owner | M3 | DEFAULT-IN-USE (web only) |
| D-05 | Login method | Owner + You | M3 | APPROVED 2026-11-10 (see entry) |
| D-05a | Phone number verification by SMS | Owner + You | M8 | OPEN |
| D-06 | Organisations with multiple users | Owner | M3 | OPEN |
| D-07 | Customer registration fields | Owner | M3 | OPEN |
| D-08 | Extra shipment fields (Recommended) | Owner | M3 | OPEN |
| D-09 | Extra driver fields (Recommended) | Owner | M3 | OPEN |
| D-10 | Health certificate: purpose, access, legality | Owner + Legal | M3 | APPROVED 2026-11-10: collect it |
| D-11 | Restricted, audited access to identity and health documents (Recommended) | Owner | M3 | OPEN |
| D-12 | File types, size limits, malware scanning | You | M3 | OPEN |
| D-13 | Document expiry policy | Owner | M3 | OPEN |
| D-14 | Vehicles per driver account | Owner | M3 | OPEN |
| D-15 | Driver approval checks | Owner | M3 | OPEN |
| D-16 | Units for weight, dimensions, mileage | Owner | M3 | OPEN |
| D-17 | Map provider and location capture | Owner + You | M3 | APPROVED 2026-11-14: as suggested (tile provider follows D-50) |
| D-18 | Collection window rules | Owner | M3 | OPEN |
| D-19 | Permitted and restricted cargo; handling, loading, insurance | Owner + Legal | M3 (fields), M8 (launch) | OPEN |
| D-20 | Cargo documents required at checkpoints | Owner + Legal | M6, M8 | OPEN |
| D-21 | "Changes requested" state for corrections (my proposal) | Owner | M4 | OPEN |
| D-22 | Vehicle and capacity matching rules | Owner | M4 | OPEN |
| D-23 | Bids include vehicle and availability (Recommended) | Owner | M4 | OPEN |
| D-24 | Bid deadline and bid validity | Owner | M4 | OPEN |
| D-25 | Can a driver withdraw or revise a bid? | Owner | M4 | OPEN |
| D-26 | Goods photos visible to bidding drivers? | Owner | M4 | OPEN |
| D-27 | Staff roles and permissions | Owner | M4 (M3 for document reviewers) | OPEN |
| D-28 | Booking and payment reference format | Owner | M5 (placeholder from M3) | OPEN |
| D-29 | Payment providers and business account details | Owner | M5 | OPEN |
| D-30 | Customer payment submission fields (Recommended) | Owner | M5 | OPEN |
| D-31 | Fee breakdown shown to customer? | Owner | M5 | OPEN |
| D-32 | Currency rounding and santim | Owner | M5 | OPEN |
| D-33 | Under- and overpayment handling | Owner | M5 | OPEN |
| D-34 | Quote expiry | Owner | M5 | OPEN |
| D-35 | Quote rejection policy | Owner | M5 | OPEN |
| D-36 | Taxes and invoicing | Owner + Legal | M5, M8 | OPEN |
| D-37 | Driver payout methods and account details | Owner + Legal | M5 | OPEN |
| D-38 | Who owns the business accounts | Owner | M5 | OPEN |
| D-39 | When exact details and receipts go to the driver (Recommended) | Owner | M6 | APPROVED 2026-11-10: as suggested |
| D-40 | Delivery proof and who confirms receipt | Owner | M6 | OPEN |
| D-41 | Cancellations and refunds | Owner + Legal | M6, M8 | OPEN |
| D-42 | Disputes, failed delivery, damage or loss | Owner + Legal | M6, M8 | OPEN |
| D-43 | Selected driver becomes unavailable | Owner | M6 | OPEN |
| D-44 | Tracking frequency, battery, retention, offline retry | Owner | M6 | OPEN |
| D-45 | Notification channels (push, SMS, email) | Owner + You | M4 (in-app), M7 (push) | OPEN |
| D-46 | Support contact channel and process | Owner | M3 (screen), M8 | OPEN |
| D-47 | Default language, calendar, date and number formats | Owner | M7 (setting exists from M2) | OPEN |
| D-48 | Translation reviewers | Owner | M7 | OPEN |
| D-49 | Staff MFA and security baseline (Recommended) | You | M3 | OPEN |
| D-50 | Third-party services that send data abroad | Owner + Legal | M6, M7, M8 | OPEN |
| D-51 | Retention, deletion, access/correction, privacy notice, incident response | Owner + Legal | M8 | OPEN |
| D-52 | Backups, monitoring, recovery, credential ownership | Owner + You | M2 (plan), M8 | OPEN |
| D-53 | App release order, store accounts, app identifiers | Owner | M7 | OPEN |
| D-54 | Repository ownership, licence, costs and quote | Owner + You | M1 | OPEN |
| D-55 | Launch regions, volume, budget, launch date | Owner | M8 | OPEN |
| D-56 | Automatic payment integration (later) | Owner | Post-launch | OPEN |
| D-57 | Production hosting for the Next.js website | Owner + You | M8 | OPEN |
| D-58 | Order of building: apps before customer/driver website screens | You | M3–M7 | APPROVED 2026-11-12 |
| D-59 | Is a goods receipt required for every shipment request? | Owner | M3 | APPROVED 2026-11-14: no, optional |
| D-60 | After staff send a delivery back, must the driver add new photos? | Owner | M8 | OPEN |
| D-61 | A driver suspended during an active job: may they finish it? | Owner | M8 | OPEN |
| D-62 | Who may change security settings (MFA, release point, upload scanning)? | Owner | M8 | OPEN |
| D-63 | How much data may be lost in a disaster (recovery point)? | Owner | M8 | OPEN |

---

## Infrastructure and legal launch gates

### D-00 Production hosting in Ethiopia (launch gate)
- **Source:** Page 1 (Confirmed: "verified Ethiopian hosting"), page 6 "Data storage: owner requirement and launch gate", page 8 "Infrastructure".
- **Question:** Where will production run? Options: **(a)** self-hosted Supabase (Docker) on Ethiopian infrastructure, either colocation or a local cloud/VPS provider; **(b)** another arrangement the owner approves in writing.
- **Current position:** **Supabase cloud is used for development only, with fake seed data only.** It is not in Ethiopia and must never hold real customer or driver records.
- **Decided 2026-11-10 (demo only):** the website demo is hosted on **Vercel**, also with fake data only. Vercel is outside Ethiopia, so it cannot host production while real data flows through it (D-57). Production hosting is still open.
- **Why it matters:** The owner requires it. It also limits the design: nothing may depend on cloud-only Supabase features (see ARCHITECTURE.md, "Portability"). Written evidence is required for where primary servers, replicas, backups **and logs** physically sit, plus a review of staff and subcontractor access.
- **Blocks:** M8 go-live and any real personal data. The plan is agreed in M2; a portability spike (running migrations on self-hosted Supabase) runs in M2.
- **Suggested default:** Option (a). Shortlist Ethiopian data-centre or cloud providers and ask each for written data-location evidence. These are candidates to verify, not endorsements: Ethio Telecom cloud/data centre, Raxio Ethiopia (Addis Ababa), Wingu Africa (Addis Ababa). Run self-hosted Supabase with Docker Compose, keep backups on a second Ethiopian site, and keep everything off-shore out of the data path.
- **Meanwhile:** All schema, policies and functions live in migrations. Every milestone checks that migrations also apply to a local self-hosted Supabase Docker stack.

### D-01 Legal and regulatory review before real data (launch gate)
- **Source:** Page 6.
- **Question:** Before any real personal data is collected, has an Ethiopian adviser reviewed business registration requirements, lawful collection, sensitive health data, retention, overseas transfers, and **administration from the UK**?
- **Why it matters:** Hosting locally does not resolve every issue. In particular, admin staff working from the UK may count as an overseas transfer or access.
- **Blocks:** M8 pilot. It may also change D-10, D-37, D-41, D-42, D-50 and D-51.
- **Suggested default:** Engage an adviser during M1 or M2 so their answers arrive before M8.
- **Meanwhile:** Fake data only, in every environment.

---

## Scope, brand and platforms

### D-02 Brand, name, domain, launch scope
- **Source:** Page 1 ("Working name only"), page 8 "Brand and launch scope".
- **Why it matters:** App identifiers (D-53), store listings, domain, email sender and translated brand strings all depend on it.
- **Blocks:** M7 store builds, M8.
- **Suggested default:** Keep "Freight Ethiopia" as a placeholder. Keep the brand name in one i18n key and one config constant.
- **Visual identity (by you, revised 2026-11-12):** palette navy `#14213D`, cream `#F4EDE0`, coral `#FF6B5B` on website and app (replaces the navy/white/hot-pink palette of 2026-11-11). Landing hero: coral light rising from the bottom centre through fine vertical lines, headline bottom-left. Fonts: Bricolage Grotesque (headlines), Fraunces italic (accents), Plus Jakarta Sans (body), Noto Ethiopic for Amharic. Coral buttons use navy text for contrast. The name, logo and domain are still open.
- **Visual identity revised again (by you, 2026-11-28):** a modern green look from the reference you sent: Ethiopian green as the brand, sun yellow as the accent, red only for problems; Poppins headings with Plus Jakarta Sans body and Noto Sans Ethiopic; curved green headers, rounded cards, icon tiles, stat cards, animations. Full spec in `docs/DESIGN.md`. It replaces the navy/cream/coral palette above. The name, logo and domain are still open.
- **Visual identity changed to blue (by you, later on 2026-11-28):** a blue logistics look from your second reference: blue as the brand (`#1F5BF0`), amber as the accent, green only for "done", red only for problems; the same fonts and animations; blue header blocks with large rounded bottom corners. It replaces the green look in the line above. White pages, light mode only. Drivers' first tab is Home (it was Status): before approval it shows the registration steps; once approved, a small "Approved driver" badge plus the current job, new jobs and stats. Full spec in `docs/DESIGN.md`. The name, logo and domain are still open.
- **New placeholder logo (by you, 2026-11-29):** "Route F", the letter F drawn as a route from a start ring to an amber arrow, on a blue-to-aqua tile. It's used for the app icon, the splash, in the app and on the website (`docs/DESIGN.md`). The name and final logo are still open; when they're chosen, replace `apps/mobile/assets/brand/*.svg` and the website mark.
- **Placeholder app icon (M7.9, 2026-11-28):** the website's coral truck mark (`apps/mobile/assets/brand/mark.svg`, `PLACEHOLDER(D-02)`) replaces the Expo template icons, splash mark and favicon until a logo is chosen.

### D-03 Website approach: Expo web (same codebase) vs separate Next.js app
- **Source:** Your instruction. Page 2 recommends one secured backend for web and apps.
- **APPROVED 2026-11-10: separate Next.js app** (`apps/web`) for the website (customer, driver and admin). Expo (`apps/mobile`) is used for the Android and iPhone apps only.
- **Consequences:**
  - The repo is an npm-workspaces monorepo. Translations, constants, validation schemas and generated database types live in `packages/shared`, so web and apps cannot drift.
  - The website uses the anon key with the user's session (`@supabase/ssr`). Next.js server code **never** uses the service role key; security stays in RLS and RPCs.
  - Vercel hosts the demo (D-00). For production, Next.js builds as a standalone Node server (`output: "standalone"`) that can run in Docker on Ethiopian hosting (D-57). No Vercel-only features (Edge Config, KV, Blob, Vercel analytics).
- *Original recommendation was Expo web from one codebase; kept here for the record.*

### D-04 Admin on web only, or also in a restricted app area?
- **Source:** Page 2 "Website and app relationship", page 8 "Apps: administration access".
- **Why it matters:** Admin in the app adds a store-review surface, MFA on mobile, and finance controls on lost devices.
- **Blocks:** M3 (navigation guards).
- **Suggested default:** **Web only.** The `(admin)` route group is not reachable on native builds. The server enforces the admin role anyway.
- **Meanwhile:** `config: admin.native_enabled = false` (client routing only; security stays server-side).

### D-54 Repository ownership, licence, cost quote
- **Source:** Page 7 milestone 1 ("quote web/mobile costs separately"), page 8 "Required handover deliverables".
- **Question:** Which business-owned GitHub/GitLab account holds the repo? What licence terms apply? Agree a written milestone quote split into prototype, production website, backend, Android, iPhone, recurring hosting and provider costs.
- **Blocks:** M1 sign-off.
- **Suggested default:** A private repo under a business-owned organisation account, with the developer as collaborator.

### D-55 Launch regions, expected volume, budget, launch date
- **Source:** Page 8.
- **Why it matters:** These set server sizing (D-00), SMS/push costs, and which regions appear in the "familiar regions" list.
- **Blocks:** M8 sizing. M3 needs a region list; use the list of Ethiopian regional states and chartered cities as an editable lookup table.

---

## Accounts and registration (M3)

### D-05 Login method
- **Source:** Page 8 "Customer access".
- **APPROVED 2026-11-10:** sign-up asks for **email, phone and password** (customers and drivers). Sign-in accepts **email + password** or **phone + password**.
- **How it is built (M3):**
  - Email + password uses Supabase Auth directly.
  - Phone numbers are normalised to E.164 (`+2519…`) and are unique across accounts (database constraint).
  - Phone + password goes through an Edge Function `phone-sign-in`. It looks up the account for that phone server-side, signs in with the password, and returns the session. It never reveals whether a phone or email exists: unknown phone and wrong password give the same error. Attempts are rate-limited.
  - This avoids needing an SMS provider (which would send data abroad, D-50) and works on self-hosted Supabase.
- **Limitation:** the phone number is **not verified** by SMS, so someone could register another person's number. See D-05a.
- **Built 2026-11-12 (M3.1a):** `supabase/functions/phone-sign-in`. Failed attempts are limited to 5 per phone number and 20 per network address per 15 minutes (`app_settings`, adjustable). Admin accounts cannot sign in by phone.
- **To check before launch (M8):** the per-address limit trusts the first `X-Forwarded-For` value. On Supabase cloud and behind our own proxy this must be the real caller's address, otherwise an attacker could vary it. The per-phone limit does not depend on it. Also confirm that Supabase Auth's own per-address sign-in limit sees the caller's address, not the function's (load test).

- **Development setting (your choice, 2026-11-14):** email confirmation is **off** on the dev project, so sign-ups log straight in. **It must be on in production** (checked at M8; the self-hosted overlay keeps Supabase's default `ENABLE_EMAIL_AUTOCONFIRM=false`). The confirmation page `/<lang>/auth/confirmed` is ready for when it is on.

### D-05a Phone number verification by SMS
- **Question:** Must phone numbers be verified with an SMS code before launch?
- **Why it matters:** Without it, a wrong or someone else's phone number can be registered, and support staff may call the wrong person.
- **Suggested default:** Not in the demo. Before launch, either verify by SMS through an Ethiopian SMS gateway, or have staff confirm drivers' phones by call during approval (D-15 checklist already includes `phone_verified_by_call`).

### D-06 Organisations with multiple users
- **Source:** Page 8 "Customer access".
- **Suggested default:** One user per customer account at launch. The schema leaves room for an `organisations` table later; nothing is built now.

### D-07 Customer registration fields
- **Source:** Page 8.
- **Suggested default:** Full name, phone, preferred language, optional business name. No national ID (page 3 warns against sensitive records without a purpose).

### D-08 Extra shipment fields (Recommended)
- **Source:** Page 3: preferred collection date/time, customer account contact, cargo category, handling notes, confirmation that the customer is entitled to arrange transport.
- **Suggested default:** Include all of them. Contact comes from the account, not a free field shown to drivers.

### D-09 Extra driver fields (Recommended)
- **Source:** Page 3: full name, licence number and expiry, certificate expiry, emergency contact name/relationship/phone, cargo-space dimensions, mileage unit.
- **Suggested default:** Include all of them. Do **not** add national ID or bank details (but see D-37).

### D-10 Health certificate: purpose, access, legality
- **Source:** Page 3 ("Collection purpose and access restrictions require local review"), page 6.
- **Why it matters:** Health data is sensitive personal data. Collecting it without a lawful basis is a legal risk.
- **Blocks:** M3 driver documents (only the health-certificate document type).
- **APPROVED 2026-11-10:** the health certificate is collected. It stays in the most restricted access tier (D-11 default). Retention period and lawful-basis wording are still covered by the legal review (D-01, D-51).
- **Config:** `driver_docs.health_certificate_required = true`.

### D-11 Restricted, audited access to identity and health documents (Recommended)
- **Source:** Page 2.
- **Suggested default:** Approve it. Only staff with the `verify_documents` permission can get a signed URL. Each URL is issued by an Edge Function that writes a `document_access_log` row.

### D-12 File types, size limits, malware scanning
- **Source:** Page 3.
- **Suggested default:** Images (JPEG, PNG, HEIC converted to JPEG on device, WebP) and PDF; 10 MB per file; at most 8 goods photos per shipment. Malware scanning: a self-hosted ClamAV service called after upload, with files held in a "pending scan" state until clean. ClamAV is needed in production; dev may skip it.
- **Meanwhile:** `config: uploads.max_bytes`, `uploads.allowed_mime`. Bucket limits are set in migrations. `config: uploads.scan_required = false` in dev.

### D-13 Document expiry policy
- **Source:** Page 3.
- **Question:** What happens when a licence or health certificate expires: block bidding, warn, or ask an admin to re-review?
- **Suggested default:** Warn 30 days before expiry. On expiry, the driver cannot bid until a new document is approved.
- **Meanwhile:** `config: driver_docs.expiry_warning_days = 30`, `driver_docs.block_bidding_on_expiry = true`.

### D-14 Vehicles per driver account
- **Source:** Page 8 "Vehicle/driver rules".
- **Suggested default:** The schema supports many; config limits it to 1 at launch.
- **Meanwhile:** `config: vehicles.max_per_driver = 1`.

### D-15 Driver approval checks
- **Source:** Page 8.
- **Question:** What does staff check before approving a driver (licence valid, health certificate, plate, phone call, vehicle inspection)?
- **Suggested default:** An admin checklist (each item ticked and stored with the approval), with the items kept in config.
- **Meanwhile:** `config: driver_approval.checklist = ["licence_valid","licence_matches_name","vehicle_details_plausible","phone_verified_by_call"]`.
- **Meanwhile (M3.8):** required driver documents are the driving licence (always), the health certificate (`driver_docs.health_certificate_required`, D-10) and the vehicle registration (`config: driver_docs.vehicle_registration_required = true`, PLACEHOLDER(D-15)). Submitting for review needs each one uploaded, not rejected and not expired.

### D-16 Units for weight, dimensions, mileage
- **Source:** Page 3 ("support kg/tonnes and defined dimension units").
- **Suggested default:** The user may enter kg or tonnes; the database stores **kilograms** (numeric, 2 dp). Dimensions are entered and stored in **centimetres** (UI also shows metres). Odometer stored as an integer with a unit (km/mi), defaulting to km.

### D-17 Map provider and location capture
- **Source:** Page 3 ("Google Maps links or map pins", "do not assume a URL automatically gives usable coordinates"), page 6.
- **Why it matters:** Google Maps (and most tile providers) send user locations abroad (D-50). A map pin picker needs a tile provider; tracking display needs one too.
- **Suggested default:** Store both the pasted maps link and explicit latitude/longitude. Coordinates come from (1) the device "use my location" button (expo-location, no external service), (2) a pin picker, or (3) manual entry. Links are parsed only for an obvious `@lat,lng`/`q=lat,lng` pattern and are otherwise flagged "coordinates missing" for admin review. Choose the tile provider after D-50; options include self-hosted OpenStreetMap tiles in Ethiopia.
- **APPROVED 2026-11-14:** as suggested. Places are captured with the maps link, "use my location" and typed coordinates; links give coordinates only when they plainly contain them, otherwise "coordinates missing" for staff. The map pin picker and any map display wait for the tile provider, which is chosen under D-50 (preferably self-hosted OpenStreetMap tiles in Ethiopia, so locations do not leave the country). Until then the pin picker stays `PLACEHOLDER(D-17)`.

### D-18 Collection window rules
- **Source:** Page 3.
- **Suggested default:** Customers pick a preferred date plus a morning, afternoon or full-day window, at least 24 hours ahead. No guarantee is implied.
- **Meanwhile:** `config: shipments.min_lead_hours = 24`.

### D-19 Permitted and restricted cargo; handling, loading, insurance
- **Source:** Page 3, page 8 "Cargo rules".
- **Suggested default:** A `cargo_categories` lookup table with an `allowed` flag that admins can edit. Customers tick an entitlement confirmation. Insurance, loading and unloading responsibilities appear in terms text once the owner provides it.
- **Meanwhile:** Seed placeholder categories marked `PLACEHOLDER(D-19)`.

### D-20 Cargo documents required at checkpoints
- **Source:** Page 3 ("A receipt upload is not a guarantee that authorities will accept it").
- **Suggested default:** One goods receipt required, extra documents optional. Show a disclaimer string on the upload screen.

---

## Jobs and bids (M4)

### D-21 "Changes requested" state (my proposal, not in the brief's list)
- **Source:** Page 4 step 2 ("requests corrections if needed"). The recommended state list has no state for this.
- **Suggested default:** Add `changes_requested` between `under_review` and `submitted`, with the admin's reason shown to the customer.
- **Meanwhile:** Not built until approved. Without it, an admin can only add a note while the shipment stays `under_review`.

### D-22 Vehicle and capacity matching rules
- **Source:** Page 3 ("Prevent an unsuitable vehicle assignment"), page 8.
- **Suggested default:** A job is visible to an approved driver who has at least one approved vehicle in the job's required category (or any category if none is set) with `capacity_kg >= job weight`. The same check applies when bidding and when an admin selects a driver.
- **Meanwhile:** `config: matching.mode = "category_and_capacity"`.

- **Built (M4) with the suggested default, awaiting approval:** `matching.mode = "category_and_capacity"` in job visibility, bid insert and driver selection.
### D-23 Bids include vehicle and availability (Recommended)
- **Source:** Page 4 step 4.
- **Suggested default:** Approve. A bid stores the vehicle and the earliest available date/time.

- **Built (M4) as recommended, awaiting approval:** a bid stores the vehicle and the earliest available date.
### D-24 Bid deadline and bid validity
- **Source:** Page 5, page 8 "Operations".
- **Suggested default:** The admin sets a deadline per job, prefilled with 24 hours. A bid stays valid until the job is awarded or closed.
- **Meanwhile:** `config: bids.default_deadline_hours = 24`.

- **Built (M4) with the suggested default, awaiting approval:** staff set the deadline per job (prefilled 24 h, at least 10 min ahead); bids stay valid until the job is awarded.
### D-25 Can a driver withdraw or revise a bid?
- **Source:** Page 5.
- **Suggested default:** Before the deadline, a driver may withdraw, and may revise by withdrawing and re-bidding. Every version is kept for audit. Nothing can change after the deadline.
- **Meanwhile:** `config: bids.allow_withdraw = false`, `bids.allow_revise = false` until decided. That is the safer default: no changes at all.

- **Built (M4) switched off:** `driver_withdraw_bid` exists but refuses while `bids.allow_withdraw = false`.
### D-26 Goods photos visible to bidding drivers?
- **Source:** Not stated. Page 2 says to show only what is needed for a bid.
- **Suggested default:** Hidden. The admin writes a sanitised goods summary. Optionally, admins can copy selected photos to the job after checking that no identifying details are visible.
- **Meanwhile:** `config: jobs.allow_photos = false`.

- **Built (M4) as suggested:** drivers never see photos; staff write the goods summary.
### D-27 Staff roles and permissions
- **Source:** Page 8 "Operations: staff roles", page 6 ("least-privilege roles").
- **Suggested default:** One `admin` role plus permission flags: `review_shipments`, `manage_jobs`, `verify_documents` (identity and health documents), `verify_payments`, `record_payouts`, `manage_staff`, `manage_settings`. The first admin gets all of them.

---

## Finance (M5)

### D-28 Booking and payment reference format
- **Source:** Page 5 ("The exact numbering pattern is open").
- **Suggested default:** `FE-YYMM-NNNNN` plus a check character (e.g. `FE-2611-00042-K`). The check character catches typing errors in bank and mobile-money transfer notes. The reference never contains customer data.
- **Meanwhile:** `config: reference.prefix = "FE"`. The generator is a single SQL function so the format can change.

### D-29 Payment providers and business account details
- **Source:** Page 1 (bank transfer + mobile money confirmed), page 5 ("Providers and account details are not yet chosen").
- **Suggested default:** Admins manage a `payment_accounts` table (method, provider name, account name, number, instructions per language). Dev uses fake accounts marked `PLACEHOLDER(D-29)`.

- **Built (M5) with placeholders:** `payment_accounts` holds two FAKE accounts ("Example Bank (placeholder)", "Example Mobile Money (placeholder)") with instructions in en/om/am. Staff with `manage_settings` can edit them; real details are added only on the production project.
### D-30 Customer payment submission fields (Recommended)
- **Source:** Page 5: method, transaction number, amount, date, proof.
- **Suggested default:** Approve all of them, with proof required.

- **Built (M5) as recommended, awaiting approval:** method, account paid to, transaction reference, amount, date paid, and a required proof.
### D-31 Fee breakdown shown to customer?
- **Source:** Page 5 ("Confirm whether fee breakdown is shown").
- **Suggested default:** Customers see the total only. Drivers see only their agreed driver price.
- **Meanwhile:** `config: finance.show_fee_breakdown = false`. The customer-facing quote stores the total; the breakdown is in an admin-only table.

- **Built (M5) as suggested:** customers see the total only; drivers their price, advance and balance only.
### D-32 Currency rounding and santim
- **Source:** Page 5 ("Define rounding").
- **Suggested default:** All amounts are stored as integer **santim** (1 birr = 100 santim). Admin inputs accept at most 2 decimals and are never rounded silently. Totals are pure integer addition, so no rounding is needed. Optional config to force whole-birr amounts.
- **Meanwhile:** `config: finance.whole_birr_only = false`.

- **Built (M5) as suggested:** integer santim everywhere; `finance.whole_birr_only` is enforced by `admin_send_quote` when switched on.
### D-33 Under- and overpayment handling
- **Source:** Page 5 ("Flag ... under/overpayments").
- **Suggested default:** The verifier enters the amount actually received. Underpayment flags the payment and keeps the booking in `payment_review`. Overpayment is accepted and flagged for a manual refund decision (D-41).

- **Built (M5) as suggested, awaiting approval:** underpaid stays in review (flagged); overpaid is verified and flagged for a refund decision.
### D-34 Quote expiry
- **Source:** Pages 5 and 8.
- **Suggested default:** 48 hours, after which the admin re-quotes.
- **Meanwhile:** `config: quotes.expiry_hours = null` (no expiry) until decided.

- **Built (M5):** `quotes.expiry_hours` is honoured when set; it is null (no expiry) until decided.
### D-35 Quote rejection policy
- **Source:** Page 4 ("Track quote rejection ... after the owner approves").
- **Suggested default:** A customer may decline with a reason. The booking returns to the admin, who can re-quote, reselect or cancel.
- **Meanwhile:** No reject button until approved. The customer contacts support (D-46).

- **Built (M5) without a decline button,** as stated; customers contact support.
### D-36 Taxes and invoicing
- **Source:** Page 5.
- **Suggested default:** Out of scope for the pilot unless Legal says otherwise. The schema has nullable `tax_santim` on finance rows (no logic yet).

### D-37 Driver payout methods and account details
- **Source:** Page 5 ("payout methods"). This conflicts with page 3 ("do not add ... bank details ... without an agreed purpose").
- **Why it matters:** To pay drivers, staff need a destination. Storing it in the system creates a sensitive record.
- **Suggested default:** At launch, don't store driver bank details. Staff pay using details held in the business's own banking or mobile-money tools, and record method + external reference in the payout ledger. Revisit after Legal review.

- **Built (M5) as suggested:** no driver bank details stored; staff record method (bank transfer, mobile money, cash; "none" for a zero advance) and an optional external reference.
### D-38 Who owns the business accounts
- **Source:** Page 5 ("account ownership").
- **Suggested default:** Owner decision only. It affects nothing in the code.

### D-56 Automatic payment integration
- **Source:** Page 5 ("later option ... do not assume it is already available").
- **Suggested default:** Not in scope. Verification stays manual.

---

## Delivery, tracking and disputes (M6)

### D-39 When exact details and receipts go to the driver (Recommended)
- **Source:** Page 2.
- **APPROVED 2026-11-10:** exact pickup/delivery locations, directions and the goods receipt go **only to the selected driver**, **after payment is verified**. Customer name and phone are never released (contact goes through the business).
- **Config:** `release.driver_details_after = "paid"`.

### D-40 Delivery proof and who confirms receipt
- **Source:** Page 4 step 12 ("Recommended: customer/operator confirms receipt"), page 8 "Delivery proof".
- **Options:** photo, recipient name, signature, one-time code given to the recipient.
- **Suggested default:** The driver uploads at least one delivery photo and the recipient's name. An operator confirms. Optionally, a 6-digit code the customer gives the recipient.
- **Meanwhile:** `config: delivery.confirmed_by = "operator"`, `delivery.require_code = false`.

- **Built (M6) with the suggested default, awaiting approval:** at least one delivery photo and the recipient's name; an operator confirms or sends it back with a reason. Customers do not see the photos. The 6-digit code (`delivery.require_code`) is not built.
### D-41 Cancellations and refunds
- **Source:** Pages 4, 5 and 8.
- **Suggested default:** Admins only can cancel, with a reason. Refunds are recorded manually in a refund ledger. Tracking stops on cancellation.
- **Meanwhile:** The `cancelled` state is **not built** until approved. This is the most urgent of the "after approval" states, since tracking must stop on it.

- **Still not built (M6).** Until it is, tracking stops at delivery submission only; a booking cannot yet be cancelled. Needed before launch.
### D-42 Disputes, failed delivery, damage or loss
- **Source:** Pages 4, 5 and 8.
- **Suggested default:** The admin flags a booking as `disputed` (a flag, not a state), which freezes settlement until resolved, with notes.
- **Meanwhile:** Not built. Settlement can only follow confirmed delivery anyway.

### D-43 Selected driver becomes unavailable
- **Source:** Pages 5 and 8 ("driver replacement").
- **Suggested default:** Before collection, the admin can unassign and select another bid or republish. Any advance already paid is recorded as owed back by the driver.
- **Meanwhile:** Not built. Recorded as a known limitation.

### D-44 Tracking frequency, battery, retention, offline retry
- **Source:** Page 6, page 8 "Operations: tracking settings".
- **Suggested default:** Send a position every 60 s while moving, at most every 5 minutes when stationary. Mark positions stale after 10 minutes. Queue positions offline and upload them in order. Keep positions for 90 days after settlement, then delete them (needs Legal confirmation).
- **Meanwhile:** `config: tracking.interval_s = 60`, `tracking.stale_after_s = 600`, `tracking.retention_days = null` (keep until decided, flagged).

- **Built (M6) with the suggested defaults, awaiting approval:** position every `tracking.interval_s` (60 s) or 30 m, stale after `tracking.stale_after_s` (10 min), offline queue uploaded in order. A nightly job (pg_cron) deletes positions `tracking.retention_days` after settlement; the setting is null, so nothing is deleted until Legal confirms a period.
### D-45 Notification channels
- **Source:** Page 8 "Operations: notifications", page 6.
- **Suggested default:** In-app notifications (stored in our database) from M4. Push from M7, through Expo Push → FCM/APNs, which are abroad (D-50), with payloads holding no personal data. SMS only after D-50.

### D-46 Support contact channel and process
- **Source:** Page 8 "Support", page 2.
- **Suggested default:** A support screen showing the business phone and hours from config, plus an in-app "contact the business" form saved to a `support_requests` table that admins read.
- **Meanwhile:** Contact details are `PLACEHOLDER(D-46)`.

---

## Languages (M7)

### D-47 Default language, calendar, date and number formats
- **Source:** Page 6.
- **Why it matters:** Ethiopia uses the Ethiopian calendar and a different clock convention. Showing Gregorian dates to Amharic users may confuse them; showing Ethiopian dates to staff in the UK may confuse them.
- **Suggested default:** Default language = device language if it is one of en/om/am, otherwise Amharic (owner to confirm). Gregorian dates in ISO-like format with the month name translated. Optionally show the Ethiopian calendar date alongside. Western digits everywhere. Store all times in UTC; display in Africa/Addis_Ababa.
- **Meanwhile:** `config: i18n.fallback_language = "en"` in dev.

### D-48 Translation reviewers
- **Source:** Page 6 ("Have fluent speakers review translations").
- **Suggested default:** The owner names one reviewer each for Afaan Oromo and Amharic. Machine-translated strings carry a `needsReview` marker until signed off.

---

## Security, privacy and operations

### D-49 Staff MFA and security baseline (Recommended)
- **Source:** Page 6: encryption in transit and at rest, restricted downloads, staff MFA, least privilege, audit logs.
- **Suggested default:** Approve all of them. Admin sessions must be at MFA level `aal2` (TOTP, supported by self-hosted Supabase Auth) for any admin RPC or policy.
- **Meanwhile:** `config: admin.require_mfa = true`. Dev seed admins enrol TOTP.
- **Temporarily off on the dev project (your request, 2026-12-03):** `admin.require_mfa = false` so testers can use the staff area with the email and password only. The change is in the audit log. The website skips the code step only while this is off (`admin_mfa_required()`), and the database applies the same rule; it fails closed. Production starts with `true` from the migrations. **Turn it back on before any real use (launch gate).** To turn it on here: the Settings page in the staff area (group D-49), or the coordinator's maintenance script.

### D-50 Third-party services that send data abroad
- **Source:** Page 6, page 8 "Infrastructure". Full list in ARCHITECTURE.md §9.
- **Suggested default:** Use none in production until each is reviewed. Prefer self-hosted options. Never put precise locations or documents in any third-party payload.

### D-51 Retention, deletion, access/correction, consent/privacy notice, incident response
- **Source:** Page 6.
- **Suggested default:** Drafted with Legal before M8. The code exposes retention periods as config and provides an admin "export my data" and "delete account" request flow.

### D-52 Backups, monitoring, recovery, credential ownership
- **Source:** Pages 6, 7 and 8.
- **Suggested default:** Nightly `pg_dump` plus continuous WAL archiving (e.g. WAL-G) to a second Ethiopian location. Storage files backed up the same way. A quarterly restore test. All credentials are held in a business-owned password manager.

- **Built (M8.5, M8.6, 2026-11-28), awaiting approval:** nightly encrypted backups with a weekly automated restore drill (`deploy/supabase/backup.sh`, `restore.sh`), optional continuous WAL archiving (D-63), a health check every 5 minutes that emails through the install's own SMTP, and a runbook with a credential register (`docs/RUNBOOK.md`). Credential owners still need to be named.
### D-57 Production hosting for the Next.js website
- **Source:** Follows from D-03 (Next.js) and D-00.
- **Question:** Where does the website run in production? Vercel serves pages from outside Ethiopia, and server-rendered pages pass personal data through its servers.
- **Suggested default:** Run the Next.js standalone build in Docker next to self-hosted Supabase on the Ethiopian host. Vercel stays for demos with fake data.
- **Blocks:** M8.

### D-58 Order of building: apps before customer/driver website screens
- **Source:** Your instruction (2026-11-12) compared with page 2 of the brief ("Required website screens" for customer, driver and administration).
- **APPROVED 2026-11-12 (sequencing only, not a scope change):** customer and driver features are built in the **mobile app first**. The website gets the landing page and the **admin area** now. The customer and driver website screens the brief requires move to Milestone 7, so the brief is still met before launch.
- **If the owner later wants web = landing + admin only**, that is a scope change to the brief and must be approved by Sura.

### D-53 App release order, store accounts, app identifiers
- **Source:** Page 8 "Apps".
- **Suggested default:** Android first (larger share in Ethiopia), then iPhone. Store accounts are registered to the business, not the developer. Identifiers such as `et.<brand>.app` are fixed once D-02 is decided, because they **cannot be changed** after publishing.
- **Built with a placeholder (M7.9, 2026-11-28), awaiting approval:** `apps/mobile/app.config.ts` sets `et.freightethiopia.app` (`PLACEHOLDER(D-53)`), with `.dev` and `.preview` suffixes and "(Dev)" / "(Preview)" names so all three builds can be installed side by side. Google Play never allows a package name to change after the first upload, internal testing included, so **no store build is uploaded until this is confirmed**. Development builds installed directly on phones are fine.

### D-59 Goods receipt required? (found while building M3.11)
- **Source:** Page 3 lists a goods receipt upload but does not say whether every request must have one.
- **Why it matters:** If required, staff cannot publish a job without it, and customers without a receipt cannot book.
- **Suggested default:** Optional for the customer; staff ask for it during review when the cargo needs it.
- **APPROVED 2026-11-14:** no. The goods receipt stays optional for the customer (`shipments.goods_receipt_required = false`); staff can ask for one during review. The setting remains so this can be changed later without a release.

### D-60 Fresh delivery evidence after a delivery is sent back (found in the M8.1 security review)
- **Source:** Brief page 4 (delivery confirmation); not specified.
- **Why it matters:** When staff send a delivery back (`delivery_review` → `in_transit`), the driver can submit again using the photos already uploaded.
- **Suggested default:** Keep as built (earlier photos count; staff see every photo and decide). Alternative: require at least one new photo after each send-back.
- **Built:** earlier photos count. No change until decided.

### D-61 Driver suspended during an active job (found in the M8.1 security review)
- **Source:** D-13, D-43; not specified.
- **Why it matters:** A suspended driver can still confirm collection, start the journey and submit delivery for a job they already hold.
- **Suggested default:** Let them finish a job already in progress (the goods may already be on the truck); staff can reassign through support. Alternative: block every driver action while suspended.
- **Built:** they can finish. No change until decided.

### D-62 Who may change security settings (found in the M8.1 security review)
- **Source:** CLAUDE.md "Admin actions require MFA"; not specified per setting.
- **Why it matters:** Any staff member with `manage_settings` can switch off MFA for staff, change when addresses are released (never before "paid" now), or turn off upload scanning.
- **Suggested default:** Keep `manage_settings`, but require a second staff member to approve changes to `admin.require_mfa`, `uploads.scan_required` and `release.*`, or allow them only through a migration.
- **Built:** `manage_settings` with MFA and an audit row; values are type-checked and the release point cannot go before "paid" (M8.1).

### D-63 How much data may be lost in a disaster (found while building M8.5)
- **Source:** Brief page 8 (hosting, backups); not specified.
- **Why it matters:** With nightly backups only, up to a day of bookings, payments and uploads can be lost if the server is destroyed. Continuous WAL archiving cuts that to about 5 minutes, but needs more disk and an off-server copy every few minutes.
- **Suggested default:** Nightly backups plus continuous WAL archiving from go-live, copied off the server (in Ethiopia) every 5 minutes. The restore drill runs weekly.
- **Built:** nightly backups (`backup.sh`, drilled weekly in CI). WAL archiving is ready but off until decided (`enable-wal-archive.sh`; CI checks it archives and takes a valid base backup).
