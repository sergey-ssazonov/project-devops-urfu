import {
  ClassSerializerInterceptor,
  Logger,
  ValidationPipe,
} from '@nestjs/common';
import { NestFactory, Reflector } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app/app.module';
import { apiConfig } from './core/configs';
import { randomUUID } from 'crypto';
import { Request, Response, NextFunction } from 'express';
import { JsonLogger } from './core/logging/json.logger';
import { MetricsService } from './app/metrics/metrics.service';
import { searchMetricsMiddleware } from './app/metrics/search-metrics.middleware';

const logger = new JsonLogger();

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { logger });

  app.useGlobalInterceptors(
    new ClassSerializerInterceptor(app.get(Reflector), {
      exposeUnsetFields: false,
    }),
  );

  app.useGlobalPipes(
    new ValidationPipe({
      transform: true,
      whitelist: true,
    }),
  );

  app.use((req: Request, res: Response, next: NextFunction) => {
    const requestId = randomUUID();
    const started = Date.now();
    res.setHeader('X-Request-Id', requestId);
    res.setHeader('X-App-Version', process.env.RELEASE_ID || 'local');
    res.setHeader('X-Pod-Name', process.env.HOSTNAME || 'local');
    res.on('finish', () => {
      const level = res.statusCode >= 500 ? 'error' : res.statusCode >= 400 ? 'warn' : 'log';
      logger[level]({
          message: 'HTTP request completed',
          event: 'http_request',
          requestId,
          method: req.method,
          path: req.path,
          status: res.statusCode,
          durationMs: Date.now() - started,
          release: process.env.RELEASE_ID || 'local',
          ...(req.get('X-Deploy-Demo') ? { deployDemo: req.get('X-Deploy-Demo') } : {}),
        });
    });
    next();
  });

  app.enableShutdownHooks();

  app.use(searchMetricsMiddleware(
    app.get(MetricsService),
    process.env.SLI_DEMO_ENABLED === 'true',
  ));

  const globalPrefix = 'api';
  app.setGlobalPrefix(globalPrefix);

  const config = new DocumentBuilder()
    .setTitle('Словарь Бажова API')
    .setDescription('API documentation for Словарь Бажова')
    .setVersion('1.0')
    .addApiKey(
      {
        type: 'apiKey',
        name: 'x-api-key',
        in: 'header',
      },
      'apiKey',
    )
    .build();
  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('docs', app, document);

  await app.listen(apiConfig.port, '0.0.0.0');

  const url = `http://localhost:${apiConfig.port}/${globalPrefix}`;
  Logger.log(`🚀 Application is running on: ${url}`);
}

bootstrap().catch(() => {
  logger.error(
    'Application startup failed; check database connectivity and configuration',
  );
  process.exitCode = 1;
});
