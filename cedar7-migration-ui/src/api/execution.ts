import { apiClient } from './client';

export type JobRunType = 'DRY_RUN' | 'FULL' | 'DELTA';
export type JobStatus = 'PENDING' | 'RUNNING' | 'PAUSED' | 'COMPLETED' | 'FAILED' | 'CANCELLED';

export interface JobSummary {
  id: string;
  projectId: string;
  runType: JobRunType;
  status: JobStatus;
  startedAt: string | null;
  finishedAt: string | null;
  createdAt: string;
  createdBy: string;
  totals: {
    batches: number;
    source: number;
    success: number;
    failed: number;
    progress: number;
  };
}

export const executionApi = {
  start: async (projectId: string, runType: JobRunType): Promise<JobSummary> => {
    const { data } = await apiClient.post<JobSummary>(`/execution/${projectId}/jobs`, { runType });
    return data;
  },
  list: async (projectId: string): Promise<JobSummary[]> => {
    const { data } = await apiClient.get<JobSummary[]>(`/execution/${projectId}/jobs`);
    return data;
  },
  get: async (jobId: string): Promise<JobSummary> => {
    const { data } = await apiClient.get<JobSummary>(`/execution/jobs/${jobId}`);
    return data;
  },
  pause: async (jobId: string): Promise<JobSummary> => {
    const { data } = await apiClient.post<JobSummary>(`/execution/jobs/${jobId}/pause`);
    return data;
  },
  resume: async (jobId: string): Promise<JobSummary> => {
    const { data } = await apiClient.post<JobSummary>(`/execution/jobs/${jobId}/resume`);
    return data;
  },
  cancel: async (jobId: string): Promise<JobSummary> => {
    const { data } = await apiClient.post<JobSummary>(`/execution/jobs/${jobId}/cancel`);
    return data;
  },
};
