#!/usr/bin/env bash
# Demonstrates Kubernetes scaling and self-healing for the report screenshots.
set -euo pipefail
NS=appointment

echo "=== 1. Current pods ==="
kubectl -n "$NS" get pods -l app=backend -o wide

echo
echo "=== 2. Scaling: backend 2 -> 4 replicas ==="
kubectl -n "$NS" scale deployment/backend --replicas=4
kubectl -n "$NS" rollout status deployment/backend --timeout=120s
kubectl -n "$NS" get pods -l app=backend

echo
echo "=== 3. Self-healing: delete one backend pod ==="
VICTIM="$(kubectl -n "$NS" get pods -l app=backend -o jsonpath='{.items[0].metadata.name}')"
echo "Deleting pod $VICTIM ..."
kubectl -n "$NS" delete pod "$VICTIM" --wait=false
sleep 3
kubectl -n "$NS" get pods -l app=backend
echo "Kubernetes created a replacement pod automatically (desired state = 4)."
kubectl -n "$NS" rollout status deployment/backend --timeout=120s

echo
echo "=== 4. Self-healing: crash the process inside a pod (container restart) ==="
VICTIM="$(kubectl -n "$NS" get pods -l app=backend -o jsonpath='{.items[0].metadata.name}')"
kubectl -n "$NS" exec "$VICTIM" -- kill 1 || true
sleep 15
kubectl -n "$NS" get pod "$VICTIM"
echo "Note the RESTARTS column increased - the kubelet restarted the crashed container."

echo
echo "=== 5. Autoscaler (HPA) ==="
kubectl -n "$NS" get hpa backend || true

echo
echo "=== 6. Scale back to 2 replicas ==="
kubectl -n "$NS" scale deployment/backend --replicas=2
kubectl -n "$NS" get deployment backend
