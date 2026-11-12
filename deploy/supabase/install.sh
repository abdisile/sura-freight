#!/bin/sh
#
# Installs the official self-hosted Supabase release this project is tested against
# (see SUPABASE_VERSION), then layers the Freight Ethiopia settings on top.
#
# It runs Supabase's own setup script, which creates the project folder, generates fresh
# secrets and API keys, and downloads the Docker images. It does NOT start anything.
#
# Usage (on the Linux server, or in CI):
#   sh deploy/supabase/install.sh [--parent-dir <dir>] [--yes] [--skip-deps]
#
#   --parent-dir <dir>  Where to create the "supabase-project" folder (default: current folder)
#   --yes               Do not ask questions; keep the default URLs (edit .env afterwards)
#   --skip-deps         Do not install git / Docker (use when they are already installed)
#
# Afterwards:
#   cd <dir>/supabase-project
#   edit .env             # domain, SITE_URL, SMTP ... (see README.md)
#   sh run.sh start

set -e

HERE=$(cd "$(dirname "$0")" && pwd)
REF=$(tr -d ' \r\n' < "$HERE/SUPABASE_VERSION")
PARENT_DIR=$(pwd)
PROJECT_NAME="supabase-project"
SETUP_ARGS=""

while [ $# -gt 0 ]; do
    case "$1" in
        --parent-dir) PARENT_DIR="$2"; shift 2 ;;
        --yes|-y) SETUP_ARGS="$SETUP_ARGS --yes"; shift ;;
        --skip-deps) SETUP_ARGS="$SETUP_ARGS --skip-deps"; shift ;;
        -h|--help) sed -n '2,20p' "$0" | sed 's/^# \{0,1\}//'; exit 0 ;;
        *) echo "Unknown option: $1" >&2; exit 1 ;;
    esac
done

case "$REF" in
    self-hosted/v[0-9]*) ;;
    *) echo "ERROR: SUPABASE_VERSION must be a release tag like self-hosted/v0.8.4 (got '$REF')" >&2; exit 1 ;;
esac

mkdir -p "$PARENT_DIR"
PARENT_DIR=$(cd "$PARENT_DIR" && pwd)
TARGET="$PARENT_DIR/$PROJECT_NAME"

if [ -e "$TARGET" ]; then
    echo "ERROR: $TARGET already exists. To update an existing install, use Supabase's update.sh" >&2
    echo "       inside that folder, then copy docker-compose.freight.yml into it again." >&2
    exit 1
fi

TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT

echo "===> Downloading the Supabase setup script for $REF"
curl -fsSL "https://raw.githubusercontent.com/supabase/supabase/refs/tags/${REF}/docker/setup.sh" -o "$TMP/setup.sh"

echo "===> Running the Supabase setup script"
# shellcheck disable=SC2086
( cd "$PARENT_DIR" && sh "$TMP/setup.sh" --ref "$REF" --project-dir "$PROJECT_NAME" $SETUP_ARGS )

echo "===> Adding the Freight Ethiopia settings overlay"
cp "$HERE/docker-compose.freight.yml" "$TARGET/docker-compose.freight.yml"
( cd "$TARGET" && sh run.sh config add freight )

echo ""
echo "Installed $REF at: $TARGET"
echo "Next: edit $TARGET/.env (see deploy/supabase/README.md), then run: sh run.sh start"
