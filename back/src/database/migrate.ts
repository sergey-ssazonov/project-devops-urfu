import database from './data-source';
import { JsonLogger } from '../core/logging/json.logger';

const logger = new JsonLogger();

async function main() {
  try {
    await database.initialize();
    const runner = database.createQueryRunner();
    let locked = false;
    try {
      await runner.connect();
      await runner.query('SELECT pg_advisory_lock(72412026)');
      locked = true;
      const applied = await database.runMigrations({ transaction: 'all' });
      logger.log({
        message: 'Database migrations completed',
        event: 'migrations_complete',
        migrations: applied.map((m) => m.name),
      });
    } finally {
      try {
        if (locked) await runner.query('SELECT pg_advisory_unlock(72412026)');
      } finally {
        await runner.release();
      }
    }
  } finally {
    if (database.isInitialized) await database.destroy();
  }
}
main().catch((error: unknown) => {
  // Do not serialize the entire TypeORM error: it may contain SQL parameters.
  const failure = error as {
    message?: string;
    code?: string;
    driverError?: { code?: string };
  } | null;
  logger.error({
    message: 'Database migration failed',
    event: 'migrations_failed',
    error: failure?.message || String(error),
    code: failure?.driverError?.code || failure?.code,
  });
  process.exitCode = 1;
});
