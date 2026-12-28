import { createServer, Server } from 'node:http';
import { AddressInfo } from 'node:net';
import express from 'express';
import { MetricsService } from './metrics.service';
import { searchMetricsMiddleware } from './search-metrics.middleware';

describe('Search HTTP SLI metrics', () => {
  let metrics: MetricsService;
  let server: Server;
  let base: string;

  async function start(demo: boolean) {
    metrics = new MetricsService();
    const app = express();
    app.use(searchMetricsMiddleware(metrics, demo));
    app.get('/api/words', (_req, res) => { res.json({ data: [], count: 0 }); });
    server = createServer(app);
    await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  }

  async function requests() {
    const metric = await metrics.registry.getSingleMetric('bazhov_search_requests_total').get();
    return Object.fromEntries(metric.values.map(value => [value.labels.result, value.value]));
  }

  afterEach(async () => {
    server.closeAllConnections();
    await new Promise<void>(resolve => server.close(() => resolve()));
    metrics.registry.clear();
  });

  it('counts only text search, excludes unrelated requests and records each response once', async () => {
    await start(false);
    for (const path of ['/api/words?search=stone', '/api/words', '/api/words?search=%20', '/metrics', '/api/words/id?search=x']) {
      await (await fetch(base + path)).text();
    }
    expect(await requests()).toEqual({ success: 1, error: 0 });
  });

  it('ignores demo parameters unless explicitly enabled', async () => {
    await start(false);
    const response = await fetch(base + '/api/words?search=x&sli_demo=error');
    await response.text();
    expect(response.status).toBe(200);
    expect(await requests()).toEqual({ success: 1, error: 0 });
  });

  it('counts 503 and slow successful responses; only fast successes enter the SLI bucket', async () => {
    await start(true);
    for (const suffix of ['', '&sli_demo=error', '&sli_demo=slow']) {
      await (await fetch(base + '/api/words?search=x' + suffix)).text();
    }
    expect(await requests()).toEqual({ success: 2, error: 1 });
    const histogram = await metrics.registry.getSingleMetric('bazhov_search_duration_seconds').get();
    const bucket = histogram.values.find(value =>
      value.labels.result === 'success' && value.labels.le === 1);
    expect(bucket?.value).toBe(1);
  });

  it('counts an aborted response as one failed request', async () => {
    await start(true);
    await expect(fetch(base + '/api/words?search=x&sli_demo=slow', {
      signal: AbortSignal.timeout(100),
    })).rejects.toThrow();
    await new Promise(resolve => setTimeout(resolve, 50));
    expect(await requests()).toEqual({ success: 0, error: 1 });
  });
});
