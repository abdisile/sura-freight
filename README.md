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

## Checks

- `npm run typecheck`: TypeScript in all packages
- `npm run lint`: ESLint
- `npm test`: translation key check (more tests are added from Milestone 2)
- `npm run build:web`: production build of the website

## Deploying the website demo to Vercel

Import the repository in Vercel and set **Root Directory** to `apps/web`. Add `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` under Project → Settings → Environment Variables. Never add the service role key.
