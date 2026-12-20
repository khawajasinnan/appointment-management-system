# ---------------- Optional: AWS ECS (Fargate) deployment ----------------
# terraform apply -var enable_ecs=true -var dockerhub_user=<user>
# Runs the 3 tiers as 3 containers of one Fargate task (they share localhost).
# The database here is ephemeral (demo); the EC2 deployment keeps data on disk.

locals {
  ecs_count          = var.enable_ecs ? 1 : 0
  create_ecs_role    = var.enable_ecs && var.ecs_execution_role_arn == ""
  ecs_execution_role = var.ecs_execution_role_arn != "" ? var.ecs_execution_role_arn : try(aws_iam_role.ecs_execution[0].arn, "")
}

resource "aws_ecs_cluster" "main" {
  count = local.ecs_count
  name  = "${var.project_name}-cluster"

  setting {
    name  = "containerInsights"
    value = "enabled"
  }
}

resource "aws_cloudwatch_log_group" "ecs" {
  count             = local.ecs_count
  name              = "/ecs/${var.project_name}"
  retention_in_days = 7
}

resource "aws_iam_role" "ecs_execution" {
  count = local.create_ecs_role ? 1 : 0
  name  = "${var.project_name}-ecs-execution"

  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect    = "Allow"
      Principal = { Service = "ecs-tasks.amazonaws.com" }
      Action    = "sts:AssumeRole"
    }]
  })
}

resource "aws_iam_role_policy_attachment" "ecs_execution" {
  count      = local.create_ecs_role ? 1 : 0
  role       = aws_iam_role.ecs_execution[0].name
  policy_arn = "arn:aws:iam::aws:policy/service-role/AmazonECSTaskExecutionRolePolicy"
}

resource "aws_security_group" "ecs" {
  count       = local.ecs_count
  name        = "${var.project_name}-ecs-sg"
  description = "ECS task: public access to the frontend"
  vpc_id      = aws_vpc.main.id

  ingress {
    description = "Frontend (Nginx)"
    from_port   = 8080
    to_port     = 8080
    protocol    = "tcp"
    cidr_blocks = ["0.0.0.0/0"]
  }

  egress {
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }
}

locals {
  ecs_log = {
    logDriver = "awslogs"
    options = {
      "awslogs-group"         = "/ecs/${var.project_name}"
      "awslogs-region"        = var.aws_region
      "awslogs-stream-prefix" = "app"
    }
  }
}

resource "aws_ecs_task_definition" "app" {
  count                    = local.ecs_count
  family                   = "${var.project_name}-task"
  requires_compatibilities = ["FARGATE"]
  network_mode             = "awsvpc"
  cpu                      = 1024
  memory                   = 2048
  execution_role_arn       = local.ecs_execution_role

  container_definitions = jsonencode([
    {
      name         = "db"
      image        = "postgres:16-alpine"
      essential    = true
      portMappings = [{ containerPort = 5432 }]
      environment = [
        { name = "POSTGRES_DB", value = "appointments" },
        { name = "POSTGRES_USER", value = "appointment" },
        { name = "POSTGRES_PASSWORD", value = var.ecs_db_password },
      ]
      healthCheck = {
        command  = ["CMD-SHELL", "pg_isready -U appointment -d appointments"]
        interval = 10
        timeout  = 5
        retries  = 5
      }
      logConfiguration = local.ecs_log
    },
    {
      name         = "backend"
      image        = "docker.io/${var.dockerhub_user}/appointment-backend:${var.image_tag}"
      essential    = true
      portMappings = [{ containerPort = 5000 }]
      dependsOn    = [{ containerName = "db", condition = "HEALTHY" }]
      environment = [
        { name = "NODE_ENV", value = "production" },
        { name = "DB_HOST", value = "127.0.0.1" },
        { name = "DB_NAME", value = "appointments" },
        { name = "DB_USER", value = "appointment" },
        { name = "DB_PASSWORD", value = var.ecs_db_password },
        { name = "JWT_SECRET", value = var.ecs_jwt_secret },
      ]
      logConfiguration = local.ecs_log
    },
    {
      name         = "frontend"
      image        = "docker.io/${var.dockerhub_user}/appointment-frontend:${var.image_tag}"
      essential    = true
      portMappings = [{ containerPort = 8080 }]
      dependsOn    = [{ containerName = "backend", condition = "START" }]
      environment = [
        # Containers of one Fargate task share the network namespace.
        { name = "BACKEND_HOST", value = "127.0.0.1" },
        { name = "BACKEND_PORT", value = "5000" },
      ]
      logConfiguration = local.ecs_log
    },
  ])

  depends_on = [aws_cloudwatch_log_group.ecs]
}

resource "aws_ecs_service" "app" {
  count           = local.ecs_count
  name            = "${var.project_name}-service"
  cluster         = aws_ecs_cluster.main[0].id
  task_definition = aws_ecs_task_definition.app[0].arn
  desired_count   = 1
  launch_type     = "FARGATE"

  network_configuration {
    subnets          = aws_subnet.public[*].id
    security_groups  = [aws_security_group.ecs[0].id]
    assign_public_ip = true
  }
}
