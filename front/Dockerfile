# Ставим Зависимости
FROM node:22.18.0-bookworm-slim AS deps
WORKDIR /app
COPY package.json yarn.lock ./
RUN yarn install --frozen-lockfile --non-interactive --network-concurrency 4
FROM deps AS builder

# Сборка
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
RUN yarn build

# Запуск 
FROM node:22.18.0-bookworm-slim AS runner
WORKDIR /app
ENV NODE_ENV=production PORT=3000 HOSTNAME=0.0.0.0 NEXT_TELEMETRY_DISABLED=1
ARG RELEASE_ID=local
LABEL org.opencontainers.image.revision=$RELEASE_ID
ENV RELEASE_ID=$RELEASE_ID
COPY --from=builder --chown=node:node /app/.next/standalone ./
COPY --from=builder --chown=node:node /app/.next/static ./.next/static
COPY --from=builder --chown=node:node /app/public ./public
COPY --chown=node:node logging.cjs metrics.cjs ./
# Preloaded modules are outside Next.js standalone dependency tracing.
COPY --from=deps --chown=node:node /app/node_modules/prom-client ./node_modules/prom-client
COPY --from=deps --chown=node:node /app/node_modules/@opentelemetry/api ./node_modules/@opentelemetry/api
COPY --from=deps --chown=node:node /app/node_modules/tdigest ./node_modules/tdigest
COPY --from=deps --chown=node:node /app/node_modules/bintrees ./node_modules/bintrees

USER node
EXPOSE 3000 9090

# Проверка работоспособности контейнера, отправка запроса на /ready
HEALTHCHECK --interval=15s --timeout=6s --start-period=20s CMD node -e "fetch('http://127.0.0.1:'+process.env.PORT+'/ready').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "--require", "./logging.cjs", "--require", "./metrics.cjs", "server.js"]
