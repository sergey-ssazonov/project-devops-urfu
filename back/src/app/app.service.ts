import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { DataSource } from 'typeorm';

@Injectable()
export class AppService {
  constructor(private readonly database: DataSource) {}
  healthCheck(): string {
    return 'Bazhov super good!';
  }
  async ready() {
    try {
      await this.database.query('SELECT 1');
      const [schema] = await this.database
        .query(`SELECT EXISTS (SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'tale_images' AND column_name = 'data')
        AND to_regclass('public.word_examples') IS NOT NULL
        AND EXISTS (SELECT 1 FROM pg_collation WHERE collname = 'dictionary_ru') AS ready`);
      if (!schema.ready) throw new Error('Migrations pending');
      return { status: 'ok' };
    } catch {
      throw new ServiceUnavailableException('Database is not ready');
    }
  }
}
