# Облачная инфраструктура Бажовского словаря

Корень Terraform в `infra/` описывает сеть, подсети, группы безопасности, ВМ, ALB, бакет `bazhov-tales` и Cloud Function для экспорта в CSV. Docker Compose на ВМ запускает словарь и мониторинг. [Требования УрФУ](https://urfuproject2026.website.yandexcloud.net/#requirements)

## Что означает каждый компонент

| Компонент | Как он работает в проекте |
|---|---|
| **Terraform** | Читает файлы `.tf`, сравнивает описанную инфраструктуру с текущей и показывает предполагаемые изменения в `plan`. Команда `apply` применяет план через API Yandex Cloud. Файл состояния связывает ресурсы в коде с объектами облака. [Terraform в Yandex Cloud](https://yandex.cloud/ru/docs/terraform/quickstart) |
| **VPC** | Облачная сеть, в которой ВМ и балансировщик обмениваются трафиком по внутренним адресам. [Yandex VPC](https://yandex.cloud/ru/docs/vpc/) |
| **Подсеть** | Диапазон IP-адресов в конкретной зоне. `10.40.10.0/24` выделен для приложения, а `10.40.20.0/24` для узлов ALB. В учебной схеме обе подсети находятся в одной зоне. |
| **Группа безопасности** | Правила, разрешающие сетевой доступ к ресурсу. ALB принимает публичный HTTP на порте `80` и служебные проверки узлов на `30080`. ВМ принимает запросы на `3000` из группы ALB и SSH на `22` с одного публичного IPv4 администратора. Для PostgreSQL, NestJS и метрик вход из интернета закрыт. [Группы безопасности ALB](https://yandex.cloud/ru/docs/application-load-balancer/concepts/application-load-balancer) |
| **ВМ** | Сервер Ubuntu 24.04 LTS с 2 vCPU, 4 ГБ памяти и сетевым HDD 17 ГБ. Размер диска выбран по доступной квоте в `ru-central1-a`. На ВМ будут работать контейнеры проекта. Cloud-init создаёт пользователя `vmadmin`, добавляет публичный SSH-ключ и устанавливает Docker. У ВМ есть публичный IPv4 для SSH и исходящих соединений. [Пример Cloud-init УрФУ](https://urfuproject2026.website.yandexcloud.net/#cloud-init) |
| **ALB** | Application Load Balancer принимает запросы на автоматически назначенном публичном IPv4 и направляет их в Next.js по внутреннему адресу ВМ. Целевая группа хранит адрес ВМ, группа бэкендов задаёт порт `3000` и проверку `/ready`, HTTP-роутер выбирает, куда направить запрос. Используется один backend в одной зоне. [Устройство ALB](https://yandex.cloud/ru/docs/application-load-balancer/concepts/application-load-balancer) |

```text
Браузер ── HTTP:80 ──► ALB ── внутренний IP ВМ:3000 ──► Next.js
   │                                                        │
   └── HTTPS ──► Object Storage с JPEG                      └──► NestJS ──► PostgreSQL

SSH-клиент администратора ── TCP:22 ──► публичный IP ВМ
```

Учебный адрес ALB использует HTTP, обложки загружаются через HTTPS. Запись через API и доступ к мониторингу выполняются через SSH.

## Что сделать в своём аккаунте

### 1. Подготовить CLI, права и SSH-ключ

Установите Terraform 1.7+ и Yandex Cloud CLI. Выполните `yc init` и выберите облако и **каталог, в котором уже расположен бакет**. Команды далее приведены для Bash. При ошибке загрузки провайдера из Terraform Registry настройте официальное зеркало Yandex Cloud по инструкции. [Установка Terraform](https://developer.hashicorp.com/terraform/install) · [Настройка провайдера и зеркала](https://yandex.cloud/ru/docs/terraform/quickstart)

Для создания ресурсов нужны права на Compute Cloud, VPC, ALB и управление бакетом. Если прав в учебном каталоге не хватает, попросите владельца каталога настроить роли для используемого пользователя или сервисного аккаунта. Для инфраструктуры нужны права на Compute Cloud, VPC, ALB и Object Storage. Для приватного CSV-экспорта также нужны права создать функцию и сервисный аккаунт, назначить аккаунту роль вызова функции и привязать аккаунт к ВМ. [Роли Compute](https://yandex.cloud/ru/docs/compute/security/) · [Роли VPC](https://yandex.cloud/ru/docs/vpc/security/) · [Роли ALB](https://yandex.cloud/ru/docs/application-load-balancer/security/) · [Роли Object Storage](https://yandex.cloud/ru/docs/storage/security/)

Подойдёт уже существующий публичный ключ. Если его нет, создайте отдельную пару, например `ssh-keygen -t ed25519 -f ~/.ssh/bazhov_yc`. Команду далее выполняйте в той среде, где доступен файл `.pub`, а для SSH используйте файл ключа без `.pub`.

### 2. Заполнить переменные

Из корня репозитория выполните:

```bash
cd infra
cp terraform.tfvars.example terraform.tfvars
yc config get folder-id
yc storage bucket get bazhov-tales
```

В `terraform.tfvars` задайте:

- `folder_id` — ID каталога. Сверьте его с `folder_id` в выводе команды о бакете.
- `ssh_source_cidr` — **публичный IPv4 того компьютера, с которого будет SSH**, с суффиксом `/32`. Пример в шаблоне зарезервирован для документации. Если ваш внешний IP изменится, обновите правило через Terraform.
- `ssh_public_key_path` — путь к вашему публичному ключу. Для отдельной пары из шага 1 это `~/.ssh/bazhov_yc.pub`.
- `tale_images_bucket_max_size_bytes` — значение `max_size` из вывода `yc storage bucket get`. Если лимит отключён, укажите `0`.
- `tale_images_bucket` — `bazhov-tales`. Если используете другой бакет, поменяйте также имя в командах ниже.

### 3. Проверить конфигурацию и импортировать бакет

Выполните из `infra/`:

```bash
export YC_TOKEN="$(yc iam create-token)"
export YC_CLOUD_ID="$(yc config get cloud-id)"
terraform init
terraform fmt -check
terraform validate
terraform import yandex_storage_bucket.tale_images bazhov-tales
terraform plan -out=bazhov.tfplan
```

Импорт привязывает существующий бакет к Terraform через локальный файл состояния. Делайте его один раз для этого файла состояния. JPEG остаются в бакете. В конфигурации включена защита от удаления бакета. В плане проверьте, что ресурс `yandex_storage_bucket.tale_images` не создаётся и не заменяется. Если Terraform предлагает неожиданно менять параметры бакета, сверяйте конфигурацию с его текущими настройками до применения. Публичное чтение объектов должно остаться включённым, а чтение списка и настроек — ограниченным. [Импорт и параметры бакета](https://yandex.cloud/en/docs/terraform/resources/storage_bucket)

Состояние, файл плана, локальный `.tfvars`, закрытый SSH-ключ и IAM-токен храните вне Git. IAM-токен передаётся только в окружении. Для новой сессии обновите его командой `yc iam create-token`. Файл `.terraform.lock.hcl` фиксирует версию и контрольные суммы провайдера. [Аутентификация Terraform](https://yandex.cloud/ru/docs/terraform/quickstart)

### 4. Создать инфраструктуру и проверить ВМ

Проверьте план и оцените расходы до применения. ВМ, диск, IP-адреса и ALB тарифицируются по условиям аккаунта. [Тарифы Compute Cloud](https://yandex.cloud/ru/docs/compute/pricing) · [Тарифы VPC](https://yandex.cloud/ru/docs/vpc/pricing) · [Тарифы ALB](https://yandex.cloud/ru/docs/application-load-balancer/pricing)

```bash
terraform apply bazhov.tfplan
terraform output
ssh "vmadmin@$(terraform output -raw vm_ssh_address)"
```

Если SSH использует отдельный ключ, укажите его через `ssh -i ~/.ssh/bazhov_yc "vmadmin@$(terraform output -raw vm_ssh_address)"`. На ВМ запустите:

```bash
cloud-init status --wait
sudo docker version
```

В консоли Yandex Cloud проверьте сеть `bazhov-network`, две подсети, группы безопасности, ВМ `bazhov-app` и балансировщик `bazhov-alb`. До запуска приложения ALB ожидаемо показывает, что целевой backend не проходит `/ready`. После запуска frontend на порту `3000` с доступом к API и базе проверка `curl -fsS "$(terraform output -raw site_url)/ready"` должна вернуть `200`. Для контейнера frontend потребуются `API_ORIGIN`, `SITE_ORIGIN` со значением `site_url`, `TALE_IMAGES_BUCKET=bazhov-tales` и пустой `TALE_IMAGES_PREFIX=`, поскольку JPEG лежат в корне бакета.

### 5. Развернуть словарь и мониторинг

Стек стенда — Node.js 22.18.0, Yarn 1.22.22, TypeScript 5.9.3, Next.js 14.2.20, React 18.3.1, NestJS 11.1.10, TypeORM 0.3.24 и PostgreSQL 16. Зависимости зафиксированы в `front/yarn.lock` и `back/yarn.lock`.

Из корня проекта, после успешного `terraform apply`:

```bash
bash infra/deploy/publish.sh
```

Скрипт берёт из Terraform адреса ВМ и ALB, имя бакета и адрес Cloud Function. На ВМ он передаёт исходники, Compose-файлы, правила мониторинга и дамп. Docker собирает образы из предоставленных Dockerfile. Пароль PostgreSQL, ключ записи в API и пароль Grafana генерируются на ВМ, хранятся в `~/bazhov-cloud/.env` и переиспользуются при повторных запусках. Данные PostgreSQL сохраняются в Docker volume, дамп восстанавливается только при пустой схеме, а миграции применяются перед запуском NestJS.

Если Terraform установлен в нестандартный каталог, перед командой задайте `TERRAFORM_BIN`. При использовании другого SSH-ключа задайте `BAZHOV_SSH_KEY`.

Публичный ALB направляет запросы в Next.js на порту 3000. NestJS и административный вход в мониторинг доступны на loopback ВМ. PostgreSQL доступна контейнеру NestJS по внутренней сети Docker. Браузер загружает JPEG напрямую из Object Storage.

### 6. Показать проект на сдаче

1. **Приложение и ALB.** Выполните `terraform -chdir=infra output -raw site_url` и откройте полученный URL. Покажите поиск слов, ответ `200` от `/ready` и статус целевой группы ALB. В консоли Yandex Cloud покажите обе подсети и обе группы безопасности.
2. **Object Storage.** Найдите «Каменный цветок» в каталоге сказов. В DevTools → Network покажите `kamennyi-cvetok.jpg` со статусом `200`, типом `image/jpeg` и адресом бакета. В консоли откройте тот же объект.
3. **Serverless.** В поиске по слову введите запрос и нажмите **Скачать CSV (до 100 слов)**. Откройте скачанный CSV и покажите совпадение с выдачей. В Cloud Functions откройте функцию `bazhov-export-words` и покажите вызов в журнале или на графике. Вызов выполняется сервером Next.js с IAM-токеном сервисного аккаунта ВМ. [Cloud Functions](https://yandex.cloud/ru/docs/functions/operations/function/function-invoke)
4. **CRUD.** Через SSH-туннель откройте Swagger на локальном порту 3001. Создайте тестовый сказ через `POST /api/tales`, прочитайте по ID, измените название через `PATCH`, повторно прочитайте, удалите через `DELETE` и проверьте, что поиск по тестовому названию пуст. Для записи в Swagger используйте кнопку **Authorize** и ключ из локального файла на ВМ. Используйте отдельную тестовую запись.
5. **Мониторинг.** Откройте Grafana через тот же SSH-туннель. Дашборд **«Бажовский словарь — облачный стенд»** показывает публичную готовность, частоту HTTP-запросов, p95 задержки и число ответов 5xx. Покажите полученное уведомление в журнале контейнера `bazhov-cloud-alert-receiver-1`. Alertmanager отправляет тестовое уведомление на внутренний webhook учебного стенда. [Prometheus и Alertmanager](https://prometheus.io/docs/alerting/latest/configuration/)
6. **Воспроизводимость.** Приложите вывод `terraform validate` и `terraform plan` и сохраните копию файлов `infra/`, включая lock-файл провайдера. Состояние Terraform и локальные секреты храните отдельно.

SSH-туннель для Swagger и Grafana запускается из корня проекта:

```bash
VM=$(terraform -chdir=infra output -raw vm_ssh_address)
ssh -N -i ~/.ssh/bazhov_yc \
  -L 3001:127.0.0.1:3001 -L 3002:127.0.0.1:3002 "vmadmin@$VM"
```

Откройте `http://localhost:3001/docs` и `http://localhost:3002/d/bazhov-cloud`. Если локальный backend уже использует порт 3001, замените первое число в `-L 3001:127.0.0.1:3001` на свободный порт, например 3301. Для Grafana используйте пользователя `admin`. На ВМ в `~/bazhov-cloud/.env` значения хранятся в `API_KEY` и `GRAFANA_PASSWORD`. Перед записью демонстрации войдите в интерфейсы, чтобы секреты не попали в видео.

Уведомления можно посмотреть на ВМ:

```bash
sudo docker logs --tail 20 bazhov-cloud-alert-receiver-1
```


## Результаты проверки текущего стенда

| Критерий | Что проверено |
|---|---|
| CRUD | Создание тестового сказа вернуло `201`. Чтение и изменение вернули `200`, новое название сохранилось. После удаления ответ по ID был `404`, в списке по уникальному маркеру — 0 записей. |
| Запуск и стек | Образы frontend и backend собраны из Dockerfile. Дамп восстановлен, применены три миграции, три контейнера приложения прошли health checks. |
| Object Storage | Каталог через ALB вернул прямую ссылку на `kamennyi-cvetok.jpg`. Бакет ответил `200 image/jpeg`. |
| ALB | `/ready` вернул `200` с заголовком `Server: ycalb`, цель в статусе `HEALTHY`. |
| Terraform | `validate` прошёл, итоговый `plan` не предлагает изменений. |
| VPC | ALB направляет запросы на внутренний IP ВМ. Публичный вход ограничен HTTP балансировщика и SSH с IP администратора. |
| Serverless | Запрос «малахит» вернул 3 слова. CSV через ALB содержит те же 3 записи и заголовки. Функция вызвана с сервисным аккаунтом ВМ. |
| Мониторинг | Grafana отдаёт дашборд, Prometheus собирает метрики frontend и backend и видит публичный маршрут. Внутренний webhook получил `firing` в 22:14:07 UTC и `resolved` в 22:17:07 UTC во время запуска 27 декабря 2026 г. |
