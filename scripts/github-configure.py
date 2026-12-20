#!/usr/bin/env python3
"""Configures the GitHub repository for the CI/CD pipeline, using credentials.env.

    pip install pynacl requests
    python scripts/github-configure.py            # Docker Hub settings, default branch = main
    python scripts/github-configure.py --aws      # + EC2_HOST, EC2_SSH_KEY, SONAR_HOST_URL, SONAR_TOKEN
                                                  #   (after scripts/windows/aws-up.ps1 has run)

Secrets are encrypted with the repository public key before they are sent
(GitHub's required libsodium sealed box), and are never printed.
"""
import argparse
import base64
import json
import pathlib
import re
import subprocess
import sys

import requests
from nacl import encoding, public

ROOT = pathlib.Path(__file__).resolve().parent.parent
REPO = "khawajasinnan/appointment-management-system"
API = f"https://api.github.com/repos/{REPO}"


def load_env(path):
    values = {}
    for line in path.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if line and not line.startswith("#") and "=" in line:
            key, value = line.split("=", 1)
            values[key.strip()] = value.strip()
    return values


class GitHub:
    def __init__(self, token):
        self.session = requests.Session()
        self.session.headers.update({
            "Authorization": f"Bearer {token}",
            "Accept": "application/vnd.github+json",
            "X-GitHub-Api-Version": "2022-11-28",
        })
        self._key = None

    def call(self, method, path, **kwargs):
        res = self.session.request(method, API + path, timeout=30, **kwargs)
        if res.status_code >= 400:
            raise RuntimeError(f"{method} {path} -> {res.status_code}: {res.text[:300]}")
        return res.json() if res.text else {}

    def set_secret(self, name, value):
        if self._key is None:
            self._key = self.call("GET", "/actions/secrets/public-key")
        box = public.SealedBox(public.PublicKey(self._key["key"].encode(), encoding.Base64Encoder()))
        encrypted = base64.b64encode(box.encrypt(value.encode())).decode()
        self.call("PUT", f"/actions/secrets/{name}", json={"encrypted_value": encrypted, "key_id": self._key["key_id"]})
        print(f"  secret   {name} set")

    def set_variable(self, name, value):
        res = self.session.patch(f"{API}/actions/variables/{name}", json={"name": name, "value": value}, timeout=30)
        if res.status_code == 404:
            self.call("POST", "/actions/variables", json={"name": name, "value": value})
        elif res.status_code >= 400:
            raise RuntimeError(f"variable {name}: {res.status_code} {res.text[:200]}")
        print(f"  variable {name} = {value}")


def terraform_outputs():
    out = subprocess.run(
        ["terraform", f"-chdir={ROOT / 'infra' / 'terraform'}", "output", "-json"],
        check=True, capture_output=True, text=True,
    ).stdout
    return {k: v["value"] for k, v in json.loads(out).items()}


def sonar_token(jenkins_ip):
    secrets = (ROOT / "infra" / "ansible" / "secrets.yml").read_text(encoding="utf-8")
    password = re.search(r'^sonarqube_admin_password:\s*"(.*)"', secrets, re.M).group(1)
    url = f"http://{jenkins_ip}:9000"
    auth = ("admin", password)
    requests.post(f"{url}/api/user_tokens/revoke", data={"name": "github-actions"}, auth=auth, timeout=30)
    res = requests.post(f"{url}/api/user_tokens/generate", data={"name": "github-actions"}, auth=auth, timeout=30)
    res.raise_for_status()
    return url, res.json()["token"]


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--aws", action="store_true", help="also set the deployment and SonarQube secrets")
    args = parser.parse_args()

    env = load_env(ROOT / "credentials.env")
    if not env.get("GITHUB_TOKEN"):
        sys.exit("GITHUB_TOKEN is empty in credentials.env")
    gh = GitHub(env["GITHUB_TOKEN"])

    print("Repository settings")
    gh.call("PATCH", "", json={"default_branch": "main"})
    print("  default branch = main")

    print("Docker Hub")
    gh.set_variable("DOCKERHUB_USER", env["DOCKERHUB_USERNAME"])
    gh.set_secret("DOCKERHUB_TOKEN", env["DOCKERHUB_TOKEN"])

    if args.aws:
        outputs = terraform_outputs()
        print("Deployment (EC2) and SonarQube")
        gh.set_secret("EC2_HOST", outputs["app_server_ip"])
        key_file = next((ROOT / "infra" / "ansible" / "keys").glob("*.pem"))
        gh.set_secret("EC2_SSH_KEY", key_file.read_text(encoding="utf-8"))
        url, token = sonar_token(outputs["jenkins_server_ip"])
        gh.set_secret("SONAR_HOST_URL", url)
        gh.set_secret("SONAR_TOKEN", token)
    print("Done.")


if __name__ == "__main__":
    main()
