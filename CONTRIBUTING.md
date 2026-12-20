# Git workflow

## Branches

| Branch | Purpose | Deployed? |
|---|---|---|
| `main` | Production-ready code. Protected: changes only through reviewed pull requests with green CI. | Yes: Jenkins/GitHub Actions push images and deploy to EC2 |
| `dev` | Integration branch for the next release. Protected. | No (built, scanned and tested) |
| `feature/<name>` | One feature or fix, created from `dev` | No (built, scanned and tested) |

## Day-to-day flow

```bash
git checkout dev && git pull
git checkout -b feature/reschedule-email
# ... code, commit ...
git push -u origin feature/reschedule-email
# open a Pull Request: feature/reschedule-email -> dev
```

1. Open a pull request into `dev` and fill in the PR template.
2. The CI pipeline runs: unit tests, SonarQube, Trivy and UI tests.
3. At least one teammate reviews and approves the PR.
4. Merge into `dev` when CI is green.
5. For a release, open a PR `dev -> main`. Merging into `main` deploys to production.

## Commit messages

Use short, imperative messages with a type prefix:

```
feat: allow users to reschedule appointments
fix: prevent double booking under concurrent requests
ci: add Trivy secret scan stage
docs: add Kubernetes demo instructions
```
