#!/usr/bin/env bash
# Installs every command-line tool the project needs inside WSL Ubuntu
# (no Docker Desktop): Docker Engine + compose, kubectl, Minikube,
# Terraform, Ansible, AWS CLI.
#   bash scripts/setup-wsl-tools.sh
# Safe to run again: tools already installed are skipped.
set -euo pipefail

if [ "$(id -u)" -eq 0 ]; then
  echo "Run this as your normal Ubuntu user (it uses sudo when needed)." >&2
  exit 1
fi

have() { command -v "$1" >/dev/null 2>&1; }
ARCH="$(dpkg --print-architecture)"   # amd64 / arm64

echo ">> Base packages"
sudo apt-get update -y
sudo apt-get install -y ca-certificates curl gnupg unzip git make python3-pip python3-venv pipx

# ---------------- Docker Engine (command line only) ----------------
if ! have docker; then
  echo ">> Docker Engine"
  sudo install -m 0755 -d /etc/apt/keyrings
  sudo curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
  sudo chmod a+r /etc/apt/keyrings/docker.asc
  . /etc/os-release
  echo "deb [arch=${ARCH} signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu ${VERSION_CODENAME} stable" \
    | sudo tee /etc/apt/sources.list.d/docker.list >/dev/null
  sudo apt-get update -y
  sudo apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
  sudo usermod -aG docker "$USER"
fi
# WSL without systemd: start the daemon manually.
if ! sudo docker info >/dev/null 2>&1; then
  sudo service docker start || true
fi

# ---------------- kubectl ----------------
if ! have kubectl; then
  echo ">> kubectl"
  KVER="$(curl -fsSL https://dl.k8s.io/release/stable.txt)"
  curl -fsSLo /tmp/kubectl "https://dl.k8s.io/release/${KVER}/bin/linux/${ARCH}/kubectl"
  sudo install -m 0755 /tmp/kubectl /usr/local/bin/kubectl
fi

# ---------------- Minikube ----------------
if ! have minikube; then
  echo ">> Minikube"
  curl -fsSLo /tmp/minikube "https://storage.googleapis.com/minikube/releases/latest/minikube-linux-${ARCH}"
  sudo install -m 0755 /tmp/minikube /usr/local/bin/minikube
fi

# ---------------- Terraform ----------------
if ! have terraform; then
  echo ">> Terraform"
  curl -fsSL https://apt.releases.hashicorp.com/gpg | sudo gpg --dearmor --yes -o /usr/share/keyrings/hashicorp.gpg
  . /etc/os-release
  echo "deb [signed-by=/usr/share/keyrings/hashicorp.gpg] https://apt.releases.hashicorp.com ${VERSION_CODENAME} main" \
    | sudo tee /etc/apt/sources.list.d/hashicorp.list >/dev/null
  sudo apt-get update -y
  sudo apt-get install -y terraform
fi

# ---------------- Ansible ----------------
if ! have ansible-playbook; then
  echo ">> Ansible"
  pipx install --include-deps ansible-core
  pipx ensurepath
fi

# ---------------- AWS CLI ----------------
if ! have aws; then
  echo ">> AWS CLI"
  AWS_ARCH=$([ "$ARCH" = "arm64" ] && echo aarch64 || echo x86_64)
  curl -fsSLo /tmp/awscliv2.zip "https://awscli.amazonaws.com/awscli-exe-linux-${AWS_ARCH}.zip"
  unzip -qo /tmp/awscliv2.zip -d /tmp
  sudo /tmp/aws/install --update
fi

echo
echo "Installed versions:"
docker --version || true
docker compose version || true
kubectl version --client 2>/dev/null | head -1 || true
minikube version --short || true
terraform version | head -1 || true
~/.local/bin/ansible-playbook --version 2>/dev/null | head -1 || ansible-playbook --version | head -1 || true
aws --version || true
echo
echo "Done. Close and reopen the Ubuntu terminal (so the docker group and PATH apply), then test:  docker run --rm hello-world"
