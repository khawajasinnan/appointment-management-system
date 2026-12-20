output "app_server_ip" {
  description = "Public IP of the application server"
  value       = aws_eip.server["app"].public_ip
}

output "jenkins_server_ip" {
  description = "Public IP of the Jenkins / SonarQube server"
  value       = aws_eip.server["jenkins"].public_ip
}

output "monitoring_server_ip" {
  description = "Public IP of the Prometheus / Grafana server"
  value       = aws_eip.server["monitoring"].public_ip
}

output "urls" {
  description = "Service URLs (available after the Ansible playbook has run)"
  value = {
    application  = "https://${aws_eip.server["app"].public_ip} (HTTP redirects to HTTPS)"
    jenkins      = "http://${aws_eip.server["jenkins"].public_ip}:8080"
    sonarqube    = "http://${aws_eip.server["jenkins"].public_ip}:9000"
    prometheus   = "http://${aws_eip.server["monitoring"].public_ip}:9090"
    grafana      = "http://${aws_eip.server["monitoring"].public_ip}:3000"
    alertmanager = "http://${aws_eip.server["monitoring"].public_ip}:9093"
  }
}

output "ssh_commands" {
  description = "SSH into the servers"
  value = {
    for name, eip in aws_eip.server :
    name => "ssh -i ${abspath(local_sensitive_file.private_key.filename)} ubuntu@${eip.public_ip}"
  }
}

output "ecs_cluster" {
  description = "ECS cluster name (when enable_ecs = true). Find the task public IP in the ECS console."
  value       = var.enable_ecs ? aws_ecs_cluster.main[0].name : "ECS disabled"
}
