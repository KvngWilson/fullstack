#!/usr/bin/env bash
# Do not generate a deletion patch: it would reproduce the private keys.
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
if [[ "${1:-}" != --apply || $# != 1 ]]; then
  echo 'Usage: bash scripts/untrack-local-tls.sh --apply' >&2
  echo 'Stages removal of tracked TLS/ACME runtime state; leaves local files intact.' >&2
  exit 2
fi
git rm -r --cached --ignore-unmatch -- nginx/ssl nginx/certbot
if [[ -n "$(git ls-files -- nginx/ssl nginx/certbot)" ]]; then
  echo 'TLS/ACME files remain tracked; review index before committing.' >&2
  exit 1
fi
echo 'Review staged path names, rotate exposed keys, then commit. Do not publish deletion diffs.'
