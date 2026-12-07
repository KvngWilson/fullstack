#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
for f in server/package-lock.json client/package-lock.json; do
  if [[ ! -s "$f" ]]; then echo "Missing $f; release blocked" >&2; exit 1; fi
done
bash scripts/verify-source.sh
printf '%s\n' 'Local prerequisite checks passed; follow docs/STABILIZATION-RELEASE.md for mandatory live gates.'
