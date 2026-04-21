import { Injectable, Logger } from '@nestjs/common';
import { Connection, TYPES } from 'tedious';
import type { ConnectionConfig } from '../../../common/types/connection';
import type { ConnectionProbe, ProbeResult, PermissionFlag } from './connection-probe.interface';

type Row = Array<{ metadata: { colName: string }; value: unknown }>;

function connect(cfg: ConnectionConfig, timeoutMs = 5000): Promise<Connection> {
  return new Promise((resolve, reject) => {
    const conn = new Connection({
      server: cfg.host,
      authentication: { type: 'default', options: { userName: cfg.username, password: cfg.password } },
      options: {
        port: cfg.port,
        database: cfg.database,
        encrypt: false,
        trustServerCertificate: true,
        connectTimeout: timeoutMs,
        requestTimeout: timeoutMs,
      },
    });
    conn.on('connect', (err) => (err ? reject(err) : resolve(conn)));
    conn.connect();
  });
}

function query(conn: Connection, sql: string): Promise<Row[]> {
  return new Promise((resolve, reject) => {
    const rows: Row[] = [];
    const { Request } = require('tedious') as typeof import('tedious');
    const req = new Request(sql, (err) => (err ? reject(err) : resolve(rows)));
    req.on('row', (columns: Row) => rows.push(columns));
    conn.execSql(req);
  });
}

@Injectable()
export class MssqlProbe implements ConnectionProbe {
  private readonly logger = new Logger(MssqlProbe.name);

  async probe(cfg: ConnectionConfig): Promise<ProbeResult> {
    const started = Date.now();
    const permissions: Record<PermissionFlag, boolean> = {
      SELECT: false, INSERT: false, UPDATE: false, DELETE: false, CREATE: false,
    };
    let conn: Connection | undefined;
    try {
      conn = await connect(cfg);
      const versionRows = await query(conn, "SELECT @@VERSION AS version");
      const serverVersion = String(versionRows[0]?.find((c) => c.metadata.colName === 'version')?.value ?? '');

      const permRows = await query(
        conn,
        "SELECT DISTINCT permission_name FROM fn_my_permissions(NULL, 'DATABASE')",
      );
      for (const row of permRows) {
        const name = String(row.find((c) => c.metadata.colName === 'permission_name')?.value ?? '').toUpperCase();
        if (name === 'SELECT' || name === 'INSERT' || name === 'UPDATE' || name === 'DELETE') {
          permissions[name as PermissionFlag] = true;
        }
        if (name.startsWith('CREATE ')) permissions.CREATE = true;
      }
      // Fallback: sys.tables SELECT check
      if (!permissions.SELECT) {
        try {
          await query(conn, 'SELECT TOP 1 name FROM sys.tables');
          permissions.SELECT = true;
        } catch { /* ignore */ }
      }

      return { connected: true, latencyMs: Date.now() - started, serverVersion, permissions };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      this.logger.warn(`MSSQL probe failed: ${message}`);
      return { connected: false, latencyMs: Date.now() - started, permissions, error: message };
    } finally {
      conn?.close();
    }
  }
}

// Silence unused-import warning for TYPES while keeping tedious typing available
void TYPES;
