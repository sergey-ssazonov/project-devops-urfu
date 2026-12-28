'use strict';

const { createServer } = require('node:http');

async function checkSearch(url, timeoutMs) {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(timeoutMs) });
    if (response.status !== 200) {
      await response.body?.cancel();
      return false;
    }
    const body = await response.json();
    return Array.isArray(body.data) && Number.isInteger(body.count) && body.count >= 0;
  } catch {
    return false;
  }
}

function startProber(env = process.env) {
  const url = env.PROBE_URL || 'http://frontend:3000/api/words?search=камень&limit=1&page=1';
  const intervalMs = Number(env.PROBE_INTERVAL_MS || 5000);
  const timeoutMs = Number(env.PROBE_TIMEOUT_MS || 3000);
  const port = Number(env.METRICS_PORT || 9090);
  if (!Number.isInteger(intervalMs) || intervalMs <= 0 ||
      !Number.isInteger(timeoutMs) || timeoutMs <= 0 || timeoutMs >= intervalMs ||
      !Number.isInteger(port) || port < 0 || port > 65535) {
    throw new Error('Invalid prober interval, timeout or port');
  }
  new URL(url);
  const counts = { success: 0, error: 0 };
  let lastSuccess;
  let timer;
  let stopped = false;

  const server = createServer((req, res) => {
    if (req.method !== 'GET' || req.url !== '/metrics') {
      res.writeHead(404).end();
      return;
    }
    const lines = [
      '# HELP bazhov_probe_checks_total Completed end-to-end search checks.',
      '# TYPE bazhov_probe_checks_total counter',
      `bazhov_probe_checks_total{result="success"} ${counts.success}`,
      `bazhov_probe_checks_total{result="error"} ${counts.error}`,
      '# HELP bazhov_probe_success Result of the last completed search check.',
      '# TYPE bazhov_probe_success gauge',
      ...(lastSuccess === undefined ? [] : [`bazhov_probe_success ${lastSuccess}`]),
      '# EOF', '',
    ];
    res.writeHead(200, {
      'Content-Type': 'application/openmetrics-text; version=1.0.0; charset=utf-8',
      'Cache-Control': 'no-store',
    }).end(lines.join('\n'));
  });

  async function tick() {
    const started = performance.now();
    const success = await checkSearch(url, timeoutMs);
    counts[success ? 'success' : 'error']++;
    lastSuccess = Number(success);
    if (!stopped) timer = setTimeout(tick, Math.max(0, intervalMs - (performance.now() - started)));
  }

  server.listen(port, '0.0.0.0', () => { void tick(); });
  function stop() {
    stopped = true;
    clearTimeout(timer);
    server.close();
    server.closeIdleConnections();
  }
  return { server, stop };
}

if (require.main === module) {
  const prober = startProber();
  process.once('SIGTERM', prober.stop);
  process.once('SIGINT', prober.stop);
}
module.exports = { checkSearch, startProber };
