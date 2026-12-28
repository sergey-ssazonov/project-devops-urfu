import { LoggerService } from '@nestjs/common';
import { inspect } from 'util';

/** One JSON object per line, including Nest bootstrap and exception messages. */
export class JsonLogger implements LoggerService {
  private write(level: string, value: unknown, context?: string) {
    const fields = value instanceof Error
      ? { message: value.message, stack: value.stack }
      : typeof value === 'object' && value !== null
        ? value
        : { message: typeof value === 'string' ? value : inspect(value) };
    process.stdout.write(JSON.stringify({
      ...fields,
      timestamp: new Date().toISOString(),
      level,
      'service.name': 'bazhov-api',
      release: process.env.RELEASE_ID || 'local',
      ...(context ? { context } : {}),
    }) + '\n');
  }
  log(message: unknown, context?: string) { this.write('info', message, context); }
  error(message: unknown, trace?: string, context?: string) {
    this.write('error', trace ? { message: String(message), stack: trace } : message, context);
  }
  warn(message: unknown, context?: string) { this.write('warn', message, context); }
  debug(message: unknown, context?: string) { this.write('debug', message, context); }
  verbose(message: unknown, context?: string) { this.write('debug', message, context); }
  fatal(message: unknown, context?: string) { this.write('error', message, context); }
}
