import { apiClient } from './client';
import type { TableDetails, TableInfo } from './discovery.types';

export type Side = 'source' | 'target';

export const discoveryApi = {
  listTables: async (projectId: string, side: Side = 'source'): Promise<TableInfo[]> => {
    const { data } = await apiClient.get<TableInfo[]>(`/discovery/${projectId}/tables`, { params: { side } });
    return data;
  },
  describe: async (
    projectId: string,
    schema: string,
    table: string,
    side: Side = 'source',
    sampleSize = 10,
  ): Promise<TableDetails> => {
    const { data } = await apiClient.get<TableDetails>(
      `/discovery/${projectId}/tables/${encodeURIComponent(schema)}/${encodeURIComponent(table)}`,
      { params: { side, sampleSize } },
    );
    return data;
  },
};
