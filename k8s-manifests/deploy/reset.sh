#!/usr/bin/env bash
# Использование: ./reset.sh
# Возвращает исходное состояние: backend=v1, backend-green=v2, весь API-трафик в v1.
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
if [[ ! -f "$POINTER" ]]; then echo 'Сначала выполни ./setup.sh'; exit 1; fi
RUN_DIR="$(cat "$POINTER")"
if [[ ! -d "$RUN_DIR" ]]; then echo 'Папка прогона не найдена; выполни ./setup.sh'; exit 1; fi
if [[ "$("${KUBECTL[@]}" config current-context)" != "$PROFILE" ]]; then
  echo "Ожидается контекст $PROFILE. Выполни ./setup.sh или выбери свой minikube-контекст."
  exit 1
fi
exec > >(trap '' TERM; exec tee -i -a "$RUN_DIR/reset.log") 2>&1

echo "=== Reset $(date -u +%Y-%m-%dT%H:%M:%SZ) ==="
"${KUBECTL[@]}" apply -f "$ROOT/k8s-manifests/backend.yaml" -f "$ROOT/k8s-manifests/backend-green.yaml"
"${KUBECTL[@]}" -n bazhov rollout status deployment/backend --timeout=300s
"${KUBECTL[@]}" -n bazhov rollout status deployment/backend-green --timeout=300s
"${KUBECTL[@]}" apply -f "$HERE/strategies/blue-green/httproute-blue.yaml"
generation=$("${KUBECTL[@]}" -n bazhov get httproute backend -o jsonpath='{.metadata.generation}')
"${KUBECTL[@]}" -n bazhov wait httproute/backend \
  --for=jsonpath='{.status.parents[0].conditions[?(@.type=="Accepted")].observedGeneration}'="$generation" \
  --timeout=180s
"${KUBECTL[@]}" -n bazhov wait httproute/backend \
  --for=jsonpath='{.status.parents[0].conditions[?(@.type=="ResolvedRefs")].status}'=True \
  --timeout=180s
sleep 3
"${KUBECTL[@]}" -n bazhov get pods -l 'app in (backend,backend-green)' -L version
echo 'Исходное состояние восстановлено: основной backend v1, green v2, маршрут blue.'
echo 'База данных, тома, Gateway и мониторинг сохранены. Проверь v1 через ./traffic.sh 10.'
