#!/usr/bin/env bash
# Makes the app's alert keys (VAPID, one pair for the whole app) and saves both in Supabase's
# function secrets, PUSH_PUBLIC_KEY and PUSH_PRIVATE_KEY. The private key goes from memory to a
# private file to Supabase, and the file is removed however the script ends: it is never shown,
# kept in the repository or in the shell history. Prints only the public key, which is public.
#
# Running it again makes a new pair: every device must then turn alerts on again. Only for a new
# project, or if the private key may have leaked.
#
#   scripts/set-push-keys.sh [<project ref>]
set -euo pipefail

project="${1:-muxifcsxzmblilooptbx}"

envfile="$(mktemp -t push-keys)"
chmod 600 "$envfile"
trap 'rm -f "$envfile"' EXIT

node --input-type=module -e '
import { generateKeyPairSync } from "node:crypto"
import { writeFileSync } from "node:fs"
const { publicKey, privateKey } = generateKeyPairSync("ec", { namedCurve: "prime256v1" })
const pub = publicKey.export({ format: "jwk" })
const raw = Buffer.concat([Buffer.from([4]), Buffer.from(pub.x, "base64url"), Buffer.from(pub.y, "base64url")]).toString("base64url")
const d = privateKey.export({ format: "jwk" }).d
writeFileSync(process.argv[1], `PUSH_PUBLIC_KEY=${raw}\nPUSH_PRIVATE_KEY=${d}\n`, { mode: 0o600 })
console.log(`Public key: ${raw}`)
' "$envfile"

npx supabase secrets set --env-file "$envfile" --remote="$project" --yes
echo "Saved PUSH_PUBLIC_KEY and PUSH_PRIVATE_KEY in project $project."
