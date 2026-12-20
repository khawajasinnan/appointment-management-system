#!/usr/bin/env bash
# One command to build the whole AWS environment:
#   1. Terraform creates VPC, subnets, security groups, 3 EC2 servers (+ optional ECS)
#   2. Terraform writes the Ansible inventory and SSH key
#   3. Ansible installs and configures everything on the servers
# Requirements: terraform, ansible-core, AWS credentials (aws configure / env vars).
# On Windows run it from WSL (Ansible does not run natively on Windows).
set -euo pipefail
cd "$(dirname "$0")/.."

[ -f infra/ansible/secrets.yml ] || { echo "Create infra/ansible/secrets.yml from secrets.example.yml first" >&2; exit 1; }

echo ">> Terraform: provisioning infrastructure"
terraform -chdir=infra/terraform init -input=false
terraform -chdir=infra/terraform apply -auto-approve -input=false "$@"

echo ">> Ansible: configuring servers"
chmod 600 infra/ansible/keys/*.pem
cd infra/ansible
ansible-playbook site.yml

echo
terraform -chdir=../terraform output urls
