output "site_url" {
  description = "Публичный HTTP-адрес ALB."
  value       = "http://${yandex_alb_load_balancer.app.listener[0].endpoint[0].address[0].external_ipv4_address[0].address}"
}

output "vm_ssh_address" {
  description = "Публичный IPv4 ВМ для SSH."
  value       = yandex_compute_instance.app.network_interface[0].nat_ip_address
}

output "vm_private_ip" {
  description = "Адрес ВМ внутри VPC, используемый ALB."
  value       = yandex_compute_instance.app.network_interface[0].ip_address
}

output "alb_id" {
  description = "Идентификатор ALB для проверки состояния целевой группы."
  value       = yandex_alb_load_balancer.app.id
}

output "tale_images_bucket" {
  description = "Бакет для переменной TALE_IMAGES_BUCKET."
  value       = yandex_storage_bucket.tale_images.bucket
}
