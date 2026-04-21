import { apiClient } from './client';

export interface ReconciliationEntityRow {
  entityId: string;
  entityName: string;
  sourceObject: string;
  targetObject: string;
  sourceCount: number | null;
  targetCount: number | null;
  mismatchCount: number;
  status: 'MATCH' | 'MISMATCH' | 'SKIPPED';
  sourceError?: string;
  targetError?: string;
}

export interface ReconciliationReport {
  jobId: string;
  projectId: string;
  runAt: string;
  summary: { total: number; match: number; mismatch: number; skipped: number };
  entities: ReconciliationEntityRow[];
}

export const reconciliationApi = {
  run: async (projectId: string, jobId: string): Promise<ReconciliationReport> => {
    const { data } = await apiClient.post<ReconciliationReport>(
      `/reconciliation/projects/${projectId}/jobs/${jobId}`,
    );
    return data;
  },
  latest: async (jobId: string): Promise<ReconciliationReport | null> => {
    const { data } = await apiClient.get<ReconciliationReport | null>(
      `/reconciliation/jobs/${jobId}/latest`,
    );
    return data;
  },
};
