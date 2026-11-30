# Freight Ethiopia website (`apps/web`)

Next.js website for customers, drivers and staff (see `AGENTS.md` for the Next.js version notes).
Local development: from the repository root, `npm run dev:web` (copies the public Supabase URL and
anon key from the root `.env` into `apps/web/.env.local` first).

## Demo deployment on Vercel (fake data only)

The demo may run on Vercel with the development Supabase project and fake data only. Production
hosting is in Ethiopia (D-00, D-57) and uses the `Dockerfile` here instead.

Project settings:

- **Root Directory:** `apps/web`. Keep "Include files outside the Root Directory in the Build Step"
  switched on (the default): the site imports the workspace package `packages/shared`.
- **Framework preset:** Next.js. Install and build commands: the defaults. Vercel finds the npm
  workspace from the lockfile at the repository root; no `vercel.json` is needed.
- **Node.js version:** 22.x (Next.js 16 needs 20.9 or newer).

Environment variables (Production and Preview):

| Variable | Value |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase dashboard → Project Settings → API → Project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase dashboard → Project Settings → API → `anon` public key |
| `NEXT_PUBLIC_SITE_URL` | The deployment's own address, e.g. `https://<project>.vercel.app` (password-reset and confirmation links, metadata) |

Set them **before** the first build: `next.config.ts` reads the Supabase URL at build time to write
the Content Security Policy, so a build without it would block the site's own data requests.
Also add the deployment address to Supabase → Authentication → URL Configuration (Site URL and
Redirect URLs), so email links come back to it.

Never add the service role key (or any other secret) to the Vercel project: the website only ever
uses the public URL and the anon key, and the database's row security decides what each person sees.
