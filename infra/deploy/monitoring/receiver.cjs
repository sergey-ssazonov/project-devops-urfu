const { createServer } = require('node:http');

createServer(async (req, res) => {
  if (req.method !== 'POST' || req.url !== '/alerts') {
    res.writeHead(404).end();
    return;
  }
  try {
    let body = '';
    for await (const chunk of req) {
      body += chunk;
      if (body.length > 64 * 1024) {
        res.writeHead(413).end();
        return;
      }
    }
    const notification = JSON.parse(body);
    if (!Array.isArray(notification.alerts)) throw new Error('Invalid notification');
    console.log(JSON.stringify({
      receivedAt: new Date().toISOString(),
      status: notification.status,
      alerts: notification.alerts.map(({ labels, annotations }) => ({
        name: labels.alertname,
        summary: annotations.summary,
      })),
    }));
    res.writeHead(204).end();
  } catch {
    res.writeHead(400).end();
  }
}).listen(8080);
