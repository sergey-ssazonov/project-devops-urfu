import { TypeOrmModuleOptions } from '@nestjs/typeorm';
import { databaseConnection } from './database-connection.config';

export const databaseConfig: TypeOrmModuleOptions = {
  ...databaseConnection,
  autoLoadEntities: true,
  synchronize: false,
  migrationsRun: false,
  extra: { connectionTimeoutMillis: 5000, query_timeout: 10000 },
};
