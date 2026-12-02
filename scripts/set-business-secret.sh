#!/usr/bin/env bash
# Saves one key of one business in Supabase Vault, as a Stellara staff member (platform owner).
# The key is typed here, hidden, and goes straight to the database: never to the screen, the
# shell history, a file in the repository or anyone else. The audit log records that it changed,
# never the value.
#
#   scripts/set-business-secret.sh <business id> <kind> [<your Stellara email>]
#   kinds: votel_api_key | votel_webhook_secret | google_places_key
set -euo pipefail

business="${1:-}"
kind="${2:-}"
owner="${3:-klondono@stellara.ai}"

if [[ ! "$business" =~ ^[0-9a-f-]{36}$ ]]; then echo "Usage: $0 <business id> <kind> [<your Stellara email>]" >&2; exit 1; fi
case "$kind" in votel_api_key|votel_webhook_secret|google_places_key) ;; *) echo "Unknown kind: $kind" >&2; exit 1 ;; esac

read -r -s -p "Type the $kind for business $business (hidden): " key
echo
if [[ ${#key} -lt 8 ]]; then echo "That is too short to be a key." >&2; exit 1; fi
if [[ "$key" == *"'"* ]]; then echo "The key has a quote in it; set it in the Supabase dashboard instead." >&2; exit 1; fi

# A private file, readable only by you, removed however the script ends.
sql="$(mktemp -t business-secret)"
chmod 600 "$sql"
trap 'rm -f "$sql"' EXIT
cat > "$sql" <<SQL
select public.set_business_secret(
  (select id from auth.users where email = '$owner'), 'console',
  '$business', '$kind', '$key');
SQL
unset key

if npx supabase db query --remote --yes -f "$sql" >/dev/null; then
  echo "Saved. The business's $kind is in Vault; the audit log shows it changed, not its value."
else
  echo "Not saved: the database refused it (is $owner a platform owner, and does the business exist?)." >&2
  exit 1
fi
