import { AppController } from './app.controller';
import { AppService } from './app.service';
import { DataSource } from 'typeorm';

describe('Health checks', () => {
  const database = { query: jest.fn() };
  const controller = new AppController(new AppService(database as unknown as DataSource));
  beforeEach(() => database.query.mockReset());
  it('keeps liveness healthy while the database is down', async () => {
    database.query.mockRejectedValue(new Error('offline'));
    expect(controller.live()).toEqual({ status: 'ok' });
    await expect(controller.ready()).rejects.toThrow('Database is not ready');
  });
  it('rejects an unmigrated database even when SELECT 1 works', async () => {
    database.query.mockResolvedValueOnce([{ '?column?': 1 }]).mockResolvedValueOnce([{ ready: false }]);
    await expect(controller.ready()).rejects.toThrow('Database is not ready');
  });
  it('accepts a reachable database with the required schema', async () => {
    database.query.mockResolvedValueOnce([{ '?column?': 1 }]).mockResolvedValueOnce([{ ready: true }]);
    await expect(controller.ready()).resolves.toEqual({ status: 'ok' });
  });
});
