#!/bin/sh
# Windows bind mounts give every file 0777 permissions, which SSH refuses for
# private keys: copy the key to a private location first.
set -eu
KEY_SRC="$(ls /work/infra/ansible/keys/*.pem 2>/dev/null | head -1 || true)"
if [ -z "$KEY_SRC" ]; then
  echo "No SSH key in infra/ansible/keys/ - run 'terraform apply' first." >&2
  exit 1
fi
mkdir -p /root/.ssh
cp "$KEY_SRC" /root/.ssh/deploy_key
chmod 600 /root/.ssh/deploy_key
exec ansible-playbook -e ansible_ssh_private_key_file=/root/.ssh/deploy_key "$@"
