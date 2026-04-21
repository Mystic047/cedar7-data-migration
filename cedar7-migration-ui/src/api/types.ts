export const DB_DIALECTS = ['mssql', 'oracle', 'postgres', 'mysql'] as const;
export type DbDialect = (typeof DB_DIALECTS)[number];

export type ProjectStatus = 'DRAFT' | 'ACTIVE' | 'COMPLETED' | 'ARCHIVED';

export interface Project {
  id: string;
  name: string;
  sourceType: DbDialect;
  targetType: string;
  status: ProjectStatus;
  sourceHost?: string | null;
  sourcePort?: number | null;
  sourceDatabase?: string | null;
  sourceUsername?: string | null;
  targetHost?: string | null;
  targetPort?: number | null;
  targetDatabase?: string | null;
  targetUsername?: string | null;
  hasSourcePassword: boolean;
  hasTargetPassword: boolean;
  createdAt: string;
  updatedAt: string;
  createdBy?: string | null;
}

export interface CreateProjectPayload {
  name: string;
  sourceType: DbDialect;
  targetType?: string;
  sourceHost?: string;
  sourcePort?: number;
  sourceDatabase?: string;
  sourceUsername?: string;
  sourcePassword?: string;
  targetHost?: string;
  targetPort?: number;
  targetDatabase?: string;
  targetUsername?: string;
  targetPassword?: string;
}

export type UpdateProjectPayload = Partial<CreateProjectPayload> & { status?: ProjectStatus };

export type PermissionFlag = 'SELECT' | 'INSERT' | 'UPDATE' | 'DELETE' | 'CREATE';

export interface ProbeResult {
  connected: boolean;
  latencyMs: number;
  serverVersion?: string;
  permissions: Record<PermissionFlag, boolean>;
  error?: string;
}

export interface TestConnectionPayload {
  dialect: DbDialect;
  host: string;
  port: number;
  database: string;
  username: string;
  password: string;
}
