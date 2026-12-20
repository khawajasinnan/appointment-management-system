# Screenshots for the submission

Save the screenshots in this folder with these names. The command that produces each one is listed next to it.

| # | File | What to capture | How |
|---|---|---|---|
| 1 | `01-app-login.png` | Login / register page | `docker compose up -d --build` → http://localhost:8080 |
| 2 | `02-app-booking.png` | Booking page with date and slots selected | Book tab |
| 3 | `03-app-appointments.png` | My Appointments with pending / approved / cancelled items | My Appointments tab |
| 4 | `04-docker-containers.png` | Running containers | `docker compose ps` and `docker ps` |
| 5 | `05-dockerhub-images.png` | Images in Docker Hub | hub.docker.com → your repositories |
| 6 | `06-k8s-pods.png` | Pods, services, PVC | `kubectl get pods,svc,pvc,hpa -n appointment -o wide` |
| 7 | `07-k8s-scaling.png` | Scaling to 4 replicas | `./scripts/k8s-demo.sh` (step 2) |
| 8 | `08-k8s-self-healing.png` | Deleted pod replaced / restart count increased | `./scripts/k8s-demo.sh` (steps 3–4) |
| 9 | `09-terraform-apply.png` | Terraform apply output | `./scripts/aws-up.sh` |
| 10 | `10-aws-ec2.png` | The 3 EC2 instances | AWS console → EC2 → Instances |
| 11 | `11-ansible-recap.png` | Ansible PLAY RECAP with no failures | `ansible-playbook site.yml` |
| 12 | `12-jenkins-pipeline.png` | Jenkins stage view (all green) | Jenkins → Appointment System CI/CD → main (AWS, or local http://localhost:8081 from `scripts\windows\ci-local.ps1`) |
| 13 | `13-github-actions.png` | GitHub Actions run | GitHub → Actions |
| 14 | `14-test-results.png` | JUnit results (unit + UI tests) | Jenkins "Test Result" / Actions "UI tests" check |
| 15 | `15-sonarqube.png` | SonarQube project with Quality Gate passed | http://JENKINS_IP:9000 or local http://localhost:9000 |
| 16 | `16-trivy-report.png` | Trivy report | Jenkins build artifacts → `reports/trivy-*.txt` |
| 17 | `17-pipeline-failure.png` | Pipeline stopping on a failed test or CRITICAL vulnerability | Break a test on a feature branch |
| 18 | `18-prometheus-targets.png` | All targets UP | http://MONITORING_IP:9090/targets |
| 19 | `19-grafana-dashboard.png` | "Appointment System - Overview" dashboard | http://MONITORING_IP:3000 |
| 20 | `20-alert-firing.png` | `AppointmentBackendDown` alert firing | `docker stop appointment-backend-1` on the app server, wait 1 min, open Prometheus → Alerts / Alertmanager |
| 21 | `21-github-pr.png` | Pull request with review and green checks | GitHub → Pull requests |
