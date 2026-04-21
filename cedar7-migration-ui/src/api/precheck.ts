import { apiClient } from './client';

export type PrecheckSeverity = 'ok' | 'warning' | 'error';

export interface PrecheckItem {
  id: string;
  category: 'connectivity' | 'configuration' | 'ordering' | 'data';
  label: string;
  severity: PrecheckSeverity;
  message: string;
  detail?: string;
}

export interface PrecheckReport {
  projectId: string;
  status: 'passed' | 'warning' | 'failed';
  runAt: string;
  summary: { total: number; passed: number; warnings: number; errors: number };
  checks: PrecheckItem[];
}

export const precheckApi = {
  run: async (projectId: string): Promise<PrecheckReport> => {
    const { data } = await apiClient.post<PrecheckReport>(`/precheck/${projectId}/run`);
    return data;
  },
};
