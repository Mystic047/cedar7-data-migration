import { Module } from '@nestjs/common';
import { DiscoveryController } from './discovery.controller';
import { DiscoveryService } from './discovery.service';
import { PostgresInspector } from './inspectors/postgres.inspector';
import { MssqlInspector } from './inspectors/mssql.inspector';
import { MysqlInspector } from './inspectors/mysql.inspector';
import { OracleInspector } from './inspectors/oracle.inspector';
import { ProjectsModule } from '../projects/projects.module';

@Module({
  imports: [ProjectsModule],
  controllers: [DiscoveryController],
  providers: [DiscoveryService, PostgresInspector, MssqlInspector, MysqlInspector, OracleInspector],
  exports: [DiscoveryService],
})
export class DiscoveryModule {}
