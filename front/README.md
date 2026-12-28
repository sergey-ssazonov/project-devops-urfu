# Фронтенд Бажовского словаря

Next.js. Этот каталог можно хранить в отдельном репозитории. Для развёртывания нужен образ из здешнего Dockerfile; Kubernetes и база описаны в соседнем репозитории [infra](../infra/README.md).

```bash
yarn install --frozen-lockfile
cp .env.example .env.local
yarn dev
```

Адрес: `http://localhost:3000`. Серверный `API_ORIGIN` обязателен: задайте HTTP(S) origin backend без пути, учётных данных, query и fragment в окружении или `.env.local`. При отсутствии значения серверные запросы завершаются ошибкой `API_ORIGIN is required`, прокси возвращает 502, readiness — 503; причина записывается в серверный лог. Браузер обращается к относительному `/api`. Публичный прокси разрешает только чтение words, tales и tale-images. Модель слов поддерживает все `examples`, возвращённые API.

`yarn build` создаёт standalone-сборку. В Docker запускается `node --require ./logging.cjs server.js`: preload форматирует сообщения Next и завершённые HTTP-запросы в JSON. В разработке `yarn dev` использует обычный вывод Next.

Проверки: `yarn typecheck`, `yarn test:integration`, `yarn build`. Локальный запуск всего стека: `make -C ../infra up` и `make -C ../infra ports`. Путь к этому репозиторию можно передать через `FRONT_DIR`.

Метрики (runtime frontend/backend, PostgreSQL и поиск слов): [отчёт и команды](../tbank_sre_course/metrics/Отчёт.md).
