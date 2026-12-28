# API Бажовского словаря

NestJS, TypeORM, PostgreSQL. Этот каталог можно хранить в отдельном репозитории. Полные инструкции, восстановление данных и запуск minikube — в соседнем репозитории [infra](../infra/README.md). Entities и миграции остаются здесь вместе с кодом API; Helm запускает тот же Docker-образ отдельным Job для миграций.

```bash
yarn install --frozen-lockfile
cp .env.example .env
yarn build
yarn migration:run
yarn start:dev
```

Нужна доступная PostgreSQL с ICU. `synchronize` отключён. Запуск миграций — отдельная административная команда/Job. API: `http://localhost:3001/api`, документация: `/docs`, liveness: `/api/health/live`, readiness с проверкой схемы: `/api/health/ready`.

Чтение словаря открыто; запись требует заголовка `x-api-key`, совпадающего с `API_KEY`. Логи API и миграций — JSON в stdout. Модель слов содержит массив `examples` с текстом и сказом каждого примера.

`yarn test --runInBand`, `yarn test:e2e --runInBand`, `yarn test:integration` проверяют JSON-логгер, health checks, HTTP/загрузку изображений и миграции. Интеграционные SQL-тесты PGlite не подменяют проверку настоящей PostgreSQL; исторический результат восстановления исходного dump — в `../infra/reports/checks/dump-restore.json`.

Локальный запуск всего стека: `make -C ../infra up` и `make -C ../infra ports`. Путь к этому репозиторию можно передать через `BACK_DIR`.

Метрики (runtime frontend/backend, PostgreSQL и поиск слов): [отчёт и команды](../tbank_sre_course/metrics/Отчёт.md).
