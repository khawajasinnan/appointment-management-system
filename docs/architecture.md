# Architecture

## 1. Application (3-tier)

```mermaid
flowchart LR
    U([User browser]) -->|HTTPS 443 / HTTP 80| FE
    subgraph pres["Presentation tier"]
      FE[Frontend container<br/>Nginx + HTML/CSS/JS]
    end
    subgraph appt["Application tier"]
      BE1[Backend container<br/>Node.js / Express API]
      BE2["Backend replica<br/>(Kubernetes)"]
    end
    subgraph data["Data tier"]
      DB[(PostgreSQL 16<br/>persistent volume)]
    end
    FE -->|/api reverse proxy| BE1
    FE -.-> BE2
    BE1 --> DB
    BE2 -.-> DB
    P[Prometheus] -->|scrape /metrics| BE1
```

| Tier | Technology | Container | Port |
|---|---|---|---|
| Presentation | Nginx on Alpine (non-root UID 10101), vanilla HTML/CSS/JS SPA | `appointment-frontend` | 8080 (8443 TLS) |
| Application | Node.js 22, Express 5, JWT, bcrypt, prom-client | `appointment-backend` | 5000 |
| Data | PostgreSQL 16 | `postgres:16-alpine` | 5432 |

* Every tier is its own container and image, so it can be built, tested, scaled and deployed independently (NFR-21).
* The backend is stateless (JWT + revoked-token table in the DB), so it scales horizontally (NFR-22).
* Double booking is prevented by a database `UNIQUE (slot_date, slot_time, active)` constraint, which holds even with many backend replicas (NFR-10).

## 2. AWS infrastructure (Terraform + Ansible)

```mermaid
flowchart TB
    Dev([Developer]) -->|git push| GH[(GitHub)]
    GH -->|poll / webhook| J
    GH -->|Actions| GHA[GitHub Actions runners]

    subgraph vpc["AWS VPC 10.0.0.0/16"]
      subgraph suba["Public subnet A"]
        APP[EC2 app-server<br/>Docker: frontend, backend, postgres<br/>node-exporter, cAdvisor]
        J[EC2 jenkins-server<br/>Jenkins, SonarQube, Trivy, Docker]
      end
      subgraph subb["Public subnet B"]
        MON[EC2 monitoring-server<br/>Prometheus, Alertmanager, Grafana]
      end
      ECS["ECS Fargate task<br/>(optional)"]
    end

    J -->|docker push| HUB[(Docker Hub)]
    GHA -->|docker push| HUB
    J -->|SSH deploy.sh| APP
    GHA -->|SSH deploy.sh| APP
    APP -->|docker pull| HUB
    ECS -->|docker pull| HUB
    MON -->|scrape metrics| APP
    MON -->|scrape metrics| J
    User([Users]) -->|HTTPS| APP
```

* **Terraform** (`infra/terraform`) creates the VPC, 2 public subnets, internet gateway, route table, 3 security groups, an SSH key pair, 3 EC2 instances with Elastic IPs, and optionally an ECS Fargate cluster/service. It then **writes the Ansible inventory**.
* **Ansible** (`infra/ansible`) configures every server: base packages, admin user, SSH hardening, swap, Docker, monitoring agents, SonarQube, Jenkins (fully configured as code), the application with HTTPS, and the monitoring stack.
* **Monitoring runs on its own server** (and in its own namespace on Kubernetes), so it keeps working if the CI/CD server or pipeline fails.

## 3. CI/CD workflow

```mermaid
flowchart LR
    A[git push / PR] --> B[Checkout]
    B --> C[Lint + unit tests<br/>Jest]
    C --> D[SonarQube<br/>Quality Gate]
    D --> E[Build Docker images]
    E --> F[Trivy scan<br/>fail on CRITICAL]
    F --> G[Start stack<br/>docker compose]
    G --> H[UI tests<br/>Playwright · Selenium · Pylenium]
    H -->|main only| I[Push to Docker Hub]
    I --> J[Deploy to EC2]
    J --> K[Smoke test]
    C -. fail .-> X((Stop))
    D -. fail .-> X
    F -. fail .-> X
    H -. fail .-> X
```

Both **Jenkins** (`Jenkinsfile`) and **GitHub Actions** (`.github/workflows/ci-cd.yml`) implement this flow.

## 4. Kubernetes (Minikube)

```mermaid
flowchart LR
    subgraph nsapp["namespace: appointment"]
      SVCF[Service frontend<br/>NodePort 30080] --> FD[Deployment frontend x2]
      FD --> SVCB[Service backend]
      SVCB --> BD["Deployment backend x2-6<br/>HPA on CPU"]
      BD --> SVCP[Service postgres]
      SVCP --> PD[Deployment postgres x1]
      PD --> PVC[("PVC postgres-pvc to PV hostPath")]
      CM[ConfigMap] -.-> BD
      SEC[Secret] -.-> BD
      SEC -.-> PD
    end
    subgraph nsmon["namespace: monitoring"]
      PR[Prometheus<br/>NodePort 30090] -->|pod discovery| BD
      GR[Grafana<br/>NodePort 30030] --> PR
    end
```
