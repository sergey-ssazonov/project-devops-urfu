// Preloaded before Next so framework startup/errors also use JSON lines.
const { format } = require('node:util');
const { randomUUID } = require('node:crypto');
for (const [method, level] of Object.entries({ log: 'info', info: 'info', warn: 'warn', error: 'error', debug: 'debug' })) {
  console[method] = (...args) => {
    let fields;
    if (args.length === 1 && typeof args[0] === 'string') {
      try { fields = JSON.parse(args[0]); } catch { /* Framework text becomes message. */ }
    }
    if (!fields || typeof fields !== 'object' || Array.isArray(fields)) fields = { message: format(...args) };
    process.stdout.write(JSON.stringify({
      ...fields, message: typeof fields.message === 'string' ? fields.message : fields.event || format(...args),
      timestamp: new Date().toISOString(), level: fields.level || level,
      'service.name': 'bazhov-web', release: process.env.RELEASE_ID || 'local',
    }) + '\n');
  };
}
// Observe completed requests on Next's standard HTTP server, including SSR pages.
const { Server } = require('node:http');
const originalEmit = Server.prototype.emit;
Server.prototype.emit = function (event, ...args) {
  if (event === 'request') {
    const [req, res] = args;
    const started = performance.now();
    const requestId = randomUUID();
    res.setHeader('X-Request-Id', requestId);
    res.once('finish', () => console.log(JSON.stringify({
      message: 'HTTP request completed', event: 'http_request', requestId,
      method: req.method, path: (req.url || '/').split('?')[0],
      status: res.statusCode, durationMs: Math.round((performance.now() - started) * 100) / 100,
      level: res.statusCode >= 500 ? 'error' : res.statusCode >= 400 ? 'warn' : 'info',
    })));
  }
  return originalEmit.call(this, event, ...args);
};
