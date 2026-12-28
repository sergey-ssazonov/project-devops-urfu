// Runs inside the Next.js process, so runtime metrics describe the frontend.
const { createServer, Server } = require('node:http');
const { collectDefaultMetrics, Histogram, Registry } = require('prom-client');

const registry = new Registry();
registry.setContentType(Registry.OPENMETRICS_CONTENT_TYPE);
collectDefaultMetrics({ register: registry });
const requestDuration = new Histogram({
  name: 'bazhov_frontend_http_request_duration_seconds',
  help: 'Frontend HTTP request duration including server-side rendering.',
  labelNames: ['status_code'],
  registers: [registry],
});

const port = Number(process.env.METRICS_PORT ?? 9090);
if (!Number.isInteger(port) || port < 0 || port > 65535) {
  throw new Error('Invalid METRICS_PORT');
}
const server = createServer(async (req, res) => {
  if (req.method !== 'GET' || req.url !== '/metrics') {
    res.writeHead(404).end();
    return;
  }
  try {
    const body = await registry.metrics();
    res.writeHead(200, {
      'Content-Type': registry.contentType,
      'Cache-Control': 'no-store',
    });
    res.end(body);
  } catch {
    res.writeHead(500).end('Metrics collection failed');
  }
});

const emit = Server.prototype.emit;
Server.prototype.emit = function (event, ...args) {
  if (event === 'request' && this !== server) {
    const [req, res] = args;
    if (req.url !== '/health' && req.url !== '/ready') {
      const start = requestDuration.startTimer();
      res.once('finish', () => start({ status_code: String(res.statusCode) }));
    }
  }
  return emit.call(this, event, ...args);
};

// The collector must not keep Next.js alive after its own server stops.
server.listen(port, '0.0.0.0');
server.unref();
