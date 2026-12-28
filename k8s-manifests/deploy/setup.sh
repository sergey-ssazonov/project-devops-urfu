#!/usr/bin/env bash
# Использование: ./setup.sh
# Подготовка приложения и Envoy по образцу demo/setup.sh. Стратегии показываются вручную.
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
ARTIFACTS="${DEPLOY_ARTIFACTS_DIR:-$ROOT/tbank_sre_course/08-Deploy/manual-artifacts}"
RUN_DIR="$ARTIFACTS/$(date -u +%Y%m%dT%H%M%SZ)-$$"
mkdir -p "$RUN_DIR"
printf '%s\n' "$RUN_DIR" > "$ARTIFACTS/current-run.txt"
date -u +%Y-%m-%dT%H:%M:%SZ > "$RUN_DIR/started-at.txt"
exec > >(trap '' TERM; exec tee -i "$RUN_DIR/setup.log") 2>&1
cd "$ROOT"

for bin in docker minikube curl; do
  command -v "$bin" >/dev/null || { echo "Не найдена команда: $bin"; exit 1; }
done
if [[ -z "$KUBECTL_BIN" ]]; then
  echo "Отдельный kubectl не найден; используем minikube -p $PROFILE kubectl --"
fi

echo '=== 1. Локальный minikube ==='
if ! minikube -p "$PROFILE" status >/dev/null 2>&1; then
  minikube -p "$PROFILE" start --driver=docker
fi
minikube -p "$PROFILE" update-context
"${KUBECTL[@]}" config use-context "$PROFILE"
"${KUBECTL[@]}" get nodes --request-timeout=15s

echo '=== 2. Образы приложения ==='
docker build --build-arg RELEASE_ID=deploy-v1 -t bazhov-backend:deploy-v1 back
docker build --build-arg RELEASE_ID=deploy-v2 -t bazhov-backend:deploy-v2 back
docker build -t bazhov-frontend:metrics front
minikube -p "$PROFILE" image load bazhov-backend:deploy-v1 bazhov-backend:deploy-v2 bazhov-frontend:metrics

echo '=== 3. PostgreSQL и миграции ==='
"${KUBECTL[@]}" apply -f "$ROOT/k8s-manifests/namespace.yaml"
"${KUBECTL[@]}" apply -f k8s-manifests/configmap.yaml -f k8s-manifests/secret.yaml
"${KUBECTL[@]}" apply -f k8s-manifests/postgres.yaml
"${KUBECTL[@]}" -n bazhov rollout status statefulset/postgres --timeout=300s
"${KUBECTL[@]}" -n bazhov delete job migrate --ignore-not-found
"${KUBECTL[@]}" apply -f k8s-manifests/migrate-job.yaml
if ! "${KUBECTL[@]}" -n bazhov wait job/migrate --for=condition=complete --timeout=300s; then
  "${KUBECTL[@]}" -n bazhov logs job/migrate || true
  exit 1
fi
"${KUBECTL[@]}" -n bazhov logs job/migrate > "$RUN_DIR/migrate.jsonl"

echo '=== 4. Две версии backend, frontend и логи ==='
"${KUBECTL[@]}" apply -f "$ROOT/k8s-manifests/backend.yaml" -f k8s-manifests/frontend.yaml
"${KUBECTL[@]}" apply -f "$ROOT/k8s-manifests/backend-green.yaml"
# Теги образов сохраняются при повторной сборке. Перезапуск загружает новую сборку
# и перечитывает переменные ConfigMap даже при неизменном шаблоне Deployment.
"${KUBECTL[@]}" -n bazhov rollout restart deployment/backend deployment/backend-green deployment/frontend
for app in backend backend-green frontend; do
  "${KUBECTL[@]}" -n bazhov rollout status "deployment/$app" --timeout=300s
done
"${KUBECTL[@]}" apply -f k8s-manifests/victorialogs.yaml -f k8s-manifests/vector.yaml
"${KUBECTL[@]}" -n bazhov rollout status deployment/victorialogs --timeout=300s
"${KUBECTL[@]}" -n bazhov rollout status daemonset/vector --timeout=300s

echo '=== 5. Envoy Gateway v1.10.0, как в demo ==='
# Одноразовый переход с прежней установки проекта через Helm.
# Остальные релизы (VictoriaMetrics и vmagent) не затрагиваются.
if command -v helm >/dev/null && helm --kube-context "$PROFILE" status eg -n envoy-gateway-system >/dev/null 2>&1; then
  helm --kube-context "$PROFILE" uninstall eg -n envoy-gateway-system --wait --timeout 5m
fi
# CRD остаются после удаления Helm; забираем их поля под управление официального YAML.
"${KUBECTL[@]}" apply --server-side --force-conflicts -f https://github.com/envoyproxy/gateway/releases/download/v1.10.0/install.yaml
"${KUBECTL[@]}" -n envoy-gateway-system wait deployment/envoy-gateway --for=condition=Available --timeout=300s
"${KUBECTL[@]}" apply -f "$ROOT/k8s-manifests/gateway.yaml" -f "$HERE/strategies/blue-green/httproute-blue.yaml"
"${KUBECTL[@]}" -n bazhov delete envoyproxy local --ignore-not-found
"${KUBECTL[@]}" -n bazhov wait gateway/bazhov --for=condition=Accepted --timeout=180s

# После принятия Gateway контроллер создаёт Deployment Envoy асинхронно.
proxy=''
for attempt in $(seq 1 60); do
  proxy=$("${KUBECTL[@]}" -n envoy-gateway-system get deployment \
    -l gateway.envoyproxy.io/owning-gateway-namespace=bazhov,gateway.envoyproxy.io/owning-gateway-name=bazhov \
    -o jsonpath='{.items[0].metadata.name}' 2>/dev/null || true)
  if [[ -n "$proxy" ]]; then break; fi
  sleep 2
done
if [[ -z "$proxy" ]]; then echo 'Deployment Envoy не появился'; exit 1; fi
"${KUBECTL[@]}" -n envoy-gateway-system rollout status "deployment/$proxy" --timeout=300s

echo "Готово. Логи этого прогона: $RUN_DIR"
echo 'Дальше: ./traffic.sh в отдельном терминале; стратегии применять командами kubectl.'
echo 'Между стратегиями: ./reset.sh. Полный порядок — в Демонстрация.md.'
