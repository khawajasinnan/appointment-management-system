# Deploys the app (namespace "appointment") and Prometheus + Grafana (namespace
# "monitoring") to Minikube on Windows, using Docker Desktop as the Minikube driver.
#   powershell -ExecutionPolicy Bypass -File scripts\windows\k8s-deploy.ps1
. "$PSScriptRoot\common.ps1"
Assert-Command minikube 'Run scripts\windows\setup-tools.ps1'
Assert-Command kubectl 'Run scripts\windows\setup-tools.ps1'
Set-Location $RepoRoot

minikube status *> $null
if ($LASTEXITCODE -ne 0) {
    Write-Host '>> Starting Minikube (driver: docker / Docker Desktop)' -ForegroundColor Cyan
    Invoke-Checked { minikube start --driver=docker --cpus=2 --memory=4096 } 'minikube start'
}
minikube addons enable metrics-server | Out-Null

Write-Host '>> Building the images with Docker Desktop and loading them into Minikube' -ForegroundColor Cyan
# ("minikube image build" cannot find the Dockerfile on Windows, and still exits with 0.)
foreach ($tier in 'backend', 'frontend') {
    Invoke-Checked { docker build -t "appointment-${tier}:latest" $tier } "$tier image build"
    Invoke-Checked { minikube image load "appointment-${tier}:latest" --overwrite=true } "$tier image load"
}

Write-Host '>> Deploying the application' -ForegroundColor Cyan
Invoke-Checked { kubectl apply -k k8s/app } 'kubectl apply app'

Write-Host '>> Deploying monitoring (Prometheus + Grafana)' -ForegroundColor Cyan
Invoke-Checked { kubectl apply -f k8s/monitoring/00-namespace.yaml } 'monitoring namespace'
$configMaps = @(
    @('prometheus-rules', 'monitoring/prometheus/alert-rules.yml'),
    @('grafana-datasources', 'monitoring/grafana/provisioning/datasources/datasource.yml'),
    @('grafana-dashboard-provider', 'monitoring/grafana/provisioning/dashboards/dashboards.yml'),
    @('grafana-dashboards', 'monitoring/grafana/dashboards/appointment-dashboard.json')
)
foreach ($cm in $configMaps) {
    kubectl -n monitoring create configmap $cm[0] "--from-file=$($cm[1])" --dry-run=client -o yaml | kubectl apply -f -
}
Invoke-Checked { kubectl apply -f k8s/monitoring/ } 'kubectl apply monitoring'

Write-Host '>> Waiting for all pods' -ForegroundColor Cyan
foreach ($d in 'postgres', 'backend', 'frontend') { kubectl -n appointment rollout status "deployment/$d" --timeout=240s }
foreach ($d in 'prometheus', 'grafana') { kubectl -n monitoring rollout status "deployment/$d" --timeout=240s }
kubectl get pods,svc,pvc,hpa -n appointment
kubectl get pods,svc -n monitoring

Write-Host ''
Write-Host 'Open the services (each command keeps a tunnel open in its own window):' -ForegroundColor Green
Write-Host '  minikube service frontend   -n appointment   # the application'
Write-Host '  minikube service grafana    -n monitoring    # Grafana (admin / admin)'
Write-Host '  minikube service prometheus -n monitoring    # Prometheus'
