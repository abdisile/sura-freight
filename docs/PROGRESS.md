# Progress log

## Status
- **Current milestone:** M2 — Hosting and security foundation (M1 decisions recorded 2026-11-10; M1 open items continue in parallel)
- **Current task:** 2.3 — you create the Supabase dev project and paste values into the root `.env`
- **Next code task:** 2.7 — foundation migration (profiles, roles, settings, audit log, RLS helpers)

## Blocked / waiting on you
- **2.3** Root `.env` values (see `.env.example`; each line says where to find it in the Supabase dashboard).
- **2.2** Docker Desktop is not installed. The local Supabase stack (`npm run db:start`) and the database tests need it.
- **Launch gates:** D-00 (Ethiopian production hosting; demo uses Supabase cloud + Vercel with fake data) and D-01 (legal review).

## Known limitations
- Hermes bytecode compilation fails locally on this Windows machine (`spawn UNKNOWN` launching `hermesc.exe`). The JS bundle builds with `--no-bytecode`; EAS cloud builds are unaffected. Recheck when doing local native builds.
- Mobile session storage is AsyncStorage for now; task 3.1 moves it to encrypted storage before real sign-in.
- Afaan Oromo and Amharic strings are machine-drafted and all marked for fluent-speaker review (D-48).

---

## Log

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
