import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { Client as PgClient } from 'pg';
import { Connection as MssqlConnection, Request as MssqlRequest, TYPES as MSSQL_TYPES } from 'tedious';
import type { ConnectionConfig } from '../../common/types/connection';

export interface ReadBatchOptions {
  schema: string;
  table: string;
  offset: number;
  limit: number;
  /** Optional incremental filter — only rows where `column > sinceIso`. */
  watermark?: { column: string; sinceIso: string };
}

export interface CountOptions {
  schema: string;
  table: string;
  watermark?: { column: string; sinceIso: string };
}

/**
 * Dialect-dispatched source reader for the worker pipeline.
 *
 * V1 supports Postgres + SQL Server natively. Other dialects throw a clear
 * "not yet implemented" error — connection probes and inspectors
 * already prove the wire works, and each reader can be added later
 * following the same pattern.
 */
@Injectable()
export class SourceReaderService {
  private readonly logger = new Logger(SourceReaderService.name);

  async countRows(cfg: ConnectionConfig, opts: CountOptions): Promise<number> {
    const resolved = { ...opts, schema: this.resolveSchema(cfg.dialect, opts.schema) };
    switch (cfg.dialect) {
      case 'postgres':
        return this.countPostgres(cfg, resolved);
      case 'mssql':
        return this.countMssql(cfg, resolved);
      default:
        throw new BadRequestException(
          `Source dialect '${cfg.dialect}' is not yet supported by the worker pipeline. ` +
            `Supported: postgres, mssql.`,
        );
    }
  }

  async readBatch(
    cfg: ConnectionConfig,
    opts: ReadBatchOptions,
  ): Promise<Array<Record<string, unknown>>> {
    const resolved = { ...opts, schema: this.resolveSchema(cfg.dialect, opts.schema) };
    switch (cfg.dialect) {
      case 'postgres':
        return this.readPostgresBatch(cfg, resolved);
      case 'mssql':
        return this.readMssqlBatch(cfg, resolved);
      default:
        throw new BadRequestException(
          `Source dialect '${cfg.dialect}' is not yet supported by the worker pipeline.`,
        );
    }
  }

  /** Apply dialect-appropriate default when the schema was omitted. */
  private resolveSchema(dialect: ConnectionConfig['dialect'], schema: string): string {
    if (schema) return schema;
    switch (dialect) {
      case 'mssql':
        return 'dbo';
      case 'oracle':
        return ''; // oracle uses the connected user's schema by default
      case 'mysql':
        return ''; // mysql uses the connection's database; no schema prefix
      case 'postgres':
      default:
        return 'public';
    }
  }

  private async countPostgres(cfg: ConnectionConfig, opts: CountOptions): Promise<number> {
    const client = await this.connectPg(cfg);
    try {
      const ident = this.qualify(opts.schema, opts.table);
      const params: unknown[] = [];
      let where = '';
      if (opts.watermark) {
        params.push(opts.watermark.sinceIso);
        where = ` WHERE "${opts.watermark.column}" > $1`;
      }
      const { rows } = await client.query<{ count: string }>(
        `SELECT COUNT(*)::bigint::text AS count FROM ${ident}${where}`,
        params,
      );
      return Number(rows[0]?.count ?? 0);
    } finally {
      await client.end().catch(() => undefined);
    }
  }

  private async readPostgresBatch(
    cfg: ConnectionConfig,
    opts: ReadBatchOptions,
  ): Promise<Array<Record<string, unknown>>> {
    const client = await this.connectPg(cfg);
    try {
      const ident = this.qualify(opts.schema, opts.table);
      const params: unknown[] = [];
      let where = '';
      if (opts.watermark) {
        params.push(opts.watermark.sinceIso);
        where = ` WHERE "${opts.watermark.column}" > $${params.length}`;
      }
      params.push(opts.limit);
      const limitP = params.length;
      params.push(opts.offset);
      const offsetP = params.length;
      const sql =
        `SELECT * FROM ${ident}${where} ORDER BY 1 LIMIT $${limitP} OFFSET $${offsetP}`;
      const { rows } = await client.query<Record<string, unknown>>(sql, params);
      return rows;
    } finally {
      await client.end().catch(() => undefined);
    }
  }

  private async connectPg(cfg: ConnectionConfig): Promise<PgClient> {
    const client = new PgClient({
      host: cfg.host,
      port: cfg.port,
      database: cfg.database,
      user: cfg.username,
      password: cfg.password,
      connectionTimeoutMillis: 10_000,
      statement_timeout: 60_000,
    });
    await client.connect();
    return client;
  }

  /** Escape schema + table identifiers. */
  private qualify(schema: string, table: string): string {
    const s = schema.replace(/"/g, '""');
    const t = table.replace(/"/g, '""');
    return `"${s}"."${t}"`;
  }

  // ── MSSQL ────────────────────────────────────────────────────────────

  private async countMssql(cfg: ConnectionConfig, opts: CountOptions): Promise<number> {
    const conn = await this.connectMssql(cfg);
    try {
      const fq = this.qualifyMssql(opts.schema, opts.table);
      const params: Array<{ name: string; type: unknown; value: unknown }> = [];
      let where = '';
      if (opts.watermark) {
        params.push({ name: 'since', type: MSSQL_TYPES.NVarChar, value: opts.watermark.sinceIso });
        where = ` WHERE [${opts.watermark.column.replace(/]/g, ']]')}] > @since`;
      }
      const sql = `SELECT COUNT_BIG(*) AS total FROM ${fq}${where}`;
      try {
        const rows = await this.mssqlQuery(conn, sql, params);
        return Number(rows[0]?.total ?? 0);
      } catch (err) {
        throw new Error(`MSSQL count failed for ${fq}: ${(err as Error).message} | SQL: ${sql}`);
      }
    } finally {
      conn.close();
    }
  }

  private async readMssqlBatch(
    cfg: ConnectionConfig,
    opts: ReadBatchOptions,
  ): Promise<Array<Record<string, unknown>>> {
    const conn = await this.connectMssql(cfg);
    try {
      const fq = this.qualifyMssql(opts.schema, opts.table);
      const orderCol = await this.pickMssqlOrderColumn(conn, opts.schema, opts.table);
      const orderExpr = orderCol
        ? `[${orderCol.replace(/]/g, ']]')}]`
        : '(SELECT NULL)';

      const params: Array<{ name: string; type: unknown; value: unknown }> = [];
      let where = '';
      if (opts.watermark) {
        params.push({ name: 'since', type: MSSQL_TYPES.NVarChar, value: opts.watermark.sinceIso });
        where = ` WHERE [${opts.watermark.column.replace(/]/g, ']]')}] > @since`;
      }
      // ROW_NUMBER() is universally supported (SQL Server 2005+), whereas
      // OFFSET/FETCH requires compat level ≥ 110 (SQL Server 2012).
      params.push({ name: 'rowStart', type: MSSQL_TYPES.Int, value: opts.offset + 1 });
      params.push({ name: 'rowEnd', type: MSSQL_TYPES.Int, value: opts.offset + opts.limit });

      const sql = [
        `SELECT * FROM (`,
        `  SELECT *, ROW_NUMBER() OVER (ORDER BY ${orderExpr}) AS __rn__`,
        `  FROM ${fq}${where}`,
        `) AS __paged__`,
        `WHERE __rn__ >= @rowStart AND __rn__ <= @rowEnd`,
        `ORDER BY __rn__`,
      ].join('\n');

      try {
        const rows = await this.mssqlQuery(conn, sql, params);
        // Strip the synthetic __rn__ column from the result set
        for (const row of rows) delete row.__rn__;
        return rows;
      } catch (err) {
        throw new Error(`MSSQL read failed for ${fq} (offset=${opts.offset} limit=${opts.limit}): ${(err as Error).message} | SQL: ${sql}`);
      }
    } finally {
      conn.close();
    }
  }

  /**
   * Pick a deterministic ORDER BY column for OFFSET/FETCH. Prefer the first
   * primary-key column; fall back to the first column; ultimately fall back
   * to `(SELECT NULL)` (non-deterministic but legal).
   */
  private async pickMssqlOrderColumn(
    conn: MssqlConnection,
    schema: string,
    table: string,
  ): Promise<string | null> {
    try {
      const rows = await this.mssqlQuery(
        conn,
        `
          SELECT TOP 1 c.name AS col
          FROM sys.indexes i
          JOIN sys.index_columns ic ON ic.object_id = i.object_id AND ic.index_id = i.index_id
          JOIN sys.columns c ON c.object_id = ic.object_id AND c.column_id = ic.column_id
          WHERE i.is_primary_key = 1
            AND i.object_id = OBJECT_ID(@fq)
          ORDER BY ic.key_ordinal
        `,
        [{ name: 'fq', type: MSSQL_TYPES.NVarChar, value: `${schema}.${table}` }],
      );
      if (rows[0]?.col) return String(rows[0].col);

      const any = await this.mssqlQuery(
        conn,
        `
          SELECT TOP 1 c.name AS col
          FROM sys.columns c
          WHERE c.object_id = OBJECT_ID(@fq)
          ORDER BY c.column_id
        `,
        [{ name: 'fq', type: MSSQL_TYPES.NVarChar, value: `${schema}.${table}` }],
      );
      return any[0]?.col ? String(any[0].col) : null;
    } catch (err) {
      this.logger.debug(`pickMssqlOrderColumn failed: ${String(err)}`);
      return null;
    }
  }

  private connectMssql(cfg: ConnectionConfig): Promise<MssqlConnection> {
    return new Promise((resolve, reject) => {
      const conn = new MssqlConnection({
        server: cfg.host,
        authentication: {
          type: 'default',
          options: { userName: cfg.username, password: cfg.password },
        },
        options: {
          port: cfg.port,
          database: cfg.database,
          encrypt: false,
          trustServerCertificate: true,
          connectTimeout: 10_000,
          requestTimeout: 600_000, // 10 min for large batch reads
          // Larger TDS packet size reduces protocol overhead for big batches;
          // small default (4096) can stall large SELECT * streams.
          packetSize: 32_768,
          // Auto-retain connection-level errors so the Request callback can
          // surface something more useful than an empty-message Error when
          // the socket is closed mid-stream.
          tdsVersion: '7_4',
        },
      });
      // Latch the most recent connection-level error so mssqlQuery can
      // attach it to the (usually empty) Request error.
      const state: { lastErr?: Error } = ((conn as unknown) as { __state: { lastErr?: Error } }).__state = {};
      let settled = false;
      conn.on('connect', (err) => {
        if (settled) return;
        settled = true;
        if (err) reject(err);
        else resolve(conn);
      });
      conn.on('error', (err) => {
        state.lastErr = err;
        this.logger.error(`MSSQL connection error: ${err.message || String(err)}`);
      });
      conn.on('errorMessage', (info: { message: string; number?: number }) => {
        // Server-side error (e.g. permission denied, invalid column).
        state.lastErr = new Error(`SQL Server error ${info.number ?? ''}: ${info.message}`);
        this.logger.error(state.lastErr.message);
      });
      conn.connect();
    });
  }

  private mssqlQuery(
    conn: MssqlConnection,
    sql: string,
    params: Array<{ name: string; type: unknown; value: unknown }> = [],
  ): Promise<Array<Record<string, unknown>>> {
    return new Promise((resolve, reject) => {
      const rows: Array<Record<string, unknown>> = [];
      const req = new MssqlRequest(sql, (err) => {
        if (err) {
          // tedious often reports "Connection closed before request completed"
          // with an empty message. Fall back to the last connection-level
          // error we saw (auth failure, invalid object name, etc.).
          const state = ((conn as unknown) as { __state?: { lastErr?: Error } }).__state;
          const msg = err.message || state?.lastErr?.message || 'Unknown MSSQL error';
          return reject(new Error(msg));
        }
        resolve(rows);
      });
      for (const p of params) req.addParameter(p.name, p.type as never, p.value);
      req.on(
        'row',
        (columns: Array<{ metadata: { colName: string }; value: unknown }>) => {
          const row: Record<string, unknown> = {};
          for (const c of columns) row[c.metadata.colName] = c.value;
          rows.push(row);
        },
      );
      conn.execSql(req);
    });
  }

  private qualifyMssql(schema: string, table: string): string {
    const s = schema.replace(/]/g, ']]');
    const t = table.replace(/]/g, ']]');
    return `[${s}].[${t}]`;
  }
}
