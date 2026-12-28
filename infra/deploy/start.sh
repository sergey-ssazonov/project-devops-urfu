#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"
umask 077

# Keep credentials across repeat deployments.
if [[ ! -s .env ]]; then
  {
    printf 'DATABASE_PASSWORD=%s\n' "$(openssl rand -hex 24)"
    printf 'API_KEY=%s\n' "$(openssl rand -hex 24)"
  } > .env
fi

compose=(sudo docker compose --env-file .env --env-file site.env)

case "${1:-all}" in
  backend|all)
    "${compose[@]}" up -d --wait postgres
    if [[ $("${compose[@]}" exec -T postgres psql -U bazhov -d bazhov -At -c "select count(*) from pg_tables where schemaname = 'public'") == 0 ]]; then
      "${compose[@]}" exec -T postgres pg_restore -U bazhov -d bazhov \
        --no-owner --no-privileges --exit-on-error --single-transaction < db/bazhov_dictionary_bd1.dump
    fi
    "${compose[@]}" build backend
    "${compose[@]}" run --rm --no-deps backend node dist/database/migrate.js
    "${compose[@]}" up -d --no-deps --wait backend
    ;;
  frontend) ;;
  *) printf 'Usage: %s [all|backend|frontend]\n' "$0" >&2; exit 2 ;;
esac

if [[ "${1:-all}" != backend ]]; then
  "${compose[@]}" build frontend
  "${compose[@]}" up -d --wait frontend
fi
