import { Injectable, Logger } from '@nestjs/common';
import type { ConnectionConfig } from '../../../common/types/connection';
import {
  type SchemaInspector,
  type TableInfo,
  type TableDetails,
  type ColumnInfo,
  computeQualityScore,
  detectIncrementalCandidates,
} from './inspector.interface';

interface OracleConnection {
  execute<T = unknown>(sql: string, binds?: unknown[] | Record<string, unknown>, opts?: { outFormat?: number }): Promise<{ rows?: T[] }>;
  close(): Promise<void>;
}
interface OracleDb {
  getConnection(cfg: { user: string; password: string; connectString: string }): Promise<OracleConnection>;
  OUT_FORMAT_OBJECT: number;
}

function loadOracle(): OracleDb | undefined {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('oracledb') as OracleDb;
  } catch {
    return undefined;
  }
}

@Injectable()
export class OracleInspector implements SchemaInspector {
  private readonly logger = new Logger(OracleInspector.name);

  async listTables(cfg: ConnectionConfig): Promise<TableInfo[]> {
    const oracledb = loadOracle();
    if (!oracledb) throw new Error('oracledb native client not available on this host');
    const conn = await oracledb.getConnection({
      user: cfg.username, password: cfg.password,
      connectString: `${cfg.host}:${cfg.port}/${cfg.database}`,
    });
    try {
      const res = await conn.execute<Record<string, unknown>>(
        `SELECT t.OWNER AS "schema",
                t.TABLE_NAME AS "name",
                NVL(t.NUM_ROWS, 0) AS "rowCount",
                CASE WHEN EXISTS (
                  SELECT 1 FROM ALL_CONSTRAINTS c
                  WHERE c.OWNER = t.OWNER AND c.TABLE_NAME = t.TABLE_NAME AND c.CONSTRAINT_TYPE = 'P'
                ) THEN 1 ELSE 0 END AS "has_pk"
         FROM ALL_TABLES t
         WHERE t.OWNER = USER
         ORDER BY t.TABLE_NAME`,
        [],
        { outFormat: oracledb.OUT_FORMAT_OBJECT },
      );
      return (res.rows ?? []).map<TableInfo>((r) => {
        const hasPk = Number(r['has_pk'] ?? 0) === 1;
        return {
          schema: String(r['schema']),
          name: String(r['name']),
          rowCount: Number(r['rowCount'] ?? 0),
          approximate: true,
          hasPrimaryKey: hasPk,
          qualityScore: hasPk ? 70 : 40,
        };
      });
    } finally {
      await conn.close().catch(() => undefined);
    }
  }

  async describeTable(cfg: ConnectionConfig, schema: string, table: string, sampleSize: number): Promise<TableDetails> {
    const oracledb = loadOracle();
    if (!oracledb) throw new Error('oracledb native client not available on this host');
    const conn = await oracledb.getConnection({
      user: cfg.username, password: cfg.password,
      connectString: `${cfg.host}:${cfg.port}/${cfg.database}`,
    });
    try {
      const colRes = await conn.execute<Record<string, unknown>>(
        `SELECT c.COLUMN_NAME AS "column_name",
                c.DATA_TYPE AS "data_type",
                c.NULLABLE AS "nullable",
                c.DATA_LENGTH AS "max_length",
                CASE WHEN EXISTS (
                  SELECT 1 FROM ALL_CONS_COLUMNS cc
                  JOIN ALL_CONSTRAINTS k ON k.OWNER = cc.OWNER AND k.CONSTRAINT_NAME = cc.CONSTRAINT_NAME
                  WHERE cc.OWNER = c.OWNER AND cc.TABLE_NAME = c.TABLE_NAME
                    AND cc.COLUMN_NAME = c.COLUMN_NAME AND k.CONSTRAINT_TYPE = 'P'
                ) THEN 1 ELSE 0 END AS "is_pk"
         FROM ALL_TAB_COLUMNS c
         WHERE c.OWNER = :owner AND c.TABLE_NAME = :tname
         ORDER BY c.COLUMN_ID`,
        { owner: schema, tname: table },
        { outFormat: oracledb.OUT_FORMAT_OBJECT },
      );

      const fq = `"${schema}"."${table}"`;
      const countRes = await conn.execute<Record<string, number>>(`SELECT COUNT(*) AS "total" FROM ${fq}`);
      const total = Number(countRes.rows?.[0]?.['total'] ?? 0);

      const columns: ColumnInfo[] = [];
      for (const r of colRes.rows ?? []) {
        const nullable = String(r['nullable']) === 'Y';
        let nullPercent: number | undefined = nullable ? undefined : 0;
        if (nullable && total > 0) {
          try {
            const nc = await conn.execute<Record<string, number>>(
              `SELECT COUNT(*) AS "nulls" FROM ${fq} WHERE "${String(r['column_name'])}" IS NULL`,
            );
            nullPercent = (Number(nc.rows?.[0]?.['nulls'] ?? 0) / total) * 100;
          } catch { /* ignore */ }
        }
        columns.push({
          name: String(r['column_name']),
          dataType: String(r['data_type']),
          nullable,
          isPrimaryKey: Number(r['is_pk'] ?? 0) === 1,
          isForeignKey: false,
          maxLength: Number(r['max_length'] ?? 0) || null,
          nullPercent,
        });
      }

      const sampleRes = await conn.execute<Record<string, unknown>>(
        `SELECT * FROM ${fq} WHERE ROWNUM <= :n`,
        { n: sampleSize },
        { outFormat: oracledb.OUT_FORMAT_OBJECT },
      );
      const sample = (sampleRes.rows ?? []) as Array<Record<string, unknown>>;

      const tableInfo: TableInfo = {
        schema, name: table, rowCount: total, approximate: false,
        hasPrimaryKey: columns.some((c) => c.isPrimaryKey),
        qualityScore: computeQualityScore(columns),
      };
      return { table: tableInfo, columns, sample, incrementalCandidates: detectIncrementalCandidates(columns) };
    } finally {
      await conn.close().catch(() => undefined);
    }
  }
}
