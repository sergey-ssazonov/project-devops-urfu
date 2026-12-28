import { AddressInfo } from 'node:net';
import { WordsService } from '../words/words.service';
import { MetricsService } from './metrics.service';
import { MetricsServer } from './metrics.server';

describe('Dictionary metrics', () => {
  let metrics: MetricsService;
  let service: WordsService;
  let query: Record<string, jest.Mock>;

  beforeEach(() => {
    metrics = new MetricsService();
    query = {};
    for (const method of [
      'andWhere', 'clone', 'leftJoinAndSelect', 'addSelect',
      'orderBy', 'addOrderBy', 'skip', 'take',
    ]) query[method] = jest.fn(() => query);
    query.getCount = jest.fn().mockResolvedValue(3);
    query.getMany = jest.fn().mockResolvedValue([]);
    service = new WordsService(
      { createQueryBuilder: () => query } as any,
      {} as any,
      metrics,
    );
  });

  async function value(name: string): Promise<number> {
    const metric = await metrics.registry.getSingleMetric(name).get();
    return metric.values[0].value;
  }

  it('counts combined filters and treats an empty page with matches as non-empty search', async () => {
    await service.findAll({ search: 'камень', byLetter: 'К', tale: 'tale', page: 99, limit: 20 });
    expect(await value('bazhov_word_searches_total')).toBe(1);
    expect(await value('bazhov_word_searches_empty_total')).toBe(0);
    expect(await value('bazhov_word_letter_queries_total')).toBe(1);
    expect(await value('bazhov_word_tale_queries_total')).toBe(1);
  });

  it('counts zero matches and excludes unfiltered lists and whitespace-only filters', async () => {
    query.getCount.mockResolvedValue(0);
    await service.findAll({ search: 'несуществующее' });
    await service.findAll({});
    await service.findAll({ search: '   ', byLetter: ' ', tale: ' ' });
    expect(await value('bazhov_word_searches_total')).toBe(1);
    expect(await value('bazhov_word_searches_empty_total')).toBe(1);
    expect(await value('bazhov_word_letter_queries_total')).toBe(0);
    expect(await value('bazhov_word_tale_queries_total')).toBe(0);
  });

  it('does not count a query if retrieving data fails', async () => {
    query.getMany.mockRejectedValueOnce(new Error('database unavailable'));
    await expect(service.findAll({ search: 'камень', byLetter: 'К', tale: 'tale' })).rejects.toThrow();
    expect(await value('bazhov_word_searches_total')).toBe(0);
    expect(await value('bazhov_word_letter_queries_total')).toBe(0);
    expect(await value('bazhov_word_tale_queries_total')).toBe(0);
  });

  it('exports runtime and business metrics as OpenMetrics without API authentication and closes its port', async () => {
    const previousPort = process.env.METRICS_PORT;
    process.env.METRICS_PORT = '0';
    const server = new MetricsServer(metrics);
    try {
      await server.onApplicationBootstrap();
      const address = (server as any).server.address() as AddressInfo;
      const base = `http://127.0.0.1:${address.port}`;
      const response = await fetch(`${base}/metrics`);
      expect(response.status).toBe(200);
      expect(response.headers.get('content-type')).toContain('application/openmetrics-text');
      const body = await response.text();
      expect(body).toContain('process_resident_memory_bytes');
      expect(body).toContain('nodejs_heap_size_used_bytes');
      expect(body).toContain('bazhov_word_searches_total 0');
      expect(body).toMatch(/# EOF\n$/);
      expect((await fetch(`${base}/api/words`)).status).toBe(404);
    } finally {
      await server.onApplicationShutdown();
      if (previousPort === undefined) delete process.env.METRICS_PORT;
      else process.env.METRICS_PORT = previousPort;
    }
    expect((server as any).server.listening).toBe(false);
  });
});
