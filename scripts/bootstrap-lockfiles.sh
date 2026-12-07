#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
for app in server client; do
  (cd "$app" && npm install --package-lock-only --ignore-scripts && npm ci)
done
printf '%s\n' 'Review and commit both package-lock.json files before building images.'
