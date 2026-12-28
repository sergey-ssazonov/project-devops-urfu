import 'dotenv/config';
import { get } from 'env-var';
import { PostgresConnectionOptions } from 'typeorm/driver/postgres/PostgresConnectionOptions';

export const databaseConnection: PostgresConnectionOptions = {
  type: 'postgres',
  installExtensions: false,
  host: get('DATABASE_HOST').required().asString(),
  port: get('DATABASE_PORT').required().asPortNumber(),
  database: get('DATABASE_NAME').required().asString(),
  username: get('DATABASE_USER').required().asString(),
  password: get('DATABASE_PASSWORD').required().asString(),
  ssl: get('DATABASE_SSL').default('false').asBool()
    ? { rejectUnauthorized: true, ca: process.env.DATABASE_SSL_CA || undefined }
    : false,
};
