# Operations runbook

**Audience:** whoever keeps the production server running and answers its alerts. Installation is in `docs/DEPLOYMENT.md`. Paths below assume Supabase in `/opt/supabase-project` and the repository in `~/sura-freight`.

## 1. Routine jobs (cron)

Install them as root with `crontab -e`. The server runs on UTC; the times below fall in the quiet hours in Ethiopia (UTC+3).

```cron
# Nightly backup at 02:30 Addis Ababa time, then copy it off the server (section 2)
30 23 * * *  cd /root/sura-freight && BACKUP_AGE_RECIPIENT=age1... sh deploy/supabase/backup.sh /opt/supabase-project /var/backups/freight >> /var/log/freight-backup.log 2>&1 && rsync -a --delete /var/backups/freight/ backup-host:/srv/freight-backups/
# Health check every 5 minutes; emails the on-call address when the state changes
*/5 * * * *  cd /root/sura-freight && sh deploy/supabase/health-check.sh /opt/supabase-project --api https://api.<domain> --site https://<domain>/en --backups /var/backups/freight --alert oncall@<domain> >> /var/log/freight-health.log 2>&1
```

Every Monday the "Restore drill" workflow in GitHub restores a fresh backup onto a new install and runs every test against it. If it fails, treat it like a failed backup.

## 2. Backups and restore

**What a backup holds** (`deploy/supabase/backup.sh`, one folder per night, newest 14 kept):
- all data: bookings, payments, payouts, drivers, documents index, audit log, settings;
- the accounts (passwords as hashes, staff authenticator apps);
- the uploaded files;
- a manifest with counts and checksums.

The database structure itself comes from the migrations in the repository, so the repository version must match (the manifest records it).

**Encryption.** Set `BACKUP_AGE_RECIPIENT` to the public key of an `age` key pair (`age-keygen -o backup-key.txt`). The **private** key file is never stored on the server: keep it offline with the credential register (section 6). Without it, the backups cannot be read by anyone, including you.

**Off the server.** A backup on the same disk is lost with the server. Copy each night to a second machine or disk **in Ethiopia** (D-00), for example with the `rsync` line above. Check now and then that the copy is complete.

**Restoring after a disaster** (new server):
1. Install Supabase as in `docs/DEPLOYMENT.md` sections 2–3 (new secrets are fine).
2. Check out the repository version the backup was taken with (`last_migration` in `manifest.txt` names the last migration file), then:
   ```sh
   sh deploy/supabase/migrate.sh /opt/supabase-project
   sh deploy/supabase/functions.sh /opt/supabase-project
   BACKUP_AGE_IDENTITY=/path/to/backup-key.txt sh deploy/supabase/restore.sh /opt/supabase-project /var/backups/freight/<folder>
   sh deploy/supabase/check-settings.sh /opt/supabase-project https://api.<domain>
   ```
   The restore checks the checksums and the migration version. It replaces all data in one step and compares the counts with the manifest.
3. If the keys changed, rebuild the website with the new publishable key (DEPLOYMENT section 6). The apps need a new build only if the API address changed.
4. Everyone signs in again (sessions are not in backups). Passwords and staff authenticator apps still work.

**How much can be lost.** Up to one day: changes since the last nightly backup. If that is too much once real payments flow, run the backup more often (it is quick and consistent while the system runs), or switch on continuous WAL archiving (section 7, D-63).

## 3. Alerts: what to do

`health-check.sh` prints one line per check. For each `FAIL`:

| Line | First steps |
| --- | --- |
| services not healthy | `cd /opt/supabase-project && docker compose ps -a`, then `docker compose logs --tail 100 <service>`. `docker compose up -d` restarts stopped services. Disk full is the usual cause (next line). |
| sign-in service / database API: HTTP … | Same as above, for `auth`, `rest`, `api-gw` and `db`. |
| website: HTTP … | `docker logs --tail 100 freight-web`; `docker start freight-web`. |
| HTTPS certificate expires in … days | Caddy renews by itself; `docker compose logs caddy`. DNS must still point at the server and ports 80/443 must be open. |
| disk … % used | Old backups: lower `BACKUP_KEEP`. Docker: `docker system prune` (never `prune --volumes`). Files grow with uploads, so plan more disk. |
| newest backup is … hours old | `tail /var/log/freight-backup.log`; run `backup.sh` by hand and read the error. |
| payment(s) waiting for verification | Not technical: tell the payments staff (customers are waiting). |
| uploaded file(s) waiting for the virus scan | The scanner is down or overloaded (D-12); check its container. Until it is fixed, staff cannot open new uploads. |
| failed phone sign-ins in the last hour | Someone may be guessing passwords. The per-number and per-address limits are working (they cause the failures). If it continues, check the addresses in `phone_sign_in_attempts` and block them at the firewall. |
| cannot read the database | `docker compose logs db`; disk space; the `db` container must be healthy. |

## 4. Incidents

**Suspected break-in or leaked key.**
1. Take the system offline if data is being taken: `docker compose stop api-gw`.
2. Write down what you saw and when.
3. Rotate the leaked secret (section 6). Changing `JWT_SECRET` signs everyone out and needs new publishable and secret keys, which means rebuilding the website and the apps.
4. Check `audit_log` and `document_access_log` for who did what. The audit log cannot be edited.
5. Tell the business owner. Legal decides about informing customers and authorities (D-01).

**A staff member leaves.**
- Remove their permissions: `delete from public.staff_permissions where user_id = '<id>'`, run as `supabase_admin`.
- Ban the account: `auth.admin.updateUserById(id, { ban_duration: '876000h' })` from a script.
- Keep the account (do not delete it): the audit log refers to it.

**A staff member lost their authenticator phone.**
1. Confirm who they are in person or by a call to a known number, never by email alone.
2. Run:
   ```sh
   node scripts/reset-staff-mfa.mjs --email <their email> --reason "lost phone; confirmed by call to known number"
   ```
3. They set up a new app at their next sign-in.

Sessions they already have run out within an hour.

**Someone asks for their data, or for it to be deleted.** Bookings, payments and the audit log must be kept for the periods Legal sets (D-01, D-44). Do not delete anything by hand; pass the request to the business owner.

## 5. Changes and updates

Follow `docs/DEPLOYMENT.md` section 10: take a backup first, `--dry-run`, migrate, functions, website. Upgrade Supabase only through `deploy/supabase/SUPABASE_VERSION` after the Portability and Restore-drill workflows pass.

## 6. Credential register

Keep this table filled in **outside** the repository, in the business's password manager or a sealed paper copy. Record who holds each credential and when it was last changed. Never put values in Git, chat or email.

| Credential | Where it is used | Who holds it | Rotate |
| --- | --- | --- | --- |
| Server SSH keys | Server login | Operators (each their own key) | When someone leaves |
| `POSTGRES_PASSWORD` | `/opt/supabase-project/.env` (database, internal services) | Server only | Yearly, or on suspicion |
| `JWT_SECRET`, publishable/anon key, secret/service-role key | `.env`. The publishable key is also in the website image and app builds. The secret key lives only on the server and in Edge Functions. | Server | On suspicion (signs everyone out; rebuild website and apps) |
| `DASHBOARD_USERNAME` / `DASHBOARD_PASSWORD` | Supabase dashboard (Studio) | Operators | Yearly, and when an operator leaves |
| `S3_PROTOCOL_ACCESS_KEY_*` | Storage S3 endpoint (unused) | Server | On suspicion |
| SMTP user and password | `.env` (sign-up and reset emails, alerts) | Server; email provider account owner | As the provider requires |
| Backup encryption private key (`age`) | Restoring backups | Business owner + one operator, offline | Never lose it; replace if exposed (then re-run backups) |
| Staff accounts | Website admin area (password + authenticator) | Each staff member | Their own password; reset via section 4 |
| Domain registrar and DNS | Domains | Business owner | Strong password + two-step login |
| Google Play / Apple developer accounts | App releases (D-53) | Business owner | Two-step login |
| Expo account / `EXPO_TOKEN` | App builds | Business owner, developer | When someone leaves |
| GitHub repository | Code, CI | Business owner (admin), developers | When someone leaves |
| Supabase cloud dev project | Development only (fake data) | Developers | When someone leaves |

## 7. Point-in-time recovery (WAL archiving, D-63)

**Switching it on.** Run `sh deploy/supabase/enable-wal-archive.sh /opt/supabase-project` once. From then on:
- Postgres copies every finished WAL segment, at least every 5 minutes, to `volumes/db/wal-archive`.
- `backup.sh` adds a physical base backup (`base.tar.gz`), its `backup_label`, and an encrypted copy of the install's `.env` (`env.age`). A physical copy keeps the database passwords, so it can only be started with the matching `.env`.
- `backup.sh` deletes archived WAL older than the oldest kept backup.
- Add the archive to the off-server copy every 5 minutes:

  ```cron
  */5 * * * *  rsync -a /opt/supabase-project/volumes/db/wal-archive/ backup-host:/srv/freight-wal/
  ```

**Restoring to a moment** (e.g. just before a mistaken bulk change). Rehearse this once by hand before go-live: the weekly drill covers the nightly data restore, not this procedure.
1. Install Supabase (DEPLOYMENT sections 2–3), then replace its `.env` with the backup's:
   ```sh
   age -d -i backup-key.txt -o /opt/supabase-project/.env env.age
   ```
2. `cd /opt/supabase-project && docker compose stop`
3. Put the base backup in place of the data folder:
   ```sh
   sudo mv volumes/db/data volumes/db/data.old && sudo mkdir -p volumes/db/data/pg_wal
   age -d -i backup-key.txt base.tar.gz.age | sudo tar -xzf - -C volumes/db/data
   sudo cp backup_label volumes/db/data/backup_label
   ```
4. Copy the archived WAL from the off-server copy into `volumes/db/wal-archive`.
5. Tell Postgres where to stop:
   ```sh
   printf "restore_command = 'cp /var/lib/postgresql/wal-archive/%%f %%p'
recovery_target_time = '2026-12-01 10:15:00+03'
recovery_target_action = 'promote'
" | sudo tee -a volumes/db/data/postgresql.auto.conf
   sudo touch volumes/db/data/recovery.signal
   ```
6. Give the files back to the database user. The numbers are the image's `postgres` user, shown by `docker compose run --rm db id postgres`. Then start the database and watch it replay:
   ```sh
   sudo chown -R <uid>:<gid> volumes/db/data
   docker compose up -d db && docker compose logs -f db
   ```
   Wait for "archive recovery complete", then `docker compose up -d`.
7. Run `check-settings.sh` and look at the latest bookings and payments.

## 8. Open

- **Virus scanner** for uploads (D-12): added with the production server.
- **Point-in-time recovery** has not been rehearsed end to end yet (section 7, step list).
