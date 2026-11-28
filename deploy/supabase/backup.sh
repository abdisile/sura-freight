#!/bin/sh
#
# Backup of a self-hosted Freight Ethiopia install (M8.5, docs/RUNBOOK.md). Run nightly (cron).
#
# Writes <backup-root>/<UTC time>/ containing:
#   data.dump     the data: everything in the `public` and `app` schemas, the accounts (auth users,
#                 sign-in identities, authenticator factors) and the file index (storage.objects).
#                 pg_dump custom format, data only: the structure comes from the migrations.
#   files.tar.gz  the uploaded files (Storage's file folder).
#   manifest.txt  time, Supabase release, last migration, row counts and SHA-256 of each file.
# With BACKUP_AGE_RECIPIENT set (an `age` public key), data.dump and files.tar.gz are encrypted
# (.age) and the unencrypted copies removed: backups hold personal data. Keep the private key
# off the server (credential register).
#
# Keeps the newest BACKUP_KEEP backups (default 14). Copy the backup folder to a second disk or a
# second machine in Ethiopia after each run (D-00); a backup on the same disk is not a backup.
#
# Usage:
#   sh deploy/supabase/backup.sh <supabase-project-dir> [backup-root]     (default /var/backups/freight)

set -eu

DIR="${1:?Usage: sh deploy/supabase/backup.sh <supabase-project-dir> [backup-root]}"
ROOT="${2:-/var/backups/freight}"
KEEP="${BACKUP_KEEP:-14}"
HERE=$(cd "$(dirname "$0")" && pwd)
STAMP=$(date -u +%Y%m%dT%H%M%SZ)
OUT="$ROOT/$STAMP"

umask 077
mkdir -p "$OUT"

in_db() { (cd "$DIR" && docker compose exec -T db "$@"); }
sql() { in_db psql -h localhost -U supabase_admin -d postgres -v ON_ERROR_STOP=1 -tA -c "$1"; }

# 1. Data (consistent snapshot: pg_dump runs in one transaction).
in_db pg_dump -h localhost -U supabase_admin -d postgres -Fc --data-only \
    -t 'public.*' -t 'app.*' -t auth.users -t auth.identities -t auth.mfa_factors -t storage.objects \
    > "$OUT/data.dump"

# 2. Files, read inside the Storage container (they belong to it on the host).
(cd "$DIR" && docker compose exec -T storage tar -czf - -C /var/lib/storage .) > "$OUT/files.tar.gz"

# 2b. With WAL archiving on (enable-wal-archive.sh, D-63): a physical base backup too, the starting
#     point for point-in-time recovery. Low-level backup API, because the image allows no replication
#     connections: start, copy the data folder, stop (which returns the label file the copy needs).
#     A physical copy keeps this install's database passwords, so restoring it needs this install's
#     .env as well: it is saved alongside, but only encrypted (BACKUP_AGE_RECIPIENT).
if [ "$(sql "show archive_mode")" = "on" ]; then
    in_db sh -c '
        set -e
        rm -f /tmp/freight-base.tar.gz /tmp/freight-backup_label
        psql -h localhost -U supabase_admin -d postgres -v ON_ERROR_STOP=1 -q -tA <<SQL
select pg_backup_start(label => '"'"'freight-nightly'"'"', fast => true);
\! tar -czf /tmp/freight-base.tar.gz -C /var/lib/postgresql/data --exclude=./pg_wal --exclude=./postmaster.pid --exclude=./postmaster.opts .
\o /tmp/freight-backup_label
select labelfile from pg_backup_stop(wait_for_archive => true);
\o
SQL'
    in_db cat /tmp/freight-base.tar.gz > "$OUT/base.tar.gz"
    in_db cat /tmp/freight-backup_label > "$OUT/backup_label"
    in_db rm -f /tmp/freight-base.tar.gz /tmp/freight-backup_label
    if [ -n "${BACKUP_AGE_RECIPIENT:-}" ]; then
        age -r "$BACKUP_AGE_RECIPIENT" -o "$OUT/env.age" "$DIR/.env"
    else
        echo "NOTE: set BACKUP_AGE_RECIPIENT so the install's .env is kept (encrypted) for a physical restore." >&2
    fi
fi

# 3. Manifest.
{
    echo "backup_time_utc=$STAMP"
    echo "supabase_release=$(cat "$HERE/SUPABASE_VERSION")"
    echo "last_migration=$(sql "select max(version) from supabase_migrations.schema_migrations")"
    echo "users=$(sql "select count(*) from auth.users")"
    echo "shipments=$(sql "select count(*) from public.shipments")"
    echo "payments=$(sql "select count(*) from public.payments")"
    echo "stored_files=$(sql "select count(*) from storage.objects")"
} > "$OUT/manifest.txt"

# 4. Optional encryption.
if [ -n "${BACKUP_AGE_RECIPIENT:-}" ]; then
    for f in data.dump files.tar.gz $( [ -f "$OUT/base.tar.gz" ] && echo base.tar.gz ); do
        age -r "$BACKUP_AGE_RECIPIENT" -o "$OUT/$f.age" "$OUT/$f"
        rm -f "$OUT/$f"
    done
fi

(cd "$OUT" && for f in data.dump* files.tar.gz* base.tar.gz* backup_label env.age; do [ -f "$f" ] && sha256sum "$f"; done) | sed 's/^/sha256 /' >> "$OUT/manifest.txt"

# 5. Keep the newest $KEEP backups.
ls -1d "$ROOT"/*/ 2>/dev/null | sort | head -n -"$KEEP" | while read -r old; do rm -rf "$old"; done

# 6. Archived WAL older than the oldest kept base backup is no longer needed.
oldest_label=$(ls -1 "$ROOT"/*/backup_label 2>/dev/null | sort | head -n1)
if [ -n "$oldest_label" ]; then
    first_wal=$(sed -n 's/^START WAL LOCATION: .*(file \([0-9A-F]*\)).*/\1/p' "$oldest_label")
    [ -n "$first_wal" ] && in_db pg_archivecleanup /var/lib/postgresql/wal-archive "$first_wal"
fi

size=$(du -sh "$OUT" | cut -f1)
echo "Backup written: $OUT ($size)"
grep -E '^(last_migration|users|shipments|payments|stored_files)=' "$OUT/manifest.txt" | sed 's/^/  /'
