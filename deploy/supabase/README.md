# Self-hosted Supabase for Freight Ethiopia

Production must run on verified Ethiopian hosting (docs/DECISIONS.md, D-00). These files install the official self-hosted Supabase release this project is tested against and apply the project's settings and database on top.

The same scripts run in GitHub on every change to the database (workflow "Portability"), so what is tested is what the operator runs.

| File | Purpose |
|---|---|
| `SUPABASE_VERSION` | The Supabase release in use (e.g. `self-hosted/v0.8.4`). Change it deliberately, then let the Portability workflow pass before upgrading a server. |
| `docker-compose.freight.yml` | Project settings layered on Supabase's own compose file. Mirrors `supabase/config.toml`. No secrets. |
| `install.sh` | Runs Supabase's setup script for the pinned release (new secrets, images), then adds our settings. |
| `migrate.sh` | Applies `supabase/migrations` to the running install. Safe to repeat. |
| `functions.sh` | Installs `supabase/functions/*` (e.g. phone sign-in) into the install and restarts the functions service. |
| `check-settings.sh` | Confirms our settings are active on a running install. |
| `check-client-ip.sh` | Confirms the phone sign-in limit sees each visitor's real address, not a faked one (docs/SECURITY_REVIEW.md). Run it through the public HTTPS address after installing. |
| `db-url.mjs` | Prints the local database address for the scripts above (contains the password: never log it). |

## Requirements

- A Linux server (Ubuntu or Debian recommended), 4 CPU / 8 GB RAM / 80 GB disk to start (sizing and the full production guide: docs/DEPLOYMENT.md).
- Docker Engine with the Compose plugin (`install.sh` installs it unless you pass `--skip-deps`).
- Node.js 20+ and a clone of this repository on the server (for `migrate.sh`).
- `curl`, `jq`, `openssl`, `git`.

## First install

```sh
git clone https://github.com/abdisile/sura-freight.git && cd sura-freight
npm ci
sh deploy/supabase/install.sh --parent-dir /opt
```

Then edit `/opt/supabase-project/.env` before starting anything:

| Variable | Set it to |
|---|---|
| `SUPABASE_PUBLIC_URL` | `https://api.<your-domain>` |
| `API_EXTERNAL_URL` | `https://api.<your-domain>/auth/v1` |
| `SITE_URL` | The website address, e.g. `https://<your-domain>` |
| `ADDITIONAL_REDIRECT_URLS` | `https://<your-domain>/**,freightet://**` |
| `SMTP_*`, `SMTP_ADMIN_EMAIL`, `SMTP_SENDER_NAME` | The approved email server (D-50). Until then, emails go to the built-in test mailbox only. |
| `PROXY_DOMAIN`, `CERTBOT_EMAIL` | For the HTTPS proxy below. |
| `OPENAI_API_KEY` | Leave empty. It sends dashboard content to a service abroad (D-50). |

The setup script already generated every password and key in that file. Do not reuse values from any other environment.

Add HTTPS (Caddy, automatic certificates) and start:

```sh
cd /opt/supabase-project
sh run.sh config add caddy
sh run.sh start
```

Load the database and check the result:

```sh
cd ~/sura-freight
sh deploy/supabase/migrate.sh /opt/supabase-project
sh deploy/supabase/functions.sh /opt/supabase-project
sh deploy/supabase/check-settings.sh /opt/supabase-project https://api.<your-domain>
```

## Giving the website and apps their keys

The website and the apps only ever get the URL and the **publishable** key:

```sh
cd /opt/supabase-project && sh run.sh secrets
```

Use `SUPABASE_PUBLIC_URL` and `SUPABASE_PUBLISHABLE_KEY`. The secret key (`SUPABASE_SECRET_KEY`) stays on the server: it is for Edge Functions and admin scripts only (CLAUDE.md).

## Deploying new database changes

```sh
cd ~/sura-freight && git pull && npm ci
# take a backup first (docs/RUNBOOK.md)
sh deploy/supabase/migrate.sh /opt/supabase-project --dry-run   # shows what would change
sh deploy/supabase/migrate.sh /opt/supabase-project
sh deploy/supabase/functions.sh /opt/supabase-project
```

## Upgrading Supabase

1. Change `SUPABASE_VERSION` in a pull request and let the Portability workflow pass.
2. On the server: take a backup, then run Supabase's `update.sh` in `/opt/supabase-project` (see the official update guide), then copy `docker-compose.freight.yml` from this folder into it again.
3. `sh run.sh pull && sh run.sh recreate`, then run `check-settings.sh`.

## What the settings overlay changes, and why

- **Phone sign-up through Supabase is off.** Phone + password sign-in goes through our own server function (D-05). Upstream turns it on with automatic confirmation, which would accept any unverified phone number.
- **Passwords need at least 8 characters**, the same as in development.
- **Authenticator-app MFA is on**, which admin actions require (D-49).
- **Uploads are capped at 10 MB** (D-12). Each storage bucket sets its own, stricter limits in the migrations.
- **The database is never published to the internet.** Its ports listen on the server itself (127.0.0.1) only. Administrators connect through an SSH tunnel.
- **The pooler may open up to 100,000 files**, so it starts on every Docker host.
