#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
find server -type f \( -name '*.js' -o -name '*.cjs' \) -not -path '*/node_modules/*' -not -path '*/coverage/*' -print0 | xargs -0 -r -n1 node --check
(cd server && npm run test:regression)
