#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"
umask 077

if ! grep -q '^GRAFANA_PASSWORD=' .env; then
  printf 'GRAFANA_PASSWORD=%s\n' "$(openssl rand -hex 24)" >> .env
fi

site_origin=$(sed -n 's/^SITE_ORIGIN=//p' site.env)
python3 - "$site_origin" <<'PY' > site-target.json
import json
import sys
json.dump([{'targets': [sys.argv[1].rstrip('/') + '/ready']}], sys.stdout)
PY
# Prometheus runs as an unprivileged user in its container.
chmod 644 site-target.json

sudo docker compose --env-file .env --env-file site.env \
  -f compose.yaml -f monitoring.compose.yaml up -d --wait \
  prometheus blackbox alertmanager alert-receiver grafana
