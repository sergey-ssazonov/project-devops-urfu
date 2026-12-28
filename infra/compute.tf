data "yandex_compute_image" "ubuntu" {
  family    = "ubuntu-2404-lts"
  folder_id = "standard-images"
}

resource "yandex_compute_instance" "app" {
  name               = "bazhov-app"
  zone               = var.zone
  platform_id        = "standard-v3"
  service_account_id = yandex_iam_service_account.app.id

  resources {
    cores  = 2
    memory = 4
  }

  boot_disk {
    initialize_params {
      image_id = data.yandex_compute_image.ubuntu.id
      type     = "network-hdd"
      size     = 17
    }
  }

  network_interface {
    subnet_id          = yandex_vpc_subnet.app.id
    security_group_ids = [yandex_vpc_security_group.app.id]
    nat                = true
  }

  metadata = {
    user-data = templatefile("${path.module}/cloud-init.yaml.tftpl", {
      ssh_public_key = trimspace(file(pathexpand(var.ssh_public_key_path)))
    })
  }
}
