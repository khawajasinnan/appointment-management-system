# Kubernetes scaling and self-healing demo (for the report screenshots).
#   powershell -ExecutionPolicy Bypass -File scripts\windows\k8s-demo.ps1
$ns = 'appointment'

Write-Host "=== 1. Current backend pods ===" -ForegroundColor Cyan
kubectl -n $ns get pods -l app=backend -o wide

Write-Host "`n=== 2. Scaling: backend 2 -> 4 replicas ===" -ForegroundColor Cyan
kubectl -n $ns scale deployment/backend --replicas=4
kubectl -n $ns rollout status deployment/backend --timeout=120s
kubectl -n $ns get pods -l app=backend

Write-Host "`n=== 3. Self-healing: delete a pod ===" -ForegroundColor Cyan
$victim = kubectl -n $ns get pods -l app=backend -o jsonpath='{.items[0].metadata.name}'
Write-Host "Deleting pod $victim ..."
kubectl -n $ns delete pod $victim --wait=false
Start-Sleep -Seconds 3
kubectl -n $ns get pods -l app=backend
Write-Host 'Kubernetes created a replacement pod automatically (desired state = 4).'
kubectl -n $ns rollout status deployment/backend --timeout=120s

Write-Host "`n=== 4. Self-healing: crash the process inside a pod ===" -ForegroundColor Cyan
$victim = kubectl -n $ns get pods -l app=backend -o jsonpath='{.items[0].metadata.name}'
kubectl -n $ns exec $victim -- kill 1
Start-Sleep -Seconds 15
kubectl -n $ns get pod $victim
Write-Host 'The RESTARTS column increased: the kubelet restarted the crashed container.'

Write-Host "`n=== 5. Autoscaler (HPA) ===" -ForegroundColor Cyan
kubectl -n $ns get hpa backend

Write-Host "`n=== 6. Scale back to 2 replicas ===" -ForegroundColor Cyan
kubectl -n $ns scale deployment/backend --replicas=2
kubectl -n $ns get deployment backend
