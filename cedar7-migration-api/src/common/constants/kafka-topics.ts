export const KAFKA_TOPICS = {
  JOBS_COMMAND: 'migration.jobs.command',
  EXTRACT: 'migration.extract',
  TRANSFORM: 'migration.transform',
  VALIDATE: 'migration.validate',
  LOAD: 'migration.load',
  PROGRESS: 'migration.progress',
  ERRORS: 'migration.errors',
  RECONCILIATION: 'migration.reconciliation',
  DLQ: 'migration.dlq',
} as const;

export type KafkaTopic = (typeof KAFKA_TOPICS)[keyof typeof KAFKA_TOPICS];

export const KAFKA_CONSUMER_GROUPS = {
  JOB_ORCHESTRATOR: 'job-orchestrator',
  EXTRACTOR_WORKERS: 'extractor-workers',
  TRANSFORM_WORKERS: 'transform-workers',
  VALIDATION_WORKERS: 'validation-workers',
  LOADER_WORKERS: 'loader-workers',
  PROGRESS_GATEWAY: 'progress-gateway',
  ERROR_TRACKER: 'error-tracker',
  RECONCILIATION_HANDLER: 'reconciliation-handler',
  DLQ_HANDLER: 'dlq-handler',
} as const;
