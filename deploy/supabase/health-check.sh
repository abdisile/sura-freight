#!/bin/sh
#
# Health check for a self-hosted Freight Ethiopia install (M8.6, docs/RUNBOOK.md). Run every 5 minutes
# from cron. Prints one line per check and exits 1 if anything needs attention. With --alert, it emails
# the on-call address when the result changes (problem found / all clear), using the install's own
# SMTP settings: no outside monitoring service sees anything (D-50).
#
# Usage:
#   sh deploy/supabase/health-check.sh <supabase-project-dir> [options]
# Options:
#   --api <url>          API address (default http://localhost:8000)
#   --site <url>         website address to check, e.g. https://<domain>/en (default: not checked)
#   --backups <dir>      backup folder; the newest backup must be under 26 hours old (default: not checked)
#   --alert <email>      send an email when the overall state changes
#
# Thresholds (environment, optional): DISK_WARN_PERCENT (85), PAYMENT_WAIT_HOURS (24),
# SCAN_WAIT_MINUTES (60), FAILED_SIGNINS_PER_HOUR (200).

set -u

DIR="${1:?Usage: sh deploy/supabase/health-check.sh <supabase-project-dir> [--api url] [--site url] [--backups dir] [--alert email]}"
shift
API="http://localhost:8000"; SITE=""; BACKUPS=""; ALERT=""
while [ $# -gt 0 ]; do
    case "$1" in
        --api) API="$2"; shift 2 ;;
        --site) SITE="$2"; shift 2 ;;
        --backups) BACKUPS="$2"; shift 2 ;;
        --alert) ALERT="$2"; shift 2 ;;
        *) echo "unknown option: $1" >&2; exit 2 ;;
    esac
done

key() { grep "^$1=" "$DIR/.env" | head -n1 | cut -d= -f2-; }
sql() { (cd "$DIR" && docker compose exec -T db psql -h localhost -U supabase_admin -d postgres -tA -c "$1") 2>/dev/null; }

problems=0
report=""
line() { report="$report$1
"; echo "$1"; }
ok() { line "  ok    $1"; }
bad() { line "  FAIL  $1"; problems=$((problems + 1)); }

line "=== Freight Ethiopia health $(date -u +%Y-%m-%dT%H:%MZ) ==="

# 1. Every container runs and, where it has a health check, is healthy.
states=$(cd "$DIR" && docker compose ps -a --format '{{.Service}} {{.State}} {{.Health}}' 2>/dev/null)
if [ -z "$states" ]; then
    bad "cannot list the containers (is Docker running?)"
else
    down=$(echo "$states" | awk '$2 != "running" || ($3 != "" && $3 != "healthy") {print $1"("$2($3 != "" ? "/"$3 : "")")"}' | tr '\n' ' ')
    if [ -z "$down" ]; then ok "all services running"; else bad "services not healthy: $down"; fi
fi

# 2. The API answers (sign-in service and database API).
anon=$(key ANON_KEY)
code=$(curl -s -o /dev/null -w '%{http_code}' --max-time 10 -H "apikey: $anon" "$API/auth/v1/health")
if [ "$code" = "200" ]; then ok "sign-in service answers"; else bad "sign-in service: HTTP $code"; fi
# Visitors (the publishable key) may read no table at all, so this read uses the server's own secret
# key from .env; the key never leaves this machine.
service=$(key SERVICE_ROLE_KEY)
code=$(curl -s -o /dev/null -w '%{http_code}' --max-time 10 -H "apikey: $service" -H "Authorization: Bearer $service" "$API/rest/v1/regions?select=code&limit=1")
if [ "$code" = "200" ]; then ok "database API answers"; else bad "database API: HTTP $code"; fi

# 3. The website.
if [ -n "$SITE" ]; then
    code=$(curl -s -o /dev/null -w '%{http_code}' --max-time 15 "$SITE")
    if [ "$code" = "200" ]; then ok "website answers"; else bad "website: HTTP $code"; fi
    days=$(echo | openssl s_client -connect "$(echo "$SITE" | sed -E 's#^https?://([^/]+).*#\1#'):443" -servername "$(echo "$SITE" | sed -E 's#^https?://([^/:]+).*#\1#')" 2>/dev/null \
        | openssl x509 -noout -enddate 2>/dev/null | cut -d= -f2)
    if [ -n "$days" ]; then
        left=$(( ($(date -d "$days" +%s) - $(date +%s)) / 86400 ))
        if [ "$left" -ge 14 ]; then ok "HTTPS certificate valid for $left more days"; else bad "HTTPS certificate expires in $left days (Caddy renews it: check its logs)"; fi
    fi
fi

# 4. Disk space (database, files, backups).
warn=${DISK_WARN_PERCENT:-85}
for path in "$DIR" ${BACKUPS:+"$BACKUPS"}; do
    used=$(df -P "$path" | awk 'NR==2 {gsub("%", "", $5); print $5}')
    if [ "$used" -lt "$warn" ]; then ok "disk for $path: $used% used"; else bad "disk for $path: $used% used (limit $warn%)"; fi
done

# 5. A recent backup exists.
if [ -n "$BACKUPS" ]; then
    newest=$(ls -1d "$BACKUPS"/*/ 2>/dev/null | sort | tail -n1)
    if [ -z "$newest" ]; then
        bad "no backup found in $BACKUPS"
    else
        age_h=$(( ($(date +%s) - $(stat -c %Y "$newest")) / 3600 ))
        if [ "$age_h" -lt 26 ]; then ok "newest backup is $age_h hours old"; else bad "newest backup is $age_h hours old (backup.sh not running?)"; fi
    fi
fi

# 6. Work that should not wait (counts only; no names or details leave the database).
n=$(sql "select count(*) from public.payments where status = 'submitted' and created_at < now() - make_interval(hours => ${PAYMENT_WAIT_HOURS:-24})")
if [ -z "$n" ]; then bad "cannot read the database"; elif [ "$n" -eq 0 ]; then ok "no payment waiting over ${PAYMENT_WAIT_HOURS:-24} h"; else bad "$n payment(s) waiting for verification over ${PAYMENT_WAIT_HOURS:-24} h"; fi
n=$(sql "select (select count(*) from public.driver_documents where status::text = 'pending_scan' and created_at < now() - make_interval(mins => ${SCAN_WAIT_MINUTES:-60}))
              + (select count(*) from public.shipment_files where status = 'pending_scan' and created_at < now() - make_interval(mins => ${SCAN_WAIT_MINUTES:-60}))
              + (select count(*) from public.payment_proofs where status = 'pending_scan' and created_at < now() - make_interval(mins => ${SCAN_WAIT_MINUTES:-60}))")
if [ -n "$n" ] && [ "$n" -gt 0 ]; then bad "$n uploaded file(s) waiting for the virus scan over ${SCAN_WAIT_MINUTES:-60} min (scanner down?)"; elif [ -n "$n" ]; then ok "no upload stuck waiting for the virus scan"; fi
n=$(sql "select count(*) from public.phone_sign_in_attempts where not succeeded and at > now() - interval '1 hour'")
if [ -n "$n" ] && [ "$n" -gt "${FAILED_SIGNINS_PER_HOUR:-200}" ]; then bad "$n failed phone sign-ins in the last hour (password guessing?)"; elif [ -n "$n" ]; then ok "failed phone sign-ins in the last hour: $n"; fi

# 7. Alert on change of state.
if [ -n "$ALERT" ]; then
    state_file="$DIR/.health-state"
    now_state=$([ "$problems" -eq 0 ] && echo ok || echo problem)
    last_state=$(cat "$state_file" 2>/dev/null || echo ok)
    if [ "$now_state" != "$last_state" ]; then
        subject=$([ "$now_state" = ok ] && echo "Freight Ethiopia: all clear" || echo "Freight Ethiopia: $problems problem(s)")
        printf 'From: %s\nTo: %s\nSubject: %s\n\n%s\nRunbook: docs/RUNBOOK.md\n' "$(key SMTP_ADMIN_EMAIL)" "$ALERT" "$subject" "$report" > "$DIR/.health-mail"
        # Port 465: TLS from the start (smtps); other ports upgrade with STARTTLS.
        scheme=$([ "$(key SMTP_PORT)" = "465" ] && echo smtps || echo smtp)
        if curl -s --max-time 30 --ssl-reqd --url "$scheme://$(key SMTP_HOST):$(key SMTP_PORT)" \
             --user "$(key SMTP_USER):$(key SMTP_PASS)" --mail-from "$(key SMTP_ADMIN_EMAIL)" --mail-rcpt "$ALERT" \
             --upload-file "$DIR/.health-mail"; then
            echo "$now_state" > "$state_file"
        else
            echo "  (could not send the alert email; will retry next run)" >&2
        fi
        rm -f "$DIR/.health-mail"
    fi
fi

[ "$problems" -eq 0 ]
