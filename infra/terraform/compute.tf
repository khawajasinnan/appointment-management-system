# ---------------- SSH key pair (generated, saved for Ansible) ----------------
resource "tls_private_key" "ssh" {
  algorithm = "ED25519"
}

resource "aws_key_pair" "deployer" {
  key_name   = "${var.project_name}-key"
  public_key = tls_private_key.ssh.public_key_openssh
}

resource "local_sensitive_file" "private_key" {
  content         = tls_private_key.ssh.private_key_openssh
  filename        = "${path.module}/../ansible/keys/${var.project_name}.pem"
  file_permission = "0600"
}

# ---------------- Ubuntu 24.04 LTS image ----------------
data "aws_ami" "ubuntu" {
  most_recent = true
  owners      = ["099720109477"] # Canonical

  filter {
    name   = "name"
    values = ["ubuntu/images/hvm-ssd-gp3/ubuntu-noble-24.04-amd64-server-*"]
  }

  filter {
    name   = "virtualization-type"
    values = ["hvm"]
  }
}

locals {
  servers = {
    app = {
      type   = var.app_instance_type
      sg     = aws_security_group.app.id
      disk   = var.root_volume_size
      subnet = 0
    }
    jenkins = {
      type   = var.jenkins_instance_type
      sg     = aws_security_group.jenkins.id
      disk   = var.jenkins_root_volume_size
      subnet = 0
    }
    monitoring = {
      type   = var.monitoring_instance_type
      sg     = aws_security_group.monitoring.id
      disk   = var.root_volume_size
      subnet = 1
    }
  }
}

# ---------------- EC2 servers ----------------
# Only Python is needed for Ansible; everything else is configured by Ansible.
resource "aws_instance" "server" {
  for_each = local.servers

  ami                    = data.aws_ami.ubuntu.id
  instance_type          = each.value.type
  subnet_id              = aws_subnet.public[each.value.subnet].id
  vpc_security_group_ids = [each.value.sg]
  key_name               = aws_key_pair.deployer.key_name

  root_block_device {
    volume_size           = each.value.disk
    volume_type           = "gp3"
    encrypted             = true
    delete_on_termination = true
  }

  metadata_options {
    http_tokens = "required" # IMDSv2 only
  }

  tags = {
    Name = "${var.project_name}-${each.key}"
    Role = each.key
  }
}

# Static public IPs so URLs and the Ansible inventory survive instance restarts.
resource "aws_eip" "server" {
  for_each = aws_instance.server

  instance = each.value.id
  domain   = "vpc"
  tags     = { Name = "${var.project_name}-${each.key}-eip" }

  depends_on = [aws_internet_gateway.main]
}

# ---------------- Ansible inventory generated from the real infrastructure ----------------
resource "local_file" "ansible_inventory" {
  filename        = "${path.module}/../ansible/inventory/hosts.ini"
  file_permission = "0644"
  content = templatefile("${path.module}/templates/hosts.ini.tftpl", {
    app_public_ip         = aws_eip.server["app"].public_ip
    app_private_ip        = aws_instance.server["app"].private_ip
    jenkins_public_ip     = aws_eip.server["jenkins"].public_ip
    jenkins_private_ip    = aws_instance.server["jenkins"].private_ip
    monitoring_public_ip  = aws_eip.server["monitoring"].public_ip
    monitoring_private_ip = aws_instance.server["monitoring"].private_ip
    ssh_key_file          = abspath(local_sensitive_file.private_key.filename)
  })
}
