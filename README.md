# Freight Ethiopia (working name)

Operator-managed freight booking for Ethiopia: customers, drivers and administration, with a website and Android/iPhone apps on one Supabase backend.

> **Development only. Fake data only.** Supabase cloud and Vercel are used for development and demos. Production must run on verified Ethiopian hosting ([docs/DECISIONS.md](docs/DECISIONS.md) D-00).

| Folder | What it is |
|---|---|
| `apps/web` | Next.js website (customer, driver, admin) |
| `apps/mobile` | Expo app for Android and iPhone (customer, driver) |
| `packages/shared` | Translations (en / om / am), constants, shared types |
| `supabase` | Database migrations, policies, Edge Functions, tests |
| `docs` | Brief, decisions, architecture, milestones, progress |

## Setup

1. Install Node.js 20+ and run `npm install` in this folder.
2. Copy `.env.example` to `.env` and fill in the values. Each line says where to find it in the Supabase dashboard.
   You only edit this one file; `npm run env:sync` copies the **public** URL and anon key into the apps. The service role key is never copied into the apps.
3. Website: `npm run dev:web`, then open http://localhost:3000.
4. Mobile: `npm run dev:mobile`, then scan the QR code with Expo Go (background tracking later needs a development build).
5. Local database (needs Docker Desktop): `npm run db:start`, then `npm run db:reset` applies all migrations.

## Email links (confirm email, reset password)

Set `PUBLIC_SITE_URL` in the root `.env` to an address phones can open: during development this computer's Wi-Fi address (e.g. `http://192.168.100.51:3000`), in production the website's domain. In Supabase (Authentication → URL Configuration) the Site URL must be that address and the Redirect URLs must include `<PUBLIC_SITE_URL>/**`, `exp://**` (Expo Go) and `freightet://**` (installed app). The confirmation link opens `/<lang>/auth/confirmed` on the website, which tells people to sign in in the app.

## Staff (admin) accounts

Admins are never created by sign-up. Create one with the service role key from the root `.env`:

```sh
node scripts/create-admin.mjs --email you@example.com --name "Your Name"
```

It prints a one-time password. Open http://localhost:3000/en/admin, sign in, and connect an authenticator app (Google or Microsoft Authenticator) when asked. Every later sign-in asks for the 6-digit code.

## Website areas

- `/en` landing page · `/en/sign-in`, `/en/sign-up` for customers and drivers · `/en/admin` for staff (two-step sign-in).
- Customers: `/en/customer` (bookings), `/en/customer/new` (request), booking pages with price, payment and live position.
- Drivers: `/en/driver` (registration and status), jobs, bids, deliveries. Starting a journey and sharing the
  truck position happen in the phone app.
- Replace `en` with `om` or `am` for Afaan Oromo or Amharic.

## Translations for reviewers (D-48)

- `npm run i18n:export` writes `docs/translations/review.csv` (key, English, Afaan Oromo, Amharic). It opens in Excel or
  Google Sheets; Ethiopic script shows correctly.
- A reviewer corrects one language column. Then: `npm run i18n:import -- docs/translations/review.csv am "Reviewer name"`
  (or `om`). The texts are updated and the language is marked as reviewed by that person.

## Hosting the website in Ethiopia (D-57)

`apps/web/Dockerfile` builds a self-contained Node server (instructions at the top of the file). Only the public
Supabase URL and anon key are passed in. CI builds and starts the image on every push.

## Live tracking on a real phone (development build)

Expo Go can share the truck position only while the app is open. Background sharing (the driver's
phone in a pocket, screen off) needs a **development build** of the app (MILESTONES 6.5, 6.11):

1. Create a free Expo account, then from `apps/mobile`: `npx eas login`.
2. Add the development launcher (only now: once it is installed, `npx expo start` opens the
   development build instead of Expo Go; use `npx expo start --go` to keep using Expo Go):
   `npx expo install expo-dev-client`
3. Give EAS the two public values (never the service role key):
   `npx eas env:create --environment development --name EXPO_PUBLIC_SUPABASE_URL --value <SUPABASE_URL> --visibility plaintext`
   `npx eas env:create --environment development --name EXPO_PUBLIC_SUPABASE_ANON_KEY --value <SUPABASE_ANON_KEY> --visibility plaintext`
   (and `EXPO_PUBLIC_SITE_URL` the same way).
4. Build: `npx eas build --profile development --platform android` (iPhone needs an Apple
   Developer account or a registered device: `--platform ios`).
5. Install the build from the link EAS prints, run `npx expo start` on this computer and open it.

The development, preview and production builds have their own names ("Freight Ethiopia (Dev)",
"(Preview)") and app identifiers (`apps/mobile/app.config.ts`), so they can sit side by side on one
phone. The identifiers are placeholders until D-53 is decided: do not upload any build to Google Play
or TestFlight before that, because a package name can never change after the first upload.

When a driver starts a journey, Android shows a notification while the position is shared and iPhone
shows the blue location indicator. Sharing stops by itself when the delivery is submitted; the
database also refuses positions outside an active journey.

## Checks

- `npm run typecheck`: TypeScript in all packages
- `npm run lint`: ESLint
- `npm test`: translation key check (more tests are added from Milestone 2)
- `npm run build:web`: production build of the website

## Deploying the website demo to Vercel

Import the repository in Vercel and set **Root Directory** to `apps/web`. Add `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` under Project → Settings → Environment Variables. Never add the service role key.
