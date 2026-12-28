#!/usr/bin/env bash
# Как demo/traffic.sh: ./traffic.sh — до Ctrl+C; ./traffic.sh 100 — сто запросов.
# Пример: STAGE=ab-beta USER_GROUP=beta ./traffic.sh 50
set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$(cd "$HERE/../.." && pwd)"
PROFILE="${MINIKUBE_PROFILE:-minikube}"
# Alias из интерактивного терминала сюда не передаётся.
KUBECTL_BIN="$(type -P kubectl || true)"
if [[ -n "$KUBECTL_BIN" ]]; then
  KUBECTL=("$KUBECTL_BIN")
else
  KUBECTL=(minikube -p "$PROFILE" kubectl --)
fi
POINTER="${DEPLOY_ARTIFACTS_DIR:-$ROOT/tbank_sre_course/08-Deploy/manual-artifacts}/current-run.txt"
COUNT="${1:-0}"
STAGE="${STAGE:-traffic}"
RATE="${RATE:-0.2}"
LOCAL_PORT="${LOCAL_PORT:-8080}"
USER_GROUP="${USER_GROUP:-}"
EXPECTED_VERSION="${EXPECTED_VERSION:-}"
if [[ ! "$COUNT" =~ ^(0|[1-9][0-9]*)$ || ! "$STAGE" =~ ^[a-zA-Z0-9_-]+$ || ! "$RATE" =~ ^[0-9]+([.][0-9]+)?$ ]]; then
  echo 'COUNT — целое неотрицательное число; STAGE — буквы, цифры, дефис; RATE — число секунд.'
  exit 1
fi
if [[ ! -f "$POINTER" ]]; then echo 'Сначала выполни ./setup.sh'; exit 1; fi
RUN_DIR="$(cat "$POINTER")"
if [[ ! -d "$RUN_DIR" ]]; then echo 'Папка прогона не найдена; выполни ./setup.sh'; exit 1; fi
if [[ "$("${KUBECTL[@]}" config current-context)" != "$PROFILE" ]]; then
  echo "Ожидается локальный контекст $PROFILE"; exit 1
fi
# При Ctrl+C писатель лога должен пережить сигнал и сохранить итог из EXIT-trap.
exec > >(trap '' TERM; exec tee -i "$RUN_DIR/$STAGE.log") 2>&1

marker="$STAGE-$(date -u +%Y%m%dT%H%M%SZ)-$$"
printf '%s\n' "$marker" > "$RUN_DIR/$STAGE-marker.txt"
tmp_dir="$(mktemp -d)"
pf_pid=''
requests=0
v1=0
v2=0
errors=0
finish() {
  local status=$?
  trap - EXIT
  if [[ -n "$pf_pid" ]]; then
    # minikube и обёртки kubectl могут оставлять дочерний port-forward.
    # Останавливаем отдельную группу проброса, включая его потомков.
    kill -TERM -- "-$pf_pid" 2>/dev/null || true
    for ((attempt=0; attempt<20; attempt++)); do
      if ! kill -0 -- "-$pf_pid" 2>/dev/null; then break; fi
      sleep 0.1
    done
    kill -KILL -- "-$pf_pid" 2>/dev/null || true
    wait "$pf_pid" 2>/dev/null || true
  fi
  rm -r -- "$tmp_dir"
  echo "ИТОГ stage=$STAGE requests=$requests v1=$v1 v2=$v2 errors=$errors exit=$status"
  echo "Лог: $RUN_DIR/$STAGE.log"
  exit "$status"
}
trap finish EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

service=$("${KUBECTL[@]}" -n envoy-gateway-system get service \
  -l gateway.envoyproxy.io/owning-gateway-namespace=bazhov,gateway.envoyproxy.io/owning-gateway-name=bazhov \
  -o jsonpath='{.items[0].metadata.name}')
if [[ -z "$service" ]]; then echo 'Service Envoy не найден; проверь ./setup.sh'; exit 1; fi
# Job control выделяет пробросу собственную группу с PGID=$!, даже через обёртку.
set -m
"${KUBECTL[@]}" -n envoy-gateway-system port-forward --address=127.0.0.1 "service/$service" "$LOCAL_PORT:80" \
  > "$RUN_DIR/$STAGE-port-forward.log" 2>&1 &
pf_pid=$!
set +m
base_url="http://127.0.0.1:$LOCAL_PORT"
ready=false
for attempt in $(seq 1 40); do
  if ! kill -0 "$pf_pid" 2>/dev/null; then
    cat "$RUN_DIR/$STAGE-port-forward.log"; exit 1
  fi
  # Ждём именно свой проброс, чтобы не принять чужой сервис на занятом порту за Envoy.
  if grep -q '^Forwarding from 127.0.0.1:' "$RUN_DIR/$STAGE-port-forward.log"; then
    # Без метки: проверка готовности не попадёт в серверные логи опыта Shadow.
    if curl -fsS --max-time 2 "$base_url/api/health/live" >/dev/null 2>&1; then
      if kill -0 "$pf_pid" 2>/dev/null; then ready=true; break; fi
    fi
  fi
  sleep 0.5
done
if [[ "$ready" != true ]]; then echo 'Нет ответа через Envoy'; exit 1; fi

echo "Трафик через Envoy: $base_url; stage=$STAGE; audience=${USER_GROUP:-default}; marker=$marker"
echo 'Остановка бесконечного трафика — Ctrl+C. HTTP, версия и под видны в каждой строке.'
headers=(-H "X-Deploy-Demo: $marker")
if [[ -n "$USER_GROUP" ]]; then headers+=(-H "x-user-group: $USER_GROUP"); fi
while :; do
  if ! kill -0 "$pf_pid" 2>/dev/null; then echo 'Port-forward остановился'; exit 1; fi
  : > "$tmp_dir/headers"
  if status=$(curl -sS --connect-timeout 2 --max-time 5 \
    -D "$tmp_dir/headers" -o /dev/null -w '%{http_code}' \
    "${headers[@]}" --get --data-urlencode 'search=камень' "$base_url/api/words"); then
    :
  else
    status="${status:-000}"
  fi
  version=$(awk 'tolower($1)=="x-app-version:" {gsub("\r", "", $2); print $2}' "$tmp_dir/headers")
  pod=$(awk 'tolower($1)=="x-pod-name:" {gsub("\r", "", $2); print $2}' "$tmp_dir/headers")
  requests=$((requests + 1))
  case "$version" in
    deploy-v1) v1=$((v1 + 1)) ;;
    deploy-v2) v2=$((v2 + 1)) ;;
  esac
  if [[ "$status" != 200 || -z "$pod" || ( "$version" != deploy-v1 && "$version" != deploy-v2 ) || \
    ( -n "$EXPECTED_VERSION" && "$version" != "$EXPECTED_VERSION" ) ]]; then
    errors=$((errors + 1))
  fi
  printf '%s request=%s HTTP=%s version=%s pod=%s\n' \
    "$(date -u +%H:%M:%S)" "$requests" "$status" "${version:-missing}" "${pod:-missing}"
  if [[ "$COUNT" -gt 0 && "$requests" -ge "$COUNT" ]]; then break; fi
  sleep "$RATE"
done
if [[ "$errors" -gt 0 ]]; then exit 1; fi
