import { apiClient } from './client';
import type { ProbeResult, TestConnectionPayload } from './types';

export const connectionsApi = {
  test: async (payload: TestConnectionPayload): Promise<ProbeResult> => {
    const { data } = await apiClient.post<ProbeResult>('/connections/test', payload);
    return data;
  },
  probeSaved: async (projectId: string, side: 'source' | 'target' = 'source'): Promise<ProbeResult> => {
    const { data } = await apiClient.get<ProbeResult>(`/connections/${projectId}/permissions`, { params: { side } });
    return data;
  },
};
