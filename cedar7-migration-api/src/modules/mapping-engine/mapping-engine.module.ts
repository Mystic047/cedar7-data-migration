import { Module } from '@nestjs/common';
import { MappingsController } from './mappings.controller';
import { MappingEngineService } from './mapping-engine.service';
import { DiscoveryModule } from '../discovery/discovery.module';

@Module({
  imports: [DiscoveryModule],
  controllers: [MappingsController],
  providers: [MappingEngineService],
  exports: [MappingEngineService],
})
export class MappingEngineModule {}
