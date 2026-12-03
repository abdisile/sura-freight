# Progress log

## Status
- **Current milestone:** M9 — Redesign (your request). M8 code tasks are done; M8 waits on you (8.2, 8.4, 8.7, 8.8, 8.10, decisions D-60–D-63 and the launch gates)
- **Current task:** 9.5 your look at the app (Android test build on Expo) and the website, then approval
- **Dev database:** Supabase cloud project `surafreight` (AWS eu-west-1), fake data only. Migrations are applied with `npm run db:push`.

## Blocked / waiting on you
- **2.2** No Docker on this machine (your choice, 2026-11-11). Migrations go straight to the cloud dev project (`npm run db:push`) and database tests run with `npm run db:test:remote`. **Task 2.10 (portability spike on self-hosted Supabase) needs Docker somewhere**: options are installing Docker later, running it in CI (GitHub Actions has Docker), or a small Linux server.
- **Launch gates:** D-00 (Ethiopian production hosting; demo uses Supabase cloud + Vercel with fake data) and D-01 (legal review).

## Known limitations
- The free Supabase dev project pauses after about a week without use. Restore it in the dashboard (Project → Restore), or I restore it through the management API (done on 2026-11-28).
- Hermes bytecode compilation fails locally on this Windows machine (`spawn UNKNOWN` launching `hermesc.exe`). The JS bundle builds with `--no-bytecode`; EAS cloud builds are unaffected. Recheck when doing local native builds.
- The app keeps the session in the phone's Keychain/Keystore (since M3.1); the web preview of the app uses browser storage (development only).
- Afaan Oromo and Amharic strings are machine-drafted and all marked for fluent-speaker review (D-48).

---

## Log

### 2026-12-03 — M9 round 4 (staff workflow, professional website, keyboard, iPhone)
- **Staff notifications** (migrations `20261203100000`, `20261203101000`):
  - Staff are told when work waits for them: new request, ready to publish, quote to send, payment to verify, advance to pay, delivery to confirm, balance to settle, new bid, driver registration or new document to check.
  - Only staff holding the permission for that step are told, never the person who acted. Payloads carry only a reference, job code or status.
  - Notifications are removed with their booking, job or driver, so test runs leave nothing in real accounts.
  - API test `staff-notifications.test.ts`. Test users are now deleted one at a time to avoid deadlocks.
- **Website** (merged from `web-pro`):
  - Landing page: white in light mode and solid dark in dark mode, with no gradients or grid patterns anywhere, and a calmer, professional style.
  - Dashboards: the frame (sidebar and top bar) stays mounted, so switching sections no longer reloads the whole page.
  - Staff overview: "What needs you now", the urgent work with counts and waiting times, limited to the signed-in staff member's permissions.
  - Shipments list: "All" first, counts on every tab, and tabs grouped by next step (the "New" tab showing empty is fixed).
  - Staff shipment page: a stage stepper and one "Next step" panel, with bids, money, history, parties, goods and places.
  - Staff bell and notifications page with links to the booking or driver.
  - The full staff flow was walked end to end in a browser on fake data, which was then deleted.
- **App:**
  - Fields stay visible above the keyboard on Android (edge-to-edge) and iOS, with "Next" moving between fields. This is our own component, so it works in Expo Go and in builds.
  - Android preview build 2 (versionCode 2) published: https://github.com/abdisile/sura-freight/releases/tag/app-preview-1.0.0-2
- **iPhone:** an installable build needs a paid Apple Developer membership. The app is ready for TestFlight or ad hoc installs (`apps/mobile/README.md`); until then, iPhones use Expo Go.
- **Checks:** typecheck, lint, translations (1448 keys), web build and pgTAP (119/119) pass; GitHub CI, portability and restore drill passed for the notifications migration.

### 2026-11-30 — M9 website: premium landing page and dashboards (branch `web-premium`, your requests of 2026-11-30)
- **Navigation bar fixed:** a floating, rounded glass bar inset from the edges. It stays readable over the dark hero, white sections and screenshots, in light and dark (its fill alone keeps 4.5:1). On phones, a menu sheet with the links, theme, language and sign-in. Focus stays inside it and Escape closes it.
- **Hero:** text on the left and an animated illustration on the right: a map of Ethiopia's main routes from Addis Ababa, trucks moving along them, and four cards showing the booking steps. It is labelled "Illustration" and never "Live".
- **The rest of the landing page:**
  - The app screenshots have their own section under the hero.
  - Dark "night" sections with blue, violet and aqua glows; cards that light up under the cursor; a timeline that fills as you scroll; a moving list of goods types and vehicle sizes; questions and answers; a night footer.
  - Counters show product facts only: 3 languages, 7 goods types, 3 vehicle sizes, 4 steps.
  - With reduced motion, everything is drawn and still.
- **Dashboards (customer, driver, staff):**
  - A dark sidebar, which becomes a drawer on phones.
  - A top bar with the breadcrumb, theme, language, the bell (customers and drivers) and an account menu. Sign-out still asks first.
  - Cards with numbers from each person's own data.
  - Tables for every list: sorting, filters, pages of 10/25/50, cards on phones, loading shapes and empty states.
  - The staff overview has a weekly bookings chart with a scale and a table for screen readers.
  - Same queries and permissions as before. No new tables or migrations.
- **New translation keys** (en/om/am) in `landing.*`, `web.*` and `admin.*`. The om/am texts are drafts for a fluent speaker to review.
- **Checks:**
  - Pass: typecheck, lint, translations (1333 keys) and the web build.
  - Tests: 175 of 182 pass.
    - `drivers.test.ts` and `staff.test.ts` lost the network on the first run and passed when run again.
    - `jobs.test.ts` fails 7 tests: it expects no other open jobs, but JOB-00104 from your request FE-2611-00045-G is open until 1 Dec 2026, 10:00 UTC. That job was left as it is.
  - The temporary screenshot data and one test account left by the network drop were deleted. The leftover check now finds nothing.

### 2026-11-30 — M9 round 3 (your requests of 2026-11-29)
- **Fake data removed** from the dev project: 8 test accounts with their bookings, jobs, payment, payout, position, notifications and 23 files. Kept: your 4 accounts and request FE-2611-00045-G. The audit log keeps its history (append-only by design). Temporary screenshot data was deleted the same day.
- **New placeholder logo "Route F"** (D-02): the letter F drawn as a route to an amber arrow. Used for the app icon, splash, in-app and website marks, and the website favicon.
- **App:**
  - Both homes share one layout:
    - a greeting header with avatar, time-of-day icon and bell;
    - the customer's "Where are you sending goods?" button, or the driver's approval badge;
    - one summary card, four tinted quick actions, and compact rows.
  - The jobs list draws only the rows on screen and has search and sorting. The bid deadline (D-24) counts down live and red under an hour; jobs leave the list at zero.
  - Sign-out confirmation, and no vibration on taps.
  - Approved drivers no longer see "being reviewed" on their details, vehicle and documents.
- **Website (merged from `web-polish`):**
  - The logo links to the landing page; signed-in visitors see "My dashboard" there.
  - Light / Dark / System theme, light by default.
  - Separate staff sign-in at `/[lang]/staff/sign-in`, followed by the authenticator step.
  - Sign-out confirmation dialog, app-style homes, and a live job countdown with search, sort and "Load more".
  - Landing page reworked (features, how it works, customers and drivers, trust, FAQ) with new app screenshots. Vercel settings are in `apps/web/README.md`.
- **Android test app:** new EAS build started. `scripts/publish-apk.mjs` posts a build to a GitHub release as `Freight-Ethiopia-Preview-<version>-<build>.apk`, because EAS can't rename its downloads.
- **Checks:** typecheck, lint, translations (1276 keys), web build, API tests (182/182) and pgTAP (119/119) all pass.
- **Website demo on Vercel:** https://freight-ethiopia.vercel.app (project `freight-ethiopia`, root `apps/web`, Node 22). It holds only the three public values: Supabase URL, anon key and site URL.
  - `.vercelignore` uploads only the website, the shared package and the root `package.json`/lockfile, so no env file ever leaves this machine.
  - Checked live: every page loads, the security header allows Supabase, and a wrong-password sign-in reaches Supabase and is refused.
- **Android test app:** EAS build 1.0.0 (1) at https://github.com/abdisile/sura-freight/releases/tag/app-preview-1.0.0-1 as `Freight-Ethiopia-Preview-1.0.0-1.apk`. Builds now number themselves.

### 2026-11-29 — M9 task 9.4 (website redesign merged) and the Android test build
- **Website** (merged from `redesign-web`):
  - White, light-only pages; every customer, driver, account, support and staff page uses the app's blue rounded header with the first card overlapping it.
  - The booking page has the same four-step tracker as the app.
  - New staff analytics dashboard (real data), and Settings and Staff pages. The Staff page uses migration `20261128180000_staff_permissions.sql`, with pgTAP and API tests.
  - Sign-in, sign-up and forgot-password pages match the app, with the same logo.
  - One globe language menu replaces the three names in the headers.
- **Fancier landing page** (your request):
  - Fonts: Sora headings, with Instrument Serif italic for a highlighted phrase.
  - Aqua as a third colour, used for gradients and glows.
  - Animations: a moving hero gradient, word-by-word headline, a truck driving along a route drawn on scroll, tilting phones with real app screenshots, a filling "how it works" line, a marquee, and a scroll progress bar.
  - Counters show real product facts only. With reduced motion, the page is static.
- **Android test app:** built on Expo (EAS, project `@ketoranworku/freight-ethiopia`, preview profile, APK). The public Supabase URL and anon key are stored as Expo environment variables. Expo holds the signing key.
- **Checks:**
  - Pass: typecheck, lint, translations (1156 keys), production build, and pgTAP (119/119).
  - API tests: 162 pass. `jobs.test.ts` fails on the dev project only because the fake marketing jobs are left open for your testing; it passes on CI's clean database. Delete the marketing world after testing.

### 2026-11-28 — M9 task 9.3 follow-up (white, driver Home)
- The app is light only now: white pages whatever the phone setting. Your phone's dark mode was making it black and grey.
- Driver tabs: Home, Jobs, My bids, Deliveries, Account. Home replaces Status.
  - Before approval, Home shows the registration steps.
  - Once approved, the status is a small "Approved driver" badge in the header. Home shows the current job (or the number of new jobs), quick tiles, stats and the two latest jobs.
- Website requests (white everywhere, styling like the app, a livelier landing page, sign-in pages, a compact language menu) were passed to the website work on branch `redesign-web`.

### 2026-11-28 — M9 tasks 9.1–9.3 (app redesign, then the blue theme)
- **Look:** blue brand (`#1F5BF0`), amber accent, green only for "done". Blue header blocks with large rounded bottom corners, with the first card overlapping the edge, as in your reference. Poppins headings, Plus Jakarta Sans body, Noto Sans Ethiopic for Amharic. App icon and splash are blue.
- **Animations kept:** splash (rings, driving truck, curtain lift), welcome slides, home entrance and count-ups. All respect reduced motion.
- **Driver tabs:** Jobs, My bids, Deliveries, Status, Account. Drivers land on Jobs.
- **Booking detail:** a Booked → Paid → On the way → Delivered tracker, with the full history behind "Show all steps". The tracking card shows a Live/Not recent chip, the time and the accuracy.
- **Fix:** a link opened from outside the app (and later a notification tap) was sent to the home screen while the saved session was still loading. The navigator now waits for that first check.
- **Jobs check:** an approved driver sees open jobs on their first screen (checked with fake accounts).
  - Your real driver account is eligible.
  - It showed no jobs because your one real request, `FE-2611-00045-G`, is still "submitted". Staff need to review and publish it on the admin website first.
- **Marketing screenshots:** made from a fake-data world for the website's app section.
  - The world: invented names, one booking in transit with one made-up position, two open jobs.
  - Saved in `apps/web/public/marketing/` on the web branch.
- **Checks:** typecheck, lint and translation check (957 keys in en/om/am) pass. Checked in the browser preview at phone size.

### 2026-11-28 — M8 tasks 8.5, 8.6, 8.9 (backups and restore drill, monitoring and runbook, handover)
- **8.5 Backups:**
  - `deploy/supabase/backup.sh` (nightly):
    - our data, the accounts and the file index (data-only dump);
    - the uploaded files;
    - a manifest with counts and checksums;
    - optionally encrypted with `age`;
    - the newest 14 kept.
  - `restore.sh`: onto a fresh install at the same migration, in one transaction, with the counts checked against the manifest.
  - Continuous WAL archiving for point-in-time recovery is ready but off until decided (`enable-wal-archive.sh`; new **D-63**). With it on, `backup.sh` adds a physical base backup and the install's `.env`, encrypted only.
  - **Restore drill** (GitHub workflow, weekly and on changes). It seeds an install, backs it up encrypted, destroys it, restores onto a brand-new install with new keys, then proves:
    - customers sign in with old passwords, and staff with their old authenticator app;
    - private files come back byte for byte, have no public address, and signed links work;
    - staff notes are still hidden from customers;
    - all 108 database checks and 178 API tests pass on the copy (**AT8**).
- **8.6 Monitoring:**
  - `deploy/supabase/health-check.sh` checks services, the API, the website and its certificate, disk space, backup age, payments waiting over 24 h, uploads stuck before scanning, and failed sign-in spikes. It emails on change through the install's own SMTP, so no outside monitoring service is used.
  - `scripts/reset-staff-mfa.mjs` handles a lost staff authenticator (audited).
  - `docs/RUNBOOK.md`: cron jobs, backup and restore, an alert playbook, incidents, staff leavers, a credential register (values kept outside Git), point-in-time recovery steps.
- **8.9 Handover:**
  - `docs/HANDOVER.md`: map, documents, test results, translations, known limitations, open decisions.
  - `docs/API.md`, generated from the live database by `npm run docs:api`: who may call each function and its error codes are read from the code.
  - `docs/ADMIN_GUIDE.md` for staff.
- **2.11** (hosting plan) is covered by `docs/DEPLOYMENT.md` and `docs/RUNBOOK.md`.

### 2026-11-28 — M8 task 8.3 (production deployment guide)
- `docs/DEPLOYMENT.md`, for the person installing the server in Ethiopia. It covers:
  - the launch gates to meet first;
  - what runs where (only the HTTPS proxy faces the internet);
  - server preparation (keys-only SSH, firewall, automatic security updates);
  - the Supabase settings for production (email confirmation on, approved email provider, only real redirect addresses);
  - two hardening steps for the proxy (remove the AI-tools endpoint, keep the dashboard private);
  - migrations, functions and checks;
  - the first staff account;
  - the website image behind HTTPS;
  - app build variables;
  - settings to confirm;
  - updating;
  - a go-live checklist.
- **Phone sign-in limit on a self-hosted server:** the function now takes the visitor's address from the proxy we run, not from the front of the header, which a caller can write (`CLIENT_IP_PROXY_HOPS`, set in `docker-compose.freight.yml`). New `deploy/supabase/check-client-ip.sh` proves a faked address is ignored. It runs in the Portability workflow, and the operator runs it through the public address after installing.
- `deploy/supabase/README.md` pointed at a hosting plan that was never written. It now points at the new guide.

### 2026-11-28 — M8 task 8.1 (security review)
- Full review of the database, storage, Edge Functions, sign-in settings, website headers and repository; write-up in `docs/SECURITY_REVIEW.md`. Every function was read in its deployed form by two independent reviewers, and every finding was checked against the code before fixing.
- **Fixed (migration `20261128160000_security_review.sql`):**
  - **Two medium findings:**
    - Staff MFA could be switched off by saving the setting as text.
    - Customers could read the internal staff note on their booking; notes now live in a staff-only table.
  - **Fifteen low findings,** including:
    - a payment check sent without a decision counted as "verify";
    - duplicate transaction references could be missed;
    - a payout key could be reused across bookings;
    - the address-release point had no floor at "paid";
    - goods receipts were handed out before scanning;
    - an admin sign-up window anyone could use with the right email (the admin script now adds a one-time code);
    - limits that two requests at once could pass.
- **Website:** security headers added (content security policy, no framing, HSTS in production). The website and payment flows were rerun with a watcher: nothing blocked.
- Tested on the dev project: a faked address cannot dodge the phone sign-in limit on Supabase cloud. The self-hosted proxy setup goes in the deployment guide.
- **New open decisions:** D-60 (fresh delivery photos after a send-back), D-61 (suspended driver finishing a job), D-62 (who may change security settings).
- **Tests:** 108 database checks (new `007_security_review.sql`), 178 unit/API tests, i18n 851 keys.

### 2026-11-28 — M7 task 7.5 (responsive pass) and the config part of 7.9
- **7.5** Every website area checked in a browser at phone (360 px), tablet (768 px), tablet landscape (1024 px) and desktop (1440 px) widths, looking for anything that makes the page scroll sideways: public pages, all customer and driver pages, and the staff area at 1024 and 1440 px (it is a desktop layout; wide tables scroll inside their own box). One problem found and fixed: on a 360 px phone the new-request form was 47 px too wide, because the browser's file picker ("Choose files · No file chosen") would not shrink. All five file pickers now share one style that fits the card.
- **7.9 (config only):** `apps/mobile/app.config.ts` gives the development, preview and production builds their own names ("Freight Ethiopia (Dev)", "(Preview)") and app identifiers, so they can be installed side by side. The identifiers are placeholders (`et.freightethiopia.app`, D-53): **no build goes to Google Play or TestFlight until D-53 is confirmed**, because a package name can never change after the first upload. The Expo template icons, splash mark and favicon are replaced by the website's coral truck mark (placeholder until a logo is chosen, D-02; source `apps/mobile/assets/brand/mark.svg`). The Android test build itself needs your Expo account.
- The website dev server left over from the previous session had lost its output and was answering 500; both dev servers were restarted.
- Tests: 178 unit/API, 95 database checks, i18n 850 keys.

### 2026-11-28 — M7 task 7.6 (poor connectivity)
- **Offline banner** on every website page (bottom; it never blocks a button) and every app screen (small pill at the top, leaving the back button visible). "Back online" shows for a few seconds when the connection returns, and every live screen catches up by itself. Found in testing: the first website banner covered the Send button on a phone-sized screen; fixed.
- **Retries:** reads are tried again automatically when the network drops. A shipment request now carries a key (migration `20261128150000_poor_connectivity.sql`): sending it again after a lost answer, or three copies arriving at once, gives one booking. Payment submissions retry the same way (they already had a key). The driver's queued positions are sent as soon as the phone is back online.
- **Session restore:** new tests show a large session survives an app restart, and a write cut off by the app being killed reads as "signed out", never as a broken session.
- Checked in a browser (website and the app's web preview): offline banner; staff published a booking while the customer was offline, and it appeared once back online without reloading; a request sent while offline kept everything typed, said "No connection", and went through once online as exactly one booking.
- Tests: 178 unit/API (new: retries, session storage, duplicate-safe requests), 95 database checks, i18n 850 keys.

### 2026-11-28 — M7 tasks 7.1 and 7.4 (text audit, dates, Ethiopic font)
- **7.1** `scripts/check-hardcoded-text.mjs` (part of `npm test`) finds words typed straight into screens instead of translation keys; one found and translated (activity filter hint). Every error code the database sends back that a person can trigger now has a message; two were missing (payment account no longer available, staff note too long; the note box now stops at 2,000 characters). Errors the screen doesn't explain itself now say "Something went wrong" when the server answered, and "No connection" only when the request never arrived (shared `fallbackErrorKey`).
- **7.4** One shared date formatter for the website and the app (D-47): times in Ethiopian time (Africa/Addis_Ababa) on any device, calendar dates never shift a day, Gregorian calendar, Western digits, translated month names. All staff pages and the app's date fields use it.
- **Ethiopic font:** the text audit also fails if an app screen shows text without the Ethiopic-capable font. Website check in a browser: every Amharic element on the public pages renders in Noto Ethiopic at phone and desktop width.
- Tests: 165 unit/API (new: date formatting, error messages), 95 database checks, i18n 847 keys.

### 2026-11-28 — Milestone 7: website for customers and drivers, translations export, Docker image
- **7.5a Website customer and driver areas** (brief page 2, D-58): sign-in (email or phone), sign-up (role from the landing page), forgot/reset password; customer bookings, booking page (status and timeline, price and Accept, payment instructions and form with proof, live position), new request; driver registration (status, details, vehicle, documents), job board, job page with bid form, My bids, Deliveries and job page (collection, delivery photos and recipient; the journey itself starts in the phone app, which shares the position). Notifications page and bell. Same responsive layout at phone and desktop widths; colours follow the device theme.
- **Shared data layer:** the app's data functions moved to `packages/shared/src/api`; the website and the app run the same queries (each registers its own signed-in client).
- **Fixes found while testing:** live updates could subscribe before the session was restored on a fresh page load (the database then correctly sent nothing): the hook now waits for the session (website and app). The job countdown read the clock during prerendering (Next.js warning): a browser-only clock hook now. Website forms re-check as you type after the first attempt, so fixed fields lose their error at once.
- **7.2** `npm run i18n:export` / `i18n:import`: review spreadsheet (844 keys) and import with reviewer sign-off.
- **7.11** `apps/web/Dockerfile` (standalone server, non-root, health check) + `.dockerignore`; the standalone server was started locally and served pages; CI now builds and starts the image.
- Checked in browsers with fake accounts: sign-up errors, customer sign-in, new request from the website, driver bid from a phone-sized website, publish and selection by staff appearing live on both websites, notifications.
- Tests: 159 unit/API, 95 database checks. Website production build passes.

### 2026-11-28 — Milestone 6 (delivery and live tracking)
- Migrations `20261128140000_delivery.sql` (+ `141000` settlement check): release condition (D-39), `driver_assignment_details`, `issue_shipment_file_access` (logged links to goods receipts), `journey_events`, `location_updates` (inserts only while collected/in transit; RLS), `shipment_latest_location` with `is_stale`, nightly retention job (pg_cron; off until D-44 is decided), `delivery_evidence` (+ bucket rules), `driver_confirm_collection` (needs verified payment and recorded advance), `driver_start_journey`, `driver_submit_delivery` (photo + recipient), `confirm_delivery` (operator; send back with a reason), `admin_record_settlement` (once, idempotent, only after delivery is confirmed).
- Driver app: job screen from Deliveries with steps, exact places and directions once paid, "Open in maps" (the phone's own maps app), goods receipt viewer, business contact (never the customer's); Goods collected → Start journey (shares location) → delivery photos + recipient → submit (sharing stops). Tracking module: background with a development build, while open in Expo Go; offline queue in order; stops on delivery and on sign-out.
- Customer app: "Where your goods are" with the latest real position, time, Live / Not recent, open in maps; updates live.
- Staff website: Delivery card (live truck position, journey events, delivery photos and recipient, Confirm / Send back, record balance), Activity page (audit log with filters, amounts in birr).
- `apps/mobile/eas.json` and README steps for a development build (needed for background tracking, task 6.11).
- Lifecycle API test (13): one booking submitted → settled through all transitions, with AT2–AT5 checks. Live check with three browsers: collection, journey with position, delivery, confirmation and settlement all appeared on the other screens without reloading.
- Tests: 159 unit/API, 95 database checks.

### 2026-11-28 — Milestone 5 (finance)
- Migrations `20261128120000_finance.sql` (+ fixes `121000` quote expiry null setting, `122000` transaction reference matching, `123000` live signal for drivers): `booking_finance` (generated customer total and driver balance, fee ≥ 0, 0 ≤ advance ≤ driver price; staff only), `quotes` (total only), `payment_accounts` (FAKE placeholders, D-29), `payment_proofs`, `payments`, `payouts` (one advance and one balance per assignment, idempotency keys).
- RPCs: `admin_send_quote` (driver_selected → quoted; re-quote replaces the open quote), `customer_accept_quote` (→ awaiting_payment), `customer_submit_payment` (→ payment_review, never paid; reused transaction reference flagged; idempotent), `admin_verify_payment` (verify → paid, reject with a reason for the customer → awaiting_payment, underpaid stays in review; idempotent), `admin_record_advance` (paid → advance_paid; idempotent; second advance impossible), `customer_payments`, `driver_assignment_money`.
- Staff website: Money card on each booking (quote with live total and balance preview, payment check with proof viewer and flags, record advance), Payments queue, Payouts ledger, live dashboard count of payments to verify.
- Customer app: "Your price" (total only) and Accept; payment instructions with the reference and accounts in the app language; payment form with proof (resumable, byte-checked upload); "We are checking your payment" → "Payment confirmed".
- Driver app: Deliveries tab with agreed price, advance (paid or not) and balance; notified when the advance is paid.
- Bugs found by the tests and fixed: a JSON-null setting broke quoting; a reused reference typed differently was not flagged; the driver did not hear about amounts set by staff (now relayed through their own assignment row).
- Checked live with three browsers: worked example 10,000 + 1,500 = 11,500, advance 3,000 → balance 7,000; quote, accept, payment with proof, verification and advance all appeared on the other screens without reloading.
- Tests: 146 unit/API (14 new finance API tests: AT4, AT6, idempotency, who sees what), 95 database checks (finance rules on the table definitions).

### 2026-11-28 — Live updates and milestone 4 (jobs and bids)
- The Supabase dev project had been paused by the free plan; restored it.
- **Live updates everywhere (Realtime):** driver status, documents, customer bookings and booking detail, job board, bids, notifications, staff dashboard counts, drivers list and review, shipments queue and review. Changes are only a signal; screens re-read through the normal API, also after a dropped connection and when the app returns. Realtime applies RLS, so nobody hears about rows they may not read.
- **4.1** `app.transition_shipment()` (allowed_transitions per actor and permission; history, audit and a customer notification on every change). pgTAP matrix: every (from, to, role) — exactly the 15 listed changes after "submitted" work.
- **4.2 / 4.4 / 4.8 Staff website → Shipments:** queue by status (live), review page with customer, goods, photos and receipt (short-lived links), places with "coordinates missing", timeline, internal note; Start review; Publish job (staff-written goods summary, vehicle type, distance, deadline prefilled +24 h); bids table (cheapest first, driver, phone, years driving, vehicle, availability, note) with Select → Confirm.
- **4.3 / 4.6** `job_posts` (area level only: towns, weight, size, date; never customer, address, coordinates, directions, photos or receipts), D-22 matching, D-13 expired documents hide jobs and block bids, `bids` (insert policy: approved driver, own fitting vehicle, open job before deadline; one per job; status not client-writable), withdraw behind D-25 (off), `assignments`, `admin_publish_job`, `admin_select_driver`.
- **4.5 / 4.7 Driver app:** Jobs board (live, countdown, "You bid"), job detail with bid form (price in birr → integer santim, vehicle, earliest date, note), My bids with outcome (live).
- **4.9** Notifications (reference / job code / status only) with a bell and unread count on Bookings, Status, Jobs and My bids; tapping opens the booking or My bids.
- **4.10** API tests (jobs.test.ts, 15): customer gets nothing from jobs/bids/assignments; driver A cannot read B's bid; unapproved, wrong-vehicle, expired-licence and after-deadline bids refused; job_posts has no identifying columns; selection, notifications, timeline. Shared money module (integer santim, no floats) with unit tests.
- **Live end-to-end check** with four browsers at once (staff website, two drivers, a customer): start review, publish, bids and selection all appeared on the other screens without reloading.
- Interim defaults used (recorded in DECISIONS): D-22, D-23, D-24 as suggested; D-25 off; D-26 hidden photos; D-21 not built.
- Tests: 130 unit/API, 86 database checks.

### 2026-11-14 — Decisions
- D-59 approved: the goods receipt stays optional (as built).
- D-17 approved as suggested: maps link, "use my location" and typed coordinates now; the map pin picker waits for the tile provider chosen under D-50.

### 2026-11-14 — Fix: document links on self-hosted Supabase (found by the GitHub checks)
- The document-url function returned a full link built from its own Supabase address. Inside a self-hosted stack (and the local test stack) that address is internal (`http://kong:8000`, `http://api-gw:8000`), so no browser could open it; on Supabase cloud it happened to work. The function now returns only the link's path, and the website puts its own Supabase address in front. Found by CI and the Portability workflow, which run the API tests on self-hosted Supabase.

### 2026-11-14 — M3 task 3.15
- `tests/api/m3-security.test.ts`: a signed link works, then really stops working after it expires; an upload interrupted after its first 6 MB chunk resumes from there (only the remaining ~1 MB is sent) and the whole file passes the server check.
- The other "Done when" checks already run with their features: customers cannot read other customers' shipments, files or profiles (shipments, foundation); drivers get zero rows from shipments and cannot read other drivers' documents, profiles or vehicles, or approve themselves (shipments, drivers, storage); validation in app and server with translated errors (unit + API); no file reachable without a valid signed link, health-certificate access logged, admin actions without MFA refused (storage, driver-review, foundation).
- Portability: migrations and API tests run on self-hosted Supabase in the Portability GitHub workflow on every push.

### 2026-11-14 — M3 tasks 3.12, 3.13, 3.14 (mobile)
- **New request** tab, 5 steps with a progress bar: (1) goods: description, type (restricted types are not offered), weight in kg or tonnes, number of items, optional size, up to 8 photos; (2) pickup and (3) delivery: region, town, directions and landmarks, optional maps link, "Use my location" (asks permission only when tapped; foreground only) or typed coordinates; (4) preferred date (at least 24 h ahead) and morning / afternoon / any time, handling notes, "this is a preference" note; (5) optional goods receipt (photo or PDF), a summary with Edit links, the entitlement confirmation, Send.
- After sending: the reference (e.g. FE-2611-00011-R), then the photos and receipt upload with progress (resumable; unfinished ones continue next time the Bookings tab opens).
- **Bookings** tab: own requests, newest first, with status, route and collection date; empty state. **Booking detail**: status with a plain-language explanation, a status-only timeline (`customer_booking_timeline`, no staff names or internal reasons), goods, route (with "no exact location yet" when coordinates are missing), schedule. No prices or driver yet (later milestones).
- Fixes found while testing: the web preview's typed date field now passes early dates on so the form says "Choose a later date" (it said "required"); the Android/iOS date picker uses the new `onValueChange` (the old callback is deprecated in this version).
- PLACEHOLDER(D-17): no map pin picker until a map provider is approved. Support tab stays a placeholder (D-46).
- Checked end to end in a browser with a fake customer: errors, 2.5 t converted to 2,500 kg, link with coordinates vs short link, date too soon, confirmation required, sent, photo + receipt uploaded, list, detail. Tests: 108 unit/API, 79 database checks.

### 2026-11-14 — M3 task 3.11
- Migrations `20261114110000_shipments.sql`, `20261114111000_purge_test_shipments.sql`: `shipments`, `cargo_categories` (placeholder list, 2 restricted, PLACEHOLDER(D-19)), `shipment_files`, `shipment_status_history` (append-only), the booking state machine (`booking_status` + the 16 allowed transitions), reference numbers `FE-YYMM-NNNNN-K` with a check letter that catches a mistyped digit or two swapped digits (D-28).
- `customer_submit_shipment()`: customers only; checks cargo allowed, weight/sizes, maps links (web addresses only), collection date at least 24 h ahead in Ethiopian time (D-18), entitlement confirmed; takes coordinates from a maps link only when the link plainly contains them, otherwise flags "coordinates missing" (D-17); records history and audit.
- Access: customers see only their own requests and files; staff see all; **drivers get zero rows** (no policy for them). Nobody can write shipments or change a status directly.
- Goods photos and receipts: separate private buckets, uploaded by the owner while the request is still "submitted", checked by `upload-finalise` (real file type, at most 8 photos / 3 receipts).
- New open decision **D-59**: is a goods receipt required? Built as a setting, off by default.
- Test cleanup: fake test bookings can be purged only for `@example.test` accounts; real bookings and their history can never be deleted.
- Tests: 107 unit/API, 79 database checks.

### 2026-11-14 — M3 tasks 3.9 and 3.10, and an upload fix
- Fix (your report): upload progress could show more than 100% on phones (React Native counts extra bytes). Progress is now capped at 99% until the server confirms, and never goes backwards.
- 3.9 `document-url` Edge Function: the only way staff can open a driver's document. The database decides (the owner, or staff with `verify_documents` and two-step sign-in) and logs every opening in `document_access_log`; the link works for 2 minutes (`storage.signed_url_ttl_s`). Other drivers, customers, staff without the permission or without two-step sign-in, and visitors get nothing.
- 3.10 website staff area: Drivers list (filter by status, oldest submission first, dashboard card shows how many wait) and a review page: personal details, experience, vehicle, documents with an in-page viewer, accept / not accept per document (reason shown to the driver), approval checklist (D-15 placeholder items) and Approve / Request changes / Reject / Suspend.
- Rules in the database (`admin_review_driver`, `admin_review_document`): approve only when every checklist item is ticked and every required document is accepted and unexpired; request changes, reject and suspend need a note for the driver; only allowed status changes; the vehicle follows the decision; everything audited.
- New guard test: visitors cannot run any security definer function. Tests: 90 unit/API (10 new for review and document links), 64 database checks.
- Checked in a browser with a fake reviewer and driver: two-step sign-in, list, early approve refused with what is missing, document viewer, accept all, checklist, approve, suspend needs a note.

### 2026-11-14 — M3 task 3.8 (mobile)
- New Documents screen (from the driver checklist): driving licence, health certificate, vehicle registration (required) and other (optional). Each card shows its state (not uploaded, being checked, waiting for review, approved, not accepted with the team's note, expired), upload and expiry dates, and Take photo / Choose a photo / Choose a PDF with a progress bar, "waiting for connection" and Cancel. Uploaded documents fold behind "Replace". Unfinished uploads continue when the screen opens again.
- The licence needs an expiry date (checked on the phone and on the server). Everything is locked while under review.
- Submitting for review now also needs every required document (newest upload not rejected or expired). Required list comes from settings: licence always, health certificate (D-10), vehicle registration (new setting, PLACEHOLDER(D-15)). Migration `20261114092000_required_driver_documents.sql`.
- The checklist's Documents step is live (was "coming soon"); Submit stays disabled until all three steps are done.
- The app's web preview gets a typed date field (YYYY-MM-DD), since browsers have no phone date picker.
- Checked end to end in a browser with a fake driver: expiry required, photo and PDF uploads, a web page renamed .png refused by the server, all steps done, submitted, documents locked. Tests: 80 unit/API, 63 database checks.

### 2026-11-14 — M3 task 3.7
- Files are now checked three times: on the phone (type, size), by the storage bucket (limits), and by the new `upload-finalise` Edge Function, which reads the file's first bytes and refuses (and deletes) a file whose content is not what it claims, e.g. a web page renamed to .png.
- Documents are recorded only through `upload-finalise` (new service-only `finalise_driver_document()`; the app can no longer record one itself). Calling it twice is safe. With `uploads.scan_required` on, files wait as "pending scan"; the self-hosted ClamAV scanner is still a placeholder (D-12, before launch).
- Phone upload module (`apps/mobile/src/lib/upload.ts`): camera, photo library or PDF; photos are re-encoded as JPEG with no EXIF, so no GPS position leaves the phone; resumable (TUS) uploads that continue where they stopped after a network drop, keep retrying for about 10 minutes, and are remembered if the app is closed; progress; translated errors (en/om/am).
- Tests: 80 unit/API tests (new: magic bytes, client checks, disguised file refused, licence expiry, TUS upload, no direct recording), 62 database checks.
- Still to prove on a real phone (3.16): pulling the network mid-upload and seeing it resume.

### 2026-11-14 — M3 task 3.6
- Migration `20261114083355_storage_and_driver_documents.sql`: five private buckets (driver-documents, shipment-photos, goods-receipts, payment-proofs, delivery-evidence), each limited to 10 MB and to JPEG/PNG/WebP (plus PDF for documents, receipts and payment proofs). No public links.
- `driver_documents` table (licence, health certificate, vehicle registration, other; status pending review / approved / rejected; expiry date). Rows are added only by `driver_add_document()`, which checks that the file really exists in the driver's own folder and takes its type and size from Storage, not from the app. Audited.
- Storage rules: a driver uploads only into their own folder and only while their registration is editable; a recorded document cannot be deleted. Staff see the document list but open files only through the audited document-url function (task 3.9). `document_access_log` is ready for it.
- Tests: 10 database checks (003_storage.sql), 9 API tests (storage.test.ts), including other drivers, customers and anonymous visitors being refused, no public link, wrong file type refused.

### 2026-11-14 — Fix: email confirmation link (your report)
- The confirmation itself worked; the link then opened the project's default Site URL (`http://localhost:3000`), which a phone cannot load. Now the link opens `/<lang>/auth/confirmed` on the website at `PUBLIC_SITE_URL` (dev: this computer's Wi-Fi address), which says "confirmed, sign in in the app" or explains an expired link.
- Email confirmation turned OFF on the dev project at your request (sign-ups log straight in); must be ON in production (D-05, M8.4).
- Dev project Auth settings updated through the Management API (same as the dashboard's URL Configuration): Site URL = PUBLIC_SITE_URL; Redirect URLs = PUBLIC_SITE_URL/**, localhost:3000/**, exp://**, freightet://**. Mirrored in supabase/config.toml and documented in README.

### 2026-11-14 — M3 tasks 3.4 and 3.5 (mobile)
- Driver Status tab is now the registration checklist: status card (draft, under review, changes requested with the team's note, approved, paused, not approved), steps (details, vehicle, documents "coming soon"), Submit for review.
- Details form: licence number, expiry (phone's own date picker), years of experience, freight experience, regions (chips, 14 regions), routes, emergency contact. Vehicle form: type, brand, model, plate, capacity in kg or tonnes (stored as kg), cargo space in cm, mileage in km or miles.
- Shared zod rules + 9 new unit tests; all text in en/om/am (om/am drafts for review).
- Bug found by the browser check and fixed: right after sign-in the app could jump to the reset-password screen (no role area open until the profile loaded). Navigation now switches only once the role is known.
- Checked end to end on the app's web preview with a fake driver: sign-in, checklist, field errors, vehicle saved, submit, "Under review", details locked.

### 2026-11-14 — M3 task 3.3
- Migration `20261114080908_drivers_and_vehicles.sql` (+ fix `20261114081039`): `regions` (14 Ethiopian regions and chartered cities), `vehicle_categories` (small van, medium truck, lorry, other), `driver_profiles` (created automatically as a draft for every driver), `vehicles` (plate stored normalised and unique, capacity > 0, limit per driver from settings), `driver_submit_for_review()` RPC (checks completeness, locks details while pending, audited).
- Access: drivers see and edit only their own data, only while draft or changes requested; approval fields and vehicle status are staff-only; customers and visitors see nothing.
- Tests: 24 database checks (002_drivers.sql), 5 API tests (drivers.test.ts). A bug in the completeness check (array type) was caught by the tests and fixed.

### 2026-11-14 — M3 task 3.2
- `scripts/create-admin.mjs`: creates a staff account with chosen permissions and a one-time password. Admins come only from a service-role staff list (`pending_admins`) consumed by the sign-up trigger; sign-up can never create an admin.
- Website staff area: `/[lang]/admin/sign-in` → `/setup-mfa` (QR code + key, first time) → `/verify` (every sign-in) → `/admin` dashboard shell (navigation, overview cards for coming queues, sign-out). Pages only open at MFA level aal2; the database enforces it regardless.
- Bugs found and fixed while testing: a commit-time phone check briefly blocked all sign-ups (ran without table rights); a click before the page loaded could submit the form natively (now disabled until ready, and forms post); Next.js kept old admin pages alive with stale state (shared admin state, reset before each step) and a filled-in password after sign-out (forms now clear).
- Checked in a real browser (Edge, scripted) end to end: redirects, wrong password, setup, wrong code, dashboard, sign-out, second sign-in asks only for the code, dashboard blocked without the code, Amharic.

### 2026-11-12 — M3 task 3.1a and design feedback
- Phone + password sign-in: `phone-sign-in` Edge Function (deployed to the dev project), migration `20261112172120_phone_sign_in.sql` (service-role-only lookup, attempt log, limits in app_settings). App sign-in has Email / Phone tabs.
- 6 API tests: session works, unknown phone and wrong password answer identically, bad input, admins refused, block after 5 failures, attempt log private. App path checked with the publishable key.
- CI now runs Edge Functions in the local stack; the self-hosted rehearsal installs them (`deploy/supabase/functions.sh`).
- Your feedback: compact language picker (one button + list), decorative animations removed, no vibration on tabs.

### 2026-11-12 — M3 task 3.1 (mobile)
- App flow: animated brand splash → three-slide onboarding (swipe, parallax, animated dots) → sign up (role cards, name, email, Ethiopian phone, password) / sign in (email; phone tab explains 3.1a) / forgot + reset password (email link opens the app) → customer or driver tabs. Admins see "use the website".
- Route guards (expo-router `Stack.Protected`) by sign-in state and role; the database still enforces everything.
- Login tokens stored in the iOS Keychain / Android Keystore (chunked expo-secure-store), not plain storage.
- Account tab: name, role, email, phone, language (saved to the profile), sign out.
- Shared (`packages/shared`): phone normalisation, zod validation, auth error mapping that never reveals whether an account exists. 27 unit tests.
- Checked against the dev project: sign-in, own profile read, language update, wrong password, duplicate phone refused. Email confirmation is ON there; Supabase's built-in mailer only delivers to team addresses.

### 2026-11-12 — M2 task 2.10
- `deploy/supabase`: pinned self-hosted release, settings overlay (phone provider off, password length 8, MFA on, 10 MiB uploads, database ports on 127.0.0.1 only, pooler file limit), install / migrate / check-settings scripts, operator README.
- "Portability" workflow passes end to end on a fresh self-hosted install. First run found the pooler crashing on GitHub's open-files limit; fixed in the overlay.
- Mobile: coral glow no longer shows a box edge; light-mode cards use cream tones.

### 2026-11-12 — New palette and hero (your request); M2 task 2.9
- Palette changed to navy #14213D, cream #F4EDE0, coral #FF6B5B on web and mobile.
- Landing hero rebuilt after your reference: full-height navy field, animated coral light floating from the bottom centre to the middle, fine vertical lines, centred pill navigation, glass example-booking panel top-right, headline bottom-left, coral call to action, feature row.
- CI workflow added (2.9). First run: database + API tests passed on a Docker-based local Supabase on GitHub; the typecheck job failed because Next.js route types are generated at build time. Fixed with `next typegen` before `tsc`.

### 2026-11-11 — Design pass: fonts and motion (your request)
- Fonts on web and mobile: Bricolage Grotesque (headlines), Fraunces italic (accents), Plus Jakarta Sans (body); Amharic switches to Noto Sans Ethiopic. All bundled or self-hosted.
- Web: staggered hero entrance, drifting glows, self-drawing underline, animated route in the example card, marquee, scroll reveal, hover lifts, button light sweep, blurred sticky header. Honors reduced-motion; content shows without JavaScript.
- Mobile: `Button` component (primary/secondary/outline/ghost, spring press, haptic tap, loading state), custom tab bar (icon + label, pink pill on the active tab, spring animation, selection haptic, safe-area padding), animated welcome screen with a moving route card, animated placeholder screens, cross-fade/slide screen transitions.
- Verified with typecheck, lint, Android/iOS bundles and browser previews. Not yet seen on a physical phone: haptics and native transitions need a look in Expo Go.

### 2026-11-11 — M2 task 2.8
- API test harness: `tests/api/helpers` creates fake customer, driver and admin users, signs in through the public API with the anon key, and can upgrade an admin to MFA (TOTP). `npm run test:api` (14 tests) and `npm run test:all`.
- Tests found a real bug: an admin who had changed a setting could not be deleted (the "updated by" reference blocked it), which left two fake admins behind. Fixed in migration `20261111190614_deleted_user_references.sql`; cleanup now fails loudly; leftovers deleted. Dev project has 0 users.
- Note: API tests leave audit rows behind (the audit log is append-only by design). They are labelled "API test".

### 2026-11-11 — Landing page and brand palette (your request)
- Website landing page at `/en`, `/om`, `/am`: navy hero with bold Inter Tight + Instrument Serif italic accent, pink calls to action, example tracking card (clearly labelled "Example", never live data), how it works, customers/drivers, trust, final CTA, footer. No invented ratings, reviews or statistics.
- 54 landing strings added in en/om/am (om/am machine drafts, flagged for review).
- Mobile app: same palette in the theme; branded welcome screen.
- Checked with headless Edge screenshots at desktop and narrow widths, light and dark mode.

### 2026-11-11 — M2 task 2.5 (mobile navigation skeleton)
- Expo app now has the customer tabs (Bookings, New request, Support, Account) and driver tabs (Status, Jobs, My bids, Deliveries, Account) from ARCHITECTURE §7, as placeholder screens. Tab labels in en/om/am (om/am flagged for review).
- Chosen language is remembered on the device (AsyncStorage).
- Verified: typecheck, lint, Android and iOS JS bundles. Pushed M2.7 to GitHub.

### 2026-11-11 — M2 tasks 2.3, 2.7
- Root `.env` filled in by you; all six values verified (API, CLI link, database password) without displaying them.
- Migration `20261111175222_foundation.sql` applied to the dev project: least-privilege defaults (anon gets nothing), private `app` schema with role helpers (roles read live from `profiles`; admin requires MFA `aal2`), `profiles` (unique E.164 phone, required for customers/drivers), `staff_permissions`, `app_settings` (30 settings, one per open decision), append-only `audit_log`, sign-up trigger that can only create customers or drivers, `admin_update_setting` RPC (permission-checked, audited).
- Tests: `000_rls_enabled_everywhere` (4) and `001_foundation` (20) all pass against the dev project. Anonymous REST calls to every table and the admin RPC are refused.
- First push failed on a check rule in my migration (digits in setting keys); it rolled back cleanly and was fixed before re-applying.

### 2026-11-11 — M2 task 2.1
- Pushed to https://github.com/abdisile/sura-freight (`main`). D-54 still open: confirm the repo should end up under a business-owned account.

### 2026-11-10 — M2 tasks 2.4, 2.5, 2.6, 2.7a
- Decisions recorded: D-03 Next.js website, D-00 demo on Vercel, D-05 sign-up with email + phone + password and sign-in with either (phone sign-in via Edge Function; new D-05a on SMS verification), D-10 health certificate collected, D-39 approved, new D-57 production website hosting. Docs updated to match.
- Monorepo created: `apps/web` (Next.js 16, language in URL `/en` `/om` `/am`, Supabase SSR clients, proxy for language redirect + session refresh), `apps/mobile` (Expo SDK 58, i18next + expo-localization, bundled Noto Sans Ethiopic, lazy Supabase client), `packages/shared` (en/om/am translations, translator, constants).
- `scripts/sync-env.mjs` copies only the public URL + anon key from the root `.env` into the apps and refuses a key that looks like a service role key (tested with fake keys).
- `supabase init` done with project settings adjusted.
- Verified: web lint, typecheck, production build, live check of language redirects and Amharic/Oromo rendering, no Google Fonts requests; mobile typecheck, lint, Android JS bundle export; i18n key check.

### 2026-11-10 — M1 task 1.1
- Read the brief in full (8 pages). Moved it from the project root to `docs/Freight_Ethiopia_Developer_Brief.pdf`.
- Wrote `docs/DECISIONS.md`, `docs/ARCHITECTURE.md`, `docs/MILESTONES.md`, `docs/PROGRESS.md` and `CLAUDE.md`.
