# Shortcuts for common tasks (Linux / macOS / WSL / Git Bash with make)
.PHONY: help up down logs test lint ui-tests monitoring-up monitoring-down k8s-deploy k8s-demo aws-up aws-down

help:            ## Show this help
	@grep -E '^[a-z-]+:.*##' $(MAKEFILE_LIST) | awk -F':.*## ' '{printf "  %-16s %s\n", $$1, $$2}'

up:              ## Build and start the 3-tier app (http://localhost:8080)
	docker compose up -d --build --wait

down:            ## Stop the app
	docker compose down

logs:            ## Follow app logs
	docker compose logs -f

lint:            ## Lint the backend
	cd backend && npm ci && npm run lint

test:            ## Backend unit tests with coverage
	cd backend && npm ci && npm test

ui-tests:        ## Run Selenium + Playwright + Pylenium against the running app
	docker build -t appointment-ui-tests tests
	docker run --rm --network host -e APP_URL=http://localhost:8080 -v "$(PWD)/test-results:/results" appointment-ui-tests

monitoring-up:   ## Start Prometheus, Alertmanager and Grafana (separate stack)
	docker compose -f monitoring/docker-compose.yml up -d

monitoring-down: ## Stop the monitoring stack
	docker compose -f monitoring/docker-compose.yml down

k8s-deploy:      ## Deploy app + monitoring to Minikube
	./scripts/k8s-deploy.sh

k8s-demo:        ## Show scaling and self-healing
	./scripts/k8s-demo.sh

aws-up:          ## Terraform + Ansible: build the AWS environment
	./scripts/aws-up.sh

aws-down:        ## Destroy the AWS environment
	./scripts/aws-down.sh
