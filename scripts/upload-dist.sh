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

# Ships only what CI passed: the build is of the last commit, with nothing left uncommitted, and
# that commit is pushed and its CI run succeeded. CI failed unnoticed from 2026-11-26 to 2026-12-08.
# SKIP_CI_CHECK=1 overrides it, for an emergency only.
ROOT="$(dirname "$DIST")"
if [ "${SKIP_CI_CHECK:-}" != 1 ]; then
  [ -z "$(git -C "$ROOT" status --porcelain -- src supabase/functions/_shared public index.html package.json package-lock.json vite.config.ts app-release.json)" ] \
    || { echo "Not shipped: there are uncommitted changes. Commit and push, wait for CI, then build again."; exit 1; }
  HEAD_SHA="$(git -C "$ROOT" rev-parse HEAD)"
  [ "$(stat -f %m "$DIST/index.html")" -ge "$(git -C "$ROOT" log -1 --format=%ct)" ] \
    || { echo "Not shipped: the build is older than the last commit. Run npm run build:staging again."; exit 1; }
  RUN="$(cd "$ROOT" && gh run list --commit "$HEAD_SHA" --workflow CI --limit 1 --json status,conclusion -q '.[0] // empty | "\(.status) \(.conclusion)"' 2>/dev/null || true)"
  case "$RUN" in
    "completed success") echo "CI passed for ${HEAD_SHA:0:7}." ;;
    "") echo "Not shipped: no CI run for ${HEAD_SHA:0:7}. Push it first (or GitHub could not be reached)."; exit 1 ;;
    completed*) echo "Not shipped: CI failed for ${HEAD_SHA:0:7} ($RUN). Fix it first."; exit 1 ;;
    *) echo "Not shipped: CI is still running for ${HEAD_SHA:0:7}. Try again when it finishes."; exit 1 ;;
  esac
fi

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
