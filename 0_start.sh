#!/usr/bin/env bash
[ -n "${BASH_VERSION:-}" ] || exec bash "$0" "$@"
set -euo pipefail
cd "$(dirname "$0")"

mode="${1:-all}"
case "$mode" in
  all|--home|--admin) ;;
  *) echo "Uso: ./0_start.sh [--home | --admin]" >&2; exit 1 ;;
esac

preview="${PREVIEW_PORT:-${PORT:-4173}}"
admin="${ADMIN_PORT:-${PORT:-8791}}"
if [[ "$mode" == "all" && "$preview" == "$admin" ]]; then
  echo "Scegli due porte diverse" >&2
  exit 1
fi

printf '\n  Poliglotta · preparazione in corso…\n\n'
npm run --silent studio >/dev/null

children=()
cleanup() {
  trap - EXIT INT TERM
  for child in "${children[@]}"; do kill "$child" 2>/dev/null || true; done
  wait || true
}
trap cleanup EXIT
trap 'exit 130' INT TERM

if [[ "$mode" == "all" || "$mode" == "--home" ]]; then
  PORT="$preview" node scripts/dev/preview.mjs >/dev/null &
  children+=("$!")
  printf '  Studio      http://127.0.0.1:%s/\n' "$preview"
fi

if [[ "$mode" == "all" || "$mode" == "--admin" ]]; then

  auto_login="${LOCAL_AUTO_LOGIN:-1}"
  if [[ "$auto_login" == "1" ]]; then
    PORT="$admin" LOCAL_AUTO_LOGIN=1 node scripts/studio/admin-server.mjs >/dev/null &
  else
    PORT="$admin" LOCAL_AUTO_LOGIN="$auto_login" node scripts/studio/admin-server.mjs &
  fi
  children+=("$!")
  printf '  Redazione   http://127.0.0.1:%s/\n' "$admin"
fi

printf '\n  Ctrl + clic per aprire · Ctrl + C per chiudere\n\n'
wait -n
