import { MigrationInterface, QueryRunner } from 'typeorm';

export class ImageDataAndCollation1780400000000 implements MigrationInterface {
  async up(runner: QueryRunner) {
    await runner.query(
      'ALTER TABLE tale_images ADD COLUMN data bytea, ADD COLUMN "contentType" varchar',
    );
    await runner.query(
      `CREATE COLLATION IF NOT EXISTS "dictionary_ru" (provider = icu, locale = 'ru-RU')`,
    );
  }
  async down() {
    throw new Error(
      'Image data rollback would lose uploaded files; restore a database backup instead',
    );
  }
}
