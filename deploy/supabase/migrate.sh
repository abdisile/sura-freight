#!/bin/sh
#
# Applies this repository's database migrations (supabase/migrations) to a self-hosted
# Supabase install running on this machine. Safe to run again: migrations that are already
# applied are skipped.
#
# Usage:
#   sh deploy/supabase/migrate.sh <supabase-project-dir> [--dry-run]
#
# Requires: Node.js with `npm ci` done in this repository, and the stack running.
# Always take a database backup before running this on production.

set -e

DIR="${1:?Usage: sh deploy/supabase/migrate.sh <supabase-project-dir> [--dry-run]}"
shift
DRY_RUN=""
[ "${1:-}" = "--dry-run" ] && DRY_RUN="--dry-run"

HERE=$(cd "$(dirname "$0")" && pwd)
REPO=$(cd "$HERE/../.." && pwd)
DIR=$(cd "$DIR" && pwd)

DB_URL=$(node "$HERE/db-url.mjs" "$DIR")

cd "$REPO"
# shellcheck disable=SC2086
npx supabase db push --remote="$DB_URL" --yes $DRY_RUN

if [ -z "$DRY_RUN" ]; then
    # Tell the REST API to pick up new tables and functions right away.
    docker exec supabase-db psql -U postgres -d postgres -qc "notify pgrst, 'reload schema'"
    echo "Migrations applied and API schema reloaded."
fi
