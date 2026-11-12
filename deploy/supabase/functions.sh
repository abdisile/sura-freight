#!/bin/sh
#
# Installs this repository's Edge Functions (supabase/functions/*) into a self-hosted Supabase
# install and restarts the functions service. Safe to run again.
#
# Self-hosted Supabase serves every folder in volumes/functions; its own `main` router (and the
# `hello` example) stay untouched. Functions get SUPABASE_URL, SUPABASE_ANON_KEY and
# SUPABASE_SERVICE_ROLE_KEY from the stack's environment, as on Supabase cloud.
#
# Usage:
#   sh deploy/supabase/functions.sh <supabase-project-dir>

set -e

DIR="${1:?Usage: sh deploy/supabase/functions.sh <supabase-project-dir>}"
HERE=$(cd "$(dirname "$0")" && pwd)
SRC="$HERE/../../supabase/functions"
DEST="$DIR/volumes/functions"

[ -d "$DEST" ] || { echo "ERROR: $DEST not found (is $DIR a Supabase install?)" >&2; exit 1; }

for fn in "$SRC"/*/; do
    name=$(basename "$fn")
    case "$name" in
        _*|main) continue ;;   # shared helpers are copied with each function; never replace the router
    esac
    rm -rf "${DEST:?}/$name"
    cp -R "$fn" "$DEST/$name"
    if [ -d "$SRC/_shared" ]; then
        rm -rf "${DEST:?}/_shared"
        cp -R "$SRC/_shared" "$DEST/_shared"
    fi
    echo "Installed function: $name"
done

( cd "$DIR" && docker compose restart functions >/dev/null && docker compose up -d --wait functions >/dev/null )
echo "Functions service restarted."
