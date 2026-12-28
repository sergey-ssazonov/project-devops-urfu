resource "yandex_alb_target_group" "app" {
  name = "bazhov-app"

  target {
    subnet_id  = yandex_vpc_subnet.app.id
    ip_address = yandex_compute_instance.app.network_interface[0].ip_address
  }
}

resource "yandex_alb_backend_group" "frontend" {
  name = "bazhov-frontend"

  http_backend {
    name             = "frontend"
    port             = local.frontend_port
    weight           = 1
    target_group_ids = [yandex_alb_target_group.app.id]

    load_balancing_config {
      panic_threshold = 0
    }

    healthcheck {
      interval            = "10s"
      timeout             = "6s"
      healthy_threshold   = 2
      unhealthy_threshold = 2

      http_healthcheck {
        path = "/ready"
      }
    }
  }
}

resource "yandex_alb_http_router" "app" {
  name = "bazhov-http"
}

resource "yandex_alb_virtual_host" "app" {
  name           = "bazhov"
  http_router_id = yandex_alb_http_router.app.id

  route {
    name = "frontend"

    http_route {
      http_route_action {
        backend_group_id = yandex_alb_backend_group.frontend.id
        timeout          = "20s"
      }
    }
  }
}

resource "yandex_alb_load_balancer" "app" {
  name               = "bazhov-alb"
  network_id         = yandex_vpc_network.bazhov.id
  security_group_ids = [yandex_vpc_security_group.alb.id]

  allocation_policy {
    location {
      zone_id   = var.zone
      subnet_id = yandex_vpc_subnet.alb.id
    }
  }

  listener {
    name = "http"

    endpoint {
      ports = [80]

      address {
        external_ipv4_address {}
      }
    }

    http {
      handler {
        http_router_id = yandex_alb_http_router.app.id
      }
    }
  }

  depends_on = [yandex_alb_virtual_host.app]
}
