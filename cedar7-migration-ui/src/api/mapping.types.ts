export interface MigrationEntity {
  id: string;
  projectId: string;
  entityName: string;
  sourceObject: string;
  targetObject: string;
  sequenceNo: number;
  enabled: boolean;
}

export interface CreateEntityPayload {
  entityName: string;
  sourceObject: string;
  targetObject: string;
  sequenceNo?: number;
  enabled?: boolean;
}

export type UpdateEntityPayload = Partial<CreateEntityPayload>;

export interface AutoOrderResult {
  order: Array<{ entityId: string; entityName: string; sequenceNo: number }>;
  cycles: string[][];
  orphans: Array<{ child: string; missingParent: string }>;
}

export interface AutoDiscoverResult {
  createdCount: number;
  created: MigrationEntity[];
  skipped: Array<{ sourceObject: string; reason: string; bestTarget?: string; bestScore?: number }>;
  sourceScanned: number;
  targetScanned: number;
}

export interface AutoDiscoverPayload {
  matchThreshold?: number;
  overwrite?: boolean;
  skipSystemTables?: boolean;
}

export interface MigrationMapping {
  id: string;
  entityId: string;
  sourceField: string;
  targetField: string;
  transformRule: string | null;
  transformArgs: Record<string, unknown> | null;
  requiredFlag: boolean;
  defaultValue: string | null;
}

export interface CreateMappingPayload {
  sourceField: string;
  targetField: string;
  transformRule?: string;
  transformArgs?: Record<string, unknown>;
  requiredFlag?: boolean;
  defaultValue?: string;
}

export type UpdateMappingPayload = Partial<CreateMappingPayload>;

export interface TransformDefinition {
  id: string;
  label: string;
  description: string;
  argsSchema?: 'enum-map' | 'lookup-table' | 'format-string' | 'none';
}

export interface MappingSuggestion {
  sourceField: string;
  targetField: string;
  score: number;
  suggestedTransform: string;
  note?: string;
}

export interface CompletenessReport {
  total: number;
  mapped: number;
  percent: number;
  missingRequired: Array<{ targetField: string; dataType: string }>;
  unmappedTargets: Array<{ targetField: string; dataType: string; nullable: boolean }>;
}

export interface ValidationIssue {
  mappingId: string;
  sourceField: string;
  targetField: string;
  severity: 'error' | 'warning';
  message: string;
}
