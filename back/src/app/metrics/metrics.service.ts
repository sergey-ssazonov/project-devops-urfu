import { Injectable } from '@nestjs/common';
import { collectDefaultMetrics, Counter, Histogram, Registry } from 'prom-client';
import { WordQueryDto } from '../words/dto/word-query.dto';

@Injectable()
export class MetricsService {
  readonly registry = new Registry<typeof Registry.OPENMETRICS_CONTENT_TYPE>();

  private readonly searchRequests = new Counter({
    name: 'bazhov_search_requests_total',
    help: 'Completed or aborted GET /api/words requests with non-empty search.',
    labelNames: ['result'] as const,
    registers: [this.registry],
  });

  private readonly searchDuration = new Histogram({
    name: 'bazhov_search_duration_seconds',
    help: 'Backend HTTP search duration until response finish or connection close.',
    labelNames: ['result'] as const,
    buckets: [0.05, 0.1, 0.25, 0.5, 1, 2, 5, 10],
    registers: [this.registry],
  });

  private readonly searches = this.counter(
    'bazhov_word_searches_total',
    'Successful word list queries with a non-empty text search.',
  );
  private readonly emptySearches = this.counter(
    'bazhov_word_searches_empty_total',
    'Successful text searches with zero matching words across all pages.',
  );
  private readonly letterQueries = this.counter(
    'bazhov_word_letter_queries_total',
    'Successful word list queries filtered by letter.',
  );
  private readonly taleQueries = this.counter(
    'bazhov_word_tale_queries_total',
    'Successful word list queries filtered by tale.',
  );

  constructor() {
    this.registry.setContentType(Registry.OPENMETRICS_CONTENT_TYPE);
    collectDefaultMetrics({ register: this.registry });
    for (const result of ['success', 'error']) {
      this.searchRequests.labels(result).inc(0);
      this.searchDuration.zero({ result });
    }
  }

  recordSearchResponse(success: boolean, durationSeconds: number): void {
    const result = success ? 'success' : 'error';
    this.searchRequests.labels(result).inc();
    this.searchDuration.labels(result).observe(durationSeconds);
  }

  recordWordQuery(query: WordQueryDto, matchingWords: number): void {
    if (query.search?.trim()) {
      this.searches.inc();
      if (matchingWords === 0) this.emptySearches.inc();
    }
    if (query.byLetter?.trim()) this.letterQueries.inc();
    if (query.tale?.trim()) this.taleQueries.inc();
  }

  private counter(name: string, help: string): Counter {
    return new Counter({ name, help, registers: [this.registry] });
  }
}
