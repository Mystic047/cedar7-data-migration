import { Injectable, Logger } from '@nestjs/common';
import { Connection, Request, TYPES } from 'tedious';
import type { ConnectionConfig } from '../../../common/types/connection';
import {
  type SchemaInspector,
  type TableInfo,
  type TableDetails,
  type ColumnInfo,
  computeQualityScore,
  detectIncrementalCandidates,
} from './inspector.interface';

type Row = Record<string, unknown>;

function connect(cfg: ConnectionConfig): Promise<Connection> {
  return new Promise((resolve, reject) => {
    const conn = new Connection({
      server: cfg.host,
      authentication: { type: 'default', options: { userName: cfg.username, password: cfg.password } },
      options: {
        port: cfg.port, database: cfg.database,
        encrypt: false, trustServerCertificate: true,
        connectTimeout: 10_000, requestTimeout: 30_000,
      },
    });
    conn.on('connect', (err) => (err ? reject(err) : resolve(conn)));
    conn.connect();
  });
}

function query(conn: Connection, sql: string, params: Array<{ name: string; type: unknown; value: unknown }> = []): Promise<Row[]> {
  return new Promise((resolve, reject) => {
    const rows: Row[] = [];
    const req = new Request(sql, (err) => (err ? reject(err) : resolve(rows)));
    for (const p of params) req.addParameter(p.name, p.type as never, p.value);
    req.on('row', (columns: Array<{ metadata: { colName: string }; value: unknown }>) => {
      const row: Row = {};
      for (const c of columns) row[c.metadata.colName] = c.value;
      rows.push(row);
    });
    conn.execSql(req);
  });
}

async function withConn<T>(cfg: ConnectionConfig, fn: (c: Connection) => Promise<T>): Promise<T> {
  const conn = await connect(cfg);
  try { return await fn(conn); } finally { conn.close(); }
}

@Injectable()
export class MssqlInspector implements SchemaInspector {
  private readonly logger = new Logger(MssqlInspector.name);

  async listTables(cfg: ConnectionConfig): Promise<TableInfo[]> {
    return withConn(cfg, async (conn) => {
      const rows = await query(conn, `
        SELECT s.name AS [schema],
               t.name AS [name],
               SUM(p.rows) AS [rowCount],
               CASE WHEN EXISTS (
                 SELECT 1 FROM sys.indexes i WHERE i.object_id = t.object_id AND i.is_primary_key = 1
               ) THEN 1 ELSE 0 END AS has_pk
        FROM sys.tables t
        JOIN sys.schemas s ON s.schema_id = t.schema_id
        JOIN sys.partitions p ON p.object_id = t.object_id AND p.index_id IN (0, 1)
        GROUP BY s.name, t.name, t.object_id
        ORDER BY s.name, t.name
      `);
      return rows.map<TableInfo>((r) => {
        const hasPk = r.has_pk === 1 || r.has_pk === true;
        return {
          schema: String(r.schema),
          name: String(r.name),
          rowCount: Number(r.rowCount ?? 0),
          approximate: true,
          hasPrimaryKey: hasPk,
          qualityScore: hasPk ? 70 : 40,
        };
      });
    });
  }

  async describeTable(cfg: ConnectionConfig, schema: string, table: string, sampleSize: number): Promise<TableDetails> {
    return withConn(cfg, async (conn) => {
      const cols = await query(conn, `
        SELECT c.name AS column_name,
               ty.name AS data_type,
               c.is_nullable AS is_nullable,
               c.max_length AS max_length,
               CAST(CASE WHEN EXISTS (
                 SELECT 1 FROM sys.index_columns ic
                 JOIN sys.indexes i ON i.object_id = ic.object_id AND i.index_id = ic.index_id
                 WHERE ic.object_id = c.object_id AND ic.column_id = c.column_id AND i.is_primary_key = 1
               ) THEN 1 ELSE 0 END AS bit) AS is_pk,
               OBJECT_SCHEMA_NAME(fk.referenced_object_id) + '.' + OBJECT_NAME(fk.referenced_object_id) AS fk_ref_table,
               rc.name AS fk_ref_column
        FROM sys.columns c
        JOIN sys.types ty ON ty.user_type_id = c.user_type_id
        LEFT JOIN sys.foreign_key_columns fk
          ON fk.parent_object_id = c.object_id AND fk.parent_column_id = c.column_id
        LEFT JOIN sys.columns rc
          ON rc.object_id = fk.referenced_object_id AND rc.column_id = fk.referenced_column_id
        WHERE c.object_id = OBJECT_ID(@fq)
        ORDER BY c.column_id
      `, [{ name: 'fq', type: TYPES.NVarChar, value: `${schema}.${table}` }]);

      const fq = `[${schema}].[${table}]`;
      const countRows = await query(conn, `SELECT COUNT_BIG(*) AS total FROM ${fq}`);
      const total = Number(countRows[0]?.total ?? 0);

      const columns: ColumnInfo[] = [];
      for (const r of cols) {
        const nullable = r.is_nullable === true || r.is_nullable === 1;
        let nullPercent: number | undefined;
        if (nullable && total > 0) {
          try {
            const nc = await query(conn, `SELECT COUNT_BIG(*) AS nulls FROM ${fq} WHERE [${String(r.column_name)}] IS NULL`);
            nullPercent = (Number(nc[0]?.nulls ?? 0) / total) * 100;
          } catch (err) {
            this.logger.debug(`null count failed for ${fq}.${String(r.column_name)}: ${String(err)}`);
          }
        } else if (!nullable) {
          nullPercent = 0;
        }
        columns.push({
          name: String(r.column_name),
          dataType: String(r.data_type),
          nullable,
          isPrimaryKey: r.is_pk === true || r.is_pk === 1,
          isForeignKey: Boolean(r.fk_ref_table),
          referencedTable: r.fk_ref_table ? String(r.fk_ref_table) : undefined,
          referencedColumn: r.fk_ref_column ? String(r.fk_ref_column) : undefined,
          maxLength: r.max_length as number | null ?? null,
          nullPercent,
        });
      }

      const sample = await query(conn, `SELECT TOP ${Math.max(0, Math.min(1000, sampleSize))} * FROM ${fq}`);

      const tableInfo: TableInfo = {
        schema, name: table, rowCount: total, approximate: false,
        hasPrimaryKey: columns.some((c) => c.isPrimaryKey),
        qualityScore: computeQualityScore(columns),
      };
      return { table: tableInfo, columns, sample, incrementalCandidates: detectIncrementalCandidates(columns) };
    });
  }
}
