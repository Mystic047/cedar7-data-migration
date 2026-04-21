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
  approximate: boolean;
  hasPrimaryKey: boolean;
  qualityScore: number;
}

export interface TableDetails {
  table: TableInfo;
  columns: ColumnInfo[];
  sample: Array<Record<string, unknown>>;
  incrementalCandidates: string[];
}
