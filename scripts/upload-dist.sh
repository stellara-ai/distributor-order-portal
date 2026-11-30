#!/bin/bash
# Uploads the built app (dist, from npm run build:staging) to the LAMO Portal site's storage.
# Reads the storage password from the macOS Keychain (service lamo-portal-storage), else asks for it.
# Store it once: security add-generic-password -a "$USER" -s lamo-portal-storage -w
# Run from anywhere: scripts/upload-dist.sh
set -euo pipefail
SITE="https://portal.lamodistributor.com"
HOST="${UPLOAD_HOST:-https://ny.storage.bunnycdn.com}"
DIST="$(cd "$(dirname "$0")/.." && pwd)/dist"
[ -f "$DIST/index.html" ] && [ -f "$DIST/bunnycdn_errors/404.html" ] || { echo "The built folder is not complete: $DIST"; exit 1; }
ZONE="lamo-portal-11252213-07321ab8"
KEY="$(security find-generic-password -a "$USER" -s lamo-portal-storage -w 2>/dev/null || true)"
[ -n "$KEY" ] || { read -r -s -p "Storage password (hidden): " KEY; echo; }
put() {
  # The password goes through a file descriptor, so it is never in the process list.
  curl -sS -o /dev/null -w '%{http_code}' -X PUT -H @<(printf 'AccessKey: %s' "$KEY") -H 'Content-Type: application/octet-stream' --data-binary @"$DIST/$1" "$HOST/$ZONE/$1"
}
cd "$DIST"
ok=0; bad=0
# The start page goes last, so it never names files that are not there yet.
while IFS= read -r file; do
  code=$(put "$file")
  if [ "$code" = 201 ]; then ok=$((ok + 1)); else bad=$((bad + 1)); echo "FAILED ($code) $file"; [ "$code" = 401 ] && { echo "Wrong zone name or password."; exit 1; }; fi
done < <(find . -type f ! -name .DS_Store ! -path ./index.html | sed 's|^\./||' | sort; echo index.html)
echo "Uploaded $ok, failed $bad. Now purge the cache in Votel, then open $SITE"
[ "$bad" = 0 ]
