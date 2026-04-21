import { Module } from '@nestjs/common';
import { EntitiesController } from './entities.controller';
import { EntitiesService } from './entities.service';
import { DiscoveryModule } from '../discovery/discovery.module';
import { DependencyResolverModule } from '../dependency-resolver/dependency-resolver.module';

@Module({
  imports: [DiscoveryModule, DependencyResolverModule],
  controllers: [EntitiesController],
  providers: [EntitiesService],
  exports: [EntitiesService],
})
export class EntitiesModule {}
