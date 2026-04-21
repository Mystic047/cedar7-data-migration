import { Injectable, Logger } from '@nestjs/common';
import { createConnection, type RowDataPacket, type Connection } from 'mysql2/promise';
import type { ConnectionConfig } from '../../../common/types/connection';
import {
  type SchemaInspector,
  type TableInfo,
  type TableDetails,
  type ColumnInfo,
  computeQualityScore,
  detectIncrementalCandidates,
} from './inspector.interface';

async function open(cfg: ConnectionConfig): Promise<Connection> {
  return createConnection({
    host: cfg.host, port: cfg.port, database: cfg.database,
    user: cfg.username, password: cfg.password,
    connectTimeout: 10_000,
  });
}

@Injectable()
export class MysqlInspector implements SchemaInspector {
  private readonly logger = new Logger(MysqlInspector.name);

  async listTables(cfg: ConnectionConfig): Promise<TableInfo[]> {
    const conn = await open(cfg);
    try {
      const [rows] = await conn.query<(RowDataPacket & { schema: string; name: string; rowCount: string | number; has_pk: number })[]>(`
        SELECT t.TABLE_SCHEMA AS \`schema\`,
               t.TABLE_NAME AS name,
               COALESCE(t.TABLE_ROWS, 0) AS rowCount,
               CASE WHEN EXISTS (
                 SELECT 1 FROM information_schema.TABLE_CONSTRAINTS tc
                 WHERE tc.TABLE_SCHEMA = t.TABLE_SCHEMA
                   AND tc.TABLE_NAME = t.TABLE_NAME
                   AND tc.CONSTRAINT_TYPE = 'PRIMARY KEY'
               ) THEN 1 ELSE 0 END AS has_pk
        FROM information_schema.TABLES t
        WHERE t.TABLE_TYPE = 'BASE TABLE'
          AND t.TABLE_SCHEMA = DATABASE()
        ORDER BY t.TABLE_NAME
      `);
      return rows.map<TableInfo>((r) => ({
        schema: String(r.schema),
        name: String(r.name),
        rowCount: Number(r.rowCount ?? 0),
        approximate: true,
        hasPrimaryKey: Number(r.has_pk) === 1,
        qualityScore: Number(r.has_pk) === 1 ? 70 : 40,
      }));
    } finally {
      await conn.end();
    }
  }

  async describeTable(cfg: ConnectionConfig, schema: string, table: string, sampleSize: number): Promise<TableDetails> {
    const conn = await open(cfg);
    try {
      const [cols] = await conn.query<(RowDataPacket & Record<string, unknown>)[]>(`
        SELECT c.COLUMN_NAME AS column_name,
               c.DATA_TYPE AS data_type,
               c.IS_NULLABLE AS is_nullable,
               c.CHARACTER_MAXIMUM_LENGTH AS max_length,
               CASE WHEN c.COLUMN_KEY = 'PRI' THEN 1 ELSE 0 END AS is_pk,
               kcu.REFERENCED_TABLE_SCHEMA AS fk_ref_schema,
               kcu.REFERENCED_TABLE_NAME AS fk_ref_table,
               kcu.REFERENCED_COLUMN_NAME AS fk_ref_column
        FROM information_schema.COLUMNS c
        LEFT JOIN information_schema.KEY_COLUMN_USAGE kcu
          ON kcu.TABLE_SCHEMA = c.TABLE_SCHEMA
         AND kcu.TABLE_NAME = c.TABLE_NAME
         AND kcu.COLUMN_NAME = c.COLUMN_NAME
         AND kcu.REFERENCED_TABLE_NAME IS NOT NULL
        WHERE c.TABLE_SCHEMA = ? AND c.TABLE_NAME = ?
        ORDER BY c.ORDINAL_POSITION
      `, [schema, table]);

      const fq = `\`${schema}\`.\`${table}\``;
      const [countRows] = await conn.query<(RowDataPacket & { total: number | string })[]>(
        `SELECT COUNT(*) AS total FROM ${fq}`,
      );
      const total = Number(countRows[0]?.total ?? 0);

      const columns: ColumnInfo[] = [];
      for (const r of cols) {
        const nullable = String(r.is_nullable) === 'YES';
        let nullPercent: number | undefined = nullable ? undefined : 0;
        if (nullable && total > 0) {
          try {
            const [nc] = await conn.query<(RowDataPacket & { nulls: number | string })[]>(
              `SELECT COUNT(*) AS nulls FROM ${fq} WHERE \`${String(r.column_name)}\` IS NULL`,
            );
            nullPercent = (Number(nc[0]?.nulls ?? 0) / total) * 100;
          } catch (err) {
            this.logger.debug(`null count failed for ${fq}.${String(r.column_name)}: ${String(err)}`);
          }
        }
        const refTable = r.fk_ref_table
          ? `${String(r.fk_ref_schema ?? schema)}.${String(r.fk_ref_table)}`
          : undefined;
        columns.push({
          name: String(r.column_name),
          dataType: String(r.data_type),
          nullable,
          isPrimaryKey: Number(r.is_pk) === 1,
          isForeignKey: Boolean(r.fk_ref_table),
          referencedTable: refTable,
          referencedColumn: r.fk_ref_column ? String(r.fk_ref_column) : undefined,
          maxLength: (r.max_length as number | null) ?? null,
          nullPercent,
        });
      }

      const [sampleRows] = await conn.query<RowDataPacket[]>(`SELECT * FROM ${fq} LIMIT ?`, [sampleSize]);
      const sample = sampleRows as unknown as Array<Record<string, unknown>>;

      const tableInfo: TableInfo = {
        schema, name: table, rowCount: total, approximate: false,
        hasPrimaryKey: columns.some((c) => c.isPrimaryKey),
        qualityScore: computeQualityScore(columns),
      };
      return { table: tableInfo, columns, sample, incrementalCandidates: detectIncrementalCandidates(columns) };
    } finally {
      await conn.end();
    }
  }
}
