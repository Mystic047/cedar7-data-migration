import type { ConnectionConfig } from '../../../common/types/connection';

export type PermissionFlag = 'SELECT' | 'INSERT' | 'UPDATE' | 'DELETE' | 'CREATE';

export interface ProbeResult {
  connected: boolean;
  latencyMs: number;
  serverVersion?: string;
  permissions: Record<PermissionFlag, boolean>;
  error?: string;
}

export interface ConnectionProbe {
  probe(cfg: ConnectionConfig): Promise<ProbeResult>;
}
