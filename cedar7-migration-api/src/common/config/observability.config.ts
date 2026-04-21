import { registerAs } from '@nestjs/config';

/**
 * Observability toggle. When `enabled` is false, Winston runs console-only,
 * OpenTelemetry tracing is skipped, and Prometheus metrics endpoint is off.
 * This keeps local dev fast and avoids wiring Grafana stack until needed.
 */
export const observabilityConfig = registerAs('observability', () => ({
  enabled: process.env.OBSERVABILITY_ENABLED === 'true',
  lokiUrl: process.env.LOKI_URL ?? 'http://localhost:3100',
  tempoUrl: process.env.TEMPO_URL ?? 'http://localhost:4318',
  metricsEnabled: process.env.PROMETHEUS_METRICS_ENABLED === 'true',
  logLevel: process.env.LOG_LEVEL ?? 'info',
}));

export type ObservabilityConfig = ReturnType<typeof observabilityConfig>;
