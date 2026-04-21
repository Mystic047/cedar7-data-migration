import { BadRequestException, Injectable } from '@nestjs/common';
import { PostgresProbe } from './probes/postgres.probe';
import { MssqlProbe } from './probes/mssql.probe';
import { MysqlProbe } from './probes/mysql.probe';
import { OracleProbe } from './probes/oracle.probe';
import { ProjectsService } from '../projects/projects.service';
import type { ConnectionConfig, DbDialect } from '../../common/types/connection';
import type { ConnectionProbe, ProbeResult } from './probes/connection-probe.interface';

@Injectable()
export class ConnectionsService {
  private readonly probes: Record<DbDialect, ConnectionProbe>;

  constructor(
    postgres: PostgresProbe,
    mssql: MssqlProbe,
    mysql: MysqlProbe,
    oracle: OracleProbe,
    private readonly projects: ProjectsService,
  ) {
    this.probes = { postgres, mssql, mysql, oracle };
  }

  async test(cfg: ConnectionConfig): Promise<ProbeResult> {
    const probe = this.probes[cfg.dialect];
    if (!probe) throw new BadRequestException(`Unsupported dialect: ${cfg.dialect}`);
    return probe.probe(cfg);
  }

  async testProjectSide(projectId: string, side: 'source' | 'target'): Promise<ProbeResult> {
    const cfg = await this.projects.getConnectionConfig(projectId, side);
    return this.test(cfg as ConnectionConfig);
  }
}
