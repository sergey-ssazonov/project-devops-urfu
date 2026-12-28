variable "folder_id" {
  description = "ID каталога Yandex Cloud, в котором находится бакет."
  type        = string
  nullable    = false
}

variable "zone" {
  description = "Зона для учебной ВМ и узлов ALB."
  type        = string
  default     = "ru-central1-a"
}

variable "ssh_source_cidr" {
  description = "Публичный IPv4 машины, с которой администрируется ВМ, с маской /32."
  type        = string
  nullable    = false

  validation {
    condition     = can(cidrnetmask(var.ssh_source_cidr)) && endswith(var.ssh_source_cidr, "/32")
    error_message = "Укажите один IPv4-адрес с маской /32."
  }
}

variable "ssh_public_key_path" {
  description = "Путь к публичному ключу SSH пользователя vmadmin."
  type        = string
  default     = "~/.ssh/id_ed25519.pub"

  validation {
    condition     = endswith(var.ssh_public_key_path, ".pub")
    error_message = "Укажите путь к публичному файлу ключа с расширением .pub."
  }
}

variable "tale_images_bucket" {
  description = "Имя существующего бакета с JPEG-обложками сказов."
  type        = string
  default     = "bazhov-tales"
}

variable "tale_images_bucket_max_size_bytes" {
  description = "Лимит существующего бакета в байтах. Укажите значение из yc storage bucket get."
  type        = number
  nullable    = false

  validation {
    condition     = var.tale_images_bucket_max_size_bytes >= 0 && floor(var.tale_images_bucket_max_size_bytes) == var.tale_images_bucket_max_size_bytes
    error_message = "Лимит должен быть целым неотрицательным числом. 0 означает отсутствие лимита."
  }
}
