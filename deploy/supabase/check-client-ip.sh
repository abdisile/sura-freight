#!/bin/sh
#
# Checks that the phone sign-in limit sees each visitor's real address (D-05, docs/SECURITY_REVIEW.md).
#
# Sends one failed sign-in for a made-up phone number with a faked X-Forwarded-For header, then reads
# the address the database recorded for it, and removes that record again.
#   - The faked address must not be the one recorded (otherwise anyone can dodge the per-address limit).
#   - On a real server, reached through its public HTTPS address, the recorded address must not be a
#     private one (otherwise every visitor shares the proxy's address, and 20 failed attempts by
#     anyone would block phone sign-in for everybody). Pass --allow-private when testing from the
#     server itself or in CI, where the "visitor" really is on a private network.
#
# Usage:
#   sh deploy/supabase/check-client-ip.sh <supabase-project-dir> [base-url] [--allow-private]

set -e

DIR="${1:?Usage: sh deploy/supabase/check-client-ip.sh <supabase-project-dir> [base-url] [--allow-private]}"
BASE_URL="${2:-http://localhost:8000}"
case "$BASE_URL" in --*) BASE_URL="http://localhost:8000" ;; esac
ALLOW_PRIVATE=""
for arg in "$@"; do [ "$arg" = "--allow-private" ] && ALLOW_PRIVATE=1; done
HERE=$(cd "$(dirname "$0")" && pwd)

key() { grep "^$1=" "$DIR/.env" | head -n1 | cut -d= -f2-; }
ANON="$(key ANON_KEY)"
FAKE="203.0.113.250"   # a documentation address: never a real visitor
PHONE="+2519$(date +%s | tail -c 9)"

curl -s -o /dev/null -X POST "$BASE_URL/functions/v1/phone-sign-in" \
    -H "apikey: $ANON" -H "Authorization: Bearer $ANON" -H "Content-Type: application/json" \
    -H "X-Forwarded-For: $FAKE" \
    --data "{\"phone\":\"$PHONE\",\"password\":\"not-the-password\"}"

# Read (and then remove) the record through the local database address, which is never printed.
recorded=$(cd "$HERE/../.." && DB_URL="$(node "$HERE/db-url.mjs" "$DIR")" PHONE="$PHONE" node -e '
const pg = require("pg");
const c = new pg.Client({ connectionString: process.env.DB_URL });
(async () => {
  await c.connect();
  const { rows } = await c.query(
    "select coalesce(ip, $2) as ip from public.phone_sign_in_attempts where phone = $1 order by at desc limit 1",
    [process.env.PHONE, "(none)"]);
  await c.query("delete from public.phone_sign_in_attempts where phone = $1", [process.env.PHONE]);
  await c.end();
  process.stdout.write(rows[0] ? rows[0].ip : "");
})().catch((e) => { console.error(e.message); process.exit(1); });
')

echo "=== Phone sign-in limit: address check against $BASE_URL ==="
if [ -z "$recorded" ]; then
    echo "  FAIL: no attempt was recorded (is the phone-sign-in function installed? sh deploy/supabase/functions.sh)"
    exit 1
fi
if [ "$recorded" = "$FAKE" ]; then
    echo "  FAIL: the faked address was used. Set CLIENT_IP_PROXY_HOPS for the functions service (docs/DEPLOYMENT.md)."
    exit 1
fi
echo "  ok    a faked X-Forwarded-For header is ignored"
case "$recorded" in
    10.*|127.*|192.168.*|172.1[6-9].*|172.2[0-9].*|172.3[0-1].*|::1|fc*|fd*|"(none)")
        if [ -z "$ALLOW_PRIVATE" ]; then
            echo "  FAIL: the recorded address is a private one ($recorded): every visitor would share it."
            echo "        Check the proxy chain and CLIENT_IP_PROXY_HOPS (docs/DEPLOYMENT.md)."
            exit 1
        fi
        echo "  ok    a private address was recorded (allowed here: --allow-private)" ;;
    *) echo "  ok    the visitor's own address was recorded" ;;
esac
