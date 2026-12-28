const { test } = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const path = require('node:path');

test('standalone stdout is JSON and HTTP status determines level without logging credentials', () => {
  const result = spawnSync(process.execPath, ['--require', path.resolve(__dirname, '../logging.cjs'), '-e', `
    const http = require('node:http');
    const server = http.createServer((req, res) => {
      res.statusCode = Number(new URL(req.url, 'http://local').pathname.split('/').pop());
      res.end('done');
    });
    server.listen(0, '127.0.0.1', async () => {
      console.log('started');
      console.error(JSON.stringify({event:'api_proxy_unavailable'}));
      try {
        for (const code of [200,404,500]) {
          const res = await fetch('http://127.0.0.1:' + server.address().port + '/status/' + code + '?api_key=private-query-value', {headers: {'x-api-key':'private-header-value'}});
          await res.text();
        }
      } finally { server.close(); }
    });
  `], { encoding: 'utf8', timeout: 15000 });
  assert.equal(result.status, 0, result.stderr);
  assert(!result.stdout.includes('private-query-value'));
  assert(!result.stdout.includes('private-header-value'));
  const rows = result.stdout.trim().split('\n').map(line => JSON.parse(line));
  for (const row of rows) {
    for (const field of ['timestamp', 'level', 'message', 'service.name']) assert.equal(typeof row[field], 'string');
    assert.equal(row['service.name'], 'bazhov-web');
  }
  const requests = rows.filter(row => row.event === 'http_request');
  assert.deepEqual(requests.map(row => [row.status, row.level, row.path]), [
    [200, 'info', '/status/200'], [404, 'warn', '/status/404'], [500, 'error', '/status/500'],
  ]);
  assert(requests.every(row => row.requestId && row.durationMs >= 0));
});
