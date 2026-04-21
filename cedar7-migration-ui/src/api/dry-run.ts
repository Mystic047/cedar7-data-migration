import { apiClient } from './client';

export interface DryRunRowPreview {
  source: Record<string, unknown>;
  transformed: Record<string, unknown>;
  warnings: string[];
}

export interface DryRunEntityPreview {
  entityId: string;
  entityName: string;
  sourceObject: string;
  targetObject: string;
  mappingCount: number;
  sampleCount: number;
  error?: string;
  rows: DryRunRowPreview[];
}

export interface DryRunReport {
  projectId: string;
  runAt: string;
  sampleSize: number;
  summary: { entities: number; totalRows: number; totalWarnings: number; failed: number };
  entities: DryRunEntityPreview[];
}

export const dryRunApi = {
  run: async (
    projectId: string,
    opts: { sampleSize?: number; entityId?: string } = {},
  ): Promise<DryRunReport> => {
    const { data } = await apiClient.post<DryRunReport>(`/dry-run/${projectId}`, opts);
    return data;
  },
};
