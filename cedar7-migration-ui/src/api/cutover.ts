import { apiClient } from './client';

export interface CutoverChecklistItem {
  stepCode: string;
  stepLabel: string;
  status: string;
  assignee: string | null;
  notes: string | null;
  completedAt: string | null;
  completedBy: string | null;
}

export const cutoverApi = {
  getChecklist: async (projectId: string): Promise<CutoverChecklistItem[]> => {
    const { data } = await apiClient.get<CutoverChecklistItem[]>(
      `/cutover/${projectId}/checklist`,
    );
    return data;
  },
  updateStep: async (
    projectId: string,
    stepCode: string,
    patch: Partial<{ status: string; assignee: string; notes: string; completedBy: string }>,
  ): Promise<CutoverChecklistItem> => {
    const { data } = await apiClient.patch<CutoverChecklistItem>(
      `/cutover/${projectId}/checklist/${stepCode}`,
      patch,
    );
    return data;
  },
  commit: async (projectId: string, approvedBy: string): Promise<{ status: string }> => {
    const { data } = await apiClient.post<{ status: string }>(
      `/cutover/${projectId}/commit`,
      { approvedBy },
    );
    return data;
  },
};
