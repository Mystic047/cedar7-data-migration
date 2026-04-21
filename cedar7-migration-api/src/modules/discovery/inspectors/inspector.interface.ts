import type { ConnectionConfig } from '../../../common/types/connection';

export interface ColumnInfo {
  name: string;
  dataType: string;
  nullable: boolean;
  isPrimaryKey: boolean;
  isForeignKey: boolean;
  referencedTable?: string;
  referencedColumn?: string;
  maxLength?: number | null;
  nullPercent?: number;
  distinctCount?: number;
}

export interface TableInfo {
  schema: string;
  name: string;
  rowCount: number;
  /** true if rowCount is an approximation (e.g. pg_class.reltuples, sys.dm_db_partition_stats) */
  approximate: boolean;
  hasPrimaryKey: boolean;
  qualityScore: number; // 0..100
}

export interface TableDetails {
  table: TableInfo;
  columns: ColumnInfo[];
  sample: Array<Record<string, unknown>>;
  incrementalCandidates: string[];
}

export interface SchemaInspector {
  listTables(cfg: ConnectionConfig): Promise<TableInfo[]>;
  describeTable(cfg: ConnectionConfig, schema: string, table: string, sampleSize: number): Promise<TableDetails>;
}

/** Compute a coarse quality score from column stats + FK/PK presence. */
export function computeQualityScore(columns: ColumnInfo[]): number {
  if (columns.length === 0) return 0;
  const pkBonus = columns.some((c) => c.isPrimaryKey) ? 20 : 0;
  const nullPenalty =
    columns.reduce((acc, c) => acc + (c.nullPercent ?? 0), 0) / columns.length;
  const base = 80 - Math.min(60, nullPenalty * 0.6);
  return Math.max(0, Math.min(100, Math.round(base + pkBonus)));
}

export const INCREMENTAL_HINT_NAMES = [
  'updated_at', 'updatedat', 'updated_on', 'updatedon',
  'modified_at', 'modifiedat', 'modified_on', 'modifiedon', 'modifieddate',
  'last_modified', 'lastmodified', 'last_updated', 'lastupdated',
  'changed_at', 'changedat', 'created_at', 'createdat', 'createdon',
  'rowversion', 'timestamp', 'version',
];

export const INCREMENTAL_HINT_TYPES = [
  'timestamp', 'datetime', 'datetime2', 'datetimeoffset', 'date',
  'timestamptz', 'rowversion',
];

export function detectIncrementalCandidates(columns: ColumnInfo[]): string[] {
  const out: string[] = [];
  for (const c of columns) {
    const nameMatch = INCREMENTAL_HINT_NAMES.includes(c.name.toLowerCase());
    const typeMatch = INCREMENTAL_HINT_TYPES.some((t) => c.dataType.toLowerCase().includes(t));
    if (nameMatch || typeMatch) out.push(c.name);
  }
  return out;
}
