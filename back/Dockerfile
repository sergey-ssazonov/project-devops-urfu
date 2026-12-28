# Установка зависимостей для сборки
FROM node:22.18.0-bookworm-slim AS deps
WORKDIR /app
COPY package.json yarn.lock ./
RUN yarn install --frozen-lockfile --non-interactive --network-concurrency 4

# Сборка приложение /dist
FROM deps AS build
COPY . .
RUN yarn build

# Установка Production зависимостей
FROM node:22.18.0-bookworm-slim AS prod-deps
WORKDIR /app
COPY package.json yarn.lock ./
RUN yarn install --frozen-lockfile --non-interactive --production --network-concurrency 4

# Запуск приложения
FROM node:22.18.0-bookworm-slim AS runner
WORKDIR /app
ENV NODE_ENV=production PORT=3001
ARG RELEASE_ID=local
LABEL org.opencontainers.image.revision=$RELEASE_ID
ENV RELEASE_ID=$RELEASE_ID
COPY --chown=node:node package.json yarn.lock ./
COPY --from=prod-deps --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/dist ./dist
USER node
EXPOSE 3001 9090
HEALTHCHECK --interval=15s --timeout=6s --start-period=20s CMD node -e "fetch('http://127.0.0.1:'+process.env.PORT+'/api/health/ready').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "dist/main.js"]
