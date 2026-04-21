import * as winston from 'winston';

/**
 * Build Winston logger. When OBSERVABILITY_ENABLED=true and a LOKI_URL is set,
 * a Grafana Loki transport is attached; otherwise the logger runs console-only.
 *
 * We require `winston-loki` lazily so the package is optional: if it's not
 * installed, the app still boots (falls back to console).
 */
export function createLogger(): winston.Logger {
  const isProduction = process.env.NODE_ENV === 'production';
  const observabilityEnabled = process.env.OBSERVABILITY_ENABLED === 'true';
  const lokiUrl = process.env.LOKI_URL;

  const transports: winston.transport[] = [
    new winston.transports.Console({
      format: isProduction
        ? winston.format.json()
        : winston.format.combine(winston.format.colorize(), winston.format.simple()),
    }),
  ];

  if (observabilityEnabled && lokiUrl) {
    try {
      // eslint-disable-next-line @typescript-eslint/no-var-requires
      const LokiTransport = require('winston-loki');
      transports.push(
        new LokiTransport({
          host: lokiUrl,
          labels: { app: 'cedar7-migration-api', env: process.env.NODE_ENV ?? 'dev' },
          json: true,
          batching: true,
          interval: 5,
          replaceTimestamp: true,
          onConnectionError: (err: unknown) =>
            // eslint-disable-next-line no-console
            console.error('[winston-loki] connection error:', err),
        }),
      );
    } catch {
      // eslint-disable-next-line no-console
      console.warn('[observability] winston-loki not installed — skipping Loki transport');
    }
  }

  return winston.createLogger({
    level: process.env.LOG_LEVEL || 'info',
    format: winston.format.combine(
      winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
      winston.format.errors({ stack: true }),
      isProduction ? winston.format.json() : winston.format.simple(),
    ),
    defaultMeta: { service: 'cedar7-migration-api' },
    transports,
  });
}
