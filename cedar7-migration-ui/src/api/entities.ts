import { apiClient } from './client';
import type {
  MigrationEntity,
  CreateEntityPayload,
  UpdateEntityPayload,
  AutoOrderResult,
  AutoDiscoverResult,
  AutoDiscoverPayload,
} from './mapping.types';

export const entitiesApi = {
  list: async (projectId: string): Promise<MigrationEntity[]> => {
    const { data } = await apiClient.get<MigrationEntity[]>(`/entities/${projectId}`);
    return data;
  },
  create: async (projectId: string, payload: CreateEntityPayload): Promise<MigrationEntity> => {
    const { data } = await apiClient.post<MigrationEntity>(`/entities/${projectId}`, payload);
    return data;
  },
  update: async (id: string, payload: UpdateEntityPayload): Promise<MigrationEntity> => {
    const { data } = await apiClient.put<MigrationEntity>(`/entities/id/${id}`, payload);
    return data;
  },
  remove: async (id: string): Promise<{ deleted: boolean; id: string }> => {
    const { data } = await apiClient.delete<{ deleted: boolean; id: string }>(`/entities/id/${id}`);
    return data;
  },
  autoOrder: async (projectId: string): Promise<AutoOrderResult> => {
    const { data } = await apiClient.post<AutoOrderResult>(`/entities/${projectId}/auto-order`, {});
    return data;
  },
  autoDiscover: async (projectId: string, payload: AutoDiscoverPayload = {}): Promise<AutoDiscoverResult> => {
    const { data } = await apiClient.post<AutoDiscoverResult>(`/entities/${projectId}/auto-discover`, payload);
    return data;
  },
};
