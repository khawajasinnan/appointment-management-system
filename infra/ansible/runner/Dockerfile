# Ansible control node in a container, so Ansible can be used from Windows
# with Docker Desktop (Ansible itself does not run natively on Windows).
#   docker build -t appointment-ansible infra/ansible/runner
FROM python:3.12-slim

RUN apt-get update \
 && apt-get install -y --no-install-recommends openssh-client sshpass git \
 && rm -rf /var/lib/apt/lists/* \
 && pip install --no-cache-dir "ansible-core>=2.17,<2.19"

COPY entrypoint.sh /entrypoint.sh
RUN chmod 755 /entrypoint.sh

# The repository is mounted at /work
WORKDIR /work/infra/ansible
ENV ANSIBLE_CONFIG=/work/infra/ansible/ansible.cfg \
    ANSIBLE_HOST_KEY_CHECKING=False \
    ANSIBLE_FORCE_COLOR=1
ENTRYPOINT ["/entrypoint.sh"]
CMD ["site.yml"]
