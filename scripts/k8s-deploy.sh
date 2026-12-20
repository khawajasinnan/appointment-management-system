#!/usr/bin/env bash
# Deploys the 3-tier app + monitoring to Minikube (or any cluster in the current kube-context).
#
#   ./scripts/k8s-deploy.sh                 # build images inside Minikube and deploy
#   DOCKERHUB_USER=me IMAGE_TAG=abc123 ./scripts/k8s-deploy.sh   # use images from Docker Hub
set -euo pipefail
cd "$(dirname "$0")/.."

IMAGE_TAG="${IMAGE_TAG:-latest}"

if [ -z "${DOCKERHUB_USER:-}" ]; then
  if ! command -v minikube >/dev/null; then
    echo "minikube not found. Install it or set DOCKERHUB_USER to pull images from Docker Hub." >&2
    exit 1
  fi
  if ! minikube status >/dev/null 2>&1; then
    echo ">> Starting Minikube"
    minikube start --cpus=2 --memory=4096 --driver="${MINIKUBE_DRIVER:-docker}"
  fi
  minikube addons enable metrics-server >/dev/null
  echo ">> Building images inside Minikube"
  minikube image build -t appointment-backend:latest ./backend
  minikube image build -t appointment-frontend:latest ./frontend
fi

echo ">> Deploying application (namespace: appointment)"
kubectl apply -k k8s/app

if [ -n "${DOCKERHUB_USER:-}" ]; then
  kubectl -n appointment set image deployment/backend backend="docker.io/${DOCKERHUB_USER}/appointment-backend:${IMAGE_TAG}"
  kubectl -n appointment set image deployment/frontend frontend="docker.io/${DOCKERHUB_USER}/appointment-frontend:${IMAGE_TAG}"
fi

echo ">> Deploying monitoring (namespace: monitoring)"
kubectl apply -f k8s/monitoring/00-namespace.yaml
create_cm() { # name, then --from-file args
  local name="$1"; shift
  kubectl -n monitoring create configmap "$name" "$@" --dry-run=client -o yaml | kubectl apply -f -
}
create_cm prometheus-rules --from-file=monitoring/prometheus/alert-rules.yml
create_cm grafana-datasources --from-file=monitoring/grafana/provisioning/datasources/datasource.yml
create_cm grafana-dashboard-provider --from-file=monitoring/grafana/provisioning/dashboards/dashboards.yml
create_cm grafana-dashboards --from-file=monitoring/grafana/dashboards/appointment-dashboard.json
kubectl apply -f k8s/monitoring/

echo ">> Waiting for rollouts"
kubectl -n appointment rollout status deployment/postgres --timeout=180s
kubectl -n appointment rollout status deployment/backend --timeout=180s
kubectl -n appointment rollout status deployment/frontend --timeout=180s
kubectl -n monitoring rollout status deployment/prometheus --timeout=180s
kubectl -n monitoring rollout status deployment/grafana --timeout=180s

kubectl get pods -n appointment -o wide
kubectl get pods -n monitoring

if command -v minikube >/dev/null && minikube status >/dev/null 2>&1; then
  IP="$(minikube ip)"
  echo
  echo "App:        http://${IP}:30080   (or: minikube service frontend -n appointment)"
  echo "Prometheus: http://${IP}:30090"
  echo "Grafana:    http://${IP}:30030   (admin / admin)"
fi
