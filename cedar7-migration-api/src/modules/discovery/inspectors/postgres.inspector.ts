import { Injectable, Logger } from '@nestjs/common';
import { Client } from 'pg';
import type { ConnectionConfig } from '../../../common/types/connection';
import {
  type SchemaInspector,
  type TableInfo,
  type TableDetails,
  type ColumnInfo,
  computeQualityScore,
  detectIncrementalCandidates,
} from './inspector.interface';

const SYSTEM_SCHEMAS = ['pg_catalog', 'information_schema', 'pg_toast'];

async function withClient<T>(cfg: ConnectionConfig, fn: (c: Client) => Promise<T>): Promise<T> {
  const client = new Client({
    host: cfg.host, port: cfg.port, database: cfg.database,
    user: cfg.username, password: cfg.password,
    connectionTimeoutMillis: 10_000, statement_timeout: 30_000,
  });
  await client.connect();
  try { return await fn(client); } finally { await client.end().catch(() => undefined); }
}

@Injectable()
export class PostgresInspector implements SchemaInspector {
  private readonly logger = new Logger(PostgresInspector.name);

  async listTables(cfg: ConnectionConfig): Promise<TableInfo[]> {
    return withClient(cfg, async (client) => {
      const { rows } = await client.query<{
        schema: string; name: string; reltuples: string; has_pk: boolean;
      }>(`
        SELECT n.nspname AS schema,
               c.relname AS name,
               c.reltuples::bigint::text AS reltuples,
               EXISTS (
                 SELECT 1 FROM pg_index i WHERE i.indrelid = c.oid AND i.indisprimary
               ) AS has_pk
        FROM pg_class c
        JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE c.relkind = 'r'
          AND n.nspname <> ALL($1::text[])
        ORDER BY n.nspname, c.relname
      `, [SYSTEM_SCHEMAS]);
      return rows.map<TableInfo>((r) => ({
        schema: r.schema,
        name: r.name,
        rowCount: Math.max(0, Number(r.reltuples) || 0),
        approximate: true,
        hasPrimaryKey: r.has_pk,
        qualityScore: r.has_pk ? 70 : 40,
      }));
    });
  }

  async describeTable(cfg: ConnectionConfig, schema: string, table: string, sampleSize: number): Promise<TableDetails> {
    return withClient(cfg, async (client) => {
      const cols = await client.query<{
        column_name: string; data_type: string; is_nullable: string;
        character_maximum_length: number | null;
        is_pk: boolean; fk_ref_table: string | null; fk_ref_column: string | null;
      }>(`
        WITH pk AS (
          SELECT a.attname FROM pg_index i
          JOIN pg_attribute a ON a.attrelid = i.indrelid AND a.attnum = ANY(i.indkey)
          WHERE i.indrelid = format('%I.%I', $1::text, $2::text)::regclass AND i.indisprimary
        ),
        fk AS (
          SELECT kcu.column_name,
                 ccu.table_schema || '.' || ccu.table_name AS ref_table,
                 ccu.column_name AS ref_column
          FROM information_schema.table_constraints tc
          JOIN information_schema.key_column_usage kcu
            ON kcu.constraint_name = tc.constraint_name AND kcu.table_schema = tc.table_schema
          JOIN information_schema.constraint_column_usage ccu
            ON ccu.constraint_name = tc.constraint_name
          WHERE tc.constraint_type = 'FOREIGN KEY'
            AND tc.table_schema = $1::text AND tc.table_name = $2::text
        )
        SELECT c.column_name, c.data_type, c.is_nullable, c.character_maximum_length,
               (pk.attname IS NOT NULL) AS is_pk,
               fk.ref_table AS fk_ref_table,
               fk.ref_column AS fk_ref_column
        FROM information_schema.columns c
        LEFT JOIN pk ON pk.attname = c.column_name
        LEFT JOIN fk ON fk.column_name = c.column_name
        WHERE c.table_schema = $1::text AND c.table_name = $2::text
        ORDER BY c.ordinal_position
      `, [schema, table]);

      const fq = `"${schema}"."${table}"`;
      const countRes = await client.query<{ total: string }>(`SELECT COUNT(*)::text AS total FROM ${fq}`);
      const total = Number(countRes.rows[0]?.total ?? 0);

      const columns: ColumnInfo[] = [];
      for (const r of cols.rows) {
        let nullPercent: number | undefined;
        if (total > 0 && r.is_nullable === 'YES') {
          try {
            const nc = await client.query<{ nulls: string }>(
              `SELECT COUNT(*)::text AS nulls FROM ${fq} WHERE "${r.column_name}" IS NULL`,
            );
            nullPercent = (Number(nc.rows[0]?.nulls ?? 0) / total) * 100;
          } catch (err) {
            this.logger.debug(`null count failed for ${fq}.${r.column_name}: ${String(err)}`);
          }
        } else {
          nullPercent = 0;
        }
        columns.push({
          name: r.column_name,
          dataType: r.data_type,
          nullable: r.is_nullable === 'YES',
          isPrimaryKey: r.is_pk,
          isForeignKey: Boolean(r.fk_ref_table),
          referencedTable: r.fk_ref_table ?? undefined,
          referencedColumn: r.fk_ref_column ?? undefined,
          maxLength: r.character_maximum_length,
          nullPercent,
        });
      }

      const sampleRes = await client.query(`SELECT * FROM ${fq} LIMIT $1`, [sampleSize]);
      const sample = sampleRes.rows as Array<Record<string, unknown>>;

      const tableInfo: TableInfo = {
        schema, name: table, rowCount: total, approximate: false,
        hasPrimaryKey: columns.some((c) => c.isPrimaryKey),
        qualityScore: computeQualityScore(columns),
      };

      return { table: tableInfo, columns, sample, incrementalCandidates: detectIncrementalCandidates(columns) };
    });
  }
}
