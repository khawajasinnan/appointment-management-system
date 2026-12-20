# Running everything on Windows with Docker Desktop (no Ubuntu)

This guide runs the whole project from **PowerShell on Windows**, with **Docker Desktop**. You do not need to install or open an Ubuntu/Linux distribution.

> Docker Desktop itself uses the Windows "WSL 2" feature in the background to run Linux containers. It sets this up on its own; you never work inside Linux yourself.

| What | How it runs on Windows |
|---|---|
| App (frontend + backend + PostgreSQL) | Docker Desktop: `docker compose` |
| Grafana, Prometheus, Alertmanager | Docker Desktop: a separate `docker compose` project |
| UI tests (Playwright, Selenium, Pylenium) | A Docker container |
| Kubernetes | Minikube, using Docker Desktop as its driver |
| Terraform, AWS CLI | Windows programs |
| Ansible | A Docker container, because Ansible does not run natively on Windows (`scripts\windows\ansible.ps1`) |
| Jenkins, SonarQube, Trivy | Locally: Docker Desktop (`scripts\windows\ci-local.ps1`). On AWS: the Jenkins server, installed by Ansible |
| GitHub Actions, GitLab CI, Bitbucket Pipelines | In the cloud, on every push |

---

## Step 1: Install the tools (once)

1. Open **PowerShell as Administrator**. Right-click the Start button and choose *Terminal (Admin)* or *Windows PowerShell (Admin)*.
2. Go to the project folder and run the installer:

   ```powershell
   cd "C:\Users\khs\Desktop\Task-Management-System"
   powershell -ExecutionPolicy Bypass -File scripts\windows\setup-tools.ps1
   ```

   It uses `winget` to install Docker Desktop, Git, GitHub CLI, kubectl, Minikube, Terraform, AWS CLI, Trivy, Node.js and Python. Tools you already have are skipped.
3. **Restart Windows**. Docker Desktop needs this the first time.
4. Start **Docker Desktop** from the Start menu and accept the terms. Wait until the whale icon in the taskbar says *Docker Desktop is running*.
5. In *Settings → Resources*, give Docker at least **4 CPUs and 6 GB of memory**. Minikube and the test containers need it.
6. Open a **new, normal PowerShell window** and check the tools:

   ```powershell
   docker version
   docker compose version
   kubectl version --client
   minikube version
   terraform version
   aws --version
   trivy --version
   gh --version
   ```

7. **Memory for the local CI/CD stack** (Step 5b). On a PC with 8 GB of RAM, Docker gets only about 4 GB by default, and Jenkins + SonarQube + the pipeline need 5–6 GB. Give it more, then restart Docker Desktop:

   ```powershell
   Set-Content -Path "$env:USERPROFILE\.wslconfig" -Value "[wsl2]`nmemory=6GB`nswap=4GB"
   wsl --shutdown
   ```

   Close other big programs (browsers with many tabs) while the pipeline runs. Do not run Minikube and the local CI/CD stack at the same time on 8 GB.

---

## Step 2: Run the 3-tier app with Docker (PostgreSQL included)

```powershell
cd "C:\Users\khs\Desktop\Task-Management-System"
docker compose up -d --build --wait
docker compose ps
```

You should see 3 containers with the status **healthy**:

| Container | Tier |
|---|---|
| `db` | PostgreSQL 16 (data tier) |
| `backend` | Node.js API (application tier) |
| `frontend` | Nginx (presentation tier) |

Open **http://localhost:8080**, register and book an appointment.

To see the data inside PostgreSQL:

```powershell
docker compose exec db psql -U appointment -d appointments -c "SELECT appointment_code, slot_date, slot_time, status FROM appointments;"
```

Other useful commands:

```powershell
docker compose logs -f backend   # live logs (Ctrl+C to leave)
docker compose down              # stop (the data stays in the volume)
docker compose down -v           # stop and delete the database
```

---

## Step 3: Monitoring with Prometheus + Grafana (locally)

The app must be running (Step 2). The monitoring stack is a separate compose project, so it keeps working even when the app or the pipeline fails.

```powershell
docker compose -f monitoring/docker-compose.yml up -d
```

| Tool | URL | What to look at |
|---|---|---|
| **Grafana** | http://localhost:3000 (user `admin`, password `admin`) | The home dashboard is **Appointment System - Overview**: requests/sec, response time, errors, CPU, memory, containers, bookings |
| Prometheus | http://localhost:9090 | *Status → Targets* shows that everything is UP; *Alerts* shows the 7 alert rules |
| Alertmanager | http://localhost:9093 | Alerts that are firing |

Use the app for a minute so the Grafana graphs have data.

**Demo an alert** (for a screenshot):

1. Stop the backend:

   ```powershell
   docker compose stop backend
   ```

2. Wait about 1 minute. In Prometheus → Alerts, `AppointmentBackendDown` turns red (FIRING), and Alertmanager shows it.
3. Start the backend again:

   ```powershell
   docker compose start backend
   ```

---

## Step 4: Automated UI tests (Selenium, Playwright, Pylenium) in Docker

With the app running:

```powershell
docker build -t appointment-ui-tests tests
docker run --rm -e APP_URL=http://host.docker.internal:8080 -v "${PWD}\test-results:/results" appointment-ui-tests
```

The output shows `3 passed` for each tool, then *All UI tests passed*. The JUnit reports and screenshots are saved in `test-results\`.

---

## Step 5: Kubernetes with Minikube

```powershell
powershell -ExecutionPolicy Bypass -File scripts\windows\k8s-deploy.ps1
```

The script does the following:
1. Starts Minikube with the Docker Desktop driver.
2. Builds the images inside Minikube.
3. Deploys the 3 tiers (namespace `appointment`), and Prometheus + Grafana (namespace `monitoring`).
4. Waits until every pod is running.

To open the services, run each command in its own PowerShell window. Each one keeps a tunnel open:

```powershell
minikube service frontend -n appointment     # the app
minikube service grafana -n monitoring       # Grafana (admin / admin)
minikube service prometheus -n monitoring    # Prometheus
```

Scaling and self-healing demo:

```powershell
powershell -ExecutionPolicy Bypass -File scripts\windows\k8s-demo.ps1
```

For screenshots:

```powershell
kubectl get pods,svc,pvc,hpa -n appointment -o wide
```

To stop Minikube: `minikube stop`. To delete the cluster: `minikube delete`.

---

## Step 5b: The end-to-end CI/CD pipeline locally (Jenkins + SonarQube + Trivy)

This runs the real [`Jenkinsfile`](../Jenkinsfile) on your PC, with no AWS account needed. Everything runs in Docker Desktop ([`ci/docker-compose.yml`](../ci/docker-compose.yml)):

| Container | Role |
|---|---|
| `jenkins` | Jenkins LTS, configured as code ([`ci/jenkins/casc.yaml`](../ci/jenkins/casc.yaml)): admin user, credentials and the multibranch job are created automatically. Docker CLI and Trivy are built in |
| `docker` | A Docker engine just for the pipeline (Docker-in-Docker), so builds never touch your own containers |
| `sonarqube` + `sonar-db` | SonarQube Community with PostgreSQL |

Stop the app from Step 2 and Minikube first, to free memory (`docker compose down`, `minikube stop`). Then:

```powershell
powershell -ExecutionPolicy Bypass -File scripts\windows\ci-local.ps1
```

The script starts SonarQube, changes its admin password, creates an analysis token for Jenkins, builds and starts Jenkins, and starts the pipeline. The first run takes 15–25 minutes (it downloads images and builds everything).

Jenkins checks out the code **from GitHub** and runs, for `main`:

```
Checkout → Backend lint & unit tests (PostgreSQL) → SonarQube analysis + Quality Gate → Build Docker images
→ Trivy security scan → UI tests (Selenium, Playwright, Pylenium) → Push images (only with a Docker Hub token)
→ Deploy to local staging → Smoke test
```

Every failed stage stops the pipeline. Other branches run everything up to the UI tests (no push, no deploy).

| URL | Login |
|---|---|
| http://localhost:8081 | **Jenkins**: `admin` / `JENKINS_ADMIN_PASSWORD` in `ci\.env` |
| http://localhost:9000 | **SonarQube**: `admin` / `SONARQUBE_ADMIN_PASSWORD` in `ci\.env` |
| http://localhost:8090 | The app as deployed by the pipeline ("staging") |

Useful commands:

```powershell
.\scripts\windows\ci-local.ps1 status    # stages and result of the last main build
.\scripts\windows\ci-local.ps1 build     # scan GitHub again and build new commits
.\scripts\windows\ci-local.ps1 down      # stop (keeps the data)
.\scripts\windows\ci-local.ps1 destroy   # stop and delete everything
```

Jenkins also checks GitHub every 2 minutes, so a `git push` starts a build on its own.

**Push to Docker Hub too:** put `DOCKERHUB_USERNAME` and `DOCKERHUB_TOKEN` in `credentials.env` (Step 6), then run `ci-local.ps1 destroy` and `ci-local.ps1` again.

**Show that a failure stops the pipeline** (screenshot 17): on a new branch, break a test (for example change an expected value in `backend/tests/slots.unit.test.js`), push the branch, and watch Jenkins stop at *Backend lint & unit tests*.

Trivy can also be run by hand on Windows:

```powershell
docker compose build
trivy image --severity HIGH,CRITICAL local/appointment-backend:latest
trivy image --severity HIGH,CRITICAL local/appointment-frontend:latest
trivy config --severity HIGH,CRITICAL .
```

---

## Step 6: Credentials (what is needed and how to get it)

Copy the template and fill it in:

```powershell
copy credentials.env.example credentials.env
notepad credentials.env
```

`credentials.env` is **git-ignored**, so it is never pushed to GitHub.

| Setting | Where to get it |
|---|---|
| `DOCKERHUB_USERNAME`, `DOCKERHUB_TOKEN` | hub.docker.com → your avatar → **Account settings → Personal access tokens → Generate new token**, access **Read & Write** |
| `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` | AWS console → **IAM → Users → (your user) → Security credentials → Create access key** (use case "Command Line Interface"). The user needs permissions for EC2, VPC, ECS, IAM, CloudWatch Logs (e.g. `AdministratorAccess` for a lab account) |
| `AWS_SESSION_TOKEN` | **Only for AWS Academy Learner Lab**: *AWS Details → AWS CLI → Show*. Copy all three values. They expire after about 4 hours |
| `ECS_EXECUTION_ROLE_ARN` | **Only for AWS Academy**: IAM → Roles → `LabRole` → copy the ARN |
| `ADMIN_CIDR` | Optional: your IP + `/32` (see https://checkip.amazonaws.com). Leave it empty so GitHub Actions can also reach the servers |
| `GITHUB_TOKEN` | github.com → Settings → Developer settings → **Personal access tokens → Fine-grained tokens → Generate**. Repository access: only `appointment-management-system`. Permissions: **Actions, Secrets, Variables, Administration, Contents, Pull requests: Read and write**. Expiration: 30 days |
| Passwords | Leave them empty: strong random passwords are generated and saved in `infra\ansible\secrets.yml` |

---

## Step 7: Connect GitHub (Docker Hub push, default branch)

```powershell
pip install pynacl requests
python scripts\github-configure.py
```

This makes `main` the default branch, and saves `DOCKERHUB_USER` and an encrypted `DOCKERHUB_TOKEN` in the repository. From then on, every push to `main` also **pushes the images to Docker Hub**.

---

## Step 8: Build the AWS environment (Terraform + Ansible)

```powershell
powershell -ExecutionPolicy Bypass -File scripts\windows\aws-up.ps1
```

It takes about 20–30 minutes in total:

1. **Terraform** creates the infrastructure (about 3 minutes):
   - the VPC, 2 subnets, the internet gateway and routes;
   - security groups, a key pair and Elastic IPs;
   - **3 EC2 servers**;
   - the **ECS Fargate** service (if `ENABLE_ECS=true`).
2. **Ansible**, running in a Docker container, configures every server:

   | Server | What Ansible sets up |
   |---|---|
   | All | Admin user, SSH hardening, swap, **Docker** |
   | `jenkins` | **SonarQube** (admin password changed, token created), **Jenkins** (configured as code: admin user, credentials, the multibranch pipeline job), **Trivy** |
   | `app` | The application with HTTPS, node-exporter, cAdvisor |
   | `monitoring` | **Prometheus, Alertmanager, Grafana** with the dashboard |

When it finishes, it prints the URLs:

| URL | Login |
|---|---|
| `https://<app-ip>` | The app. The certificate is self-signed: click *Advanced → Continue* |
| `http://<jenkins-ip>:8080` | Jenkins: `admin` / `jenkins_admin_password` from `infra\ansible\secrets.yml` |
| `http://<jenkins-ip>:9000` | SonarQube: `admin` / `sonarqube_admin_password` |
| `http://<monitoring-ip>:3000` | **Grafana**: `admin` / `grafana_admin_password` |
| `http://<monitoring-ip>:9090` | Prometheus |

Then give GitHub Actions the deployment and SonarQube secrets:

```powershell
python scripts\github-configure.py --aws
```

Any push to `main` now runs the **full pipeline**:

```
unit tests (PostgreSQL) → SonarQube → build → Trivy → UI tests → push to Docker Hub → deploy to EC2 → smoke test
```

Jenkins runs the same stages on its own, because it checks GitHub every 2 minutes.

Re-run only the Ansible part (safe to repeat):

```powershell
.\scripts\windows\ansible.ps1
```

**When you are finished, destroy everything** (otherwise AWS keeps charging):

```powershell
powershell -ExecutionPolicy Bypass -File scripts\windows\aws-down.ps1
```

---

## Step 9: GitLab and Bitbucket (mirrors)

The same pipeline is defined for GitLab (`.gitlab-ci.yml`) and Bitbucket (`bitbucket-pipelines.yml`).

1. Create an empty project or repository on gitlab.com and on bitbucket.org.
2. Push the code to both:

   ```powershell
   git remote add gitlab https://gitlab.com/<you>/appointment-management-system.git
   git remote add bitbucket https://bitbucket.org/<you>/appointment-management-system.git
   git push gitlab main dev
   git push bitbucket main dev
   ```

3. **GitLab**: *Settings → CI/CD → Variables*. Add `DOCKERHUB_USERNAME`, `DOCKERHUB_TOKEN` (masked), and optionally `SONAR_HOST_URL` and `SONAR_TOKEN`.
4. **Bitbucket**: *Repository settings → Pipelines → Settings → Enable Pipelines*. Then add the repository variables `DOCKERHUB_USERNAME` and `DOCKERHUB_TOKEN` (secured).

---

## Troubleshooting

| Problem | Fix |
|---|---|
| `running scripts is disabled on this system` | Use `powershell -ExecutionPolicy Bypass -File <script>` as shown, or run once: `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` |
| `docker: error during connect` | Docker Desktop is not running: start it and wait for "running" |
| Port 8080 / 5000 / 3000 already in use | Stop the other program, or set `FRONTEND_PORT` / `BACKEND_PORT` in a `.env` file |
| `network appointment-net not found` (monitoring) | Start the app first: `docker compose up -d` |
| Minikube fails to start | Docker Desktop needs at least 4 GB of memory (Settings → Resources); then `minikube delete` and run the script again |
| `minikube service` opens nothing | Keep that PowerShell window open; it holds the tunnel |
| AWS Academy credentials expired | Copy the new values from *AWS Details* into `credentials.env` and run the script again |
| `ci-local.ps1`: SonarQube never becomes ready | Docker is short of memory: see Step 1.7, then `ci-local.ps1 down` and run it again |
| Jenkins shows no builds yet | Wait 2 minutes (branch scan), or open the job and click *Scan Multibranch Pipeline Now* |
