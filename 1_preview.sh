#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
npm run studio
exec node scripts/dev/preview.mjs
