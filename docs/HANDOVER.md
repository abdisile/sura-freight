# Handover

**For:** developers and operators taking over Freight Ethiopia. **State on 2026-11-28:** milestones M1–M7 built; M8 (test and launch) code tasks done. What remains needs the business: hosting and legal gates, decisions, store accounts, translation reviewers, device and user testing (`docs/MILESTONES.md`).

Freight Ethiopia is an operator-managed freight booking service. Customers request transport, drivers bid, staff choose the driver, handle payments and confirm delivery. There is one Supabase backend (Postgres with row security, Auth, Storage, Realtime, Edge Functions), a Next.js website (customers, drivers, staff), and an Expo app for Android and iPhone (customers, drivers).

## Where things are

| Path | What |
| --- | --- |
| `apps/web` | Website (Next.js 16): landing page, customer and driver areas, staff admin area |
| `apps/mobile` | App (Expo SDK 58, Expo Router): customers and drivers |
| `packages/shared` | Shared by both: translations (en/om/am), validation, money, date formatting, the data functions both apps call (`src/api`) |
| `supabase/migrations` | The whole database: tables, row security, functions, storage rules. The only way the database changes. |
| `supabase/functions` | Edge Functions: phone sign-in, upload checking, short-lived document links |
| `supabase/tests` | Database tests (pgTAP) |
| `tests/` | Unit tests and API tests that sign in as each role (Vitest) |
| `scripts/` | Operator and developer scripts: admin accounts, MFA reset, translations, environment sync, API reference |
| `deploy/supabase` | Self-hosted install, migrations, checks, backup, restore, health check |

## Documents

| Document | For |
| --- | --- |
| `docs/Freight_Ethiopia_Developer_Brief.pdf` | The source of truth |
| `docs/ARCHITECTURE.md` | Design: roles, data model and row security, state machine, storage, screens, portability |
| `docs/API.md` | Every database function the apps call, who may call it, error codes (generated: `npm run docs:api`) |
| `docs/DECISIONS.md` | Every open or approved policy decision (`D-xx`) |
| `docs/SECURITY_REVIEW.md` | The M8.1 review: method, findings, fixes, what is open |
| `docs/DEPLOYMENT.md` | Installing production in Ethiopia, go-live checklist |
| `docs/RUNBOOK.md` | Running it: backups, restore, alerts, incidents, credential register |
| `docs/ADMIN_GUIDE.md` | Staff guide to the admin website |
| `docs/MILESTONES.md`, `docs/PROGRESS.md` | Plan and log |
| `README.md` | Local setup, website areas, translations, development builds |

## Tests and checks

| Check | Command | Result (2026-11-28) |
| --- | --- | --- |
| Translations: every key in en/om/am, no hard-coded text, Ethiopic font in the app | `npm test` | 851 keys, OK |
| Database: row security everywhere, grants, state machine, money rules, security fixes | `npm run db:test:remote` | 108 checks pass |
| Unit + API, signing in as customer, driver, unapproved driver and staff against the real API | `npm run test:api` | 178 pass |
| Typecheck and lint (website, app, shared) | `npm run typecheck`, `npm run lint` | clean |

**GitHub workflows:**
- **CI:** the checks above, plus the website's production build in Docker.
- **Portability:** installs the pinned self-hosted Supabase release, applies all migrations, installs the Edge Functions, checks settings and the sign-in address handling, then runs every database and API test.
- **Restore drill:** weekly and on backup changes. It backs up one install, destroys it, restores onto a new one with new keys, and proves sign-in, authenticator apps, private files and every test on the copy (AT8).

**Browser checks.** The live flows were also checked in headless browsers during development:
- booking to settlement across customer, driver and staff screens at once, with updates arriving without reloading;
- offline and back online;
- Amharic fonts;
- phone, tablet and desktop widths;
- the content security policy.

Those scripts were run from a local working folder and are **not** in the repository or CI yet. Adding them under `tests/e2e` is a good next step.

## Translations

- **Files:** `packages/shared/src/i18n/locales/en.json`, `om.json`, `am.json`.
- **Review:** all Afaan Oromo and Amharic texts are machine drafts that need a fluent reviewer (D-48). Export a spreadsheet with `npm run i18n:export`; import the corrected one with `npm run i18n:import`, which records the reviewer and clears the "needs review" marks.
- **Dates:** shown in Ethiopian time with Western digits (D-47).

## Known limitations

- **Not built yet; each waits on a decision or an account:**
  - push notifications (7.7; D-45, D-50);
  - Play Store and App Store builds (7.8–7.10; D-53);
  - SMS phone verification (D-05a, D-50);
  - automatic payments (D-56);
  - the upload virus scanner (D-12): files can be marked "waiting for scan", but no scanner runs yet;
  - the location retention period (D-44): nothing is deleted until it is set.
- **Background location** needs an installed development or store build; Expo Go shares the position only while the app is open (README).
- **Point-in-time recovery** is ready but off (D-63) and not yet rehearsed end to end (RUNBOOK section 7).
- **The dev project** is Supabase cloud with fake data only. On the free plan it pauses after about a week without use (restore it in the dashboard).
- **Placeholders:** the app identifiers and the icon (D-53, D-02).

## Decisions still open

`docs/DECISIONS.md` lists each one with the suggested default and what was built.
- **Must be approved before launch** (M8 "Done when"): D-00 hosting, D-01 legal, D-10, D-19, D-41, D-42, D-50, D-51.
- **Built with the suggested default, awaiting approval:** most of the rest, for example D-22–D-26, D-29–D-35, D-37, D-44.
- **Found in M8:** D-60–D-63.
