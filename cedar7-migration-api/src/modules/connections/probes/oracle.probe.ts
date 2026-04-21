import { Injectable, Logger } from '@nestjs/common';
import type { ConnectionConfig } from '../../../common/types/connection';
import type { ConnectionProbe, ProbeResult, PermissionFlag } from './connection-probe.interface';

// oracledb is lazily required — native client must be installed separately on the host.

interface OracleConnection {
  execute<T = unknown>(sql: string): Promise<{ rows?: T[] }>;
  close(): Promise<void>;
}
interface OracleDb {
  getConnection(cfg: { user: string; password: string; connectString: string }): Promise<OracleConnection>;
}

@Injectable()
export class OracleProbe implements ConnectionProbe {
  private readonly logger = new Logger(OracleProbe.name);

  async probe(cfg: ConnectionConfig): Promise<ProbeResult> {
    const started = Date.now();
    const permissions: Record<PermissionFlag, boolean> = {
      SELECT: false, INSERT: false, UPDATE: false, DELETE: false, CREATE: false,
    };
    let oracledb: OracleDb;
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      oracledb = require('oracledb') as OracleDb;
    } catch {
      return {
        connected: false,
        latencyMs: Date.now() - started,
        permissions,
        error: 'oracledb native client not available on this host',
      };
    }

    let conn: OracleConnection | undefined;
    try {
      conn = await oracledb.getConnection({
        user: cfg.username,
        password: cfg.password,
        connectString: `${cfg.host}:${cfg.port}/${cfg.database}`,
      });
      const verRes = await conn.execute<[string]>("SELECT banner FROM v$version WHERE ROWNUM = 1");
      const serverVersion = verRes.rows?.[0]?.[0];

      const privRes = await conn.execute<[string]>(
        'SELECT DISTINCT privilege FROM session_privs UNION SELECT DISTINCT privilege FROM user_tab_privs_recd',
      );
      for (const row of privRes.rows ?? []) {
        const priv = String(row[0] ?? '').toUpperCase();
        if (priv.includes('SELECT')) permissions.SELECT = true;
        if (priv.includes('INSERT')) permissions.INSERT = true;
        if (priv.includes('UPDATE')) permissions.UPDATE = true;
        if (priv.includes('DELETE')) permissions.DELETE = true;
        if (priv.includes('CREATE')) permissions.CREATE = true;
      }

      return { connected: true, latencyMs: Date.now() - started, serverVersion, permissions };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      this.logger.warn(`Oracle probe failed: ${message}`);
      return { connected: false, latencyMs: Date.now() - started, permissions, error: message };
    } finally {
      await conn?.close().catch(() => undefined);
    }
  }
}
