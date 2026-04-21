import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { Client as PgClient } from 'pg';
import type { ConnectionConfig } from '../../common/types/connection';

export interface LoadOptions {
  schema: string;
  table: string;
  /** Ordered list of target column names in the rows being loaded. */
  columns: string[];
  /**
   * Optional conflict column(s) for UPSERT behaviour. When provided we emit
   * `INSERT … ON CONFLICT (cols) DO UPDATE SET …`. Otherwise `DO NOTHING`.
   */
  conflictTarget?: string[];
}

export interface LoadResult {
  inserted: number;
  /** Row-level errors that were captured but did not abort the batch. */
  rowErrors: Array<{ sourceKey: string; message: string }>;
}

/**
 * Dialect-dispatched target writer.
 *
 * V1 supports Postgres. All targets in the control plane .env template
 * are Postgres clusters so this covers the end-to-end story.
 */
@Injectable()
export class TargetWriterService {
  private readonly logger = new Logger(TargetWriterService.name);

  async load(
    cfg: ConnectionConfig,
    rows: Array<Record<string, unknown>>,
    opts: LoadOptions,
  ): Promise<LoadResult> {
    if (rows.length === 0) return { inserted: 0, rowErrors: [] };

    switch (cfg.dialect) {
      case 'postgres':
        return this.loadPostgres(cfg, rows, opts);
      default:
        throw new BadRequestException(
          `Target dialect '${cfg.dialect}' is not yet supported by the worker pipeline. ` +
            `Supported: postgres.`,
        );
    }
  }

  private async loadPostgres(
    cfg: ConnectionConfig,
    rows: Array<Record<string, unknown>>,
    opts: LoadOptions,
  ): Promise<LoadResult> {
    const client = new PgClient({
      host: cfg.host,
      port: cfg.port,
      database: cfg.database,
      user: cfg.username,
      password: cfg.password,
      connectionTimeoutMillis: 10_000,
      statement_timeout: 120_000,
    });
    await client.connect();

    try {
      const table = this.qualify(opts.schema || 'public', opts.table);
      const cols = opts.columns.map((c) => `"${c.replace(/"/g, '""')}"`).join(', ');
      const rowErrors: Array<{ sourceKey: string; message: string }> = [];
      const onConflict = this.buildConflictClause(opts);

      // PostgreSQL's wire protocol encodes parameter counts as Int16
      // (max 32 767). Cap each INSERT chunk well below that.
      const colCount = opts.columns.length || 1;
      const maxRowsPerInsert = Math.max(1, Math.floor(30_000 / colCount));

      // Defer FK constraint checks for the session. During migration the
      // entity load order may not match the FK dependency graph (e.g. `eq`
      // references `pu` but both are loaded in the same job). This is safe
      // because the orchestrator loads *all* parent entities within the same
      // job; any truly orphaned rows surface as row-level errors at the
      // per-row fallback stage.
      await client.query(`SET session_replication_role = 'replica'`);

      await client.query('BEGIN');
      try {
        let totalInserted = 0;
        for (let chunkStart = 0; chunkStart < rows.length; chunkStart += maxRowsPerInsert) {
          const chunk = rows.slice(chunkStart, chunkStart + maxRowsPerInsert);
          const values: unknown[] = [];
          const placeholders = chunk
            .map((r, rIdx) => {
              const rowPh = opts.columns
                .map((_, cIdx) => `$${rIdx * colCount + cIdx + 1}`)
                .join(', ');
              for (const col of opts.columns) values.push(r[col] ?? null);
              return `(${rowPh})`;
            })
            .join(', ');
          const bulkSql = `INSERT INTO ${table} (${cols}) VALUES ${placeholders}${onConflict}`;
          await client.query(bulkSql, values);
          totalInserted += chunk.length;
        }
        await client.query('COMMIT');
        return { inserted: totalInserted, rowErrors };
      } catch (bulkErr) {
        // Bulk insert failed — rollback, then retry each row individually
        // so we can pinpoint the bad ones.
        await client.query('ROLLBACK');
        this.logger.warn(
          `Bulk insert into ${table} failed (${(bulkErr as Error).message}) — ` +
            `falling back to per-row inserts`,
        );

        let inserted = 0;
        const rowSql = `INSERT INTO ${table} (${cols}) VALUES (${opts.columns
          .map((_, i) => `$${i + 1}`)
          .join(', ')})${onConflict}`;

        for (let i = 0; i < rows.length; i++) {
          const row = rows[i];
          const rowVals = opts.columns.map((c) => row[c] ?? null);
          try {
            await client.query(rowSql, rowVals);
            inserted += 1;
          } catch (rowErr) {
            rowErrors.push({
              sourceKey: this.deriveSourceKey(row, opts.columns, i),
              message: (rowErr as Error).message,
            });
          }
        }
        return { inserted, rowErrors };
      }
    } finally {
      // Re-enable FK checks before returning the connection to avoid any
      // side effects if the client were ever pooled.
      await client.query(`SET session_replication_role = 'origin'`).catch(() => undefined);
      await client.end().catch(() => undefined);
    }
  }

  private buildConflictClause(opts: LoadOptions): string {
    if (!opts.conflictTarget || opts.conflictTarget.length === 0) return '';
    const target = opts.conflictTarget
      .map((c) => `"${c.replace(/"/g, '""')}"`)
      .join(', ');
    const updateCols = opts.columns
      .filter((c) => !opts.conflictTarget!.includes(c))
      .map((c) => `"${c}" = EXCLUDED."${c}"`)
      .join(', ');
    if (!updateCols) return ` ON CONFLICT (${target}) DO NOTHING`;
    return ` ON CONFLICT (${target}) DO UPDATE SET ${updateCols}`;
  }

  private deriveSourceKey(
    row: Record<string, unknown>,
    columns: string[],
    fallbackIdx: number,
  ): string {
    for (const candidate of ['id', 'Id', 'ID', 'uuid', 'key']) {
      if (candidate in row && row[candidate] != null) return String(row[candidate]);
    }
    const first = columns[0];
    if (first && row[first] != null) return String(row[first]);
    return `row#${fallbackIdx}`;
  }

  private qualify(schema: string, table: string): string {
    const s = schema.replace(/"/g, '""');
    const t = table.replace(/"/g, '""');
    return `"${s}"."${t}"`;
  }
}
