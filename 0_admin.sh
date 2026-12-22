#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
export LOCAL_AUTO_LOGIN="${LOCAL_AUTO_LOGIN:-1}"
exec npm run admin:local
