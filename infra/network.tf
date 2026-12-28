locals {
  frontend_port = 3000
}

resource "yandex_vpc_network" "bazhov" {
  name = "bazhov-network"
}

resource "yandex_vpc_subnet" "app" {
  name           = "bazhov-app"
  network_id     = yandex_vpc_network.bazhov.id
  zone           = var.zone
  v4_cidr_blocks = ["10.40.10.0/24"]
}

resource "yandex_vpc_subnet" "alb" {
  name           = "bazhov-alb"
  network_id     = yandex_vpc_network.bazhov.id
  zone           = var.zone
  v4_cidr_blocks = ["10.40.20.0/24"]
}

resource "yandex_vpc_security_group" "alb" {
  name       = "bazhov-alb"
  network_id = yandex_vpc_network.bazhov.id

  ingress {
    description    = "Public HTTP listener"
    protocol       = "TCP"
    port           = 80
    v4_cidr_blocks = ["0.0.0.0/0"]
  }

  ingress {
    description       = "Managed health checks of ALB nodes"
    protocol          = "TCP"
    port              = 30080
    predefined_target = "loadbalancer_healthchecks"
  }

  egress {
    description    = "Frontend traffic and readiness probes"
    protocol       = "TCP"
    port           = local.frontend_port
    v4_cidr_blocks = yandex_vpc_subnet.app.v4_cidr_blocks
  }
}

resource "yandex_vpc_security_group" "app" {
  name       = "bazhov-app"
  network_id = yandex_vpc_network.bazhov.id

  ingress {
    description       = "Frontend traffic and probes from ALB"
    protocol          = "TCP"
    port              = local.frontend_port
    security_group_id = yandex_vpc_security_group.alb.id
  }

  ingress {
    description    = "SSH from the administrator's public IP"
    protocol       = "TCP"
    port           = 22
    v4_cidr_blocks = [var.ssh_source_cidr]
  }

  egress {
    description    = "Outbound internet access for packages and container images"
    protocol       = "ANY"
    v4_cidr_blocks = ["0.0.0.0/0"]
  }
}
