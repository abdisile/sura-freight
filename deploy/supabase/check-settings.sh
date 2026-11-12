#!/bin/sh
#
# Verifies that the Freight Ethiopia settings (docker-compose.freight.yml) are active on a
# running self-hosted Supabase install. Run it after every install or update.
#
# Usage:
#   sh deploy/supabase/check-settings.sh <supabase-project-dir> [base-url]
#
# Requires: curl, jq, docker. Creates no data: the sign-up attempts below are rejected.

set -e

DIR="${1:?Usage: sh deploy/supabase/check-settings.sh <supabase-project-dir> [base-url]}"
BASE_URL="${2:-http://localhost:8000}"

read_env() { grep "^$1=" "$DIR/.env" | head -n1 | cut -d= -f2-; }

KEY=$(read_env SUPABASE_PUBLISHABLE_KEY)
[ -n "$KEY" ] || KEY=$(read_env ANON_KEY)
[ -n "$KEY" ] || { echo "ERROR: no API key found in $DIR/.env" >&2; exit 1; }

pass=0
fail=0
check() {
    if [ "$3" = "$2" ]; then
        echo "  PASS: $1"; pass=$((pass + 1))
    else
        echo "  FAIL: $1 (expected '$2', got '$3')"; fail=$((fail + 1))
    fi
}

post_signup() {
    curl -s "$BASE_URL/auth/v1/signup" -H "apikey: $KEY" -H "Content-Type: application/json" -d "$1"
}

echo ""
echo "=== Freight Ethiopia settings check against $BASE_URL ==="

echo ""
echo "--- Sign-in rules ---"
settings=$(curl -s "$BASE_URL/auth/v1/settings" -H "apikey: $KEY")
check "Built-in phone sign-up is off"   "false" "$(echo "$settings" | jq -r '.external.phone')"
check "Anonymous sign-in is off"        "false" "$(echo "$settings" | jq -r '.external.anonymous_users')"
check "Email sign-up is on"             "true"  "$(echo "$settings" | jq -r '.external.email')"
check "Phone numbers are never auto-confirmed" "false" "$(echo "$settings" | jq -r '.phone_autoconfirm')"

weak=$(post_signup '{"email":"settings-check@example.test","password":"short12"}')
check "A 7-character password is rejected" "weak_password" "$(echo "$weak" | jq -r '.error_code // empty')"

phone=$(post_signup '{"phone":"+251900000009","password":"a-long-enough-password"}')
check "Sign-up with a phone number is rejected" "phone_provider_disabled" "$(echo "$phone" | jq -r '.error_code // empty')"

echo ""
echo "--- Service configuration ---"
env_of() { docker inspect --format='{{range .Config.Env}}{{println .}}{{end}}' "$1" 2>/dev/null | grep "^$2=" | head -n1 | cut -d= -f2-; }
check "Authenticator-app MFA can be enrolled" "true"     "$(env_of supabase-auth GOTRUE_MFA_TOTP_ENROLL_ENABLED)"
check "Authenticator-app MFA can be verified" "true"     "$(env_of supabase-auth GOTRUE_MFA_TOTP_VERIFY_ENABLED)"
check "Upload size limit is 10 MiB"           "10485760" "$(env_of supabase-storage FILE_SIZE_LIMIT)"
check "REST API search path matches local"    "public,extensions" "$(env_of supabase-rest PGRST_DB_EXTRA_SEARCH_PATH)"

echo ""
echo "--- Network exposure ---"
public_db_ports=$(docker inspect --format='{{range $port, $bindings := .NetworkSettings.Ports}}{{range $bindings}}{{println .HostIp}}{{end}}{{end}}' supabase-pooler 2>/dev/null | grep -v '^$' | grep -cv '^127\.0\.0\.1$' || true)
check "Database ports listen on this server only (127.0.0.1)" "0" "$public_db_ports"
bound_db_ports=$(docker inspect --format='{{range $port, $bindings := .NetworkSettings.Ports}}{{range $bindings}}{{println .HostIp}}{{end}}{{end}}' supabase-pooler 2>/dev/null | grep -c '^127\.0\.0\.1$' || true)
check "Both database ports are bound" "2" "$bound_db_ports"

echo ""
echo "=== Results: $pass passed, $fail failed ==="
echo ""
[ "$fail" -eq 0 ]
