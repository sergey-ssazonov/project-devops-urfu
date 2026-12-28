data "archive_file" "export_words" {
  type        = "zip"
  source_dir  = "${path.module}/functions/export-words"
  output_path = "${path.module}/.terraform/export-words.zip"
}

resource "yandex_iam_service_account" "app" {
  name = "bazhov-app"
}

resource "yandex_function" "export_words" {
  name              = "bazhov-export-words"
  description       = "Export dictionary search results as CSV"
  runtime           = "nodejs22"
  entrypoint        = "index.handler"
  memory            = 128
  execution_timeout = 5
  user_hash         = data.archive_file.export_words.output_base64sha256

  content {
    zip_filename = data.archive_file.export_words.output_path
  }
}

resource "yandex_function_iam_binding" "export_invoker" {
  function_id = yandex_function.export_words.id
  role        = "functions.functionInvoker"
  members     = ["serviceAccount:${yandex_iam_service_account.app.id}"]
}

output "export_function_url" {
  description = "Private Cloud Functions URL invoked by the frontend server."
  value       = "https://functions.yandexcloud.net/${yandex_function.export_words.id}"
}
