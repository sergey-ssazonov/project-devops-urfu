terraform {
  required_version = ">= 1.7.0, < 2.0.0"

  required_providers {
    archive = {
      source  = "hashicorp/archive"
      version = "2.7.1"
    }

    yandex = {
      source  = "yandex-cloud/yandex"
      version = "0.272.0"
    }
  }
}

provider "yandex" {
  folder_id = var.folder_id
  zone      = var.zone
}
