import { Injectable, Logger } from '@nestjs/common';
import { Client } from 'pg';
import type { ConnectionConfig } from '../../../common/types/connection';
import type { ConnectionProbe, ProbeResult, PermissionFlag } from './connection-probe.interface';


@Injectable()
export class PostgresProbe implements ConnectionProbe {
  private readonly logger = new Logger(PostgresProbe.name);

  async probe(cfg: ConnectionConfig): Promise<ProbeResult> {
    const started = Date.now();
    const client = new Client({
      host: cfg.host,
      port: cfg.port,
      database: cfg.database,
      user: cfg.username,
      password: cfg.password,
      connectionTimeoutMillis: 5000,
      statement_timeout: 5000,
    });
    const permissions: Record<PermissionFlag, boolean> = {
      SELECT: false, INSERT: false, UPDATE: false, DELETE: false, CREATE: false,
    };
    try {
      await client.connect();
      const ver = await client.query<{ version: string }>('SELECT version() AS version');
      const serverVersion = ver.rows[0]?.version;

      const perms = await client.query<{ privilege_type: string }>(
        `SELECT DISTINCT privilege_type FROM information_schema.table_privileges WHERE grantee = current_user`,
      );
      for (const row of perms.rows) {
        const pt = row.privilege_type as PermissionFlag;
        if (pt in permissions) permissions[pt] = true;
      }
      const createPerm = await client.query<{ has: boolean }>(
        `SELECT has_database_privilege(current_user, current_database(), 'CREATE') AS has`,
      );
      permissions.CREATE = Boolean(createPerm.rows[0]?.has);

      return { connected: true, latencyMs: Date.now() - started, serverVersion, permissions };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      this.logger.warn(`Postgres probe failed: ${message}`);
      return { connected: false, latencyMs: Date.now() - started, permissions, error: message };
    } finally {
      await client.end().catch(() => undefined);
    }
  }
}
