# Production deployment

**Audience:** the person installing Freight Ethiopia on the production server in Ethiopia. **Status:** the Supabase part is rehearsed automatically on every database change (GitHub workflow "Portability"). The website part has been run locally with Docker (CI job "web-docker"). The full guide is first run for real in M8.4.

Production holds real people's data, so nothing here may be done before the launch gates are met.

## 0. Before you start

| Gate | What must be true | Where |
| --- | --- | --- |
| D-00 | A hosting contract with written evidence that the server and its backups are in Ethiopia | `docs/DECISIONS.md` |
| D-01 | Legal review complete | `docs/DECISIONS.md` |
| D-50 | Email (and any SMS) provider approved; nothing sends data abroad without approval | `docs/DECISIONS.md` |
| D-53 | App identifiers confirmed (they can never change after the first store upload) | `docs/DECISIONS.md` |
| D-60–D-62 | Security-review questions answered | `docs/DECISIONS.md` |
| M8.1 | Security review done (`docs/SECURITY_REVIEW.md`) | |

You need:
- two domain names, the website (`<domain>`) and the API (`api.<domain>`), both pointing at the server;
- an SSH key for the server;
- the approved SMTP account.

## 1. What runs where

```
 visitors ──HTTPS 443──▶ Caddy ──▶ api-gw (Envoy) ──▶ auth · rest · realtime · storage · functions
   (browsers, apps)       │                                   │
                          │                                   └──▶ db (Postgres) ◀── supavisor (127.0.0.1 only)
                          └──▶ website (Next.js container, <domain>)
```

- **Internet-facing:** only Caddy (ports 80 and 443), which handles HTTPS certificates automatically. With the Caddy add-on the gateway has no public port. Without Caddy it would be reachable over plain HTTP, so **Caddy is not optional**.
- **Database ports:** listen on the server itself only (`docker-compose.freight.yml`). Administrators reach the database through an SSH tunnel.
- **Sizing:** 4 CPU, 8 GB RAM and 80 GB disk to start. Uploaded files are 10 MB at most. Keep backups on a second disk or a second machine in Ethiopia (section 9).

## 2. Prepare the server

Use Ubuntu LTS (or Debian), fully updated:

```sh
sudo apt update && sudo apt full-upgrade -y
sudo apt install -y unattended-upgrades git curl jq openssl
sudo dpkg-reconfigure -plow unattended-upgrades        # security updates install themselves
```

- **SSH:** keys only. Set `PasswordAuthentication no` in `/etc/ssh/sshd_config`, then `sudo systemctl restart ssh`.
- **Firewall:** allow SSH, HTTP and HTTPS only:

  ```sh
  sudo ufw allow OpenSSH && sudo ufw allow 80,443/tcp && sudo ufw enable
  ```

  Docker-published ports bypass `ufw`. That is why the database ports bind to `127.0.0.1` and the gateway has no published port.
- **Software:** install Node.js 22 LTS. The Supabase installer adds Docker.
- **Clock:** keep the server on UTC. The apps show Ethiopian time themselves (D-47).

## 3. Install Supabase

Follow `deploy/supabase/README.md` (first install, `.env` values, HTTPS with Caddy). Then check these production settings in `/opt/supabase-project/.env` before the first start:

| Setting | Production value | Why |
| --- | --- | --- |
| `ENABLE_EMAIL_AUTOCONFIRM` | `false` (the upstream default) | Email confirmation is **on** in production. It is off only on the dev project, for testing (D-05). |
| `SMTP_*`, `SMTP_ADMIN_EMAIL`, `SMTP_SENDER_NAME` | The approved provider (D-50) | Confirmation and password-reset emails |
| `SITE_URL` | `https://<domain>` | Links in emails |
| `ADDITIONAL_REDIRECT_URLS` | `https://<domain>/**,freightet://**` | Only the real site and the app. No `localhost`, no LAN addresses. |
| `SUPABASE_PUBLIC_URL`, `API_EXTERNAL_URL` | `https://api.<domain>`, `https://api.<domain>/auth/v1` | |
| `PROXY_DOMAIN` | `api.<domain>` | Caddy's certificate |
| `DISABLE_SIGNUP` | `false` | Customers and drivers sign up themselves. Staff accounts come only from the admin script (section 5). |
| `DASHBOARD_PASSWORD` | Keep the generated one; store it in the credential register | It protects the Supabase dashboard (Studio) at `https://api.<domain>/` |
| `S3_PROTOCOL_ACCESS_KEY_*` | Keep the generated values secret | They bypass every storage rule. Nothing in this project uses them. |
| `OPENAI_API_KEY` | Empty | Sends dashboard content abroad (D-50) |

The project's own settings (password length 8, built-in phone sign-up off, anonymous sign-in off, authenticator MFA on, refresh-token rotation, only the `public` schema exposed, 10 MB uploads, database ports on 127.0.0.1, `CLIENT_IP_PROXY_HOPS`) come from `deploy/supabase/docker-compose.freight.yml`. Do not change them by hand.

**Two hardening steps** in `/opt/supabase-project/volumes/proxy/caddy/Caddyfile`:
- Remove `/mcp` from the `@supabase_api` path list. It is an endpoint for AI tools, which would send data abroad (D-50). Nothing in this project uses it.
- The dashboard (Studio) is served at the root of `api.<domain>` behind the dashboard password. If staff do not need it from outside, delete the final `handle { … }` block and reach Studio through an SSH tunnel instead: `ssh -L 3000:localhost:3000`, after publishing Studio on 127.0.0.1 only.

## 4. Database, functions and checks

From the repository clone on the server:

```sh
sh deploy/supabase/migrate.sh /opt/supabase-project              # all migrations; safe to repeat
sh deploy/supabase/functions.sh /opt/supabase-project            # phone sign-in, uploads, document links
sh deploy/supabase/check-settings.sh /opt/supabase-project https://api.<domain>
sh deploy/supabase/check-client-ip.sh /opt/supabase-project https://api.<domain>
```

Run the last command **from a computer outside the server's network** (or pass its result on). It checks that the phone sign-in limit sees each visitor's real address:
- **"faked address was used":** anyone can dodge the limit.
- **"private address":** every visitor shares the proxy's address, and 20 failed attempts by anyone would block phone sign-in for all.

Fix the proxy chain or `CLIENT_IP_PROXY_HOPS` before going live. It is the number of our own proxies in front of the API gateway: 1 with Caddy, the default. Never put the gateway on the internet without Caddy.

The nightly location clean-up (`purge-old-locations`, pg_cron) is installed by the migrations. It deletes nothing until `tracking.retention_days` is set (D-44, after legal confirmation).

## 5. First staff account

On the server, put the URL and the **secret** key in the repository's root `.env`. This is the only place the secret key may live outside Supabase itself:

```sh
SUPABASE_URL=https://api.<domain>
SUPABASE_SERVICE_ROLE_KEY=<SUPABASE_SECRET_KEY from: cd /opt/supabase-project && sh run.sh secrets>
```

Then:

```sh
node scripts/create-admin.mjs --email <staff email> --name "<Full name>"     # all permissions for the first admin
```

- The script prints a one-time password.
- At first sign-in on `https://<domain>/en/admin/sign-in` the staff member must set up an authenticator app before any admin page opens.
- Further staff get only the permissions they need, e.g. `--permissions verify_payments,record_payouts`.
- Remove the secret key from `.env` afterwards, or keep the file readable by root only.

## 6. Website

Build the image with the **public** values only. The secret key must never be given to the website (CLAUDE.md):

```sh
docker build -f apps/web/Dockerfile \
  --build-arg NEXT_PUBLIC_SUPABASE_URL=https://api.<domain> \
  --build-arg NEXT_PUBLIC_SUPABASE_ANON_KEY=<SUPABASE_PUBLISHABLE_KEY> \
  --build-arg NEXT_PUBLIC_SITE_URL=https://<domain> \
  -t freight-web .
docker run -d --name freight-web --restart unless-stopped --network supabase_default freight-web
```

Then add the site to the Caddyfile and restart Caddy (`cd /opt/supabase-project && docker compose restart caddy`):

```
<domain> {
    reverse_proxy freight-web:3000
    header -server
}
```

Check the security headers with `curl -sI https://<domain>/en`:
- `content-security-policy` names only the site and `https://api.<domain>`;
- `x-frame-options: DENY`;
- `strict-transport-security` is present.

The Supabase address is built into the image, so rebuild after changing it.

## 7. Apps

Production builds point at the production API through EAS environment variables (public values only):

```sh
cd apps/mobile
npx eas env:create --environment production --name EXPO_PUBLIC_SUPABASE_URL --value https://api.<domain> --visibility plaintext
npx eas env:create --environment production --name EXPO_PUBLIC_SUPABASE_ANON_KEY --value <SUPABASE_PUBLISHABLE_KEY> --visibility plaintext
npx eas env:create --environment production --name EXPO_PUBLIC_SITE_URL --value https://<domain> --visibility plaintext
```

Store builds wait for D-53 (app identifiers) and the store accounts (7.8).

## 8. Settings to confirm (app_settings)

Staff with `manage_settings` change these through `admin_update_setting`. Every change is type-checked and audited.

| Setting | Production value | Decision |
| --- | --- | --- |
| `admin.require_mfa` | `true` | D-49 |
| `release.driver_details_after` | `"paid"` (cannot be earlier) | D-39 |
| `uploads.scan_required` | `true` once the virus scanner runs | D-12 |
| `tracking.retention_days` | The period Legal confirms | D-44 |
| `payment_accounts` rows | The business's real bank and mobile-money accounts. Replace the two FAKE placeholders. | D-30 |

## 9. Backups

Set them up before any real data arrives: database dumps, continuous WAL archiving, and copies of the storage files, kept on a second disk or machine in Ethiopia. Then run the restore drill (M8.5, AT8): restore onto a fresh server and run the API tests against the copy. Details: `docs/RUNBOOK.md`.

## 10. Updating

```sh
cd ~/sura-freight && git pull && npm ci
# back up first (section 9)
sh deploy/supabase/migrate.sh /opt/supabase-project --dry-run    # shows what would change
sh deploy/supabase/migrate.sh /opt/supabase-project
sh deploy/supabase/functions.sh /opt/supabase-project
# website: rebuild the image (section 6), then: docker rm -f freight-web && docker run … (same command)
```

Upgrade Supabase itself only by changing `deploy/supabase/SUPABASE_VERSION` in the repository, and only after the Portability workflow has passed with the new version.

## 11. Go-live checklist

- [ ] Section 0 gates are all approved and filed.
- [ ] `check-settings.sh` and `check-client-ip.sh` pass against `https://api.<domain>`.
- [ ] Email confirmation works: sign up with a new address, the email arrives, the link opens the site.
- [ ] Phone sign-in works from a phone on mobile data.
- [ ] The first admin signs in with an authenticator app, and the dashboard counts load.
- [ ] Security headers present (section 6).
- [ ] The FAKE payment accounts are replaced (section 8).
- [ ] A backup has been taken and the restore drill passed (section 9).
- [ ] Monitoring alerts reach the on-call person (`docs/RUNBOOK.md`).
- [ ] The dev project's fake data is not copied to production. Production starts empty.
