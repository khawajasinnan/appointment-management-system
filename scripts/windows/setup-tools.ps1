# Installs the command-line tools used by the project with winget.
# Run in PowerShell:  powershell -ExecutionPolicy Bypass -File scripts\windows\setup-tools.ps1
$ErrorActionPreference = 'Continue'

$tools = @(
    @{ Id = 'Docker.DockerDesktop'; Cmd = 'docker' },
    @{ Id = 'Kubernetes.kubectl';   Cmd = 'kubectl' },
    @{ Id = 'Kubernetes.minikube';  Cmd = 'minikube' },
    @{ Id = 'Hashicorp.Terraform';  Cmd = 'terraform' },
    @{ Id = 'Amazon.AWSCLI';        Cmd = 'aws' },
    @{ Id = 'Git.Git';              Cmd = 'git' },
    @{ Id = 'OpenJS.NodeJS.LTS';    Cmd = 'node' }
)

foreach ($tool in $tools) {
    if (Get-Command $tool.Cmd -ErrorAction SilentlyContinue) {
        Write-Host "[ok]      $($tool.Cmd) is already installed" -ForegroundColor Green
    } else {
        Write-Host "[install] $($tool.Id)" -ForegroundColor Yellow
        winget install --id $tool.Id --exact --accept-source-agreements --accept-package-agreements --silent
    }
}

Write-Host ""
Write-Host "Done. Close and reopen PowerShell so the new commands are on PATH." -ForegroundColor Cyan
Write-Host "If Docker Desktop was just installed: restart Windows, start Docker Desktop once and accept its terms."
