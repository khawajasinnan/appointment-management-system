# Appointment Management System — DevOps Semester Project

[![CI/CD](https://github.com/khawajasinnan/appointment-management-system/actions/workflows/ci-cd.yml/badge.svg?branch=main)](https://github.com/khawajasinnan/appointment-management-system/actions/workflows/ci-cd.yml)

A 3-tier web application for booking appointments online (users can view free time slots, book, approve, reschedule and cancel), with a full DevOps setup around it: version control, containers, Kubernetes, Terraform and Ansible on AWS, Jenkins and GitHub Actions pipelines, automated UI tests, SonarQube and Trivy security scans, and Prometheus/Grafana monitoring.

| Tier | Technology | Folder |
|---|---|---|
| Presentation | HTML/CSS/JavaScript served by Nginx (non-root) | [`frontend/`](frontend) |
| Application | Node.js 22 + Express REST API | [`backend/`](backend) |
| Data | PostgreSQL 16 | Docker image `postgres:16-alpine` |

Architecture diagrams: [`docs/architecture.md`](docs/architecture.md) · Requirements mapping: [`docs/requirements-traceability.md`](docs/requirements-traceability.md)

---

## Contents

1. [Features](#1-features)
2. [How each DevOps module is covered](#2-how-each-devops-module-is-covered)
3. [Repository layout](#3-repository-layout)
4. [Run locally with Docker Compose](#4-run-locally-with-docker-compose)
5. [Tests](#5-tests)
6. [Monitoring](#6-monitoring)
7. [Kubernetes (Minikube)](#7-kubernetes-minikube)
8. [AWS with Terraform and Ansible](#8-aws-with-terraform-and-ansible)
9. [CI/CD pipelines](#9-cicd-pipelines)
10. [DevSecOps](#10-devsecops)
11. [Version control workflow](#11-version-control-workflow)
12. [Submission plan and deliverables](#12-submission-plan-and-deliverables)
13. [Troubleshooting](#13-troubleshooting)

---

## 1. Features

**Users**
- Register, log in, log out (the token is revoked on the server), view and update the profile, and change the password.

**Booking**
- See the bookable dates (working days in the next 30 days) and the number of free slots on each.
- Pick a date, then a time slot (30 minutes long, 09:00–17:00), then give a reason and submit.
- Every booking gets a unique ID such as `APT-20261221-9F3A1C2B`.
- A booked slot can't be booked again. The database enforces this, so it also holds with many backend replicas.

**Managing appointments**
- Appointment history with a status filter (pending / approved / cancelled), plus a details view.
- **Approve** a pending booking.
- **Cancel** or **reschedule** a booking up to 2 hours before it starts (`CANCELLATION_CUTOFF_HOURS`).
- Time slots are managed through configuration: opening hours, slot length, working days and booking window come from environment variables or the Kubernetes ConfigMap.

**Platform**
- JWT authentication and bcrypt password hashes.
- Input validation, rate limiting, security headers, HTTPS in production.
- Health endpoints, Prometheus `/metrics`, and structured JSON logs.
- Responsive UI for desktop, tablet and mobile.

There is no admin panel; the project scope is kept simple.

## 2. How each DevOps module is covered

| # | Module | Tools | Where |
|---|---|---|---|
| 1 | Version control | Git, GitHub, GitLab, Bitbucket | `main` / `dev` / `feature/*` branches, PR template, [`CONTRIBUTING.md`](CONTRIBUTING.md), GitHub configuration script ([`scripts/github-configure.py`](scripts/github-configure.py)); GitLab and Bitbucket mirrors with their own pipelines |
| 2 | Containerization | Docker, Docker Hub, AWS EC2, AWS ECS | [`backend/Dockerfile`](backend/Dockerfile), [`frontend/Dockerfile`](frontend/Dockerfile), [`docker-compose.yml`](docker-compose.yml), EC2 deployment by Ansible, optional ECS Fargate in [`infra/terraform/ecs.tf`](infra/terraform/ecs.tf) |
| 3 | Orchestration | Kubernetes, Minikube | [`k8s/app`](k8s/app): Deployments, Services, ConfigMap, Secret, PV + PVC, HPA; demo script [`scripts/k8s-demo.sh`](scripts/k8s-demo.sh) |
| 4 | Automation | Terraform, Ansible | [`infra/terraform`](infra/terraform): VPC, subnets, IGW, routes, security groups, key pair, 3 EC2 instances, EIPs, ECS. [`infra/ansible`](infra/ansible): 7 roles that set up everything on the servers |
| 5 | CI/CD | Jenkins, GitHub Actions (+ GitLab CI, Bitbucket Pipelines) | [`Jenkinsfile`](Jenkinsfile) (multibranch job created automatically by Ansible + JCasC on AWS, or locally by [`ci/`](ci) on Docker Desktop), [`.github/workflows/ci-cd.yml`](.github/workflows/ci-cd.yml), [`.gitlab-ci.yml`](.gitlab-ci.yml), [`bitbucket-pipelines.yml`](bitbucket-pipelines.yml) |
| 6 | Testing | Selenium, Playwright, Pylenium (+ Jest) | [`tests/ui`](tests/ui): 9 UI tests (3 per tool); [`backend/tests`](backend/tests): 32 API/unit tests |
| 7 | Monitoring | Prometheus, Grafana (+ Alertmanager, node-exporter, cAdvisor) | [`monitoring/`](monitoring): dedicated server / compose project / `monitoring` namespace, 7 alert rules, provisioned dashboard |
| 8 | DevSecOps | SonarQube, Trivy | Pipeline stages with the Quality Gate and `--exit-code 1` on CRITICAL issues; [`sonar-project.properties`](sonar-project.properties) |

## 3. Repository layout

```
.
├── backend/                 Node.js API (src/, tests/, Dockerfile)
├── frontend/                Web UI (public/), Nginx config templates, Dockerfile
├── tests/                   UI tests: Playwright, Selenium, Pylenium + Dockerfile runner
├── k8s/
│   ├── app/                 Kubernetes manifests for the 3 tiers (kustomize)
│   └── monitoring/          Prometheus + Grafana in the "monitoring" namespace
├── monitoring/              Prometheus config + alert rules, Alertmanager, Grafana dashboard
├── infra/
│   ├── terraform/           AWS infrastructure as code
│   └── ansible/             Server configuration (roles: common, docker, monitoring_agents,
│                            sonarqube, jenkins, app, monitoring)
├── ci/                      Local Jenkins + SonarQube + Docker-in-Docker (Docker Desktop)
├── scripts/                 aws-up / aws-down / k8s-deploy / k8s-demo / github-setup
├── docs/                    Architecture, requirements traceability, screenshot checklist
├── .github/                 GitHub Actions workflow, PR template
├── Jenkinsfile              Jenkins pipeline
├── docker-compose.yml       All 3 tiers on one machine
├── sonar-project.properties SonarQube settings
└── Makefile                 Shortcuts (make up, make test, make k8s-deploy, ...)
```

## 4. Run locally

### 4a. Quickest: no Docker at all (Windows PowerShell, only Node.js)

```powershell
cd backend
npm install
cd ..
node scripts/local-dev.js
```

Open **http://localhost:8080**. Press Ctrl+C to stop.

This starts all three tiers:

| Tier | What runs | Where |
|---|---|---|
| Data | A real **PostgreSQL 16** server (official binaries, through the `embedded-postgres` package) | `localhost:5433`, data kept in `.local-postgres/` so it survives restarts |
| Application | The backend API | `localhost:5000` |
| Presentation | The frontend, with `/api` proxied to the backend | `localhost:8080` |

To start with an empty database, run `RESET_DB=true node scripts/local-dev.js` (PowerShell: `$env:RESET_DB="true"; node scripts/local-dev.js`).
To use a PostgreSQL server you already have, set `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD` and `DB_NAME` first.

To run the backend tests against PostgreSQL (with the app running, create an `appointments_test` database first):

```bash
cd backend
DB_HOST=localhost DB_PORT=5433 DB_USER=appointment DB_PASSWORD=appointment DB_NAME=appointments_test npm test
```

### 4b. Windows with Docker Desktop (no Ubuntu needed)

Everything, including Kubernetes, Terraform and Ansible, can be run from PowerShell with Docker Desktop. Ansible runs inside a container.

Follow the step-by-step guide: **[`docs/windows-docker-desktop-guide.md`](docs/windows-docker-desktop-guide.md)**. The Windows scripts are in [`scripts/windows/`](scripts/windows):

| Script | What it does |
|---|---|
| `setup-tools.ps1` | Installs Docker Desktop, Git, GitHub CLI, kubectl, Minikube, Terraform, AWS CLI, Trivy, Node.js, Python |
| `ci-local.ps1` | Local end-to-end CI/CD: Jenkins + SonarQube + Trivy in Docker Desktop, runs the `Jenkinsfile` from GitHub |
| `k8s-deploy.ps1` | Deploys the app and monitoring to Minikube |
| `k8s-demo.ps1` | Kubernetes scaling and self-healing demo |
| `aws-up.ps1` | Terraform + Ansible: builds the AWS environment |
| `aws-down.ps1` | Destroys the AWS environment |
| `ansible.ps1` | Runs any playbook |

On Linux, macOS or WSL, use the `.sh` scripts in `scripts/` instead (`scripts/setup-wsl-tools.sh` installs the tools there).

### 4c. Docker Compose

Requirements: Docker Desktop (Windows/macOS), or Docker Engine with the compose plugin (Linux).

```bash
cp .env.example .env            # optional: change passwords / ports
docker compose up -d --build --wait
```

Open **http://localhost:8080**, register an account and book an appointment.

```bash
docker compose ps               # 3 healthy containers: db, backend, frontend
docker compose logs -f backend  # JSON logs
docker compose down             # stop (add -v to delete the database volume)
```

Development without Docker (backend with an in-memory database):

```bash
cd backend && npm install && npm run dev     # API on http://localhost:5000
```

## 5. Tests

**Backend unit and API tests** (Jest + Supertest): 32 tests, about 90% line coverage. They run against a real PostgreSQL 16 server in CI (Jenkins and GitHub Actions start a `postgres:16-alpine` container). If `DB_HOST` is not set, they fall back to an in-memory PostgreSQL emulator.

```bash
cd backend
npm ci
npm run lint
npm test           # coverage in backend/coverage, JUnit in backend/reports
```

**UI tests**: the main user flows, run in a browser against the running stack.

| Tool | File | Flows |
|---|---|---|
| Playwright | `tests/ui/playwright/test_booking_flow.py` | register → dashboard; wrong password error; book → approve → cancel |
| Selenium | `tests/ui/selenium/test_appointments_selenium.py` | login → logout; reschedule; a booked slot is disabled for another user |
| Pylenium | `tests/ui/pylenium/test_profile_pylenium.py` | update profile; appointment details; weak password rejected |

```bash
docker compose up -d --build --wait
docker build -t appointment-ui-tests tests
docker run --rm --network host -e APP_URL=http://localhost:8080 -v "$PWD/test-results:/results" appointment-ui-tests
```

On Docker Desktop for Windows or macOS, use `-e APP_URL=http://host.docker.internal:8080` instead of `--network host`.

Without Docker: `pip install -r tests/requirements.txt && playwright install chromium && bash tests/run-ui-tests.sh`.

The runner writes JUnit XML files and screenshots to `test-results/`. It exits with a non-zero code if any test fails, and that stops the pipeline.

## 6. Monitoring

The monitoring stack runs **separately** from the application and the CI/CD pipeline:

| Environment | Where it runs |
|---|---|
| Local | Its own compose project |
| AWS | Its own EC2 server |
| Kubernetes | Its own `monitoring` namespace |

```bash
docker compose up -d                                  # the app (creates the appointment-net network)
docker compose -f monitoring/docker-compose.yml up -d # monitoring
```

| Service | URL | Notes |
|---|---|---|
| Prometheus | http://localhost:9090 | Targets: backend `/metrics`, node-exporter, cAdvisor |
| Grafana | http://localhost:3000 | admin / admin. The dashboard "Appointment System - Overview" is provisioned automatically |
| Alertmanager | http://localhost:9093 | Receives the firing alerts |

**Metrics collected**
- CPU and memory: host (node-exporter), container (cAdvisor) and backend process.
- Request count and response time (histogram) per route.
- 5xx error rate, container and target health (`up`), and booking events.

**Alert rules** ([`alert-rules.yml`](monitoring/prometheus/alert-rules.yml)):
- `AppointmentBackendDown` (app down)
- `HighHostCpuUsage` (> 80%)
- `BackendHighCpu`
- `HighMemoryUsage`
- `HighErrorRate`
- `SlowResponses` (p95 > 3 s, NFR-02)
- `ContainerDown`

To demo an alert, run `docker compose stop backend`, wait about 1 minute, then open Prometheus → Alerts.

## 7. Kubernetes (Minikube)

Requirements: `minikube` and `kubectl`.

```bash
./scripts/k8s-deploy.sh
```

The script does the following:
1. Starts Minikube and enables metrics-server.
2. Builds the images inside Minikube.
3. Applies `k8s/app` (namespace `appointment`) and the monitoring stack (namespace `monitoring`).
4. Waits for every rollout to finish.

| URL | Service |
|---|---|
| `http://$(minikube ip):30080` | Application (or `minikube service frontend -n appointment`) |
| `http://$(minikube ip):30090` | Prometheus |
| `http://$(minikube ip):30030` | Grafana |

The manifests contain:
- **Deployments**: postgres, backend (2 replicas, rolling updates, probes, resource limits) and frontend (2 replicas).
- **Services** (ClusterIP and NodePort), a **ConfigMap** with app and slot settings, and a **Secret** with DB and JWT credentials.
- A **PersistentVolume + PersistentVolumeClaim** for PostgreSQL.
- An **HPA** that scales the backend between 2 and 6 pods at 70% CPU.

Scaling and self-healing demo (use it for the screenshots):

```bash
./scripts/k8s-demo.sh
#  scales the backend 2 -> 4, deletes a pod (it is recreated),
#  kills the process in a pod (RESTARTS increases), shows the HPA, scales back
```

To use the images from Docker Hub instead of building them locally:

```bash
DOCKERHUB_USER=<user> IMAGE_TAG=latest ./scripts/k8s-deploy.sh
```

## 8. AWS with Terraform and Ansible

No server is set up by hand. Terraform creates the infrastructure and generates the Ansible inventory, then Ansible configures everything.

**What gets created**

| Server | Type | Runs |
|---|---|---|
| `app-server` | t3.small | Frontend + backend + PostgreSQL in Docker, HTTPS, node-exporter, cAdvisor |
| `jenkins-server` | m7i-flex.large | Jenkins (configured as code), SonarQube + its PostgreSQL, Trivy, Docker |
| `monitoring-server` | t3.small | Prometheus, Alertmanager, Grafana, node-exporter, cAdvisor |

The servers sit in a VPC with 2 public subnets, an internet gateway, a route table and Elastic IPs. Each server has its own least-privilege security group. An optional **ECS Fargate** service is created with `-var enable_ecs=true`.

### Requirements

- An AWS account and credentials (`aws configure`, or the AWS Academy credentials exported as environment variables).
- Terraform 1.5 or newer, and Ansible (`pip install ansible-core`). On **Windows**, Ansible needs no installation: `scripts\windows\aws-up.ps1` runs it in a Docker container (see [the Windows guide](docs/windows-docker-desktop-guide.md#step-8-build-the-aws-environment-terraform--ansible)).
- A Docker Hub account and an access token.
- The repository pushed to GitHub.

### Steps

```bash
# 1. Settings
cp infra/terraform/terraform.tfvars.example infra/terraform/terraform.tfvars   # set admin_cidr to <your-ip>/32
cp infra/ansible/secrets.example.yml infra/ansible/secrets.yml                 # passwords, Docker Hub token
#    edit infra/ansible/group_vars/all.yml: github_repo_url, dockerhub_user

# 2. Build everything (terraform apply + ansible-playbook site.yml)
./scripts/aws-up.sh
```

At the end, the script prints the URLs:

| Service | URL |
|---|---|
| Application | `https://<app-ip>` (self-signed certificate: accept the browser warning) |
| Jenkins | `http://<jenkins-ip>:8080` (admin / `jenkins_admin_password`) |
| SonarQube | `http://<jenkins-ip>:9000` |
| Grafana | `http://<monitoring-ip>:3000` |
| Prometheus | `http://<monitoring-ip>:9090` |

Other commands:

```bash
cd infra/ansible && ansible-playbook deploy-app.yml -e image_tag=<sha>   # redeploy the app only
./scripts/aws-down.sh                                                      # destroy everything (stops costs)
```

Using **AWS Academy Learner Lab**? It cannot create IAM roles. If you enable ECS, set `ecs_execution_role_arn` to the existing `LabRole` ARN.

## 9. CI/CD pipelines

Both pipelines run the same flow on **every push and pull request**. Any failed stage stops the pipeline.

```
Checkout → Lint + unit tests → SonarQube (Quality Gate) → Build images → Trivy (fail on CRITICAL)
→ Start stack → UI tests (Playwright, Selenium, Pylenium) → [main] Push to Docker Hub → [main] Deploy to EC2 → Smoke test
```

### Jenkins

Ansible configures Jenkins completely; there is no setup wizard and nothing to click:
- **Configuration-as-Code** creates the admin user and the credentials: Docker Hub, SonarQube token and the SSH deploy key.
- The SonarQube token is generated automatically through the SonarQube API.
- **Job DSL** creates the multibranch pipeline *Appointment System CI/CD*. It discovers every branch and checks GitHub for new commits every 2 minutes.

For instant builds, add a GitHub webhook to `http://<jenkins-ip>:8080/git/notifyCommit?url=<repo-url>`.

What Jenkins produces:
- JUnit test results.
- Trivy reports (`reports/trivy-*.txt`) and test screenshots, archived with each build.
- Docker images pushed as `<dockerhub_user>/appointment-backend:<git-sha>` and `:latest` (the frontend image is tagged the same way).

### GitHub Actions

The workflow is in [`.github/workflows/ci-cd.yml`](.github/workflows/ci-cd.yml) and has 5 jobs: backend tests, SonarQube, build/scan/UI tests, deploy, and validation of the Terraform, Kubernetes and Ansible files.

Set these under *Settings → Secrets and variables → Actions*:

| Name | Type | Value |
|---|---|---|
| `DOCKERHUB_USER` | variable | Docker Hub user name |
| `DOCKERHUB_TOKEN` | secret | Docker Hub access token |
| `SONAR_HOST_URL` | secret | `http://<jenkins-ip>:9000` (or a SonarCloud URL) |
| `SONAR_TOKEN` | secret | SonarQube token (My Account → Security) |
| `EC2_HOST` | secret | Public IP of the app server |
| `EC2_SSH_KEY` | secret | Contents of `infra/ansible/keys/appointment-system.pem` |

When a secret is missing, its step is skipped with a warning, so the pipeline still runs build, scans and tests on a fresh fork.

## 10. DevSecOps

- **SonarQube**: analyses the code quality, bugs, code smells and security hotspots of `backend/src` and `frontend/public`, and imports the Jest coverage. The scanner runs with `sonar.qualitygate.wait=true`, so a failed Quality Gate fails the build.
- **Trivy**:
  - `trivy image --severity CRITICAL --ignore-unfixed --exit-code 1` fails the build if an image has a fixable critical vulnerability. A full HIGH and CRITICAL report is archived.
  - `trivy config` reports misconfigurations in the Dockerfiles, Kubernetes and Terraform files.
  - `trivy fs --scanners secret` fails the build if credentials are committed.
- **Hardening**:
  - Images: non-root containers, npm removed from the runtime image, multi-stage builds, read-only root filesystem for the backend pod.
  - AWS: IMDSv2, encrypted EBS volumes, SSH with keys only, fail2ban.
  - Secrets: kept outside Git (`secrets.yml`, Jenkins credentials, GitHub secrets).

## 11. Version control workflow

- `main` holds production code and is deployed by the pipeline. `dev` is the integration branch. `feature/*` branches are created from `dev`.
- Changes go in through **pull requests**, using the PR template, with a review and green CI. See [`CONTRIBUTING.md`](CONTRIBUTING.md).
- To create the GitHub repository, push both branches and enable branch protection:

  ```bash
  ./scripts/github-setup.sh appointment-management-system <dockerhub-user>   # needs the GitHub CLI: gh auth login
  ```

  Without the GitHub CLI, create an empty repository on github.com, then:

  ```bash
  git remote add origin https://github.com/<you>/appointment-management-system.git
  git push -u origin main dev
  ```

## 12. Submission plan and deliverables

**50% submission**
- The 3-tier application.
- Git and GitHub workflow.
- Dockerfiles and docker-compose.
- Kubernetes manifests on Minikube.
- Backend tests and UI tests.

**Full submission**
- Everything in the 50% submission.
- Terraform and Ansible on AWS (EC2, optional ECS).
- Jenkins and GitHub Actions pipelines.
- SonarQube and Trivy stages.
- Prometheus, Grafana and Alertmanager on a separate server.

**Deliverables checklist**
- [x] GitHub repository with all code and config files: Dockerfiles, Kubernetes YAML, Terraform, Ansible playbooks, pipeline files, test scripts.
- [x] README explaining setup and run (this file).
- [x] Architecture diagram: [`docs/architecture.md`](docs/architecture.md).
- [ ] Screenshots: follow [`docs/screenshots/README.md`](docs/screenshots/README.md). It lists exactly which command or URL produces each screenshot.

## 13. Troubleshooting

| Problem | Fix |
|---|---|
| Port 8080 or 5000 already in use | Set `FRONTEND_PORT` / `BACKEND_PORT` in `.env` |
| Monitoring compose says network `appointment-net` not found | Start the app first: `docker compose up -d` |
| Pylenium: `fixture 'py' not found` | Run the tests through `tests/run-ui-tests.sh`, which copies Pylenium's `conftest.py` into `tests/ui/pylenium` (do not run `pylenium init`: it overwrites `pylenium.json`) |
| SonarQube container keeps restarting | `vm.max_map_count` is too low; the Ansible role sets it, or locally run `sysctl -w vm.max_map_count=524288` |
| Quality Gate fails on "Security Hotspots Reviewed" | Review the hotspots in the SonarQube UI (mark them Safe or fix them), then rebuild |
| HPA shows `<unknown>` | `minikube addons enable metrics-server` and wait about 1 minute |
| Ansible on Windows | Use WSL: `wsl --install`, then run the scripts inside Ubuntu |
