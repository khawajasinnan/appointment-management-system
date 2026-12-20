# Installs every command-line tool the project uses, with winget.
# Run in PowerShell (as Administrator, so Docker Desktop can be installed):
#   powershell -ExecutionPolicy Bypass -File scripts\windows\setup-tools.ps1
#
# Tools that do not run natively on Windows run as containers on Docker Desktop
# instead, so there is nothing to install for them:
#   Ansible             -> scripts\windows\ansible.ps1
#   Jenkins, SonarQube  -> scripts\windows\ci-local.ps1   (ci\docker-compose.yml)
#   Prometheus, Grafana -> monitoring\docker-compose.yml
#   Selenium, Playwright, Pylenium -> tests\Dockerfile
$ErrorActionPreference = 'Continue'

if (-not (Get-Command winget -ErrorAction SilentlyContinue)) {
    Write-Host "winget was not found. Install 'App Installer' from the Microsoft Store, then run this script again." -ForegroundColor Red
    exit 1
}

$tools = @(
    @{ Id = 'Docker.DockerDesktop'; Cmd = 'docker';    What = 'Containers (Module 2), runs Jenkins/SonarQube/Ansible/Grafana locally' },
    @{ Id = 'Git.Git';              Cmd = 'git';       What = 'Version control (Module 1)' },
    @{ Id = 'GitHub.cli';           Cmd = 'gh';        What = 'GitHub: pull requests, Actions runs (Modules 1, 5)' },
    @{ Id = 'Kubernetes.kubectl';   Cmd = 'kubectl';   What = 'Kubernetes (Module 3)' },
    @{ Id = 'Kubernetes.minikube';  Cmd = 'minikube';  What = 'Local Kubernetes cluster (Module 3)' },
    @{ Id = 'Hashicorp.Terraform';  Cmd = 'terraform'; What = 'Infrastructure as code (Module 4)' },
    @{ Id = 'Amazon.AWSCLI';        Cmd = 'aws';       What = 'AWS EC2 / ECS (Modules 2, 4)' },
    @{ Id = 'AquaSecurity.Trivy';   Cmd = 'trivy';     What = 'Image vulnerability scanner (Module 8)' },
    @{ Id = 'OpenJS.NodeJS.LTS';    Cmd = 'node';      What = 'Backend runtime / local dev' },
    @{ Id = 'Python.Python.3.12';   Cmd = 'python';    What = 'GitHub configuration script' }
)

foreach ($tool in $tools) {
    if (Get-Command $tool.Cmd -ErrorAction SilentlyContinue) {
        Write-Host ("[ok]      {0,-10} already installed  - {1}" -f $tool.Cmd, $tool.What) -ForegroundColor Green
        continue
    }
    Write-Host ("[install] {0,-10} ({1}) - {2}" -f $tool.Cmd, $tool.Id, $tool.What) -ForegroundColor Yellow
    winget install --id $tool.Id --exact --accept-source-agreements --accept-package-agreements --silent --disable-interactivity
    if ($LASTEXITCODE -ne 0 -and $LASTEXITCODE -ne -1978335189) {   # -1978335189 = already installed
        Write-Host "          winget exit code $LASTEXITCODE for $($tool.Id)" -ForegroundColor Red
    }
}

# Make the new commands usable in this window without reopening it.
$env:Path = [Environment]::GetEnvironmentVariable('Path', 'Machine') + ';' + [Environment]::GetEnvironmentVariable('Path', 'User')

if (Get-Command python -ErrorAction SilentlyContinue) {
    Write-Host "[install] Python packages for scripts\github-configure.py" -ForegroundColor Yellow
    python -m pip install --quiet --upgrade pynacl requests
}

Write-Host ""
Write-Host "Installed versions:" -ForegroundColor Cyan
foreach ($check in @('docker --version', 'git --version', 'gh --version', 'kubectl version --client', 'minikube version --short',
                     'terraform version', 'aws --version', 'trivy --version', 'node --version', 'python --version')) {
    $exe = $check.Split(' ')[0]
    if (Get-Command $exe -ErrorAction SilentlyContinue) {
        $out = Invoke-Expression "$check 2>&1" | Select-Object -First 1
        Write-Host ("  {0,-10} {1}" -f $exe, $out)
    } else {
        Write-Host ("  {0,-10} not on PATH yet (reopen PowerShell)" -f $exe) -ForegroundColor DarkYellow
    }
}

Write-Host ""
Write-Host "Done. Close and reopen PowerShell so every new command is on PATH." -ForegroundColor Cyan
Write-Host "If Docker Desktop was just installed: restart Windows, start Docker Desktop once and accept its terms."
