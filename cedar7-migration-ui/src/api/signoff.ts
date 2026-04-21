import { apiClient } from './client';

export interface SignoffReport {
  projectId: string;
  projectName: string;
  status: string;
  sourceType: string;
  targetType: string;
  createdBy: string;
  createdAt: string;
  generatedAt: string;
  summary: {
    entityCount: number;
    mappingCount: number;
    jobCount: number;
    totalMigrated: number;
    totalErrors: number;
    reconciliationMismatches: number;
  };
  entities: Array<{
    id: string;
    entityName: string;
    sourceObject: string;
    targetObject: string;
    sequenceNo: number;
    enabled: boolean;
    mappingCount: number;
  }>;
  jobs: Array<{
    id: string;
    runType: string;
    status: string;
    createdAt: string;
    startedAt: string | null;
    finishedAt: string | null;
    createdBy: string;
    batchCount: number;
    migrated: number;
    failed: number;
  }>;
  reconciliation: Array<{
    entityName: string;
    sourceCount: number;
    targetCount: number;
    mismatchCount: number;
    checksumStatus: string;
  }>;
  signoffs: Array<{
    id: string;
    approver: string;
    decision: string;
    comments: string | null;
    signedAt: string;
  }>;
}

export const signoffApi = {
  getReport: async (projectId: string): Promise<SignoffReport> => {
    const { data } = await apiClient.get<SignoffReport>(`/signoff/${projectId}/report`);
    return data;
  },
  sign: async (
    projectId: string,
    payload: { approver: string; decision: string; comments?: string },
  ): Promise<unknown> => {
    const { data } = await apiClient.post(`/signoff/${projectId}/sign`, payload);
    return data;
  },
};
