const { test } = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const path = require('node:path');

test('frontend exports OpenMetrics from the same process and keeps the application port separate', async () => {
  const script = `
    http.createServer((req, res) => res.end('frontend')).listen(0, '127.0.0.1', function () {
      process.send({ pid: process.pid, appPort: this.address().port });
    });
  `;
  // Capture listen addresses without publishing a fixed test port.
  const hook = `
    const http = require('node:http');
    const listen = http.Server.prototype.listen;
    http.Server.prototype.listen = function (...args) {
      this.once('listening', () => process.send({ port: this.address().port }));
      return listen.apply(this, args);
    };
    require(${JSON.stringify(path.resolve(__dirname, '../metrics.cjs'))});
    ${script}
  `;
  const child = spawn(process.execPath, ['-e', hook], {
    env: { ...process.env, METRICS_PORT: '0' },
    stdio: ['ignore', 'pipe', 'pipe', 'ipc'],
  });
  let stderr = '';
  child.stderr.on('data', (chunk) => { stderr += chunk; });
  try {
    const state = await new Promise((resolve, reject) => {
      const ports = [];
      const timer = setTimeout(() => reject(new Error('Metrics startup timeout: ' + stderr)), 10000);
      child.once('exit', (code) => { clearTimeout(timer); reject(new Error(`Child exited ${code}: ${stderr}`)); });
      child.on('message', (message) => {
        if (message.port) ports.push(message.port);
        if (message.appPort) {
          clearTimeout(timer);
          resolve({ ...message, metricsPort: ports.find((port) => port !== message.appPort) });
        }
      });
    });
    const base = `http://127.0.0.1:${state.metricsPort}`;
    const response = await fetch(`${base}/metrics`);
    assert.equal(response.status, 200);
    assert.match(response.headers.get('content-type'), /application\/openmetrics-text/);
    const body = await response.text();
    assert.match(body, new RegExp(`process_start_time_seconds [0-9.]+`));
    assert.match(body, /process_resident_memory_bytes /);
    assert.match(body, /nodejs_heap_size_used_bytes /);
    assert.match(body, /nodejs_eventloop_lag_seconds /);
    assert.match(body, /# EOF\n$/);
    assert.equal((await fetch(`${base}/api/words`)).status, 404);
    assert.equal(await (await fetch(`http://127.0.0.1:${state.appPort}/metrics`)).text(), 'frontend');
    assert.equal(state.pid, child.pid);
  } finally {
    if (child.exitCode === null && child.signalCode === null) {
      const exited = once(child, 'exit');
      child.kill();
      await exited;
    }
  }
});
