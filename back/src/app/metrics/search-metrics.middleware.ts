import { RequestHandler } from 'express';
import { MetricsService } from './metrics.service';

// Only fixed labels are exported; search text and demo parameters are never labels.
export function searchMetricsMiddleware(
  metrics: MetricsService,
  demoEnabled = false,
): RequestHandler {
  return (req, res, next) => {
    const url = new URL(req.originalUrl || req.url, 'http://backend');
    if (
      req.method !== 'GET' ||
      !/^\/api\/words\/?$/.test(url.pathname) ||
      !url.searchParams.get('search')?.trim()
    ) {
      next();
      return;
    }

    const started = performance.now();
    let recorded = false;
    const record = (success: boolean) => {
      if (recorded) return;
      recorded = true;
      metrics.recordSearchResponse(success, (performance.now() - started) / 1000);
    };
    res.once('finish', () => record(res.statusCode >= 200 && res.statusCode < 300));
    res.once('close', () => record(false));

    if (demoEnabled && url.searchParams.get('sli_demo') === 'error') {
      res.status(503).json({ message: 'SLI demonstration: search unavailable' });
      return;
    }
    if (demoEnabled && url.searchParams.get('sli_demo') === 'slow') {
      const timer = setTimeout(() => {
        if (!res.destroyed) next();
      }, 1500);
      res.once('close', () => clearTimeout(timer));
      return;
    }
    next();
  };
}
