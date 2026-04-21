import { Module } from '@nestjs/common';
import { ConnectionsModule } from '../connections/connections.module';
import { DiscoveryModule } from '../discovery/discovery.module';
import { MappingEngineModule } from '../mapping-engine/mapping-engine.module';
import { PrecheckController } from './precheck.controller';
import { PrecheckService } from './precheck.service';

@Module({
  imports: [ConnectionsModule, DiscoveryModule, MappingEngineModule],
  controllers: [PrecheckController],
  providers: [PrecheckService],
  exports: [PrecheckService],
})
export class PrecheckModule {}
