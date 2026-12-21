// CI/CD pipeline for the Appointment Management System.
// Runs on every branch (multibranch job created by Ansible + JCasC):
//   checkout -> unit tests -> SonarQube -> build images -> Trivy -> UI tests
//   -> (main only) push to Docker Hub -> deploy -> smoke test
// Any failing stage stops the pipeline.
// The same file runs on two Jenkins servers:
//   * AWS (infra/ansible): deploys to the EC2 application server.
//   * Local (ci/docker-compose.yml, Windows + Docker Desktop): DEPLOY_TARGET=local
//     deploys to a staging Docker engine (http://localhost:8090), and pushes to
//     Docker Hub only when ENABLE_PUSH=true (a Docker Hub token was given).
pipeline {
  agent any

  options {
    timestamps()
    timeout(time: 60, unit: 'MINUTES')
    buildDiscarder(logRotator(numToKeepStr: '15'))
    disableConcurrentBuilds()
  }

  environment {
    BACKEND_IMAGE  = "${env.DOCKERHUB_USER}/appointment-backend"
    FRONTEND_IMAGE = "${env.DOCKERHUB_USER}/appointment-frontend"
    TESTS_IMAGE    = 'appointment-ui-tests'
  }

  stages {
    stage('Checkout') {
      steps {
        checkout scm
        script {
          env.IMAGE_TAG = sh(script: 'git rev-parse --short=7 HEAD', returnStdout: true).trim()
          // Unique compose project, network and ports per executor so parallel builds never collide.
          def executor = Integer.parseInt(env.EXECUTOR_NUMBER ?: '0')
          env.CI_PROJECT    = "ci-exec${executor}"
          env.APP_NETWORK   = "ci-exec${executor}-net"
          env.FRONTEND_PORT = "${18080 + executor}"
          env.BACKEND_PORT  = "${15000 + executor}"
        }
        echo "Branch ${env.BRANCH_NAME}, image tag ${env.IMAGE_TAG}"
        sh 'mkdir -p reports test-results'
      }
    }

    stage('Backend lint & unit tests') {
      steps {
        sh '''
          # Unit/API tests against a real, throw-away PostgreSQL 16 container
          docker network create "ut-$CI_PROJECT" >/dev/null 2>&1 || true
          docker run -d --rm --name "ut-db-$CI_PROJECT" --network "ut-$CI_PROJECT" \
            -e POSTGRES_DB=appointments_test -e POSTGRES_USER=appointment -e POSTGRES_PASSWORD=appointment \
            postgres:16-alpine
          for i in $(seq 1 30); do
            docker exec "ut-db-$CI_PROJECT" pg_isready -U appointment -d appointments_test && break
            sleep 2
          done
          docker run --rm -u "$(id -u):$(id -g)" -e HOME=/tmp --network "ut-$CI_PROJECT" \
            -e DB_HOST="ut-db-$CI_PROJECT" -e DB_NAME=appointments_test -e DB_USER=appointment -e DB_PASSWORD=appointment \
            -v "$WORKSPACE/backend:/app" -w /app node:22-alpine \
            sh -c "npm ci --no-audit --no-fund && npm run lint && npm test"
        '''
      }
      post {
        always {
          junit allowEmptyResults: true, testResults: 'backend/reports/*.xml'
          sh 'docker rm -f "ut-db-$CI_PROJECT" >/dev/null 2>&1 || true; docker network rm "ut-$CI_PROJECT" >/dev/null 2>&1 || true'
        }
      }
    }

    stage('SonarQube analysis') {
      steps {
        withCredentials([string(credentialsId: 'sonar-token', variable: 'SONAR_TOKEN')]) {
          // sonar.qualitygate.wait=true makes the scanner fail when the Quality Gate fails.
          // The image keeps its working directory in /tmp/.scannerwork, owned by its own user (uid 1000); the
          // Jenkins user on EC2 has another uid, so the scanner works inside the workspace instead.
          sh '''
            docker run --rm --network host -u "$(id -u):$(id -g)" \
              -e SONAR_HOST_URL="$SONAR_HOST_URL" -e SONAR_TOKEN="$SONAR_TOKEN" \
              -e SONAR_USER_HOME=/usr/src/.sonar \
              -v "$WORKSPACE:/usr/src" sonarsource/sonar-scanner-cli \
              -Dsonar.projectVersion="$IMAGE_TAG" \
              -Dsonar.working.directory=/usr/src/.scannerwork \
              -Dsonar.qualitygate.wait=true \
              -Dsonar.qualitygate.timeout=300
          '''
        }
      }
    }

    stage('Build Docker images') {
      steps {
        sh '''
          docker build -t "$BACKEND_IMAGE:$IMAGE_TAG" -t "$BACKEND_IMAGE:latest" backend
          docker build -t "$FRONTEND_IMAGE:$IMAGE_TAG" -t "$FRONTEND_IMAGE:latest" frontend
          docker build -t "$TESTS_IMAGE:$IMAGE_TAG" tests
        '''
      }
    }

    stage('Trivy security scan') {
      steps {
        sh '''
          for img in "$BACKEND_IMAGE:$IMAGE_TAG" "$FRONTEND_IMAGE:$IMAGE_TAG"; do
            name=$(echo "$img" | sed 's#.*/##; s#:.*##')
            # Full report (HIGH + CRITICAL) kept as a build artifact
            trivy image --no-progress --severity HIGH,CRITICAL --format table -o "reports/trivy-$name.txt" "$img"
            # Gate: fail the build on fixable CRITICAL vulnerabilities
            trivy image --no-progress --severity CRITICAL --ignore-unfixed --exit-code 1 "$img"
          done
          # Misconfiguration scan of Dockerfiles, Kubernetes and Terraform (report only)
          trivy config --severity HIGH,CRITICAL -o reports/trivy-iac.txt . || true
          # Secret scan of the repository (fails on leaked credentials)
          trivy fs --scanners secret --exit-code 1 --skip-dirs infra/ansible/keys --skip-dirs backend/node_modules -o reports/trivy-secrets.txt .
        '''
      }
      post {
        always {
          archiveArtifacts artifacts: 'reports/trivy-*.txt', allowEmptyArchive: true
        }
      }
    }

    stage('UI tests (Selenium, Playwright, Pylenium)') {
      steps {
        sh '''
          docker compose -p "$CI_PROJECT" up -d --no-build --wait --wait-timeout 180
          docker run --rm --network host -u "$(id -u):$(id -g)" -e HOME=/tmp \
            -e APP_URL="http://localhost:$FRONTEND_PORT" \
            -v "$WORKSPACE/test-results:/results" "$TESTS_IMAGE:$IMAGE_TAG"
        '''
      }
      post {
        always {
          junit allowEmptyResults: true, testResults: 'test-results/*.xml'
          archiveArtifacts artifacts: 'test-results/**/*.png', allowEmptyArchive: true
          sh 'docker compose -p "$CI_PROJECT" logs --no-color > reports/compose.log 2>&1 || true'
          sh 'docker compose -p "$CI_PROJECT" down -v --remove-orphans || true'
        }
      }
    }

    stage('Push images') {
      when {
        allOf {
          branch 'main'
          expression { env.ENABLE_PUSH != 'false' }
        }
      }
      steps {
        withCredentials([usernamePassword(credentialsId: 'dockerhub-creds', usernameVariable: 'DH_USER', passwordVariable: 'DH_TOKEN')]) {
          sh '''
            echo "$DH_TOKEN" | docker login -u "$DH_USER" --password-stdin
            for img in "$BACKEND_IMAGE" "$FRONTEND_IMAGE"; do
              docker push "$img:$IMAGE_TAG"
              docker push "$img:latest"
            done
          '''
        }
      }
    }

    stage('Deploy to AWS EC2') {
      when {
        allOf {
          branch 'main'
          expression { (env.DEPLOY_TARGET ?: 'aws') == 'aws' }
        }
      }
      steps {
        sshagent(credentials: ['app-server-ssh']) {
          sh 'ssh -o StrictHostKeyChecking=no ubuntu@"$APP_SERVER_IP" "/opt/appointment/deploy.sh $IMAGE_TAG"'
        }
      }
    }

    stage('Deploy to local staging') {
      when {
        allOf {
          branch 'main'
          environment name: 'DEPLOY_TARGET', value: 'local'
        }
      }
      steps {
        // Same images that passed the tests and scans, run as a long-lived "staging" project.
        sh '''
          FRONTEND_PORT=8090 BACKEND_PORT=5090 APP_NETWORK=staging-net \
            docker compose -p staging up -d --no-build --wait --wait-timeout 180
          docker compose -p staging ps
        '''
      }
    }

    stage('Smoke test') {
      when { branch 'main' }
      steps {
        script {
          if ((env.DEPLOY_TARGET ?: 'aws') == 'local') {
            sh 'curl -fs --retry 10 --retry-delay 3 --retry-all-errors "$STAGING_URL/api/health"'
            echo 'Deployed: http://localhost:8090'
          } else {
            sh 'curl -fsk --retry 10 --retry-delay 5 --retry-all-errors "https://$APP_SERVER_IP/api/health"'
            echo "Deployed: https://${env.APP_PUBLIC_IP}"
          }
        }
      }
    }
  }

  post {
    always {
      sh 'docker logout >/dev/null 2>&1 || true'
      sh 'docker image prune -f >/dev/null 2>&1 || true'
    }
    success {
      echo "Pipeline succeeded for ${env.BRANCH_NAME} (${env.IMAGE_TAG})"
    }
    failure {
      echo 'Pipeline FAILED - check the stage logs, test reports and Trivy/SonarQube results.'
    }
  }
}
