import {
  Injectable,
  OnApplicationBootstrap,
  OnApplicationShutdown,
} from '@nestjs/common';
import { createServer, Server } from 'node:http';
import { MetricsService } from './metrics.service';

@Injectable()
export class MetricsServer
  implements OnApplicationBootstrap, OnApplicationShutdown
{
  private server: Server;

  constructor(private readonly metrics: MetricsService) {}

  async onApplicationBootstrap(): Promise<void> {
    const port = Number(process.env.METRICS_PORT ?? 9090);
    if (!Number.isInteger(port) || port < 0 || port > 65535) {
      throw new Error('Invalid METRICS_PORT');
    }
    this.server = createServer(async (req, res) => {
      if (req.method !== 'GET' || req.url !== '/metrics') {
        res.writeHead(404).end();
        return;
      }
      try {
        const body = await this.metrics.registry.metrics();
        res.writeHead(200, {
          'Content-Type': this.metrics.registry.contentType,
          'Cache-Control': 'no-store',
        });
        res.end(body);
      } catch {
        res.writeHead(500).end('Metrics collection failed');
      }
    });
    await new Promise<void>((resolve, reject) => {
      this.server.once('error', reject);
      this.server.listen(port, '0.0.0.0', resolve);
    });
  }

  async onApplicationShutdown(): Promise<void> {
    if (!this.server?.listening) return;
    await new Promise<void>((resolve, reject) => {
      this.server.close((error) => (error ? reject(error) : resolve()));
      this.server.closeIdleConnections();
    });
  }
}
