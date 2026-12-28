const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createServer } = require('node:http');
const { checkSearch, startProber } = require('./prober.cjs');

test('probe validates status, JSON shape, body timeout and network errors', async () => {
  const server = createServer((req, res) => {
    if (req.url === '/slow') { res.writeHead(200); res.flushHeaders(); return; }
    if (req.url === '/error') { res.writeHead(503).end('{}'); return; }
    res.end(req.url === '/invalid' ? '{' : req.url === '/wrong' ? '{"data":[],"count":-1}' : '{"data":[],"count":0}');
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    assert.equal(await checkSearch(base, 500), true);
    for (const path of ['/error', '/invalid', '/wrong', '/slow']) {
      assert.equal(await checkSearch(base + path, 100), false, path);
    }
  } finally {
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
  }
  assert.equal(await checkSearch(base, 100), false);
});

test('prober keeps exporting failed attempts independently of the application', async () => {
  const probe = startProber({ PROBE_URL: 'http://127.0.0.1:1', PROBE_INTERVAL_MS: '50', PROBE_TIMEOUT_MS: '20', METRICS_PORT: '0' });
  await new Promise(resolve => probe.server.once('listening', resolve));
  const base = `http://127.0.0.1:${probe.server.address().port}`;
  try {
    let body = '';
    for (let i = 0; i < 30; i++) {
      body = await (await fetch(base + '/metrics')).text();
      if (/result="error"} [1-9]/.test(body)) break;
      await new Promise(resolve => setTimeout(resolve, 10));
    }
    assert.match(body, /bazhov_probe_checks_total\{result="error"\} [1-9]/);
    assert.match(body, /bazhov_probe_success 0/);
    assert.match(body, /# EOF\n$/);
    assert.equal((await fetch(base + '/')).status, 404);
  } finally {
    probe.stop();
  }
});
