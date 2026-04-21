export type MigrationPhase =
  | 'EXTRACT'
  | 'TRANSFORM'
  | 'VALIDATE'
  | 'LOAD'
  | 'RECONCILE';

export type JobCommand = 'START' | 'PAUSE' | 'RESUME' | 'CANCEL';

export type ProgressEvent = {
  jobId: string;
  entityName: string;
  phase: MigrationPhase;
  batchNo: number;
  totalBatches: number;
  rowsProcessed: number;
  rowsFailed: number;
  percentComplete: number;
  timestamp: string;
};

export type ErrorEvent = {
  jobId: string;
  batchId: string;
  entityName: string;
  sourceKey: string;
  errorCode: string;
  errorMessage: string;
  rawPayload: Record<string, unknown>;
  retryCount: number;
  timestamp: string;
};

export type JobCommandEvent = {
  jobId: string;
  command: JobCommand;
  projectId: string;
  runType: 'DRY_RUN' | 'FULL' | 'DELTA';
  triggeredBy: string;
  timestamp: string;
};
