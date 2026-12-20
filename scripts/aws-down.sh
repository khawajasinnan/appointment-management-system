#!/usr/bin/env bash
# Destroys every AWS resource created by Terraform (stops all costs).
set -euo pipefail
cd "$(dirname "$0")/.."
terraform -chdir=infra/terraform destroy -auto-approve -input=false "$@"
