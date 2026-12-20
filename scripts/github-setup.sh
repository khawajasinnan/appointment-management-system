#!/usr/bin/env bash
# Creates the GitHub repository, pushes main + dev, protects the branches and
# stores the CI/CD settings. Requires the GitHub CLI (gh auth login).
#   ./scripts/github-setup.sh <repo-name> <dockerhub-user>
set -euo pipefail
REPO="${1:-appointment-management-system}"
DOCKERHUB_USER="${2:-}"
cd "$(dirname "$0")/.."

gh repo create "$REPO" --public --source . --remote origin --push
git push -u origin dev
OWNER="$(gh api user -q .login)"

# Branch protection: changes reach main/dev only through reviewed pull requests with green CI.
for branch in main dev; do
  gh api -X PUT "repos/$OWNER/$REPO/branches/$branch/protection" --input - <<JSON
{
  "required_status_checks": { "strict": true, "contexts": ["Backend lint & unit tests", "Build, Trivy scan & UI tests"] },
  "enforce_admins": false,
  "required_pull_request_reviews": { "required_approving_review_count": 1 },
  "restrictions": null
}
JSON
done

if [ -n "$DOCKERHUB_USER" ]; then
  gh variable set DOCKERHUB_USER --body "$DOCKERHUB_USER"
  echo "Now set the secrets:  gh secret set DOCKERHUB_TOKEN | SONAR_TOKEN | SONAR_HOST_URL | EC2_HOST | EC2_SSH_KEY < file"
fi
echo "Repository: https://github.com/$OWNER/$REPO"
