# Бажовский словарь — контекст проекта

«Бажовский словарь» — веб-словарь слов из сказов Павла Бажова. Пользователь может читать значения и текстовые примеры, искать по слову, первой букве или выбранному сказу, смотреть каталог сказов и скачивать результаты текстового поиска в CSV. Данные хранятся в PostgreSQL. Основная сущность для демонстрации полного CRUD — сказ.

Документ описывает облачный стенд для УрФУ и служит контекстом для человека или нейросети. Пути указаны от корня рабочей папки. Конкретные адреса и идентификаторы ресурсов получаются из Terraform или облачной консоли. Значения секретов в документе отсутствуют. [Требования УрФУ](https://urfuproject2026.website.yandexcloud.net/#requirements) · [Сценарий защиты](DEMO_URFU.md) · [Облачное развёртывание](infra/README.md)

## Рабочая папка и стек

| Путь | Содержимое |
|---|---|
| [`front/`](front/) | Next.js App Router, React, TypeScript, Ant Design, Tailwind CSS. В предоставленной рабочей папке это отдельный Git-репозиторий |
| [`back/`](back/) | NestJS, Swagger, TypeORM, PostgreSQL, миграции, метрики и JSON-логирование. Отдельный Git-репозиторий |
| [`infra/`](infra/) | Один корневой Terraform-проект для Yandex Cloud, Cloud-init, Cloud Function и файлы публикации |
| [`infra/deploy/`](infra/deploy/) | Docker Compose приложения и мониторинга, скрипты отправки и запуска на ВМ |
| [`db/`](db/) | `bazhov_dictionary_bd1.dump`, исходный дамп словаря для инициализации базы |
| [`Картинки/`](Картинки/) | JPEG-обложки сказов, подготовленные для публикации в бакете |
| [`k8s-manifests/`](k8s-manifests/), [`demo/`](demo/), [`tbank_sre_course/`](tbank_sre_course/) | Отдельные учебные задания по SRE, minikube, Envoy Gateway, логам, метрикам, алертам и стратегиям деплоя. У облачного стенда УрФУ своя конфигурация в `infra/` |

Версии облачного стенда — Node.js 22.18.0, Yarn Classic 1.22.22, TypeScript 5.9.3, Next.js 14.2.20, React 18.3.1, NestJS 11.1.10, TypeORM 0.3.24, PostgreSQL 16. Конкретные зависимости определяют `front/package.json`, `back/package.json` и отдельный `yarn.lock` в каждой части. Оба Dockerfile многостадийные и работают на `node:22.18.0-bookworm-slim`.

## Архитектура и потоки запросов

```text
Браузер ── HTTP :80 ──► Yandex ALB ──► Next.js :3000 на приватном IP ВМ
   │                                      │               │
   │                                      │               └─► IAM-токен ВМ → Cloud Function → CSV
   │                                      └─► NestJS :3001 → PostgreSQL :5432
   └── HTTPS ──► Yandex Object Storage с JPEG

Администратор ── SSH :22 ──► ВМ ──► Swagger :3001 / Grafana :3002 / Prometheus :9091
Prometheus ──► метрики Next.js и NestJS :9090
           └─► Blackbox Exporter → HTTP /ready по публичному адресу ALB
Alertmanager ──► внутренний webhook → журнал alert-receiver
```

- Next.js обслуживает страницы и серверный прокси API. В браузере запросы к словарю идут на относительный `/api`. Внутри Compose адрес NestJS — `http://backend:3001`.
- Публичный прокси Next.js пропускает чтение `words`, `tales` и `tale-images`. Административные операции записи выполняются через NestJS и требуют `x-api-key`. Неверный или отсутствующий ключ даёт `403`. Swagger находится на `/docs` самого NestJS.
- Frontend `/health` проверяет жизнеспособность процесса. `/ready` вызывает NestJS `/api/health/ready`. Тот делает `SELECT 1` и проверяет наличие `tale_images.data`, `public.word_examples` и сортировки `dictionary_ru`. При проблеме readiness возвращает `503`. ALB и Docker используют проверки готовности.

## Пользовательские маршруты и API

| Маршрут | Назначение |
|---|---|
| `/`, `/about` | Главная и страница о проекте |
| `/search/word?search=...` | Поиск слов и кнопка экспорта при заданном `EXPORT_FUNCTION_URL` |
| `/search/letter` | Словарь с фильтром по букве |
| `/search/tale?search=...`, `/search/tale/{slug}` | Каталог сказов и слова из конкретного сказа |
| `GET /api/words` | Список `{ data, count }`. Фильтры `search`, `byLetter`, `tale` по slug, `page`, `limit` до 100 |
| `GET /api/tales`, `GET /api/tales/{id}`, `GET /api/tales/slug/{slug}` | Поиск, чтение сказа по UUID или по slug |
| `POST /api/tales`, `PATCH /api/tales/{id}`, `DELETE /api/tales/{id}` | Запись через NestJS. Для создания передаются `name` и уникальный `slug`, `taleImageId` необязателен. Для удаления ответ содержит `deleted: true` и UUID |
| `/api/words/{id}` и `POST /api/words` | NestJS поддерживает получение слова по UUID и операции записи. `POST`, `PATCH`, `DELETE` защищены ключом |
| `GET /api/tale-images/{id}/source` | HTTP-выдача байтов изображения, ранее прикреплённого к сказу через API |
| `GET /api/words/export?search=...` | Отдельный маршрут Next.js. Запускает серверный сценарий формирования CSV через Cloud Function |

Поиск слов использует `ILIKE` по `word` и `wordWithAccent`, фильтр по букве ищет префикс. Фильтр по сказу ищет связанные `word_examples` по slug. Сортировка использует PostgreSQL collation `dictionary_ru` и дополнительное упорядочивание по UUID. Реализация находится в `back/src/app/words/words.service.ts`.

## Модель данных и миграции

| Таблица | Основные поля и связи |
|---|---|
| `words` | `id` UUID, `word`, опциональное `wordWithAccent`, `description`. У слова может быть несколько примеров |
| `tales` | `id` UUID, `name`, уникальный `slug`, необязательная связь `taleImage`. При удалении связанного изображения поле становится `NULL` |
| `word_examples` | `id` UUID, `exampleText`, обязательные `wordId` и `taleId`. При удалении слова или сказа связанные примеры удаляются каскадно |
| `tale_images` | `id` UUID, `filename`, `originalName`, `data` типа `bytea`, `contentType`. Поле `data` выбирается явно для выдачи файла |
| `typeorm_migrations` | Выполненные миграции TypeORM |

`back/src/database/data-source.ts` задаёт соединение и `synchronize: false`. `migrate.ts` вызывает миграции транзакционно и использует PostgreSQL advisory lock для последовательного применения. В `back/src/database/migrations/` три миграции в порядке применения.

1. `1744377600000-InitialSchema.ts` — начальная схема и поддержка исходной схемы дампа.
2. `1744464000000-WordExamplesSplitAndMerge.ts` — выделение примеров в отдельные строки, перенос примеров и объединение дублей слов из старых данных.
3. `1780400000000-ImageDataAndCollation.ts` — байтовое хранение изображений и настройка сортировки `dictionary_ru`.

При первом запуске `start.sh` проверяет количество таблиц в `public`. Для пустой схемы скрипт делает `pg_restore` с `--no-owner --no-privileges --exit-on-error --single-transaction`, затем запускает миграции из собранного backend-образа. Docker volume `postgres-data` сохраняет данные между запусками. `back/src/database/import-images.ts` обслуживает отдельный сценарий переноса старых загруженных файлов.

## Object Storage и изображения в API

Публичные статические обложки лежат в корне `bazhov-tales` и загружаются браузером напрямую по `https://storage.yandexcloud.net/<bucket>/<cover-slug>.jpg`. Пример объекта — `kamennyi-cvetok.jpg`, MIME-тип `image/jpeg`. На облачном стенде `TALE_IMAGES_PREFIX` задан пустой строкой. Если переменная отсутствует, код использует префикс `tales`.

Отдельно у записи сказа может быть привязано изображение, ранее загруженное через NestJS. В каталоге `TaleCover` сначала берёт `taleImage.link`, если он есть, иначе формирует источник из бакета. При ошибке загрузки отображается название сказа. Для `klyuch-zemli` есть сопоставление с ключом `klyuch-kamen.jpg`. Код расположен в `front/src/shared/lib/tale-images-base-url.ts` и `front/src/components/tale-list/`.

`infra/storage.tf` управляет бакетом класса `STANDARD` с versioning, `prevent_destroy = true`, `force_destroy = false`. Анонимно разрешено чтение объектов, список и настройки закрыты. Текущий бакет импортируется в state один раз для выбранного рабочего окружения. `publish.sh` отправляет `front/`, `back/`, `db/` и конфигурацию Compose. Публикация JPEG в Object Storage — отдельный шаг. Для развёртывания с новым бакетом нужно задать его имя и заполнить объектами с теми же ключами и MIME-типом.

## Serverless-экспорт

Пользователь нажимает **Скачать CSV (до 100 слов)**. Обработчик `front/app/api/words/export/route.ts` получает первые 100 слов по текстовому запросу из NestJS. Параллельно сервер Next.js получает короткоживущий токен сервисного аккаунта ВМ через metadata service. Next.js передаёт функции JSON-массив пар «слово с ударением или обычное слово, значение». Браузер получает `bazhov-words.csv` через Next.js.

| Параметр | Значение |
|---|---|
| Ресурс | Yandex Cloud Function `bazhov-export-words` |
| Конфигурация | `infra/serverless.tf`, провайдер `archive` формирует ZIP из `infra/functions/export-words/` |
| Код | `infra/functions/export-words/index.js`, `index.handler`, `nodejs22` |
| Ресурсы | 128 МБ памяти, таймаут 5 секунд |
| Доступ | Приватная функция, аккаунт `bazhov-app` привязан к ВМ и получает `functions.functionInvoker` на функцию |
| Формат | UTF-8 с BOM, разделитель `,`, CRLF, столбцы `Слово`, `Значение`. Код экранирует кавычки и нейтрализует формулы в ячейках |
| Ограничения маршрута | До 100 строк, длина `search` до 200 символов. При отсутствующем URL функции маршрут отвечает `503`, при ошибке вызова — `502` |

## Terraform и сеть

| Файл | Что задаёт |
|---|---|
| [`infra/versions.tf`](infra/versions.tf) и `infra/.terraform.lock.hcl` | Terraform `>= 1.7.0, < 2.0.0`, Yandex `0.272.0`, HashiCorp Archive `2.7.1`, фиксация версий и контрольных сумм |
| [`infra/variables.tf`](infra/variables.tf), [`infra/terraform.tfvars.example`](infra/terraform.tfvars.example) | `folder_id`, `zone` по умолчанию `ru-central1-a`, `ssh_source_cidr` строго IPv4 `/32`, путь к публичному SSH-ключу, имя и лимит бакета в байтах |
| [`infra/network.tf`](infra/network.tf) | `bazhov-network`, подсеть ВМ `10.40.10.0/24`, подсеть ALB `10.40.20.0/24`, обе в одной зоне, группы безопасности `bazhov-app` и `bazhov-alb` |
| [`infra/compute.tf`](infra/compute.tf) | ВМ `bazhov-app`, `standard-v3`, Ubuntu 24.04 LTS, 2 vCPU, 4 ГБ RAM, `network-hdd` 17 ГБ, публичный IPv4 через NAT, сервисный аккаунт для CSV |
| [`infra/cloud-init.yaml.tftpl`](infra/cloud-init.yaml.tftpl) | Создаёт `vmadmin` с переданным публичным ключом, отключает парольный SSH и root-вход, устанавливает `docker.io` и `docker-compose-v2`, включает Docker |
| [`infra/alb.tf`](infra/alb.tf) | Listener `http` на публичном `80`, роутер `bazhov-http`, virtual host `bazhov`, backend group `bazhov-frontend`, target group `bazhov-app` с приватным IP ВМ и портом `3000` |
| [`infra/storage.tf`](infra/storage.tf) | Бакет с публичным чтением объектов, versioning и защитой от удаления |
| [`infra/serverless.tf`](infra/serverless.tf) | Cloud Function, упаковка исходника, аккаунт ВМ, binding роли вызова и output `export_function_url` |
| [`infra/outputs.tf`](infra/outputs.tf) | `site_url`, `vm_ssh_address`, `vm_private_ip`, `alb_id`, `tale_images_bucket` |

Правила входа ALB разрешают `TCP/80` из интернета и `TCP/30080` от `loadbalancer_healthchecks`. Исходящий `TCP/3000` ALB разрешён в подсеть ВМ. Группа ВМ принимает `TCP/3000` из группы ALB и `TCP/22` с `ssh_source_cidr`. У ВМ разрешён исходящий трафик через NAT. ALB проверяет `/ready` каждые 10 секунд с таймаутом 6 секунд и порогами 2 успешных или 2 неуспешных проверки. Таймаут маршрута 20 секунд. В текущей учебной конфигурации за ALB одна цель, одна зона и HTTP listener на порту 80.

## Контейнеры, переменные и публикация

Облачный Compose-проект называется `bazhov-cloud`. Файл `infra/deploy/compose.yaml` содержит приложение, а `infra/deploy/monitoring.compose.yaml` дополняет его мониторингом.

| Сервис | Образ или сборка | Порт и важные настройки |
|---|---|---|
| `postgres` | `postgres:16-bookworm` | `5432` внутри сети `database`, без публикации на ВМ. База и пользователь `bazhov`. Volume `postgres-data`, проверка `pg_isready` |
| `backend` | `back/Dockerfile`, `bazhov-cloud-backend:local` | `127.0.0.1:3001:3001`, `default` и `database`, `/api/health/ready`, метрики внутри Compose на `9090` |
| `frontend` | `front/Dockerfile`, `bazhov-cloud-frontend:local` | `${APP_BIND_IP}:3000:3000`, `APP_BIND_IP` — приватный IP ВМ. Next.js standalone с `logging.cjs` и `metrics.cjs`, проверка `/ready`, внутренние метрики на `9090` |
| `prometheus`, `blackbox` | `prom/prometheus:v3.8.0`, `prom/blackbox-exporter:v0.27.0` | Prometheus доступен на ВМ через `127.0.0.1:9091`, Blackbox Exporter внутри Compose на `9115` |
| `alertmanager`, `alert-receiver` | `prom/alertmanager:v0.31.0`, `node:22.18.0-bookworm-slim` | Внутри Compose `alertmanager:9093` и `alert-receiver:8080`. Receiver пишет JSON в stdout |
| `grafana` | `grafana/grafana:12.4.3` | `127.0.0.1:3002:3000`, пользователь `admin`, собственный volume и provisioned dashboard |

| Переменные | Кто использует и пример |
|---|---|
| `API_ORIGIN` | Сервер Next.js. В облаке `http://backend:3001`. HTTP(S) origin без пути `/api`, учётных данных, query и fragment |
| `SITE_ORIGIN` | Next.js. Публичный адрес ALB для абсолютных URL в метаданных, `sitemap.xml` и `robots.txt`. Из него же `start-monitoring.sh` получает цель `<SITE_ORIGIN>/ready` |
| `TALE_IMAGES_BUCKET`, `TALE_IMAGES_PREFIX` | Бакет и префикс для обложек. В облаке `bazhov-tales` и пустой префикс |
| `EXPORT_FUNCTION_URL` | URL приватной функции, берётся из output Terraform |
| `APP_BIND_IP` | Внутренний IPv4 ВМ. Задает сетевой интерфейс хоста для порта `3000` |
| `DATABASE_HOST`, `DATABASE_PORT`, `DATABASE_NAME`, `DATABASE_USER` | NestJS и миграции. В облаке `postgres`, `5432`, `bazhov`, `bazhov` |
| `DATABASE_PASSWORD`, `DATABASE_SSL`, `DATABASE_SSL_CA` | Пароль PostgreSQL и настройки TLS backend. В текущей внутренней Docker-сети `DATABASE_SSL=false` |
| `API_KEY`, `GRAFANA_PASSWORD` | Ключ записи в NestJS и пароль входа в Grafana |
| `PORT`, `METRICS_PORT` | Порты приложения и выдачи метрик. По умолчанию backend `3001`, frontend в Docker `3000`, метрики обоих `9090` внутри соответствующего контейнера |

Безопасная сводка эффективной конфигурации облачного приложения. `TALE_IMAGES_PREFIX` задаётся в Compose, а адреса и URL генерируются при публикации.

```dotenv
# Окружение frontend и адрес для привязки порта на ВМ
APP_BIND_IP=<vm_private_ip>
API_ORIGIN=http://backend:3001
SITE_ORIGIN=<site_url>
TALE_IMAGES_BUCKET=bazhov-tales
TALE_IMAGES_PREFIX=
EXPORT_FUNCTION_URL=<export_function_url>

# Окружение backend
DATABASE_HOST=postgres
DATABASE_PORT=5432
DATABASE_NAME=bazhov
DATABASE_USER=bazhov
DATABASE_SSL=false
DATABASE_PASSWORD=<из .env на ВМ>
API_KEY=<из .env на ВМ>

# Пароль admin в Grafana
GRAFANA_PASSWORD=<из .env на ВМ>
```

Последовательность публикации после подготовки облачной инфраструктуры:

1. `bash infra/deploy/publish.sh` запускается из рабочей папки. Скрипт получает Terraform outputs, переносит по SSH исходники и дамп, передаёт Compose и мониторинг через SCP и формирует `~/bazhov-cloud/site.env`. Переменные `TERRAFORM_BIN` и `BAZHOV_SSH_KEY` позволяют указать другой Terraform или SSH-ключ.
2. `infra/deploy/start.sh` генерирует `DATABASE_PASSWORD` и `API_KEY` при первом запуске, поднимает базу, восстанавливает дамп при пустой схеме, собирает backend, применяет миграции, запускает backend и frontend. При повторном запуске используются существующие `.env` и данные базы.
3. `infra/deploy/start-monitoring.sh` добавляет пароль Grafana в `.env`, формирует `site-target.json` для Prometheus и запускает сервисы мониторинга.

На ВМ `~/bazhov-cloud/.env` хранит секреты, а `~/bazhov-cloud/site.env` — адрес и обычные настройки развёртывания. В исходниках можно использовать значения-заглушки из `front/.env.example` и `back/.env.example`. Для передачи контекста достаточно этого файла, `.tf` и безопасных шаблонов. Ключи SSH, IAM-токены, реальные `.env` и `terraform.tfvars`, Terraform state, планы и `.terraform/` хранятся отдельно. `.terraform.lock.hcl` — часть воспроизводимой конфигурации.

## Мониторинг и логирование

| Файл | Что настроено |
|---|---|
| [`infra/deploy/monitoring/prometheus.yml`](infra/deploy/monitoring/prometheus.yml) | Опрос и вычисление правил каждые 15 секунд. Targets `frontend:9090`, `backend:9090` и Blackbox Exporter `blackbox:9115` с модулем `http_2xx` для публичного `/ready` |
| [`infra/deploy/monitoring/alerts.yml`](infra/deploy/monitoring/alerts.yml) | `BazhovPublicRouteDown`, когда `probe_success{job="public-readiness"} == 0` 45 секунд. `BazhovFrontendErrors`, когда более 4 ответов `5xx` за 5 минут и условие выполняется минуту |
| [`infra/deploy/monitoring/alertmanager.yml`](infra/deploy/monitoring/alertmanager.yml) | Группировка по `alertname`, `group_wait: 5s`, внутренний `http://alert-receiver:8080/alerts`, `send_resolved: true` |
| [`infra/deploy/monitoring/receiver.cjs`](infra/deploy/monitoring/receiver.cjs) | Принимает JSON через `POST /alerts`. В журнале хранит время, `status`, имена и описание сработавших правил |
| [`infra/deploy/monitoring/grafana/datasources/prometheus.yml`](infra/deploy/monitoring/grafana/datasources/prometheus.yml) | Источник `bazhov-prometheus` обращается к `http://prometheus:9090` |
| [`infra/deploy/monitoring/grafana/dashboards/bazhov.yml`](infra/deploy/monitoring/grafana/dashboards/bazhov.yml), [`bazhov.json`](infra/deploy/monitoring/grafana/dashboards/json/bazhov.json) | Дашборд `bazhov-cloud`, готовность `probe_success`, частота HTTP-запросов, p95 и число 5xx |

На frontend гистограмма `bazhov_frontend_http_request_duration_seconds` размечена по `status_code`. На backend есть метрики поиска, включая `bazhov_search_requests_total` и `bazhov_search_duration_seconds`. Оба приложения публикуют метрики в текущем процессе, HTTP-порт метрик отделён от пользовательского. Frontend пишет JSON через `front/logging.cjs`, backend — через `back/src/core/logging/json.logger.ts`. В NestJS есть `X-Request-Id`, `X-App-Version` и `X-Pod-Name` для диагностики и учебных показов. Проверка публичного ALB выполняется с ВМ, на которой размещён мониторинг, поэтому её результат описывает доступность именно с этой точки.

Выражения четырёх панелей дашборда в порядке отображения:

```promql
probe_success{job="public-readiness"}
sum(rate(bazhov_frontend_http_request_duration_seconds_count[5m])) or vector(0)
histogram_quantile(0.95, sum by (le) (rate(bazhov_frontend_http_request_duration_seconds_bucket[5m])))
sum(increase(bazhov_frontend_http_request_duration_seconds_count{status_code=~"5.."}[5m])) or vector(0)
```

## Проверки и известные особенности

| Что проверить | Команда, ориентир или источник |
|---|---|
| Frontend | В `front/` выполнить `yarn build`, `yarn typecheck`, `yarn test:integration` |
| Backend | В `back/` выполнить `yarn build`, `yarn test --runInBand`, `yarn test:integration`. Интеграционные SQL-тесты используют PGlite. Восстановление дампа на стенде выполняется PostgreSQL 16 |
| Terraform | Из корня `terraform -chdir=infra fmt -check`, `terraform -chdir=infra validate`. Для свежего `plan` нужны действующие учётные данные к выбранному каталогу Yandex Cloud и рабочее состояние окружения |
| Работа сайта | `curl -fsS -i --max-time 10 "$(terraform -chdir=infra output -raw site_url)/ready"` |
| Мониторинг и Swagger | Порты ВМ `9091`, `3002`, `3001` доступны через локальный SSH-туннель на `vmadmin@<vm_ssh_address>`. Дашборд `/d/bazhov-cloud`, Swagger `/docs` |
| Готовый показ | Пошаговые команды, тела CRUD-запросов и запасной способ показать сайт описаны в [сценарии защиты](DEMO_URFU.md) |

На проверке 28 декабря 2026 года с ВМ публичный ALB отдавал `200` и `Server: ycalb`, Swagger — `200`, Grafana сообщала о готовности базы, а `probe_success` равнялся `1`. Снаружи при предыдущих проверках результат зависел от сети. Есть замеры с успешными ответами и таймаутами до первого байта. Полный CRUD на тестовом сказе и доставка `firing`/`resolved` зафиксированы в предыдущем прогоне. `terraform validate` прошёл повторно, свежий `plan` в текущей среде требует действующих учётных данных CLI. [Результаты стенда](infra/README.md#результаты-проверки-текущего-стенда) · [Замеры ALB](<infra/Обращение о доступности ALB.md>)

При работе с копией проекта учитывай, что модификации frontend, включая облачные изображения и CSV, в предоставленном рабочем дереве были доступны как незакоммиченные изменения. Корневой `README.md` и отдельные `README` приложений содержат ссылки и команды из предыдущих учебных заданий. Для облачного запуска сверяйся с `infra/README.md`, актуальными Compose-файлами и скриптами `infra/deploy/`.
