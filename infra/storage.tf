resource "yandex_storage_bucket" "tale_images" {
  bucket                = var.tale_images_bucket
  folder_id             = var.folder_id
  default_storage_class = "STANDARD"
  max_size              = var.tale_images_bucket_max_size_bytes
  force_destroy         = false

  anonymous_access_flags {
    read        = true
    list        = false
    config_read = false
  }

  versioning {
    enabled = true
  }

  lifecycle {
    prevent_destroy = true
  }
}
