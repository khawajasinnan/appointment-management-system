# Destroys every AWS resource created by Terraform (stops all costs).
#   powershell -ExecutionPolicy Bypass -File scripts\windows\aws-down.ps1
. "$PSScriptRoot\common.ps1"
Import-Credentials
if ([string]::IsNullOrWhiteSpace($env:AWS_SESSION_TOKEN)) { Remove-Item Env:AWS_SESSION_TOKEN -ErrorAction SilentlyContinue }
if ([string]::IsNullOrWhiteSpace($env:AWS_REGION)) { $env:AWS_REGION = 'us-east-1' }
$env:AWS_DEFAULT_REGION = $env:AWS_REGION
$tfArgs = @("-var=aws_region=$($env:AWS_REGION)", "-var=dockerhub_user=$($env:DOCKERHUB_USERNAME)")
if ($env:ENABLE_ECS -eq 'true') { $tfArgs += '-var=enable_ecs=true' }
if (-not [string]::IsNullOrWhiteSpace($env:ECS_EXECUTION_ROLE_ARN)) { $tfArgs += "-var=ecs_execution_role_arn=$($env:ECS_EXECUTION_ROLE_ARN)" }
Invoke-Checked { terraform "-chdir=$(Join-Path $RepoRoot 'infra\terraform')" destroy -auto-approve -input=false @tfArgs } 'terraform destroy'
