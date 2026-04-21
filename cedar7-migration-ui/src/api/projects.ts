import { apiClient } from './client';
import type { CreateProjectPayload, Project, UpdateProjectPayload } from './types';

export const projectsApi = {
  list: async (status?: string): Promise<Project[]> => {
    const { data } = await apiClient.get<Project[]>('/projects', { params: status ? { status } : undefined });
    return data;
  },
  get: async (id: string): Promise<Project> => {
    const { data } = await apiClient.get<Project>(`/projects/${id}`);
    return data;
  },
  create: async (payload: CreateProjectPayload): Promise<Project> => {
    const { data } = await apiClient.post<Project>('/projects', payload);
    return data;
  },
  update: async (id: string, payload: UpdateProjectPayload): Promise<Project> => {
    const { data } = await apiClient.put<Project>(`/projects/${id}`, payload);
    return data;
  },
  remove: async (id: string): Promise<{ deleted: boolean; id: string }> => {
    const { data } = await apiClient.delete<{ deleted: boolean; id: string }>(`/projects/${id}`);
    return data;
  },
};
