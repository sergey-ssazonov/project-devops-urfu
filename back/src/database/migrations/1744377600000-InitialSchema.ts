import { MigrationInterface, QueryRunner } from 'typeorm';

export class InitialSchema1744377600000 implements MigrationInterface {
  async up(runner: QueryRunner) {
    const tables = await Promise.all(
      ['words', 'tales', 'tale_images'].map((name) => runner.hasTable(name)),
    );
    if (tables.some(Boolean)) {
      if (!tables.every(Boolean))
        throw new Error(
          'Incomplete existing schema; restore or repair it before migrations',
        );
      for (const [table, columns] of Object.entries({
        words: ['id', 'word', 'wordWithAccent', 'description'],
        tales: ['id', 'name', 'slug', 'taleImageId'],
        tale_images: ['id', 'filename', 'originalName'],
      })) {
        for (const column of columns) {
          if (!(await runner.hasColumn(table, column)))
            throw new Error(`Unexpected schema: ${table}.${column} missing`);
        }
      }
      return;
    }
    await runner.query(`CREATE TABLE tale_images (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(), filename varchar NOT NULL, "originalName" varchar NOT NULL
    )`);
    await runner.query(`CREATE TABLE tales (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name varchar NOT NULL, slug varchar NOT NULL UNIQUE,
      "taleImageId" uuid UNIQUE REFERENCES tale_images(id) ON DELETE SET NULL
    )`);
    await runner.query(`CREATE TABLE words (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(), word varchar NOT NULL,
      "wordWithAccent" varchar, description varchar NOT NULL, "exampleText" text NOT NULL,
      "taleId" uuid NOT NULL REFERENCES tales(id) ON DELETE CASCADE
    )`);
  }
  async down() {
    throw new Error(
      'Baseline rollback is disabled; restore a database backup instead',
    );
  }
}
