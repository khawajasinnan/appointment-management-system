variable "aws_region" {
  description = "AWS region to deploy into"
  type        = string
  default     = "us-east-1"
}

variable "project_name" {
  description = "Prefix used for all resource names"
  type        = string
  default     = "appointment-system"
}

variable "vpc_cidr" {
  description = "CIDR block of the VPC"
  type        = string
  default     = "10.0.0.0/16"
}

variable "public_subnet_cidrs" {
  description = "CIDR blocks of the public subnets (one per availability zone)"
  type        = list(string)
  default     = ["10.0.1.0/24", "10.0.2.0/24"]
}

variable "admin_cidr" {
  description = "CIDR allowed to reach SSH, Jenkins, SonarQube, Prometheus and Grafana. Use your own IP, e.g. 203.0.113.10/32"
  type        = string
  default     = "0.0.0.0/0"
}

variable "app_instance_type" {
  description = "EC2 type of the application server (frontend + backend + database containers)"
  type        = string
  default     = "t3.small"
}

variable "jenkins_instance_type" {
  description = "EC2 type of the CI/CD server (Jenkins + SonarQube need at least 4 GB RAM; m7i-flex.large has 8 GB and is Free Tier eligible on new accounts)"
  type        = string
  default     = "m7i-flex.large"
}

variable "monitoring_instance_type" {
  description = "EC2 type of the monitoring server (Prometheus + Grafana + Alertmanager)"
  type        = string
  default     = "t3.small"
}

variable "root_volume_size" {
  description = "Root disk size in GB for every server"
  type        = number
  default     = 20
}

variable "jenkins_root_volume_size" {
  description = "Root disk size in GB of the Jenkins server (Docker images and SonarQube data)"
  type        = number
  default     = 30
}

# ---------------- Optional: run the containers on AWS ECS (Fargate) ----------------
variable "enable_ecs" {
  description = "Also deploy the 3 containers to AWS ECS Fargate"
  type        = bool
  default     = false
}

variable "dockerhub_user" {
  description = "Docker Hub user/organisation that hosts the images (used by ECS)"
  type        = string
  default     = ""
}

variable "image_tag" {
  description = "Image tag deployed to ECS"
  type        = string
  default     = "latest"
}

variable "ecs_execution_role_arn" {
  description = "Existing ECS task execution role ARN (e.g. LabRole in AWS Academy). Empty = create one"
  type        = string
  default     = ""
}

variable "ecs_db_password" {
  description = "Database password used by the ECS demo task"
  type        = string
  default     = "ecs-demo-db-password"
  sensitive   = true
}

variable "ecs_jwt_secret" {
  description = "JWT secret used by the ECS demo task"
  type        = string
  default     = "ecs-demo-jwt-secret-change-me"
  sensitive   = true
}
