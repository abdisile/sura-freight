#!/bin/sh
#
# Restores a backup made by backup.sh onto a Supabase install (M8.5, docs/RUNBOOK.md).
#
# Meant for a FRESH install (a new server after a disaster, or the restore drill): every row of our
# data, the accounts and the file index is REPLACED. Run migrate.sh on the target first, from the same
# repository version as the backup (the manifest records the last migration; this script checks it).
#
# Afterwards everyone signs in again (sessions are not restored). Passwords and staff authenticator
# apps keep working. The website and apps need the new server's URL and publishable key if they changed.
#
# Usage:
#   sh deploy/supabase/restore.sh <supabase-project-dir> <backup-folder> [--yes]
# Encrypted backups: set BACKUP_AGE_IDENTITY to the private key file (`age` must be installed).

set -eu

DIR="${1:?Usage: sh deploy/supabase/restore.sh <supabase-project-dir> <backup-folder> [--yes]}"
BACKUP="${2:?Usage: sh deploy/supabase/restore.sh <supabase-project-dir> <backup-folder> [--yes]}"
YES=""
[ "${3:-}" = "--yes" ] && YES=1
BACKUP=$(cd "$BACKUP" && pwd)

in_db() { (cd "$DIR" && docker compose exec -T db "$@"); }
sql() { in_db psql -h localhost -U supabase_admin -d postgres -v ON_ERROR_STOP=1 -tA -c "$1"; }
value() { grep "^$1=" "$BACKUP/manifest.txt" | head -n1 | cut -d= -f2-; }

echo "=== Restore $BACKUP into $DIR ==="

# 1. The files are what the manifest says they are.
grep '^sha256 ' "$BACKUP/manifest.txt" | sed 's/^sha256 //' | (cd "$BACKUP" && sha256sum -c --quiet -) \
    || { echo "ERROR: a backup file does not match its checksum." >&2; exit 1; }
echo "  checksums ok"

# 2. Decrypt into a private temporary folder if needed.
WORK=$(mktemp -d)
trap 'rm -rf "$WORK"' EXIT
for f in data.dump files.tar.gz; do
    if [ -f "$BACKUP/$f.age" ]; then
        [ -n "${BACKUP_AGE_IDENTITY:-}" ] || { echo "ERROR: encrypted backup: set BACKUP_AGE_IDENTITY." >&2; exit 1; }
        age -d -i "$BACKUP_AGE_IDENTITY" -o "$WORK/$f" "$BACKUP/$f.age"
    else
        cp "$BACKUP/$f" "$WORK/$f"
    fi
done

# 3. The target has exactly the same database structure.
want=$(value last_migration)
have=$(sql "select max(version) from supabase_migrations.schema_migrations")
if [ "$want" != "$have" ]; then
    echo "ERROR: the backup was taken at migration $want, this install is at $have." >&2
    echo "       Check out the matching repository version and run migrate.sh first." >&2
    exit 1
fi
echo "  same migrations ($have)"

if [ -z "$YES" ]; then
    printf "This REPLACES all data and files on this install. Type 'restore' to continue: "
    read -r answer
    [ "$answer" = "restore" ] || { echo "Stopped; nothing changed."; exit 1; }
fi

# 4. No traffic and no writers while restoring.
(cd "$DIR" && docker compose stop api-gw auth rest realtime functions >/dev/null)

# 5. Data, in one transaction: empty the tables, load the backup with triggers paused (rows are
#    restored exactly as they were, nothing is derived or audited twice), check, commit.
truncate_list=$(sql "select string_agg(format('%I.%I', schemaname, tablename), ', ')
                      from pg_tables where schemaname in ('public', 'app')")
in_db pg_restore --data-only -f - < "$WORK/data.dump" > "$WORK/data.sql"
{
    echo "begin;"
    echo "set session_replication_role = replica;"
    echo "truncate $truncate_list, auth.users, storage.objects cascade;"
    cat "$WORK/data.sql"
    echo "commit;"
} | in_db psql -h localhost -U supabase_admin -d postgres -v ON_ERROR_STOP=1 -q -o /dev/null
echo "  data restored"

# 6. Files, written inside the Storage container.
(cd "$DIR" && docker compose exec -T storage sh -c 'rm -rf /var/lib/storage/* && tar -xzf - -C /var/lib/storage') < "$WORK/files.tar.gz"
echo "  files restored"

(cd "$DIR" && docker compose up -d --wait >/dev/null)

# 7. Counts match the manifest.
fail=0
for item in "users:auth.users" "shipments:public.shipments" "payments:public.payments" "stored_files:storage.objects"; do
    name=${item%%:*}; table=${item#*:}
    got=$(sql "select count(*) from $table")
    if [ "$got" = "$(value "$name")" ]; then echo "  ok    $name: $got"; else echo "  FAIL  $name: backup $(value "$name"), restored $got"; fail=1; fi
done
[ "$fail" -eq 0 ] || exit 1
echo "Restore complete. Everyone signs in again; run check-settings.sh and the API tests next."
