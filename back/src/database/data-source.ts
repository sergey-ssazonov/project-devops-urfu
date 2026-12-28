import { DataSource } from 'typeorm';
import { databaseConnection } from '../core/configs/database-connection.config';
import { Word } from '../app/words/entities/word.entity';
import { WordExample } from '../app/words/entities/word-example.entity';
import { Tale } from '../app/tales/entities/tale.entity';
import { TaleImage } from '../app/tale-images/entities/tale-image.entity';

export default new DataSource({
  ...databaseConnection,
  synchronize: false,
  extra: { connectionTimeoutMillis: 5000, query_timeout: 60000 },
  entities: [Word, WordExample, Tale, TaleImage],
  migrations: ['dist/database/migrations/*.js'],
  migrationsTableName: 'typeorm_migrations',
});
