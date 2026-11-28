#!/bin/sh
#
# Turns on continuous WAL archiving (point-in-time recovery) for a self-hosted install (M8.5, D-63).
# Safe to run again. Restarts the database (a few seconds without service).
#
# Usage (as root, or a user that may use sudo):
#   sh deploy/supabase/enable-wal-archive.sh <supabase-project-dir>

set -eu

DIR="${1:?Usage: sh deploy/supabase/enable-wal-archive.sh <supabase-project-dir>}"
HERE=$(cd "$(dirname "$0")" && pwd)
ARCHIVE="$DIR/volumes/db/wal-archive"
SUDO=""; [ "$(id -u)" -ne 0 ] && SUDO="sudo"

# The archive folder must belong to the database's own user inside the container.
uid=$(cd "$DIR" && docker compose exec -T db id -u postgres)
gid=$(cd "$DIR" && docker compose exec -T db id -g postgres)
$SUDO mkdir -p "$ARCHIVE"
$SUDO chown "$uid:$gid" "$ARCHIVE"
$SUDO chmod 700 "$ARCHIVE"

cp "$HERE/docker-compose.wal.yml" "$DIR/docker-compose.wal.yml"
(cd "$DIR" && sh run.sh config add wal >/dev/null && docker compose up -d --wait db >/dev/null)

# Prove it: force a segment switch and wait until Postgres reports it archived.
sql() { (cd "$DIR" && docker compose exec -T db psql -h localhost -U supabase_admin -d postgres -tA -c "$1"); }
before=$(sql "select archived_count from pg_stat_archiver")
sql "select pg_switch_wal()" >/dev/null
for _ in $(seq 1 30); do
    now=$(sql "select archived_count from pg_stat_archiver")
    [ "$now" -gt "$before" ] && break
    sleep 1
done
failed=$(sql "select failed_count from pg_stat_archiver")
echo "=== WAL archiving ==="
echo "  archive_mode: $(sql "show archive_mode")"
echo "  segments archived: $now (failed attempts: $failed)"
if [ "$now" -le "$before" ]; then
    echo "  FAIL: no segment was archived. Check: docker compose logs db" >&2
    exit 1
fi
echo "  ok    WAL segments are being archived to $ARCHIVE"
