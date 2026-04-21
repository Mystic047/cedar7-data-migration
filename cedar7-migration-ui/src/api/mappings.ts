import { apiClient } from './client';
import type {
  CompletenessReport,
  CreateMappingPayload,
  MappingSuggestion,
  MigrationMapping,
  TransformDefinition,
  UpdateMappingPayload,
  ValidationIssue,
} from './mapping.types';
import type { ColumnInfo } from './discovery.types';

export interface EntityFields {
  source: ColumnInfo[];
  target: ColumnInfo[];
}

export const mappingsApi = {
  transforms: async (): Promise<TransformDefinition[]> => {
    const { data } = await apiClient.get<TransformDefinition[]>('/mappings/transforms');
    return data;
  },
  list: async (entityId: string): Promise<MigrationMapping[]> => {
    const { data } = await apiClient.get<MigrationMapping[]>(`/mappings/${entityId}`);
    return data;
  },
  fields: async (entityId: string): Promise<EntityFields> => {
    const { data } = await apiClient.get<EntityFields>(`/mappings/${entityId}/fields`);
    return data;
  },
  create: async (entityId: string, payload: CreateMappingPayload): Promise<MigrationMapping> => {
    const { data } = await apiClient.post<MigrationMapping>(`/mappings/${entityId}`, payload);
    return data;
  },
  update: async (id: string, payload: UpdateMappingPayload): Promise<MigrationMapping> => {
    const { data } = await apiClient.put<MigrationMapping>(`/mappings/id/${id}`, payload);
    return data;
  },
  remove: async (id: string): Promise<{ deleted: boolean; id: string }> => {
    const { data } = await apiClient.delete<{ deleted: boolean; id: string }>(`/mappings/id/${id}`);
    return data;
  },
  autoSuggest: async (entityId: string): Promise<MappingSuggestion[]> => {
    const { data } = await apiClient.post<MappingSuggestion[]>(`/mappings/${entityId}/auto-suggest`, {});
    return data;
  },
  completeness: async (entityId: string): Promise<CompletenessReport> => {
    const { data } = await apiClient.get<CompletenessReport>(`/mappings/${entityId}/completeness`);
    return data;
  },
  validate: async (entityId: string): Promise<ValidationIssue[]> => {
    const { data } = await apiClient.post<ValidationIssue[]>(`/mappings/${entityId}/validate`, {});
    return data;
  },
};
