export const DB_DIALECTS = ['mssql', 'oracle', 'postgres', 'mysql'] as const;
export type DbDialect = (typeof DB_DIALECTS)[number];

export interface ConnectionConfig {
  dialect: DbDialect;
  host: string;
  port: number;
  database: string;
  username: string;
  password: string;
}
