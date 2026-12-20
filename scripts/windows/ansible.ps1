# Runs an Ansible playbook from Windows inside a Docker container (Docker Desktop).
#   .\scripts\windows\ansible.ps1                         -> site.yml (configure all servers)
#   .\scripts\windows\ansible.ps1 deploy-app.yml -e image_tag=abc1234
. "$PSScriptRoot\common.ps1"
Assert-Command docker 'Install and start Docker Desktop.'

$playbookArgs = $args
if ($playbookArgs.Count -eq 0) { $playbookArgs = @('site.yml') }

Invoke-Checked { docker build -q -t appointment-ansible (Join-Path $RepoRoot 'infra\ansible\runner') | Out-Null } 'Building the Ansible image'
Invoke-Checked { docker run --rm -t -v "${RepoRoot}:/work" appointment-ansible @playbookArgs } 'ansible-playbook'
