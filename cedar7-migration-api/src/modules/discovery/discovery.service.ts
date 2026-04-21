import { BadRequestException, Injectable } from '@nestjs/common';
import { ProjectsService } from '../projects/projects.service';
import { PostgresInspector } from './inspectors/postgres.inspector';
import { MssqlInspector } from './inspectors/mssql.inspector';
import { MysqlInspector } from './inspectors/mysql.inspector';
import { OracleInspector } from './inspectors/oracle.inspector';
import type { SchemaInspector, TableInfo, TableDetails } from './inspectors/inspector.interface';
import type { ConnectionConfig, DbDialect } from '../../common/types/connection';

@Injectable()
export class DiscoveryService {
  private readonly inspectors: Record<DbDialect, SchemaInspector>;

  constructor(
    postgres: PostgresInspector,
    mssql: MssqlInspector,
    mysql: MysqlInspector,
    oracle: OracleInspector,
    private readonly projects: ProjectsService,
  ) {
    this.inspectors = { postgres, mssql, mysql, oracle };
  }

  private async resolve(projectId: string, side: 'source' | 'target'): Promise<{ cfg: ConnectionConfig; inspector: SchemaInspector }> {
    const cfg = (await this.projects.getConnectionConfig(projectId, side)) as ConnectionConfig;
    const inspector = this.inspectors[cfg.dialect];
    if (!inspector) throw new BadRequestException(`Unsupported dialect: ${cfg.dialect}`);
    return { cfg, inspector };
  }

  async listTables(projectId: string, side: 'source' | 'target'): Promise<TableInfo[]> {
    const { cfg, inspector } = await this.resolve(projectId, side);
    return inspector.listTables(cfg);
  }

  async describeTable(
    projectId: string,
    side: 'source' | 'target',
    schema: string,
    table: string,
    sampleSize = 10,
  ): Promise<TableDetails> {
    const { cfg, inspector } = await this.resolve(projectId, side);
    return inspector.describeTable(cfg, schema, table, Math.max(0, Math.min(100, sampleSize)));
  }
}
