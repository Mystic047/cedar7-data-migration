import { Injectable, Logger } from '@nestjs/common';
import { createConnection, type RowDataPacket } from 'mysql2/promise';
import type { ConnectionConfig } from '../../../common/types/connection';
import type { ConnectionProbe, ProbeResult, PermissionFlag } from './connection-probe.interface';

@Injectable()
export class MysqlProbe implements ConnectionProbe {
  private readonly logger = new Logger(MysqlProbe.name);

  async probe(cfg: ConnectionConfig): Promise<ProbeResult> {
    const started = Date.now();
    const permissions: Record<PermissionFlag, boolean> = {
      SELECT: false, INSERT: false, UPDATE: false, DELETE: false, CREATE: false,
    };
    try {
      const conn = await createConnection({
        host: cfg.host,
        port: cfg.port,
        database: cfg.database,
        user: cfg.username,
        password: cfg.password,
        connectTimeout: 5000,
      });
      try {
        const [verRows] = await conn.query<(RowDataPacket & { version: string })[]>('SELECT VERSION() AS version');
        const serverVersion = verRows[0]?.version;

        const [grantRows] = await conn.query<RowDataPacket[]>('SHOW GRANTS FOR CURRENT_USER()');
        const text = grantRows.map((r) => Object.values(r)[0]).join(' ').toUpperCase();
        if (text.includes('ALL PRIVILEGES') || text.includes('SELECT')) permissions.SELECT = true;
        if (text.includes('ALL PRIVILEGES') || text.includes('INSERT')) permissions.INSERT = true;
        if (text.includes('ALL PRIVILEGES') || text.includes('UPDATE')) permissions.UPDATE = true;
        if (text.includes('ALL PRIVILEGES') || text.includes('DELETE')) permissions.DELETE = true;
        if (text.includes('ALL PRIVILEGES') || text.includes('CREATE')) permissions.CREATE = true;

        return { connected: true, latencyMs: Date.now() - started, serverVersion, permissions };
      } finally {
        await conn.end();
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      this.logger.warn(`MySQL probe failed: ${message}`);
      return { connected: false, latencyMs: Date.now() - started, permissions, error: message };
    }
  }
}
