import { Module } from '@nestjs/common';
import { ConnectionsController } from './connections.controller';
import { ConnectionsService } from './connections.service';
import { PostgresProbe } from './probes/postgres.probe';
import { MssqlProbe } from './probes/mssql.probe';
import { MysqlProbe } from './probes/mysql.probe';
import { OracleProbe } from './probes/oracle.probe';
import { ProjectsModule } from '../projects/projects.module';

@Module({
  imports: [ProjectsModule],
  controllers: [ConnectionsController],
  providers: [ConnectionsService, PostgresProbe, MssqlProbe, MysqlProbe, OracleProbe],
  exports: [ConnectionsService],
})
export class ConnectionsModule {}
