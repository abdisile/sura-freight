# Freight Ethiopia — standing rules

Operator-managed freight booking service for Ethiopia with three roles (customer, driver, administration), a responsive website, and Android/iPhone apps on one shared backend.

- **Source of truth:** [docs/Freight_Ethiopia_Developer_Brief.pdf](docs/Freight_Ethiopia_Developer_Brief.pdf)
- **Open policies:** [docs/DECISIONS.md](docs/DECISIONS.md) (IDs `D-xx`)
- **Design:** [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)
- **Plan:** [docs/MILESTONES.md](docs/MILESTONES.md)
- **Log:** [docs/PROGRESS.md](docs/PROGRESS.md)

**Stack (fixed):** Supabase (Postgres, Auth, Storage, Realtime, Edge Functions); npm-workspaces monorepo with `apps/web` (Next.js website for customer, driver and admin; D-03), `apps/mobile` (Expo React Native + TypeScript + Expo Router, Android and iPhone; EAS Build), and `packages/shared` (translations, constants, schemas, types). Admin area is web-only (D-04). The website demo runs on Vercel with fake data only; production hosting is in Ethiopia (D-00, D-57).

**Versions are newer than your training data** (Next.js 16, Expo SDK 58). Before writing code, read `apps/web/AGENTS.md` and `apps/mobile/AGENTS.md` and the docs they point to (`node_modules/next/dist/docs/`, Expo versioned docs). Install Expo packages with `npx expo install` from `apps/mobile`.

## Workflow
- At session start, read `docs/PROGRESS.md` and `docs/MILESTONES.md`, then continue from the next unchecked task.
- Work on one milestone at a time, in order. Do not start the next milestone until the user approves the current one.
- After each task: run tests, tick the checkbox in MILESTONES.md, update PROGRESS.md, and commit with a message referencing the milestone and task (e.g. `M3.6: storage buckets and policies`).
- At the end of each milestone: run its "Done when" checks, write a short summary with how the user can test it themselves, then stop.
- If something is ambiguous or touches an open decision, ask the user instead of guessing. Never silently invent a policy. If work must continue, build it behind an `app_settings` config value or a `PLACEHOLDER(D-xx)` marker and record it in DECISIONS.md.
- Every milestone ends with the portability check: migrations and API tests also pass on a self-hosted Supabase Docker stack. Nothing may be configured only in the dashboard or depend on cloud-only features (see ARCHITECTURE.md §8).

## Environment and secrets
- Maintain `.env.example` listing every variable. Real `.env` files are gitignored. The user edits only the root `.env`; `npm run env:sync` copies the public URL and anon key into `apps/web/.env.local` and `apps/mobile/.env`.
- When you need a value, tell the user exactly which variable and where to find it in the Supabase dashboard, then wait.
- The apps only ever receive the Supabase URL and the anon key (`EXPO_PUBLIC_SUPABASE_URL`/`EXPO_PUBLIC_SUPABASE_ANON_KEY` on mobile, `NEXT_PUBLIC_SUPABASE_URL`/`NEXT_PUBLIC_SUPABASE_ANON_KEY` on web). The service role key is never placed in either app (including Next.js server code), in any `EXPO_PUBLIC_` or `NEXT_PUBLIC_` variable, or in the repository. It is used only in Edge Functions (as a function secret) and local scripts in `scripts/`.
- All database changes go through Supabase CLI migration files in `supabase/migrations/`. Use the local Supabase stack for development and tests where possible.
- Supabase cloud is for development only, with fake data only. Production requires verified Ethiopian hosting (D-00, a launch gate).

## Security (the brief says hiding buttons is not security)
- Enable Row Level Security on every table, with no exceptions. A table without policies is a bug. The pgTAP test `000_rls_enabled_everywhere` must stay green.
- `anon` has no table privileges. Role checks use the `app.*` helper functions and read roles live from `profiles`, not from JWT claims. Admin actions require MFA (`aal2`) when `admin.require_mfa` is on.
- Drivers never query the `shipments` table. Published jobs live in a separate sanitised `job_posts` table containing only what is needed to bid: no customer name, phone or exact address before assignment and verified payment.
- Bids: a driver can read and write only their own; only admins read all bids; customers have no access. Only approved drivers can insert a bid.
- Customers and drivers never see each other's contact details anywhere, including in tracking data and notifications.
- Write automated tests that sign in as each role and prove:
  - a customer cannot fetch any job, bid, or another customer's booking;
  - a driver cannot fetch competing bids, other drivers' documents, or unrelated exact locations;
  - an unapproved driver cannot bid.
  
  These tests call the API directly (supabase-js against PostgREST/RPC/Storage), not the UI.
- Storage: private buckets only. Separate buckets for goods receipts, payment proofs and driver documents (plus shipment photos and delivery evidence). Files are accessed through short-lived signed URLs with policy checks. Validate file type and size on the client, the bucket, and the server. Health certificate and identity document access is audited.
- `security definer` functions use `set search_path = ''`, revoke EXECUTE from `public` and `anon`, and check the caller's role inside.

## Business logic
- Clients never update booking status, prices, fees, advances or payment fields directly. These changes go through Postgres functions or Edge Functions that check the caller's role, validate the transition against the state machine (ARCHITECTURE.md §4), and write an audit row (who, when, why).
- No collection before payment is verified and the advance is recorded. No settlement before delivery is confirmed. Payment and payout actions must be idempotent, and duplicate transaction references are flagged.
- A payment proof upload never marks a booking as paid; only an admin verification does.
- Money is stored as integers in the smallest currency unit (santim), never floats. Validate fee >= 0 and 0 <= advance <= driver price.
  - Customer total = driver price + fee.
  - Driver balance = driver price − advance.

## App
- All user-facing text goes through i18n keys from day one (i18next with expo-localization): English (`en`), Afaan Oromo (`om`), Amharic (`am`), with a bundled font that renders Ethiopic script. Mark machine translations as needing review by a fluent speaker.
- Live tracking uses expo-location with a development build (not Expo Go) for background updates. Track only during an active assigned journey, show the timestamp and a stale indicator, and stop at delivery or cancellation. Never present simulated positions as live.
- Handle poor connectivity: interrupted uploads, retries, and resumed sessions.
- Only fake seed data. No real licences, health certificates, payments or locations in any environment.
- Notification payloads never contain precise locations, documents, names or phone numbers. Third-party services that send data abroad need approval first (ARCHITECTURE.md §9, D-50).
